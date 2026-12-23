import type { Parada } from '../types/transporte';
import type { ParadaProxima } from './searchContext';
import type { CategoriaTransporteV2 } from '../types/estruturaV2';

// Escolha da parada observada no mapa, enquanto nao ha sistema de rotas.
// Quem esta no formulario pede a escolha e aguarda; a tela do mapa mostra
// o modo de escolha, a folha da parada confirma, e cancelar devolve null
// sem mudar nada. Um pedido por vez: pedir de novo cancela o anterior.
export interface PedidoEscolhaParada {
  rotaRetorno?: string;
}

// Paradas com o mesmo nome nos resultados da busca, sem repetir a
// mesma parada: e a lista que as setas da folha percorrem. Nome
// comparado sem caixa, acento nem espaco repetido.
export function paradasComMesmoNome<T extends { paradaId: string; nome: string }>(
  paradas: readonly T[],
  escolhida: T,
): { paradas: T[]; indice: number } | null {
  const normalizar = (valor: string) => valor.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const nome = normalizar(escolhida.nome);
  const grupo = [...new Map(
    paradas.filter(parada => normalizar(parada.nome) === nome)
      .map(parada => [parada.paradaId, parada]),
  ).values()];
  const indice = grupo.findIndex(parada => parada.paradaId === escolhida.paradaId);
  return grupo.length > 1 && indice >= 0 ? { paradas: grupo, indice } : null;
}

let resolver: ((parada: Parada | null) => void) | null = null;
let pedidoAtual: PedidoEscolhaParada | null = null;
const ouvintes = new Set<(pedido: PedidoEscolhaParada | null) => void>();

function avisar(): void {
  ouvintes.forEach(ouvinte => ouvinte(pedidoAtual));
}

export function solicitarEscolhaParadaProgramacao(
  pedido: PedidoEscolhaParada = {},
): Promise<Parada | null> {
  resolver?.(null);
  pedidoAtual = pedido;
  const promessa = new Promise<Parada | null>(resolve => { resolver = resolve; });
  avisar();
  return promessa;
}

export function assinarEscolhaParadaProgramacao(
  ouvinte: (pedido: PedidoEscolhaParada | null) => void,
): () => void {
  ouvintes.add(ouvinte);
  ouvinte(pedidoAtual);
  return () => { ouvintes.delete(ouvinte); };
}

export function confirmarEscolhaParadaProgramacao(parada: Parada): void {
  const resolve = resolver;
  resolver = null;
  pedidoAtual = null;
  avisar();
  resolve?.(parada);
}

export function cancelarEscolhaParadaProgramacao(): void {
  const resolve = resolver;
  resolver = null;
  pedidoAtual = null;
  avisar();
  resolve?.(null);
}

const ROTULOS_MODAL: Record<CategoriaTransporteV2, string> = {
  onibus: 'Ônibus',
  brt: 'BRT',
  trem: 'Trem',
  metro: 'Metrô',
  vlt: "VLT",
  barca: "Barcas",
};

// Marca as linhas observadas de cada parada e coloca quem tem linha
// observada na frente, sem esconder as demais: entre homonimas, a
// parada da linha do usuario e a que ele procura quase sempre.
export function classificarParadasEscolha<T extends ParadaProxima>(
  paradas: readonly T[],
  linhasObservadasIds: ReadonlySet<string>,
): T[] {
  return paradas
    .map((parada, ordem) => ({
      ordem,
      parada: {
        ...parada,
        linhasObservadas: (parada.linhas ?? [])
          .filter(linha => linhasObservadasIds.has(linha.linhaId))
          .map(linha => linha.codigo),
      },
    }))
    .sort((a, b) =>
      Number(Boolean(b.parada.linhasObservadas?.length))
        - Number(Boolean(a.parada.linhasObservadas?.length))
      || a.ordem - b.ordem)
    .map(item => item.parada);
}

// Descricao curta da parada na navegacao entre homonimas: modal e se
// alguma linha observada passa ali, ou quais linhas passam.
export function descricaoParadaEscolha(parada: ParadaProxima): string {
  const modais = (parada.modais ?? []).map(modal => ROTULOS_MODAL[modal]);
  const observadas = parada.linhasObservadas ?? [];
  const codigos = (parada.linhas ?? []).map(linha => linha.codigo);
  const linhas = observadas.length
    ? `sua linha ${observadas.slice(0, 3).join(', ')}`
    : codigos.length
      ? `linhas ${codigos.slice(0, 3).join(', ')}${codigos.length > 3 ? ` e mais ${codigos.length - 3}` : ''}`
      : '';
  return [...modais, linhas].filter(Boolean).join(' · ');
}
