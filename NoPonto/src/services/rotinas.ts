import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  aplicarRotina,
  mesmaRotina,
  normalizarRotina,
  type RotinaRota,
} from "./rotinasCore";

export type { PontoRotina, RotinaRota } from "./rotinasCore";
export { nomePadraoRotina } from "./rotinasCore";

// Rotinas guardadas no aparelho, como os lugares salvos das rotas:
// o caminho inteiro (origem, destino, horario e dias) nao depende
// do servidor para existir nem para startar no mapa.
const CHAVE = "@rotinasRota";

const ouvintes = new Set<(lista: RotinaRota[]) => void>();
let cache: RotinaRota[] | null = null;

function avisar(lista: RotinaRota[]) {
  cache = lista;
  ouvintes.forEach((ouvinte) => ouvinte(lista));
}

export async function carregarRotinas(): Promise<RotinaRota[]> {
  if (cache) return cache;
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const lista = bruto ? JSON.parse(bruto) : [];
    const rotinas = (Array.isArray(lista) ? lista : [])
      .map(normalizarRotina)
      .filter((rotina): rotina is RotinaRota => rotina != null)
      .map((rotina, indice) =>
        rotina.id ? rotina : { ...rotina, id: `rotina-${indice}` });
    cache = rotinas;
    return rotinas;
  } catch {
    cache = [];
    return [];
  }
}

async function persistir(lista: RotinaRota[]): Promise<RotinaRota[]> {
  await AsyncStorage.setItem(CHAVE, JSON.stringify(lista));
  avisar(lista);
  return lista;
}

// Salva nova ou atualiza a mesma origem e destino; devolve a lista
// e a rotina como ficou, para a tela confirmar o que entrou.
export async function salvarRotina(
  rotina: RotinaRota,
): Promise<{ lista: RotinaRota[]; rotina: RotinaRota; atualizada: boolean }> {
  const normalizada = normalizarRotina(rotina);
  if (!normalizada) throw new Error("Escolha origem e destino para a rotina.");
  const atuais = await carregarRotinas();
  const comId = normalizada.id
    ? normalizada
    : { ...normalizada, id: `rotina-${Date.now()}` };
  const lista = aplicarRotina(atuais, comId);
  const salva = lista.find(
    (item) => item.id === comId.id || mesmaRotina(item, comId),
  ) ?? comId;
  await persistir(lista);
  return { lista, rotina: salva, atualizada: lista.length === atuais.length };
}

export async function alternarRotina(id: string, ativa: boolean) {
  const atuais = await carregarRotinas();
  return persistir(
    atuais.map((rotina) => (rotina.id === id ? { ...rotina, ativa } : rotina)),
  );
}

export async function removerRotina(id: string) {
  const atuais = await carregarRotinas();
  return persistir(atuais.filter((rotina) => rotina.id !== id));
}

// A tela de Rotinas assina e recebe a lista nova quando o modo
// rotas salva uma rotina por cima do mapa.
export function assinarRotinas(
  ouvinte: (lista: RotinaRota[]) => void,
): () => void {
  ouvintes.add(ouvinte);
  if (cache) ouvinte(cache);
  return () => { ouvintes.delete(ouvinte); };
}

// Pedido para o mapa abrir em modo rotas: criar rotina entra com o
// painel limpo, startar entra com origem e destino preenchidos e a
// busca disparada ate os detalhes da primeira opcao.
export interface PedidoRotasMapa {
  id: number;
  origem?: RotinaRota["origem"] | null;
  destino?: RotinaRota["destino"] | null;
  navegar?: boolean;
  criarRotina?: boolean;
  rotinaId?: string | null;
}

let pedidoAtual: PedidoRotasMapa | null = null;
const ouvintesPedido = new Set<(pedido: PedidoRotasMapa | null) => void>();

export function solicitarAberturaRotas(
  pedido: Omit<PedidoRotasMapa, "id">,
): void {
  pedidoAtual = { ...pedido, id: Date.now() };
  ouvintesPedido.forEach((ouvinte) => ouvinte(pedidoAtual));
}

export function assinarAberturaRotas(
  ouvinte: (pedido: PedidoRotasMapa | null) => void,
): () => void {
  ouvintesPedido.add(ouvinte);
  ouvinte(pedidoAtual);
  return () => { ouvintesPedido.delete(ouvinte); };
}

// O mapa consome sem avisar de novo: remontar a aba nao reabre um
// pedido antigo por cima do que a pessoa ja esta fazendo.
export function consumirPedidoRotas(): void {
  pedidoAtual = null;
}
