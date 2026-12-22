import type { CategoriaTransporteV2 } from "@/src/types/estruturaV2";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";

export const normalizarBusca = (value: string) => value.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim();

// Cada palavra do termo precisa aparecer em algum dos valores (codigo,
// nome, destino): "010" nao casa com 838/855/884 e "campo grande" casa
// mesmo fora de ordem. Termo vazio casa com tudo (contexto ao focar).
export function textoCorrespondeBusca(valores: readonly (string | null | undefined)[],
  query: string): boolean {
  const tokens = normalizarBusca(query).split(" ").filter(Boolean);
  if (!tokens.length) return true;
  const texto = valores.map((valor) => normalizarBusca(valor ?? "")).join(" ");
  return tokens.every((token) => texto.includes(token));
}

const titleCase = (value: string) => value.toLocaleLowerCase("pt-BR")
  .replace(/(^|\s)(\p{L})/gu, (_, space, letter) => `${space}${letter.toLocaleUpperCase("pt-BR")}`);

export interface LinhaBuscaApresentacao {
  displayName: string;
  displaySubtitle: string;
  searchTokens: string[];
}
export interface LinhaBuscaFonte { codigo: string; nome: string; tipoRota?: string | null;
  modal?: string | null; terminalA?: string | null; terminalB?: string | null }

export function apresentarLinhaBusca(
  linha: LinhaBuscaFonte,
  categoria: CategoriaTransporteV2,
): LinhaBuscaApresentacao {
  const raw = `${linha.nome || ""}`.trim();
  const semPrefixo = raw.replace(/^(TREM|RAMAL|LINHA|BRT)[-_\s]+/i, "")
    .replace(/^EXTENS[AÃ]O[-_\s]+/i, "").replace(/[-_]+/g, " ").trim();
  const displayName = categoria === "trem"
    ? titleCase(semPrefixo || linha.codigo)
    : linha.codigo;
  const extensao = /extens/i.test(`${raw} ${linha.tipoRota}`);
  const displaySubtitle = categoria === "trem"
    ? `${extensao ? "Extensão" : "Ramal"} ${displayName}`
    : raw;
  return {
    displayName,
    displaySubtitle,
    searchTokens: [...new Set([displayName, displaySubtitle, raw, linha.codigo]
      .map(normalizarBusca).filter(Boolean))],
  };
}

export function filtrarCatalogoBusca<T extends LinhaBuscaFonte>(
  linhas: T[], query: string, categoria: CategoriaTransporteV2,
) {
  const needle = normalizarBusca(query);
  if (!needle) return [];
  return linhas.filter((linha) => apresentarLinhaBusca(linha, categoria).searchTokens
    .some((token) => token.includes(needle)));
}
export function filtrarLinhasPorCategoria<T extends LinhaBuscaFonte>(linhas: T[], categoria: CategoriaTransporteV2) {
  return linhas.filter((linha) => categoriaLinhaV2({
    tipoRota: linha.tipoRota ?? "", modal: linha.modal ?? "",
  }) === categoria);
}

export function placeholderPodeAlternar(query: string) { return query.trim().length === 0; }
export function deveFecharBuscaAoOcultarTeclado(selecionandoResultado: boolean) {
  return !selecionandoResultado;
}
export function apresentarResultadosBackend<T extends LinhaBuscaFonte>(linhas: T[], categoria: CategoriaTransporteV2) {
  return linhas.map((linha) => ({ linha, ...apresentarLinhaBusca(linha, categoria) }));
}

// Nome final da linha para a interface: codigo tecnico com prefixo de
// modal (TREM-SANTA-CRUZ, BRT-TRANSCARIOCA) e identificador interno,
// nunca texto para o usuario. Codigo curto de verdade (838, SV866, 10)
// continua sendo o titulo, com o nome da linha no subtitulo.
const idTecnico = (valor: string) =>
  /^[A-Za-zÀ-Ú]{2,}[-_][A-Za-z0-9À-Ú]+(?:[-_][A-Za-z0-9À-Ú]+)*$/.test(valor.trim());

const formatarIdTecnico = (valor: string) => titleCase(
  valor.trim().replace(/^(TREM|RAMAL|METRO|METRÔ|BRT|VLT|ONIBUS|ÔNIBUS)[-_\s]+/i, "")
    .replace(/[-_]+/g, " ").trim() || valor.trim());

const categoriaDoModal = (modal: string | null | undefined, codigo: string, nome: string):
  CategoriaTransporteV2 => {
  const texto = normalizarBusca(`${modal ?? ""} ${codigo} ${nome}`);
  if (/\btrem\b|\bramal\b/.test(texto)) return "trem";
  if (/\bmetro\b/.test(texto)) return "metro";
  if (/\bvlt\b/.test(texto)) return "vlt";
  if (/\bbrt\b/.test(texto)) return "brt";
  return "onibus";
};

export function apresentarIdentidadeLinha(linha: {
  codigo?: string | null; nome?: string | null; modal?: string | null;
}): { titulo: string; subtitulo: string } {
  const codigo = `${linha.codigo ?? ""}`.trim();
  const nome = `${linha.nome ?? ""}`.trim();
  const categoria = categoriaDoModal(linha.modal, codigo, nome);
  if (categoria === "trem") {
    const apresentacao = apresentarLinhaBusca({ codigo, nome: nome || codigo }, "trem");
    return { titulo: apresentacao.displayName, subtitulo: apresentacao.displaySubtitle };
  }
  const titulo = codigo && !idTecnico(codigo) ? codigo
    : nome && !idTecnico(nome) ? nome
    : formatarIdTecnico(codigo || nome);
  const subtituloBruto = nome && nome !== titulo ? nome : "";
  const subtitulo = !subtituloBruto ? ""
    : idTecnico(subtituloBruto) ? formatarIdTecnico(subtituloBruto)
    : subtituloBruto;
  return { titulo, subtitulo: subtitulo === titulo ? "" : subtitulo };
}
