import AsyncStorage from "@react-native-async-storage/async-storage";
import { trofeus } from "./catalogoConquistas";

// Estado local das conquistas, neste aparelho. Quando o servidor
// entrar, esta camada vira cache e a fonte da verdade muda de lugar.
export const CHAVE_CONQUISTAS = "@noponto/conquistas-v1";
export const MAX_DESTAQUE = 3;

export type EstadoConquistas = {
  conquistados: string[];
  destaque: string[];
  // Pendentes de celebrar, persistidos junto com a concessao: se o
  // app fechar ou outra janela estiver na frente, a celebracao
  // aparece na proxima abertura em vez de se perder.
  celebrar: string[];
  // A fila de celebracao ja foi vista nesta versao do app. Sem esta
  // marca, estado salvo com a fila vazia (ex.: a celebracao ficou
  // atras de outra janela e nunca apareceu) semeia os conquistados
  // mais uma vez, para a pessoa ver de verdade.
  celebracaoVista?: boolean;
};

export const estadoVazio: EstadoConquistas = {
  conquistados: [],
  destaque: [],
  celebrar: [],
};

const idsValidos = new Set(trofeus.map((t) => t.id));

export function normalizarEstado(value: unknown): EstadoConquistas {
  if (!value || typeof value !== "object") return { ...estadoVazio };
  const v = value as Partial<EstadoConquistas>;
  const conquistados = Array.isArray(v.conquistados)
    ? [...new Set(v.conquistados.filter((id) => idsValidos.has(id)))]
    : [];
  const destaque = Array.isArray(v.destaque)
    ? [...new Set(v.destaque.filter((id) => conquistados.includes(id)))].slice(
        0,
        MAX_DESTAQUE,
      )
    : [];
  // Migracao unica: estado antigo sem o campo celebrar semeia os ja
  // conquistados, porque parte deles foi ganha antes de existir a
  // celebracao global e nunca foi vista. Depois disso o campo existe
  // (mesmo vazio) e nada re-celebra.
  const filaSalva = Array.isArray(v.celebrar)
    ? v.celebrar.filter((id) => conquistados.includes(id))
    : [];
  const celebrar = v.celebracaoVista
    ? [...new Set(filaSalva)]
    : [...new Set([...filaSalva, ...conquistados])];
  return {
    conquistados,
    destaque,
    celebrar,
    celebracaoVista: v.celebracaoVista === true,
  };
}

// Loja compartilhada do estado: quem salva (tela de conquistas,
// desbloqueio automatico) avisa quem mostra (Perfil, card publico),
// sem precisar fechar e abrir o app nem remontar a tela. O Perfil
// fica congelado fora de foco (freezeOnBlur); ao voltar, o render
// ja pega o estado novo daqui, e o useFocusEffect recarrega do
// armazenamento por cima para cobrir qualquer escrita externa.
let estadoAtual: EstadoConquistas = { ...estadoVazio };
const assinantes = new Set<() => void>();

export function estadoConquistasAtual(): EstadoConquistas {
  return estadoAtual;
}

export function assinarEstadoConquistas(ouvinte: () => void): () => void {
  assinantes.add(ouvinte);
  return () => {
    assinantes.delete(ouvinte);
  };
}

function publicarEstado(estado: EstadoConquistas): EstadoConquistas {
  const normalizado = normalizarEstado(estado);
  const mudou =
    JSON.stringify(normalizado) !== JSON.stringify(estadoAtual);
  estadoAtual = normalizado;
  if (mudou) assinantes.forEach((ouvinte) => ouvinte());
  return estadoAtual;
}

export async function carregarEstadoConquistas(): Promise<EstadoConquistas> {
  try {
    const raw = await AsyncStorage.getItem(CHAVE_CONQUISTAS);
    return publicarEstado(
      normalizarEstado(raw === null ? null : JSON.parse(raw)),
    );
  } catch {
    return { ...estadoAtual };
  }
}

export async function salvarEstadoConquistas(
  estado: EstadoConquistas,
): Promise<EstadoConquistas> {
  const normalizado = normalizarEstado(estado);
  await AsyncStorage.setItem(CHAVE_CONQUISTAS, JSON.stringify(normalizado));
  return publicarEstado(normalizado);
}
