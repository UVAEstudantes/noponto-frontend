import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import { versaoAtualApp } from './avisosApi';
import { gerarUuid, obterInstalacaoId } from './instalacaoId';
import { montarPayloadReporte } from './reportes';
import { coletarDiagnosticoReporte, coletarDiagnosticoV2 } from './diagnosticoApp';
import { registrarEventoDiagnostico } from './diagnostico';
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

// Congela diagnostico, log, identidade da build e aparelho no momento
// do reporte. Retry usa este pacote, nao o estado de horas depois.
export async function congelarDiagnostico(
  tema?: string,
): Promise<NonNullable<EntradaReporteFila['diagnosticoCongelado']>> {
  let modeloAparelho: string | undefined;
  let versaoSistema: string | undefined;
  try {
    const dispositivo = await import('expo-device');
    if (dispositivo.modelName) modeloAparelho = dispositivo.modelName;
  } catch { /* fallback abaixo */ }
  try {
    const constantes = Platform.constants as Record<string, unknown>;
    if (!modeloAparelho && typeof constantes.Model === 'string')
      modeloAparelho = constantes.Model;
    const release = constantes.Release ?? constantes.systemVersion;
    if (typeof release === 'string' && release)
      versaoSistema = Platform.OS === 'android' ? `Android ${release}` : `${Platform.OS} ${release}`;
  } catch { /* segue sem */ }
  const [diagnostico, diagnosticoV2] = await Promise.all([
    coletarDiagnosticoReporte(tema).catch(() => ({})),
    coletarDiagnosticoV2().catch(() => undefined),
  ]);
  const { tema: _tema, ...resto } = diagnostico as Record<string, unknown>;
  return {
    ...(resto as object),
    modeloAparelho,
    versaoSistema,
    versaoApp: versaoAtualApp(),
    plataforma: Platform.OS,
    ...(diagnosticoV2 ? { diagnostico: diagnosticoV2 } : {}),
  };
}

// Envia o reporte com contexto automatico de versao e plataforma.
export async function enviarReporte(
  entrada: EntradaReporteFila,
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
    // Pacote congelado ao enfileirar manda; item antigo sem pacote
    // coleta agora, como antes desta versao.
    const congelado: NonNullable<EntradaReporteFila['diagnosticoCongelado']> =
      entrada.diagnosticoCongelado
      ?? await congelarDiagnostico(entrada.tema).catch(() => ({}));
    const payload = montarPayloadReporte({
      ...congelado,
      tema: entrada.tema,
      ultimaFuncionalidade: entrada.ultimaFuncionalidade,
      tipo: entrada.tipo,
      titulo: entrada.titulo,
      texto: entrada.texto,
      categoria: entrada.categoria,
      quando: entrada.quando,
      frequencia: entrada.frequencia,
      impacto: entrada.impacto,
      nota: entrada.nota,
      linhaInformada: entrada.linhaInformada,
      ocorridoEm: entrada.ocorridoEm,
      incluirDiagnostico: entrada.incluirDiagnostico,
      contextoEstruturado: entrada.contextoEstruturado,
      versaoApp: congelado.versaoApp ?? versaoAtualApp(),
      plataforma: congelado.plataforma ?? Platform.OS,
      contexto: entrada.contexto,
      instalacaoId,
      chaveIdempotencia: ehChaveIdempotenciaValida(chaveIdempotencia)
        ? chaveIdempotencia
        : undefined,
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
    // Congela antes de guardar: ocorridoEm e o instante do toque em
    // enviar, e o diagnostico/log sao os deste momento.
    const entradaCongelada: EntradaReporteFila = {
      ...entrada,
      ocorridoEm: entrada.ocorridoEm ?? new Date(agora).toISOString(),
      diagnosticoCongelado: entrada.diagnosticoCongelado
        ?? await congelarDiagnostico(entrada.tema).catch(() => undefined),
    };
    // Chave de idempotencia nasce com o reporte e fica persistida no
    // item: todo retry repete a mesma e o backend nao duplica.
    await enfileirarReporte(AsyncStorage, entradaCongelada, agora, id, gerarUuid());
    // Historico e protecao, nao o reporte: falhar ao gravar nao perde
    // o que ja entrou na fila.
    await gravarHistoricoReportes(
      AsyncStorage,
      registrarEnvioReporte(historico, agora),
    ).catch(() => {});
    registrarEventoDiagnostico(`reporte enfileirado tipo=${entrada.tipo}`, 'acao');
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
  processandoFila = (async () => {
    const resumo = await processarFilaReportes(
      AsyncStorage, enviarReporte, Date.now(), gerarUuid,
    );
    if (resumo.idsEnviados.length)
      await guardarIdsMeusReportes(resumo.idsEnviados).catch(() => {});
    await processarComplementosPendentes().catch(() => {});
  })()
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


// --- Meus reportes -------------------------------------------------
// Ids confirmados ficam no aparelho; a lista e o estado vem do
// servidor pela instalacao. Push continua, mas a resposta nao se
// perde se a notificacao for dispensada.

const CHAVE_MEUS_REPORTES = '@noponto/meus-reportes-v1';
const CHAVE_COMPLEMENTOS = '@noponto/reportes-complementos-v1';

export interface MensagemReporte {
  id?: string;
  autor?: string;
  texto: string;
  criadoEm?: string;
}

export interface MeuReporte {
  id: string;
  tipo?: string;
  categoria?: string;
  titulo?: string;
  texto?: string;
  estado?: string;
  resposta?: string | null;
  respondidoEm?: string | null;
  criadoEm?: string;
  mensagens?: MensagemReporte[];
  tambemAconteceu?: number;
}

export async function lerIdsMeusReportes(): Promise<string[]> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_MEUS_REPORTES);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista)
      ? lista.filter((id): id is string => typeof id === 'string')
      : [];
  } catch { return []; }
}

