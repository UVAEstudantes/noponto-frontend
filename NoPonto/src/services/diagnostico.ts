// Diagnostico leve para reportes: anel de eventos em memoria e mapeamentos
// puros. Nunca registra dado pessoal, texto digitado ou localizacao.

export const MAX_EVENTOS_DIAGNOSTICO = 30;
export const LIMITE_FLUXO_LOGS = 4000;
const LIMITE_MENSAGEM_EVENTO = 160;

export type TipoRedeDiagnostico = 'wifi' | 'dados' | 'sem_conexao' | 'outro';
export type PermissaoNotificacaoDiagnostico =
  | 'concedida'
  | 'negada'
  | 'nao_solicitada';

interface EventoDiagnostico {
  horario: string;
  mensagem: string;
}

const eventos: EventoDiagnostico[] = [];

// Registra um evento curto no anel; mensagens longas sao truncadas.
export function registrarEventoDiagnostico(mensagem: string): void {
  const limpa = mensagem.replace(/\s+/g, ' ').trim().slice(0, LIMITE_MENSAGEM_EVENTO);
  if (!limpa) return;
  eventos.push({ horario: new Date().toISOString(), mensagem: limpa });
  if (eventos.length > MAX_EVENTOS_DIAGNOSTICO) eventos.shift();
}

// Fluxo de logs como texto, do mais antigo ao mais recente, com teto total.
export function obterFluxoLogsDiagnostico(): string | undefined {
  if (!eventos.length) return undefined;
  const texto = eventos.map(e => `${e.horario} ${e.mensagem}`).join('\n');
  return texto.length > LIMITE_FLUXO_LOGS
    ? texto.slice(texto.length - LIMITE_FLUXO_LOGS)
    : texto;
}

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
