// Diagnostico leve para reportes: anel persistido de eventos
// estruturados e mapeamentos puros. Regras duras: nunca texto digitado,
// busca, localizacao, coordenada ou token. Quem registra passa so
// categoria e mensagem curta de sistema; a sanitizacao abaixo e a
// segunda trava, nao a primeira.

export const MAX_EVENTOS_DIAGNOSTICO = 150;
export const LIMITE_FLUXO_LOGS = 4000;
const LIMITE_MENSAGEM_EVENTO = 220;

export type CategoriaLogDiagnostico =
  | 'navegacao'
  | 'acao'
  | 'api'
  | 'signalr'
  | 'radar'
  | 'push'
  | 'ota'
  | 'erro'
  | 'app';

const CATEGORIAS = new Set<string>([
  'navegacao', 'acao', 'api', 'signalr', 'radar', 'push', 'ota', 'erro', 'app',
]);

export interface EventoDiagnostico {
  em: string;
  categoria: CategoriaLogDiagnostico;
  mensagem: string;
}

// Remove query de URL, coordenada, token e sequencia longa de digitos
// (telefone/documento) de qualquer mensagem que chegue ao anel.
export function sanitizarMensagemDiagnostico(mensagem: string): string {
  return mensagem
    .replace(/https?:\/\/[^\s]+/gi, (url) => {
      try {
        const u = new URL(url);
        return `${u.origin}${u.pathname}`;
      } catch { return '[url]'; }
    })
    .replace(/([?&][\w-]+=)[^&\s]+/g, '$1[removido]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [removido]')
    .replace(/\b(?:token|senha|password|api[_-]?key|secret)\s*[:=]\s*\S+/gi, '[removido]')
    .replace(/-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g, '[coordenada]')
    .replace(/\b\d{9,}\b/g, '[numero]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITE_MENSAGEM_EVENTO);
}

let eventos: EventoDiagnostico[] = [];
let aoRegistrar: ((eventos: EventoDiagnostico[]) => void) | null = null;

// Persistencia injetada pelo diagnosticoApp (AsyncStorage), para este
// modulo seguir puro e testavel isolado.
export function definirPersistenciaDiagnostico(
  gravar: ((eventos: EventoDiagnostico[]) => void) | null,
): void {
  aoRegistrar = gravar;
}

export function restaurarEventosDiagnostico(bruto: unknown): void {
  if (!Array.isArray(bruto)) return;
  const validos = bruto.filter((e): e is EventoDiagnostico =>
    !!e && typeof e === 'object'
    && typeof (e as EventoDiagnostico).em === 'string'
    && typeof (e as EventoDiagnostico).mensagem === 'string'
    && CATEGORIAS.has((e as EventoDiagnostico).categoria));
  // Evento restaurado passa pela mesma sanitizacao do registro.
  eventos = validos.slice(-MAX_EVENTOS_DIAGNOSTICO).map(e => ({
    em: e.em,
    categoria: e.categoria,
    mensagem: sanitizarMensagemDiagnostico(e.mensagem),
  })).filter(e => e.mensagem);
}

export function registrarEventoDiagnostico(
  mensagem: string,
  categoria: CategoriaLogDiagnostico = 'app',
): void {
  const limpa = sanitizarMensagemDiagnostico(mensagem);
  if (!limpa) return;
  eventos.push({ em: new Date().toISOString(), categoria, mensagem: limpa });
  if (eventos.length > MAX_EVENTOS_DIAGNOSTICO)
    eventos = eventos.slice(-MAX_EVENTOS_DIAGNOSTICO);
  aoRegistrar?.([...eventos]);
}

// Erro com stack truncada: primeiras linhas, sem caminho de arquivo do
// aparelho alem do nome do modulo.
export function registrarErroDiagnostico(erro: unknown, contexto = 'erro'): void {
  const nome = erro instanceof Error ? erro.name : 'Error';
  const mensagem = erro instanceof Error ? erro.message : 'erro desconhecido';
  const stack = erro instanceof Error && erro.stack
    ? erro.stack.split('\n').slice(1, 4)
      .map(linha => linha.trim().replace(/\((?:[^)]*\/)?([^/)]+)\)/g, '($1)'))
      .join(' | ')
    : '';
  registrarEventoDiagnostico(
    `${contexto}: ${nome}: ${mensagem}${stack ? ` @ ${stack}` : ''}`,
    'erro',
  );
}

