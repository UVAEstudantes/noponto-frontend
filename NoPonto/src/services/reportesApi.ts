import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import { versaoAtualApp } from './avisosApi';
import { obterInstalacaoId } from './instalacaoId';
import { montarPayloadReporte, type TipoReporte } from './reportes';
import { coletarDiagnosticoReporte } from './diagnosticoApp';
import { garantirEnrollmentsPush } from './pushEnrollment';
import {
  descartarReportePendente,
  enfileirarReporte,
  lerFilaReportes,
  processarFilaReportes,
  reativarReportePendente,
  type EntradaReporteFila,
  type ItemFilaReporte,
} from './reportesFila';

export type ResultadoReporte =
  | { ok: true; id?: string }
  | { ok: false; erro: string; definitivo?: boolean };

export type { EntradaReporteFila, ItemFilaReporte };

// Envia o reporte com contexto automatico de versao e plataforma.
export async function enviarReporte(entrada: {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  contexto?: string;
  tema?: string;
  ultimaFuncionalidade?: string;
}): Promise<ResultadoReporte> {
  try {
    // Ponto de uso com contexto: pede a permissao de notificacao se ainda
    // nao houver e registra o token antes de criar o reporte, para a
    // resposta do admin encontrar o vinculo. Negar a permissao ou falhar
    // o registro nao bloqueia o envio do reporte.
    await garantirEnrollmentsPush({ solicitarPermissao: true }).catch(() => false);
    // ID de instalacao permite responder direto a quem reportou; se
    // falhar, o reporte segue sem ele.
    const instalacaoId = await obterInstalacaoId().catch(() => undefined);
    // Modelo comercial via expo-device, com fallback para o codigo do
    // Platform; indisponivel ou falha apenas omite os campos.
    let modeloAparelho: string | undefined;
    let versaoSistema: string | undefined;
    try {
      const dispositivo = await import('expo-device');
      if (dispositivo.modelName) modeloAparelho = dispositivo.modelName;
    } catch {
      // Segue para o fallback do Platform.
    }
    try {
      const constantes = Platform.constants as Record<string, unknown>;
      if (!modeloAparelho && typeof constantes.Model === 'string')
        modeloAparelho = constantes.Model;
      const release = constantes.Release ?? constantes.systemVersion;
      if (typeof release === 'string' && release)
        versaoSistema = Platform.OS === 'android' ? `Android ${release}` : `${Platform.OS} ${release}`;
    } catch {
      // Segue sem os campos.
    }
    const diagnostico = await coletarDiagnosticoReporte(entrada.tema).catch(() => ({}));
    const payload = montarPayloadReporte({
      ...diagnostico,
      ultimaFuncionalidade: entrada.ultimaFuncionalidade,
      tipo: entrada.tipo,
      titulo: entrada.titulo,
      texto: entrada.texto,
      versaoApp: versaoAtualApp(),
      plataforma: Platform.OS,
      contexto: entrada.contexto,
      instalacaoId,
      modeloAparelho,
      versaoSistema,
    });
    const resposta = await api.post<{ id?: string }>('/reportes', payload);
    if (!resposta.ok) {
      // Recusa do servidor que nao muda retentando igual (validacao,
      // por exemplo). Timeout e limite de taxa seguem temporarios.
      const definitivo = resposta.status >= 400 && resposta.status < 500
        && resposta.status !== 408 && resposta.status !== 429;
      return { ok: false, erro: 'Nao foi possivel enviar agora. Tente de novo em instantes.', definitivo };
    }
    return { ok: true, id: resposta.data?.id };
  } catch {
    return { ok: false, erro: 'Sem conexao com o servidor. Confira a internet e tente de novo.' };
  }
}

// Fila de reportes pendentes: agradecimento imediato no formulario e
// envio em segundo plano. Quem observa (componente global) e avisado a
// cada mudanca para agendar a proxima tentativa e mostrar falha.
const observadoresFila = new Set<() => void>();
let processandoFila: Promise<void> | null = null;

function avisarObservadoresFila() {
  observadoresFila.forEach(observar => observar());
}

export function assinarFilaReportes(observar: () => void): () => void {
  observadoresFila.add(observar);
  return () => { observadoresFila.delete(observar); };
}

export function lerReportesPendentes(): Promise<ItemFilaReporte[]> {
  return lerFilaReportes(AsyncStorage);
}

// Guarda o reporte no aparelho. So depois disso o formulario agradece:
// se nem guardar der, o erro volta para a tela e nada se perde.
export async function guardarReportePendente(entrada: EntradaReporteFila): Promise<void> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await enfileirarReporte(AsyncStorage, entrada, Date.now(), id);
  avisarObservadoresFila();
  void processarReportesPendentes();
}

export function processarReportesPendentes(): Promise<void> {
  if (processandoFila) return processandoFila;
  processandoFila = processarFilaReportes(AsyncStorage, enviarReporte, Date.now())
    .then(() => avisarObservadoresFila())
    .catch(() => { /* fila persistida segue para a proxima abertura */ })
    .finally(() => { processandoFila = null; });
  return processandoFila;
}

export async function tentarReportePendenteDeNovo(id: string): Promise<void> {
  await reativarReportePendente(AsyncStorage, id, Date.now());
  avisarObservadoresFila();
  await processarReportesPendentes();
}

export async function descartarReporteGuardado(id: string): Promise<void> {
  await descartarReportePendente(AsyncStorage, id);
  avisarObservadoresFila();
}
