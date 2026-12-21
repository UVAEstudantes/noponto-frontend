import type { RadarProgramacao } from './radarProgramacoes';

// Aviso previo do Radar Programado: 30 minutos antes de cada ocorrencia.
// Com o app aberto quem avisa e o toast; fechado, o push do backend chega
// so com dados (titulo/mensagem dentro dos dados, sem titulo/corpo na
// mensagem Expo) e o servico FCM nativo reconstroi a mensagem com o modo,
// a categoria e o canal abaixo para o expo-notifications montar a
// notificacao com duas acoes, Antecipar e Silenciar dessa vez: tocar na
// notificacao ja abre a lista, entao nao ha botao Abrir. Com titulo/corpo na mensagem,
// o FCM postaria direto na bandeja em segundo plano e o botao da categoria
// nunca apareceria.
export const ANTECEDENCIA_AVISO_PREVIO_MS = 30 * 60_000;
export const MODO_PUSH_AVISO_PREVIO = 'radar-aviso-previo';
// Sem '-' nem ':' no identificador da categoria: com esses caracteres o
// expo-notifications nao casa a categoria registrada e os botoes nao
// aparecem na notificacao. O backend envia o mesmo categoryId.
export const CATEGORIA_PUSH_AVISO_PREVIO = 'radar_aviso_previo';
// Canal proprio de importancia alta, registrado no app; o backend envia o
// mesmo channelId. Sem canal, o aviso caia no canal generico do Expo.
export const CANAL_PUSH_AVISO_PREVIO = 'radar-aviso-previo-v1';
export const ACAO_SILENCIAR_AVISO_PREVIO = 'silenciar';
// Antecipar ativa o radar na hora, so naquela ocorrencia: ele comeca ja
// e dura 1 hora mais o extra ate o fim normal da ocorrencia.
export const ACAO_ANTECIPAR_AVISO_PREVIO = 'antecipar';
// Rotulos iguais na categoria Expo, no receiver nativo e no toast.
export const ROTULO_SILENCIAR_AVISO_PREVIO = 'Silenciar dessa vez';
export const ROTULO_ANTECIPAR_AVISO_PREVIO = 'Antecipar';
// Legado: notificacoes postadas antes da remocao do botao Abrir ainda podem
// responder com este identificador. A categoria nova registra so Silenciar
// e o toque na notificacao abre a lista; a resposta antiga cai no mesmo
// caminho de abertura no tratamento da resposta.
export const ACAO_ABRIR_AVISO_PREVIO = 'abrir';

export interface AvisoPrevio {
  programacaoId: string;
  nome: string;
  horaLocal: string;
  inicioUtc: string;
  chave: string;
}

// Texto do aviso, igual ao titulo/mensagem que o backend manda no push:
// titulo curto com nome e horario, descricao curta com os minutos que
// faltam. Nome padrao gerado pelo app ("Radar 08:00") ou vazio nao repete
// o horario no titulo.
export function textoAvisoPrevio(
  nome: string,
  horaLocal: string,
  minutos: number,
): { titulo: string; descricao: string } {
  const nomeLimpo = nome.trim();
  const titulo = !nomeLimpo || nomeLimpo === `Radar ${horaLocal}`
    ? `Radar Programado · ${horaLocal}`
    : `${nomeLimpo} · ${horaLocal}`;
  const restantes = Math.min(30, Math.max(1, minutos));
  return { titulo, descricao: `Radar Programado começa em ${restantes} min` };
}

// Identidade de uma ocorrencia: mesma programacao em outro dia e outro aviso.
export function chaveAvisoPrevio(programacaoId: string, inicioUtc: string): string {
  return `${programacaoId}|${inicioUtc}`;
}

// Ack de apresentacao: ocorrencia ja apresentada (notificacao postada
// com o app fechado ou toast mostrado) nao apresenta de novo ao abrir o
// app dentro da janela. O nativo guarda o ack das notificacoes que ele
// posta e o JS guarda o do toast nesta chave; ao avaliar, os dois se
// juntam. Ocorrencia que ja comecou sai da lista.
export const CHAVE_APRESENTADAS_AVISO_PREVIO = '@noponto/radar-aviso-previo-apresentadas';