export async function guardarIdsMeusReportes(ids: string[]): Promise<void> {
  const atuais = await lerIdsMeusReportes();
  const unidos = [...new Set([...ids, ...atuais])].slice(0, 50);
  await AsyncStorage.setItem(CHAVE_MEUS_REPORTES, JSON.stringify(unidos));
}

export async function buscarMeusReportes(): Promise<
  | { ok: true; reportes: MeuReporte[] }
  | { ok: false; erro: string }
> {
  try {
    const instalacaoId = await obterInstalacaoId().catch(() => undefined);
    if (!instalacaoId)
      return { ok: false, erro: 'Não foi possível identificar este aparelho.' };
    const resposta = await api.get<MeuReporte[] | { reportes?: MeuReporte[] }>(
      `/reportes/instalacao/${encodeURIComponent(instalacaoId)}`,
    );
    if (!resposta.ok)
      return { ok: false, erro: 'Não foi possível carregar seus reportes agora.' };
    const lista = Array.isArray(resposta.data)
      ? resposta.data
      : resposta.data?.reportes ?? [];
    const validos = lista.filter(r => r && typeof r.id === 'string');
    if (validos.length)
      await guardarIdsMeusReportes(validos.map(r => r.id)).catch(() => {});
    return { ok: true, reportes: validos };
  } catch {
    return { ok: false, erro: 'Sem conexão. Confira a internet e tente de novo.' };
  }
}

interface ComplementoPendente {
  reporteId: string;
  texto: string;
  chaveIdempotencia: string;
  criadoEm: number;
}

async function lerComplementos(): Promise<ComplementoPendente[]> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_COMPLEMENTOS);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista)
      ? lista.filter((c): c is ComplementoPendente =>
        !!c && typeof c.reporteId === 'string' && typeof c.texto === 'string'
        && typeof c.chaveIdempotencia === 'string')
      : [];
  } catch { return []; }
}

async function enviarComplemento(item: ComplementoPendente): Promise<boolean> {
  const instalacaoId = await obterInstalacaoId().catch(() => undefined);
  if (!instalacaoId) return false;
  const resposta = await api.post(
    `/reportes/${encodeURIComponent(item.reporteId)}/complemento`,
    { instalacaoId, texto: item.texto, chaveIdempotencia: item.chaveIdempotencia },
  ).catch(() => null);
  return !!resposta?.ok;
}

// Complemento entra em fila persistida e tenta enviar na hora: sem
// conexao ele fica guardado e sai no proximo processamento da fila.
export async function complementarReporte(
  reporteId: string,
  texto: string,
): Promise<{ ok: true; enviado: boolean } | { ok: false; erro: string }> {
  const limpo = texto.trim().slice(0, 1000);
  if (!limpo) return { ok: false, erro: 'Escreva o complemento antes de enviar.' };
  const item: ComplementoPendente = {
    reporteId, texto: limpo, chaveIdempotencia: gerarUuid(), criadoEm: Date.now(),
  };
  try {
    const fila = await lerComplementos();
    await AsyncStorage.setItem(CHAVE_COMPLEMENTOS, JSON.stringify([...fila, item]));
  } catch {
    return { ok: false, erro: 'Não foi possível guardar o complemento neste aparelho.' };
  }
  const enviado = await enviarComplemento(item).catch(() => false);
  if (enviado) {
    const fila = await lerComplementos();
    await AsyncStorage.setItem(
      CHAVE_COMPLEMENTOS,
      JSON.stringify(fila.filter(c => c.chaveIdempotencia !== item.chaveIdempotencia)),
    ).catch(() => {});
  }
  return { ok: true, enviado };
}

export async function processarComplementosPendentes(): Promise<void> {
  const fila = await lerComplementos();
  if (!fila.length) return;
  const restantes: ComplementoPendente[] = [];
  for (const item of fila) {
    const enviado = await enviarComplemento(item).catch(() => false);
    if (!enviado) restantes.push(item);
  }
  await AsyncStorage.setItem(CHAVE_COMPLEMENTOS, JSON.stringify(restantes));
}

export async function tambemAconteceuComigo(
  reporteId: string,
): Promise<{ ok: boolean; erro?: string }> {
  try {
    const instalacaoId = await obterInstalacaoId().catch(() => undefined);
    if (!instalacaoId) return { ok: false, erro: 'Não foi possível identificar este aparelho.' };
    const resposta = await api.post(
      `/reportes/${encodeURIComponent(reporteId)}/tambem-aconteceu`,
      { instalacaoId },
    );
    return resposta.ok
      ? { ok: true }
      : { ok: false, erro: 'Não foi possível registrar agora. Tente de novo.' };
  } catch {
    return { ok: false, erro: 'Sem conexão. Confira a internet e tente de novo.' };
  }
}
