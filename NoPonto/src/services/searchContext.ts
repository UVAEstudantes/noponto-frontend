import type { LinhaFavorita } from "./favoritos";
import { apresentarLinhaBusca, normalizarBusca, textoCorrespondeBusca } from "./searchPresentation";
import {
  filtrarHistoricoBusca,
  historicoParaOpcao,
  type SearchHistoryItem,
} from "./searchHistory";
import type { CategoriaTransporteV2 } from "@/src/types/estruturaV2";
import type { LinhaSimplesDto, OpcaoBusca } from "@/src/types/transporte";

// Contexto local da busca: o que ja esta no aparelho (recentes e favoritos)
// aparece na hora ao focar/digitar, e a rede complementa sem limpar a lista.

export interface ParadaProxima {
  paradaId: string;
  nome: string;
  latitude: number;
  longitude: number;
  distanciaMetros?: number;
  // Classificacao da escolha de parada: modais que atendem o local,
  // linhas que passam nele e, dentre elas, as que o usuario observa.
  modais?: CategoriaTransporteV2[];
  linhas?: { linhaId: string; codigo: string }[];
  linhasObservadas?: string[];
}

const ROTULOS_TIPO: Record<CategoriaTransporteV2, string> = {
  onibus: "Ônibus",
  brt: "BRT",
  trem: "Trem",
  metro: "Metrô",
  vlt: "VLT",
  barca: "Barcas",
};

export function rotuloTipoBusca(categoria: CategoriaTransporteV2): string {
  return ROTULOS_TIPO[categoria] ?? "Ônibus";
}

export function formatarDistanciaParada(metros?: number): string {
  if (metros == null || !Number.isFinite(metros) || metros < 0) return "";
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toFixed(1).replace(".", ",")} km`;
}

export function favoritoParaOpcao(favorita: LinhaFavorita): OpcaoBusca {
  const categoria = favorita.modal as CategoriaTransporteV2;
  const linha: LinhaSimplesDto = {
    id: favorita.linhaId,
    codigo: favorita.codigo,
    nome: favorita.nome,
    modalId: favorita.modalId ?? "",
    modal: favorita.modal,
  };
  const apresentacao = apresentarLinhaBusca(linha, categoria);
  return { linha, nomeExibicao: apresentacao.displayName, ...apresentacao };
}

export interface ContextoBusca {
  recentes: OpcaoBusca[];
  favoritos: OpcaoBusca[];
  resultados: OpcaoBusca[];
}

// Recentes e favoritos filtrados localmente (sincrono) e resultados da rede
// sem repetir quem ja esta nas secoes locais.
export function montarContextoBusca(params: {
  historico: readonly SearchHistoryItem[];
  favoritos: readonly LinhaFavorita[];
  categoria: CategoriaTransporteV2 | "todos";
  query: string;
  resultados: readonly OpcaoBusca[];
  limiteRecentes?: number;
  limiteFavoritos?: number;
}): ContextoBusca {
  const recentes = filtrarHistoricoBusca(
    [...params.historico],
    params.categoria,
    params.query,
    params.limiteRecentes ?? 3,
  ).map(historicoParaOpcao);
  const idsRecentes = new Set(recentes.map((item) => item.linha.id));

  const favoritos = params.favoritos
    .filter(
      (favorita) =>
        (params.categoria === "todos" || favorita.modal === params.categoria) &&
        !idsRecentes.has(favorita.linhaId) &&
        textoCorrespondeBusca([favorita.codigo, favorita.nome], params.query),
    )
    .slice(0, params.limiteFavoritos ?? 4)
    .map(favoritoParaOpcao);
  const idsLocais = new Set([
    ...idsRecentes,
    ...favoritos.map((item) => item.linha.id),
  ]);

  // Resultado de rede de um termo anterior nao fica na tela fingindo ser
  // do termo atual: so permanece o que corresponde ao que esta digitado,
  // enquanto a rede do termo novo complementa sem limpar o que ja casa.
  const resultados = params.resultados.filter(
    (item) => !idsLocais.has(item.linha.id) &&
      textoCorrespondeBusca(
        [item.linha.codigo, item.linha.nome, item.displayName,
          item.displaySubtitle, ...(item.searchTokens ?? [])],
        params.query,
      ),
  );
  return { recentes, favoritos, resultados };
}

// Cache curto dos resultados de rede: repetir um termo mostra a lista na
// hora enquanto a rede confirma, em vez de piscar vazio.
export function chaveCacheBusca(categoria: string, query: string): string {
  return `${categoria}|${normalizarBusca(query)}`;
}

export function criarCacheBusca(limite = 20) {
  const entradas = new Map<string, OpcaoBusca[]>();
  return {
    get(chave: string): OpcaoBusca[] | undefined {
      const valor = entradas.get(chave);
      if (valor) {
        entradas.delete(chave);
        entradas.set(chave, valor);
      }
      return valor;
    },
    set(chave: string, opcoes: OpcaoBusca[]) {
      entradas.delete(chave);
      entradas.set(chave, opcoes);
      while (entradas.size > limite) {
        const maisAntiga = entradas.keys().next().value;
        if (maisAntiga === undefined) break;
        entradas.delete(maisAntiga);
      }
    },
  };
}

export const cacheBuscaCompartilhado = criarCacheBusca();