export function interpretarApresentadas(
  bruto: string | readonly unknown[] | null | undefined,
  agora: number,
): Set<string> {
  let itens: readonly unknown[] = [];
  if (typeof bruto === 'string') {
    try {
      const parsed = JSON.parse(bruto) as unknown;
      if (Array.isArray(parsed)) itens = parsed;
    } catch { /* ack ilegivel nao bloqueia o aviso */ }
  } else if (Array.isArray(bruto)) {
    itens = bruto;
  }
  const chaves = new Set<string>();
  for (const item of itens) {
    let chave: string | null = null;
    if (typeof item === 'string') {
      chave = item;
    } else if (item && typeof item === 'object') {
      const { programacaoId, ocorrenciaUtc } = item as Record<string, unknown>;
      if (typeof programacaoId === 'string' && programacaoId
        && typeof ocorrenciaUtc === 'string' && ocorrenciaUtc) {
        chave = chaveAvisoPrevio(programacaoId, ocorrenciaUtc);
      }
    }
    if (!chave) continue;
    const inicio = Date.parse(chave.split('|')[1] ?? '');
    if (Number.isFinite(inicio) && inicio > agora) chaves.add(chave);
  }
  return chaves;
}

function inicioValido(p: RadarProgramacao): number | null {
  if (p.estado !== 'ativa' || !p.proximaExecucaoUtc) return null;
  const inicio = Date.parse(p.proximaExecucaoUtc);
  return Number.isFinite(inicio) ? inicio : null;
}

function montarAviso(p: RadarProgramacao): AvisoPrevio {
  return {
    programacaoId: p.id,
    nome: p.nome,
    horaLocal: p.horaLocal.slice(0, 5),
    inicioUtc: p.proximaExecucaoUtc as string,
    chave: chaveAvisoPrevio(p.id, p.proximaExecucaoUtc as string),
  };
}

// Aviso que deve estar visivel agora: janela de 30 min antes do inicio,
// ainda nao avisado, o mais cedo primeiro.
export function selecionarAvisoPrevio(
  programacoes: readonly RadarProgramacao[],
  agora: number,
  jaAvisadas: ReadonlySet<string>,
): AvisoPrevio | null {
  const candidatos = programacoes
    .map(p => ({ p, inicio: inicioValido(p) }))
    .filter((c): c is { p: RadarProgramacao; inicio: number } =>
      c.inicio !== null
      && agora >= c.inicio - ANTECEDENCIA_AVISO_PREVIO_MS
      && agora < c.inicio
      && !jaAvisadas.has(chaveAvisoPrevio(c.p.id, c.p.proximaExecucaoUtc as string)))
    .sort((a, b) => a.inicio - b.inicio);
  return candidatos.length ? montarAviso(candidatos[0].p) : null;
}

// Instante em que o proximo aviso deve aparecer, para agendar um timer leve.
// Dentro da janela de aviso, retorna o proprio agora.
export function proximoInstanteAvisoPrevio(
  programacoes: readonly RadarProgramacao[],
  agora: number,
  jaAvisadas: ReadonlySet<string>,
): number | null {
  let proximo: number | null = null;
  for (const p of programacoes) {
    const inicio = inicioValido(p);
    if (inicio === null || inicio <= agora) continue;
    if (jaAvisadas.has(chaveAvisoPrevio(p.id, p.proximaExecucaoUtc as string))) continue;
    const instante = Math.max(agora, inicio - ANTECEDENCIA_AVISO_PREVIO_MS);
    if (proximo === null || instante < proximo) proximo = instante;
  }
  return proximo;
}

// Token assinado de escopo unico de uma acao, quando o backend manda.
// Aceita as grafias provaveis do campo; ausente ou invalido vira null e
// a acao segue pela chamada autenticada normal, sem quebrar payload
// antigo.
function tokenAssinadoAcao(
  dados: Record<string, unknown>,
  campos: readonly string[],
): string | null {
  for (const campo of campos) {
    const valor = dados[campo];
    if (typeof valor === 'string' && valor.trim() && valor.length <= 200)
      return valor.trim();
  }
  return null;
}