export function obterEventosDiagnostico(): EventoDiagnostico[] {
  return [...eventos];
}

// Fluxo de logs como texto (formato antigo), do mais antigo ao mais
// recente, com teto total.
export function obterFluxoLogsDiagnostico(): string | undefined {
  if (!eventos.length) return undefined;
  const texto = eventos.map(e => `${e.em} [${e.categoria}] ${e.mensagem}`).join('\n');
  return texto.length > LIMITE_FLUXO_LOGS
    ? texto.slice(texto.length - LIMITE_FLUXO_LOGS)
    : texto;
}

export type TipoRedeDiagnostico = 'wifi' | 'dados' | 'sem_conexao' | 'outro';
export type PermissaoNotificacaoDiagnostico =
  | 'concedida'
  | 'negada'
  | 'nao_solicitada';

// Mapeia o estado do expo-network para o vocabulario do reporte.
export function mapearTipoRede(estado: {
  type?: string;
  isConnected?: boolean;
}): TipoRedeDiagnostico {
  if (estado.isConnected === false || estado.type === 'NONE') return 'sem_conexao';
  if (estado.type === 'WIFI') return 'wifi';
  if (estado.type === 'CELLULAR') return 'dados';
  return 'outro';
}

// Mapeia a permissao de notificacao do expo-notifications.
export function mapearPermissaoNotificacao(permissao: {
  granted?: boolean;
  canAskAgain?: boolean;
  status?: string;
}): PermissaoNotificacaoDiagnostico {
  if (permissao.granted) return 'concedida';
  if (permissao.status === 'undetermined') return 'nao_solicitada';
  return 'negada';
}

// Nome amigavel da funcionalidade a partir da rota do expo-router.
export function funcionalidadeDaRota(rota: string | null | undefined): string | undefined {
  if (!rota) return undefined;
  const limpa = rota.split('?')[0].replace(/\/+$/, '') || '/';
  const nomes: Record<string, string> = {
    '/': 'mapa',
    '/index': 'mapa',
    '/linhas': 'linhas',
    '/favoritos': 'favoritos',
    '/perfil': 'perfil',
    '/configuracao': 'configuracoes',
  };
  return nomes[limpa] ?? limpa.replace(/^\//, '');
}

export interface BateriaDiagnostico {
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
}

// Mapeia o estado do expo-battery para o vocabulario do reporte.
// Nivel fora de 0..1 (ex.: -1 desconhecido) e estado desconhecido
// apenas omitem o campo.
export function mapearBateria(estado: {
  nivel?: number | null;
  estadoCarga?: number | null;
  economiaAtiva?: boolean | null;
}): BateriaDiagnostico {
  const bateria: BateriaDiagnostico = {};
  if (typeof estado.nivel === 'number' && estado.nivel >= 0 && estado.nivel <= 1)
    bateria.bateriaPercentual = Math.round(estado.nivel * 100);
  // BatteryState: 0 desconhecido, 1 descarregando, 2 carregando, 3 cheia.
  if (estado.estadoCarga === 2 || estado.estadoCarga === 3)
    bateria.bateriaCarregando = true;
  else if (estado.estadoCarga === 1)
    bateria.bateriaCarregando = false;
  if (typeof estado.economiaAtiva === 'boolean')
    bateria.modoEconomiaBateria = estado.economiaAtiva;
  return bateria;
}
