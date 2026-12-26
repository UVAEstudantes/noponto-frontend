import AsyncStorage from "@react-native-async-storage/async-storage";
import { trofeus } from "./catalogoConquistas";

// Estado local das conquistas, neste aparelho. Quando o servidor
// entrar, esta camada vira cache e a fonte da verdade muda de lugar.
export const CHAVE_CONQUISTAS = "@noponto/conquistas-v1";
export const MAX_DESTAQUE = 3;

export type EstadoConquistas = {
  conquistados: string[];
  destaque: string[];
};

export const estadoVazio: EstadoConquistas = {
  conquistados: [],
  destaque: [],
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
  return { conquistados, destaque };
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
