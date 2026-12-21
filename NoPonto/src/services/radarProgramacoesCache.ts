import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RadarProgramacao } from './radarProgramacoes';

// Cache local das programacoes: a lista abre na hora com o ultimo dado
// conhecido e a rede so confirma em segundo plano. O snapshot guarda
// tambem os nomes de paradas e linhas dos cards, para nao abrir com
// identificadores crus enquanto os metadados carregam.
export interface SnapshotProgramacoesRadar {
  atualizadoEm: number;
  lista: RadarProgramacao[];
  nomesParadas: Record<string, string>;
  nomesLinhas: Record<string, string>;
}

const CHAVE = '@radarProgramacoesSnapshotV1';
// Janela curta em que uma atualizacao recem-feita nao e repetida: abrir a
// lista logo depois da pre-carga nao gasta outra requisicao.
export const FRESCOR_PROGRAMACOES_MS = 2 * 60 * 1000;

let memoria: SnapshotProgramacoesRadar | null = null;
let leitura: Promise<SnapshotProgramacoesRadar | null> | null = null;
let atualizacao: Promise<SnapshotProgramacoesRadar> | null = null;
const ouvintes = new Set<(snapshot: SnapshotProgramacoesRadar) => void>();

const registroTexto = (valor: unknown): Record<string, string> => {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
  return Object.fromEntries(Object.entries(valor)
    .filter(([chave, item]) => chave.length > 0 && typeof item === 'string' && item.length > 0));
};

const programacaoValida = (valor: unknown): valor is RadarProgramacao => {
  if (!valor || typeof valor !== 'object') return false;
  const item = valor as Partial<RadarProgramacao>;
  const configuracao = item.configuracao as RadarProgramacao['configuracao'] | undefined;
  return typeof item.id === 'string' && item.id.length > 0 && !item.id.startsWith('local:')
    && typeof item.nome === 'string' && typeof item.fuso === 'string'
    && typeof item.horaLocal === 'string' && typeof item.estado === 'string'
    && Array.isArray(item.dias) && item.dias.every(dia => Number.isInteger(dia))
    && Boolean(configuracao) && typeof configuracao?.paradaId === 'string'
    && Array.isArray(configuracao?.contextos)
    && Array.isArray(configuracao?.linhasSelecionadas)
    && Array.isArray(configuracao?.linhasPrioritarias);
};

// Snapshot corrompido ou de versao antiga nunca derruba a tela: entradas
// invalidas caem fora e o restante continua aproveitavel.
export function normalizarSnapshotProgramacoes(valor: unknown): SnapshotProgramacoesRadar | null {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const bruto = valor as Partial<SnapshotProgramacoesRadar>;
  if (!Number.isFinite(bruto.atualizadoEm) || !Array.isArray(bruto.lista)) return null;
  const vistos = new Set<string>();
  const lista = bruto.lista.filter(programacaoValida).filter(item => {
    if (vistos.has(item.id)) return false;
    vistos.add(item.id);
    return true;
  }).map(item => ({
    ...item,
    configuracao: {
      ...item.configuracao,
      linhasSelecionadas: [...new Set(item.configuracao.linhasSelecionadas)],
      linhasPrioritarias: [...new Set(item.configuracao.linhasPrioritarias)],
    },
  }));
  return {
    atualizadoEm: Number(bruto.atualizadoEm),
    lista,
    nomesParadas: registroTexto(bruto.nomesParadas),
    nomesLinhas: registroTexto(bruto.nomesLinhas),
  };
}

export function snapshotProgramacoesEmMemoria(): SnapshotProgramacoesRadar | null {
  return memoria;
}

export function assinarSnapshotProgramacoes(
  ouvinte: (snapshot: SnapshotProgramacoesRadar) => void,
): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

export async function carregarSnapshotProgramacoes(): Promise<SnapshotProgramacoesRadar | null> {
  if (memoria) return memoria;
  leitura ??= (async () => {
    try {
      const bruto = await AsyncStorage.getItem(CHAVE);
      const snapshot = normalizarSnapshotProgramacoes(bruto ? JSON.parse(bruto) : null);
      // Uma atualizacao de rede pode ter vencido a leitura do disco.
      const atual = snapshotProgramacoesEmMemoria();
      if (snapshot && (!atual || snapshot.atualizadoEm > atual.atualizadoEm)) {
        memoria = snapshot;
        ouvintes.forEach(ouvinte => ouvinte(snapshot));
      }
      return memoria;
    } catch {
      return memoria;
    } finally {
      leitura = null;
    }
  })();
  return leitura;
}

export async function salvarSnapshotProgramacoes(
  snapshot: SnapshotProgramacoesRadar,
): Promise<SnapshotProgramacoesRadar> {
  const normalizado = normalizarSnapshotProgramacoes(snapshot) ?? snapshot;
  memoria = normalizado;
  ouvintes.forEach(ouvinte => ouvinte(normalizado));
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(normalizado));
  } catch {
    // Cache e otimizacao: falhar ao gravar nao pode falhar a operacao.
  }
  return normalizado;
}

// Atualizacao deduplicada e com frescor: pre-carga, abertura da lista e
// retorno ao primeiro plano compartilham a mesma requisicao, e repetir
// dentro da janela nao gasta rede de novo. Forcar ignora o frescor, mas
// nunca duplica uma requisicao ja em andamento.
export async function atualizarSnapshotProgramacoes(
  buscar: (anterior: SnapshotProgramacoesRadar | null) => Promise<SnapshotProgramacoesRadar>,
  opcoes: { forcar?: boolean; agora?: number } = {},
): Promise<SnapshotProgramacoesRadar> {
  if (atualizacao) return atualizacao;
  const agora = opcoes.agora ?? Date.now();
  const anterior = memoria ?? await carregarSnapshotProgramacoes();
  if (!opcoes.forcar && anterior && agora - anterior.atualizadoEm < FRESCOR_PROGRAMACOES_MS) {
    return anterior;
  }
  if (atualizacao) return atualizacao;
  atualizacao = (async () => {
    try {
      return await salvarSnapshotProgramacoes(await buscar(anterior));
    } finally {
      atualizacao = null;
    }
  })();
  return atualizacao;
}