// Dados do push de aviso previo enviado pelo backend.
export function interpretarPushAvisoPrevio(
  dados: Record<string, unknown> | null | undefined,
): {
  programacaoId: string;
  ocorrenciaUtc: string | null;
  silenciarToken: string | null;
  anteciparToken: string | null;
} | null {
  if (!dados || dados.mode !== MODO_PUSH_AVISO_PREVIO) return null;
  const programacaoId = dados.programacaoId;
  if (typeof programacaoId !== 'string' || !programacaoId) return null;
  const ocorrenciaUtc = typeof dados.ocorrenciaUtc === 'string'
    && Number.isFinite(Date.parse(dados.ocorrenciaUtc))
    ? dados.ocorrenciaUtc
    : null;
  return {
    programacaoId,
    ocorrenciaUtc,
    silenciarToken: tokenAssinadoAcao(dados, ['silenciarToken', 'tokenSilenciar', 'silenciar_token']),
    anteciparToken: tokenAssinadoAcao(dados, ['anteciparToken', 'tokenAntecipar', 'antecipar_token']),
  };
}

// Resposta do antecipar autenticado (e da rota assinada, mesmo corpo):
// HTTP 200 com status explicito. So ativada e ja_ativada sao sucesso;
// sessao_ja_ativa, pulada, cedo_demais, expirada, ocorrencia_invalida e
// credencial_invalida nao anteciparam nada, mesmo se um dia vierem com
// sessaoId no corpo. Sem status (backend antigo), vale a inferencia
// anterior: antecipada/ativada booleanos ou a sessao criada.
export interface ResultadoAntecipar {
  antecipada: boolean;
  status: string | null;
  sessaoId: string | null;
  inicioUtc: string | null;
  fimUtc: string | null;
}

