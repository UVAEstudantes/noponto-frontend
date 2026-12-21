import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import { versaoAtualApp } from './avisosApi';
import { gerarUuid, obterInstalacaoId } from './instalacaoId';
import { montarPayloadReporte, type TipoReporte } from './reportes';
import { coletarDiagnosticoReporte } from './diagnosticoApp';
import { garantirEnrollmentsPush } from './pushEnrollment';
import {
  descartarReportePendente,
  ehChaveIdempotenciaValida,
  enfileirarReporte,
  lerFilaReportes,
  processarFilaReportes,
  reativarReportePendente,
  type EntradaReporteFila,
  type ItemFilaReporte,
} from './reportesFila';
import {
  ErroLimiteReporte,
  avaliarLimiteReporte,
  gravarHistoricoReportes,
  lerHistoricoReportes,
  registrarEnvioReporte,
} from './reportesLimite';

export { ErroLimiteReporte } from './reportesLimite';
export { textoAguardarReporte } from './reportesLimite';

export type ResultadoReporte =
  // duplicado: backend ja tinha recebido este reporte (mesma chave de
  // idempotencia) e respondeu 200 sem novo disparo; e sucesso igual ao
  // 201 e o item sai da fila.
  | { ok: true; id?: string; duplicado?: boolean }
  | {
      ok: false;
      erro: string;
      definitivo?: boolean;
      limiteTaxa?: boolean;
      aguardarMs?: number;
    };

// Codigos com que o backend pode sinalizar limite de taxa alem do 429.
const CODIGOS_LIMITE_TAXA = new Set([
  'rate_limit',
  'rate_limited',
  'limite_taxa',
  'limite_de_taxa',
  'too_many_requests',
  'reportes_limite',
  // Codigos atuais do backend: limite de reportes e a mesma chave de
  // idempotencia ainda em processamento em outra tentativa.
  'limite_reportes',
  'reporte_em_processamento',
]);

export type { EntradaReporteFila, ItemFilaReporte };

// Envia o reporte com contexto automatico de versao e plataforma.
export async function enviarReporte(
  entrada: {
    tipo: TipoReporte;
    titulo: string;
    texto: string;
    contexto?: string;
    tema?: string;
    ultimaFuncionalidade?: string;
  },
  chaveIdempotencia?: string,
): Promise<ResultadoReporte> {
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
      // So chave valida vai no payload; invalida viraria 400 definitivo
      // e sem chave o backend deduplica por conteudo.
      chaveIdempotencia: ehChaveIdempotenciaValida(chaveIdempotencia)
        ? chaveIdempotencia
        : undefined,
      modeloAparelho,
      versaoSistema,
    });
    const resposta = await api.post<{ id?: string; duplicado?: boolean }>('/reportes', payload);
    if (!resposta.ok) {
      // Limite de taxa: a fila pausa pelo prazo do servidor (Retry-After
      // ou corpo) em vez de retentar agressivamente; o reporte continua
      // guardado e o aviso explica a espera.
      if (resposta.status === 429 || CODIGOS_LIMITE_TAXA.has(resposta.codigo ?? '')) {
        return {
          ok: false,
          erro: 'Muitos reportes em pouco tempo. Seu reporte continua guardado e tentamos de novo automaticamente.',
          limiteTaxa: true,
          aguardarMs: resposta.retryAfterMs,
        };
      }
      // Recusa do servidor que nao muda retentando igual (validacao,
      // por exemplo). Timeout segue temporario.
      const definitivo = resposta.status >= 400 && resposta.status < 500
        && resposta.status !== 408;
      return { ok: false, erro: 'Nao foi possivel enviar agora. Tente de novo em instantes.', definitivo };
    }
    // 201 novo e 200 duplicado sao sucesso: a fila remove o item nos
    // dois casos e nao dispara o reporte de novo.
    return { ok: true, id: resposta.data?.id, duplicado: resposta.data?.duplicado === true };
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

// Serializa guardar: duas submissoes ao mesmo tempo nao furam o limite
// nem enfileiram duplicado por lerem o mesmo estado.
let guardandoReporte: Promise<unknown> = Promise.resolve();

function mesmoReporte(a: EntradaReporteFila, b: EntradaReporteFila): boolean {
  return a.tipo === b.tipo
    && a.titulo.trim() === b.titulo.trim()
    && a.texto.trim() === b.texto.trim();
}

// Guarda o reporte no aparelho. So depois disso o formulario agradece:
// se nem guardar der, o erro volta para a tela e nada se perde. Reporte
// identico ja na fila nao duplica disparo; limite do cliente barra com
// ErroLimiteReporte e o formulario mantem o texto para tentar depois.
export function guardarReportePendente(
  entrada: EntradaReporteFila,
): Promise<{ duplicado: boolean }> {
  const guardar = async (): Promise<{ duplicado: boolean }> => {
    const fila = await lerFilaReportes(AsyncStorage);
    if (fila.some(item => mesmoReporte(item.entrada, entrada)))
      return { duplicado: true };
    const agora = Date.now();
    const historico = await lerHistoricoReportes(AsyncStorage);
    const limite = avaliarLimiteReporte(historico, agora);
    if (!limite.permitido) throw new ErroLimiteReporte(limite.aguardarMs);
    const id = `${agora}-${Math.random().toString(36).slice(2, 10)}`;
    // Chave de idempotencia nasce com o reporte e fica persistida no
    // item: todo retry repete a mesma e o backend nao duplica.
    await enfileirarReporte(AsyncStorage, entrada, agora, id, gerarUuid());
    // Historico e protecao, nao o reporte: falhar ao gravar nao perde
    // o que ja entrou na fila.
    await gravarHistoricoReportes(
      AsyncStorage,
      registrarEnvioReporte(historico, agora),
    ).catch(() => {});
    avisarObservadoresFila();
    void processarReportesPendentes();
    return { duplicado: false };
  };
  const resultado = guardandoReporte.catch(() => {}).then(guardar);
  guardandoReporte = resultado;
  return resultado;
}

export function processarReportesPendentes(): Promise<void> {
  if (processandoFila) return processandoFila;
  processandoFila = processarFilaReportes(AsyncStorage, enviarReporte, Date.now(), gerarUuid)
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
