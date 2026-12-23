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
  // Linha de barca da Costa Verde: o selo "Turistica" acompanha o nome
  // limpo (sem o sufixo "(Turistica)") onde a linha aparece.
  turistica: boolean;
}

// Costa Verde entra no mesmo modal Barcas, diferenciada pelo selo.
const CODIGOS_BARCA_TURISTICA = new Set([
  "BARCA-MANGARATIBA-ILHA-GRANDE",
  "BARCA-ANGRA-ILHA-GRANDE",
]);

export function ehLinhaBarcaTuristica(
  codigo?: string | null,
  nome?: string | null,
): boolean {
  if (CODIGOS_BARCA_TURISTICA.has(`${codigo ?? ""}`.trim().toUpperCase())) return true;
  return /\(tur[ií]stica\)|·\s*tur[ií]stica/i.test(`${nome ?? ""}`);
}

// Nome de barca para a tela: sem prefixo tecnico e sem o sufixo
// "(Turistica)", que vira selo. Quando o nome nao serve (vazio, so o
// rotulo do modal vindo do subtitulo salvo, ou o proprio id tecnico),
// o nome sai do codigo, com a grafia conhecida das linhas atuais.
const NOMES_BARCA_POR_CODIGO: Record<string, string> = {
  "BARCA-ARARIBOIA": "Arariboia",
  "BARCA-CHARITAS": "Charitas",
  "BARCA-PAQUETA": "Paquetá",
  "BARCA-COCOTA": "Cocotá",
  "BARCA-MANGARATIBA-ILHA-GRANDE": "Mangaratiba – Ilha Grande",
  "BARCA-ANGRA-ILHA-GRANDE": "Angra dos Reis – Ilha Grande",
};