function textoOuNull(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function instanteOuNull(valor: unknown): string | null {
  const texto = textoOuNull(valor);
  return texto && Number.isFinite(Date.parse(texto)) ? texto : null;
}

export function interpretarRespostaAntecipar(resultado: unknown): ResultadoAntecipar {
  const dados = resultado && typeof resultado === 'object'
    ? resultado as Record<string, unknown>
    : {};
  const sessao = dados.sessao && typeof dados.sessao === 'object'
    ? dados.sessao as Record<string, unknown>
    : null;
  const sessaoId = textoOuNull(dados.sessaoId) ?? textoOuNull(sessao?.sessaoId);
  const status = textoOuNull(dados.status);
  const antecipada = status !== null
    ? status === 'ativada' || status === 'ja_ativada'
    : dados.antecipada === true || dados.ativada === true || sessaoId !== null;
  return {
    antecipada,
    status,
    sessaoId,
    inicioUtc: instanteOuNull(dados.inicioUtc),
    fimUtc: instanteOuNull(dados.fimUtc),
  };
}

// Abertura pedida pelo toque na notificacao nativa do aviso previo: o
// modulo Android guarda programacao e ocorrencia (extras do launch
// intent) e o JS consome uma unica vez, inclusive com o app morto. JSON
// invalido ou ocorrencia ilegivel nao abre nada.
export function interpretarAberturaAvisoPrevio(
  bruto: string | Record<string, unknown> | null | undefined,
): { programacaoId: string; ocorrenciaUtc: string | null } | null {
  let dados: Record<string, unknown> | null = null;
  if (typeof bruto === 'string') {
    if (!bruto.trim()) return null;
    try { dados = JSON.parse(bruto) as Record<string, unknown>; } catch { return null; }
  } else if (bruto && typeof bruto === 'object') {
    dados = bruto;
  }
  if (!dados) return null;
  const programacaoId = dados.programacaoId;
  if (typeof programacaoId !== 'string' || !programacaoId) return null;
  const ocorrenciaUtc = typeof dados.ocorrenciaUtc === 'string'
    && Number.isFinite(Date.parse(dados.ocorrenciaUtc))
    ? dados.ocorrenciaUtc
    : null;
  return { programacaoId, ocorrenciaUtc };
}

// Solicitacao de abertura do Radar Programado, vinda do Radar de Espera,
// do toast ou do toque no push. A tela vive embutida em Rotinas numa
// instancia unica; o pedido fica pendente por pouco tempo ate ela montar
// e quem escuta navega para a aba.
// Contexto de quem abriu a lista: parada ja conhecida (Radar de Espera)
// permite criar direto nela; sem contexto, criar pede a escolha no mapa.
// rotaRetorno e para onde voltar ao escolher a parada no mapa.
export interface ContextoAberturaRadarProgramado {
  paradaAberta?: import('../types/transporte').Parada | null;
  linhas?: readonly { linhaId: string; nomeExibicao?: string }[];
  sugeridas?: readonly string[];
  rotaRetorno?: string;
}

export interface PedidoAberturaRadarProgramado {
  programacaoId: string | null;
  solicitadoEm: number;
  contexto?: ContextoAberturaRadarProgramado;
}

const VALIDADE_PEDIDO_ABERTURA_MS = 2 * 60_000;
let pedidoPendente: PedidoAberturaRadarProgramado | null = null;
const ouvintesAbertura = new Set<(pedido: PedidoAberturaRadarProgramado) => void>();

export function solicitarAberturaRadarProgramado(
  programacaoId: string | null,
  agora = Date.now(),
  contexto?: ContextoAberturaRadarProgramado,
): void {
  pedidoPendente = { programacaoId, solicitadoEm: agora, contexto };
  ouvintesAbertura.forEach(ouvinte => ouvinte(pedidoPendente as PedidoAberturaRadarProgramado));
}

export function assinarAberturaRadarProgramado(
  ouvinte: (pedido: PedidoAberturaRadarProgramado) => void,
  agora = Date.now(),
): () => void {
  ouvintesAbertura.add(ouvinte);
  if (pedidoPendente && agora - pedidoPendente.solicitadoEm <= VALIDADE_PEDIDO_ABERTURA_MS) {
    ouvinte(pedidoPendente);
  }
  return () => { ouvintesAbertura.delete(ouvinte); };
}

// A tela consome o pedido ao abrir, para nao reabrir sozinha depois.
export function consumirPedidoAberturaRadarProgramado(agora = Date.now()): PedidoAberturaRadarProgramado | null {
  const pedido = pedidoPendente;
  pedidoPendente = null;
  if (!pedido || agora - pedido.solicitadoEm > VALIDADE_PEDIDO_ABERTURA_MS) return null;
  return pedido;
}

// Ocorrencia silenciada pelo toast ou pela acao do push: quem estiver com a
// lista aberta recarrega para o proximo alerta ja mostrar a ocorrencia
// seguinte, sem precisar fechar e reabrir a tela.
const ouvintesSilencio = new Set<(programacaoId: string) => void>();

export function notificarOcorrenciaSilenciada(programacaoId: string): void {
  ouvintesSilencio.forEach(ouvinte => ouvinte(programacaoId));
}

export function assinarOcorrenciaSilenciada(
  ouvinte: (programacaoId: string) => void,
): () => void {
  ouvintesSilencio.add(ouvinte);
  return () => { ouvintesSilencio.delete(ouvinte); };
}

// Ocorrencia antecipada pelo toast ou pela acao do push: o radar ja
// esta ativo e a lista aberta recarrega para o proximo alerta mostrar a
// ocorrencia seguinte, igual ao silencio.
const ouvintesAntecipacao = new Set<(programacaoId: string) => void>();

export function notificarOcorrenciaAntecipada(programacaoId: string): void {
  ouvintesAntecipacao.forEach(ouvinte => ouvinte(programacaoId));
}

export function assinarOcorrenciaAntecipada(
  ouvinte: (programacaoId: string) => void,
): () => void {
  ouvintesAntecipacao.add(ouvinte);
  return () => { ouvintesAntecipacao.delete(ouvinte); };
}

// Programacoes criadas, editadas, pausadas ou excluidas com o app aberto, e
// tambem o push de aviso previo recebido em primeiro plano: o toast precisa
// reavaliar na hora, sem depender do timer agendado a partir da lista antiga
// nem de fechar e reabrir o app.
const ouvintesProgramacoes = new Set<() => void>();

export function notificarProgramacoesAlteradas(): void {
  ouvintesProgramacoes.forEach(ouvinte => ouvinte());
}

export function assinarProgramacoesAlteradas(ouvinte: () => void): () => void {
  ouvintesProgramacoes.add(ouvinte);
  return () => { ouvintesProgramacoes.delete(ouvinte); };
}
