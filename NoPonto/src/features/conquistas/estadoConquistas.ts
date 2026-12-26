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

export async function carregarEstadoConquistas(): Promise<EstadoConquistas> {
  try {
    const raw = await AsyncStorage.getItem(CHAVE_CONQUISTAS);
    return normalizarEstado(raw === null ? null : JSON.parse(raw));
  } catch {
    return { ...estadoVazio };
  }
}

export async function salvarEstadoConquistas(
  estado: EstadoConquistas,
): Promise<EstadoConquistas> {
  const normalizado = normalizarEstado(estado);
  await AsyncStorage.setItem(CHAVE_CONQUISTAS, JSON.stringify(normalizado));
  return normalizado;
}
