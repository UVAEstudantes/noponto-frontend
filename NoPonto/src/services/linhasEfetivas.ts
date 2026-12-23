import type { LinhaSelecionadaInfo } from "../hooks/useMobilidadeRio";
import type { LinhaFavorita } from "./favoritos";
import type { CategoriaTransporteV2 } from "../types/estruturaV2";
import { CORES_RAMAIS_TREM } from "../constants/coresRamalTrem";
import { apresentarIdentidadeLinha } from "./searchPresentation";

export const LIMITE_FAVORITAS_VISIVEIS = 10;
export type ViewModeMapa = "normal" | "favoritos";
export type SearchCategoryMapa = CategoriaTransporteV2 | "todos";
const cores = { onibus: "#F59E0B", brt: "#0EA5E9", trem: "#A855F7", metro: "#14B8A6", vlt: "#EC4899", barca: "#0284C7" };

export function configuracaoFavorita(favorita: LinhaFavorita): LinhaSelecionadaInfo {
  const nome = `${favorita.codigo} ${favorita.nome}`.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_");
  const corRamal = favorita.modal === "trem"
    ? Object.entries(CORES_RAMAIS_TREM).find(([ramal]) => nome.includes(ramal))?.[1] : undefined;
  const identidade = apresentarIdentidadeLinha(favorita);
  return { linhaId: favorita.linhaId, linhaCodigo: favorita.codigo || favorita.nome,
    nomeExibicao: identidade.titulo, subtitulo: identidade.subtitulo, modal: favorita.modal,
    cor: corRamal ?? cores[favorita.modal], ativa: true, modoSentido: "ambos", mostrarParadas: true };
}

// A configuração persistida sempre prevalece; favoritas novas são apenas apresentação em memória.
export function configurarFavoritas(favoritas: readonly LinhaFavorita[], selecionadas: readonly LinhaSelecionadaInfo[],
  temporarias: Readonly<Record<string, LinhaSelecionadaInfo>>) {
  const salvas = new Map(selecionadas.map((linha) => [linha.linhaId, linha]));
  return favoritas.map((favorita) => salvas.get(favorita.linhaId)
    ?? temporarias[favorita.linhaId] ?? configuracaoFavorita(favorita));
}

// null = exibir todas se couberem. Acima do limite, aguardar escolha explícita, sem slice silencioso.
export function favoritasVisiveis(configuradas: readonly LinhaSelecionadaInfo[], escolha: readonly string[] | null) {
  const elegiveis = configuradas.filter((linha) => linha.ativa);
  const requerEscolha = elegiveis.length > LIMITE_FAVORITAS_VISIVEIS;
  if (escolha === null) return requerEscolha ? [] : elegiveis;
  const ids = new Set(escolha);
  const escolhidas = elegiveis.filter((linha) => ids.has(linha.linhaId));
  return escolhidas.length <= LIMITE_FAVORITAS_VISIVEIS ? escolhidas : [];
}

export function linhasEfetivas(viewMode: ViewModeMapa, normalModal: CategoriaTransporteV2,
  selecionadas: readonly LinhaSelecionadaInfo[], favoritas: readonly LinhaSelecionadaInfo[], escolha: readonly string[] | null) {
  return viewMode === "favoritos" ? favoritasVisiveis(favoritas, escolha)
    : selecionadas.filter((linha) => linha.modal === normalModal);
}

export function ehFerroviaria(linha: Pick<LinhaSelecionadaInfo, "modal">) {
  return linha.modal === "trem" || linha.modal === "metro";
}