export function nomeFinalBarca(codigo: string, nome: string): string {
  const limpo = nome.trim()
    .replace(/\s*\(tur[ií]stica\)\s*/gi, " ")
    .replace(/^barcas?[-_\s]+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (limpo && !/^barcas?( · tur[ií]stica)?$/i.test(nome.trim())
    && !/^barcas?$/i.test(limpo)
    && !/^[A-Za-zÀ-Ú]{2,}[-_][A-Za-z0-9À-Ú]+(?:[-_][A-Za-z0-9À-Ú]+)*$/.test(limpo)) {
    // Grafia do cadastro preservada ("Angra dos Reis"); so normaliza
    // quando veio tudo em caixa alta ou tudo minusculo.
    return limpo === limpo.toLocaleUpperCase("pt-BR")
      || limpo === limpo.toLocaleLowerCase("pt-BR")
      ? titleCase(limpo).replace(/\b(Dos|Das|Do|Da|De)\b/g,
        (palavra) => palavra.toLocaleLowerCase("pt-BR"))
      : limpo;
  }
  return NOMES_BARCA_POR_CODIGO[codigo.trim().toUpperCase()]
    ?? titleCase(codigo.trim().replace(/^barcas?[-_\s]+/i, "")
      .replace(/[-_]+/g, " ").trim() || codigo.trim());
}
export interface LinhaBuscaFonte { codigo: string; nome: string; tipoRota?: string | null;
  modal?: string | null; terminalA?: string | null; terminalB?: string | null }

const CORES_LINHAS: Record<string, Record<string, string>> = {
  metro: { "1": "Azul", "2": "Verde", "4": "Amarela" },
  vlt: { "1": "Azul", "2": "Verde", "3": "Amarela", "4": "Laranja" },
};

// Nome final de Metrô e VLT: o código interno (METRO-2, VLT-1) nunca vai
// para a tela; a linha se chama pelo número e pela cor.
export function nomeFinalMetroVlt(codigo: string, nome: string, categoria: string): string {
  const numero = `${codigo} ${nome}`.match(/\b([1-4])\b/)?.[1];
  if (!numero) return nome && !/^[A-Z]+-\d+$/i.test(nome.trim()) ? nome.trim() : "";
  const cor = CORES_LINHAS[categoria]?.[numero];
  return cor ? `Linha ${numero} ${cor}` : `Linha ${numero}`;
}

export function apresentarLinhaBusca(
  linha: LinhaBuscaFonte,
  categoria: CategoriaTransporteV2,
): LinhaBuscaApresentacao {
  const raw = `${linha.nome || ""}`.trim();
  const semPrefixo = raw.replace(/^(TREM|RAMAL|LINHA|BRT)[-_\s]+/i, "")
    .replace(/^EXTENS[AÃ]O[-_\s]+/i, "").replace(/[-_]+/g, " ").trim();
  const turistica = categoria === "barca"
    && ehLinhaBarcaTuristica(linha.codigo, raw);
  const displayName = categoria === "trem"
    ? titleCase(semPrefixo || linha.codigo)
    : categoria === "metro" || categoria === "vlt"
      ? nomeFinalMetroVlt(linha.codigo, raw, categoria) || raw
      : categoria === "barca"
        ? nomeFinalBarca(linha.codigo, raw)
        : linha.codigo;
  const extensao = /extens/i.test(`${raw} ${linha.tipoRota}`);
  const displaySubtitle = categoria === "trem"
    ? `${extensao ? "Extensão" : "Ramal"} ${displayName}`
    : categoria === "metro" ? "Metrô"
    : categoria === "vlt" ? "VLT"
    : categoria === "barca" ? (turistica ? "Barcas · Turística" : "Barcas")
    : raw;
  return {
    displayName,
    displaySubtitle,
    turistica,
    // "turistica" e "costa verde" tambem acham a linha na busca.
    searchTokens: [...new Set([displayName, displaySubtitle, raw, linha.codigo,
      ...(turistica ? ["Turística", "Costa Verde"] : [])]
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
  valor.trim().replace(/^(TREM|RAMAL|METRO|METRÔ|BRT|VLT|BARCA|BARCAS|ONIBUS|ÔNIBUS)[-_\s]+/i, "")
    .replace(/[-_]+/g, " ").trim() || valor.trim());

const categoriaDoModal = (modal: string | null | undefined, codigo: string, nome: string):
  CategoriaTransporteV2 => {
  const texto = normalizarBusca(`${modal ?? ""} ${codigo} ${nome}`);
  if (/\btrem\b|\bramal\b/.test(texto)) return "trem";
  if (/\bmetro\b/.test(texto)) return "metro";
  if (/\bvlt\b/.test(texto)) return "vlt";
  if (/\bbarcas?\b|\bferry\b/.test(texto)) return "barca";
  if (/\bbrt\b/.test(texto)) return "brt";
  return "onibus";
};

export function apresentarIdentidadeLinha(linha: {
  codigo?: string | null; nome?: string | null; modal?: string | null;
}): { titulo: string; subtitulo: string; turistica: boolean } {
  const codigo = `${linha.codigo ?? ""}`.trim();
  const nome = `${linha.nome ?? ""}`.trim();
  const categoria = categoriaDoModal(linha.modal, codigo, nome);
  if (categoria === "trem") {
    const apresentacao = apresentarLinhaBusca({ codigo, nome: nome || codigo }, "trem");
    return { titulo: apresentacao.displayName, subtitulo: apresentacao.displaySubtitle, turistica: false };
  }
  if (categoria === "metro" || categoria === "vlt") {
    return {
      titulo: nomeFinalMetroVlt(codigo, nome, categoria) || formatarIdTecnico(codigo || nome),
      subtitulo: categoria === "metro" ? "Metrô" : "VLT",
      turistica: false,
    };
  }
  if (categoria === "barca") {
    const apresentacao = apresentarLinhaBusca({ codigo, nome: nome || codigo }, "barca");
    return {
      titulo: apresentacao.displayName,
      subtitulo: apresentacao.displaySubtitle,
      turistica: apresentacao.turistica,
    };
  }
  const titulo = codigo && !idTecnico(codigo) ? codigo
    : nome && !idTecnico(nome) ? nome
    : formatarIdTecnico(codigo || nome);
  const subtituloBruto = nome && nome !== titulo ? nome : "";
  const subtitulo = !subtituloBruto ? ""
    : idTecnico(subtituloBruto) ? formatarIdTecnico(subtituloBruto)
    : subtituloBruto;
  return { titulo, subtitulo: subtitulo === titulo ? "" : subtitulo, turistica: false };
}
