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
  displayAlias: string;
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
  modal?: string | null; terminalA?: string | null; terminalB?: string | null;
  apelidos?: string[] }

const CORES_LINHAS: Record<string, Record<string, string>> = {
  metro: { "1": "Azul", "2": "Verde", "4": "Amarela" },
  vlt: { "1": "Azul", "2": "Verde", "3": "Amarela", "4": "Laranja" },
};

// Nome final de Metrô e VLT: o código interno (METRO-2, VLT-1) nunca vai
// para a tela; a linha se chama pelo número e pela cor.
export function nomeFinalMetroVlt(codigo: string, nome: string, categoria: string): string {
  // "VLT4" e "VLT-4" sao o mesmo codigo tecnico: o numero colado na
  // sigla tambem conta, senao a linha perde numero e cor na tela.
  const numero = `${codigo} ${nome}`.match(/(?:^|[^0-9])([1-4])(?![0-9])/)?.[1];
  if (!numero) return nome && !/^[A-Z]+-\d+$/i.test(nome.trim()) ? nome.trim() : "";
  const cor = CORES_LINHAS[categoria]?.[numero];
  return cor ? `Linha ${numero} ${cor}` : `Linha ${numero}`;
}

const idTecnicoBusca = (valor: string) =>
  /^[A-Za-zÀ-Ú]{2,}[-_][A-Za-z0-9À-Ú]+(?:[-_][A-Za-z0-9À-Ú]+)*$/.test(
    valor.trim(),
  );

export function apresentarLinhaBusca(
  linha: LinhaBuscaFonte,
  categoria: CategoriaTransporteV2,
): LinhaBuscaApresentacao {
  const raw = `${linha.nome || ""}`.trim();
  const semPrefixo = raw.replace(/^(TREM|RAMAL|LINHA|BRT)[-_\s]+/i, "")
    .replace(/^EXTENS[AÃ]O[-_\s]+/i, "").replace(/[-_]+/g, " ").trim();
  const turistica = categoria === "barca"
    && ehLinhaBarcaTuristica(linha.codigo, raw);
  const displayNameBase = categoria === "trem"
    ? titleCase(
        semPrefixo ||
          linha.codigo
            .replace(/^(TREM|RAMAL)[-_\s]+/i, "")
            .replace(/[-_]+/g, " ")
            .trim() ||
          linha.codigo,
      )
    : categoria === "metro" || categoria === "vlt"
      ? nomeFinalMetroVlt(linha.codigo, raw, categoria) || raw
      : categoria === "barca"
        ? nomeFinalBarca(linha.codigo, raw)
        : categoria === "brt" && idTecnicoBusca(linha.codigo)
          ? // BRT-TRANSCARIOCA e id interno: vale o nome amigavel do
            // dado, ou o codigo formatado quando o nome tambem e cru.
            raw && !idTecnicoBusca(raw)
            ? raw
            : titleCase(
                linha.codigo
                  .replace(/^BRT[-_\s]+/i, "")
                  .replace(/[-_]+/g, " ")
                  .trim() || linha.codigo,
              )
          : linha.codigo;
  const extensao = /extens/i.test(`${raw} ${linha.tipoRota}`);
  const apelidos = (linha.apelidos ?? []).filter(Boolean);
  const displayName = displayNameBase;
  const displayAlias = apelidos.length ? `(antes ${apelidos.join(" · ")})` : "";
  const displaySubtitle = categoria === "trem"
    ? `${extensao ? "Extensão" : "Ramal"} ${displayName}`
    : categoria === "metro" ? "Metrô"
    : categoria === "vlt" ? "VLT"
    : categoria === "barca" ? (turistica ? "Barcas · Turística" : "Barcas")
    : raw === displayNameBase || idTecnicoBusca(raw)
      ? categoria === "brt"
        ? "BRT"
        : ""
      : raw;
  return {
    displayName,
    displayAlias,
    displaySubtitle,
    turistica,
    // "turistica" e "costa verde" tambem acham a linha na busca.
    searchTokens: [...new Set([displayName, displaySubtitle, raw, linha.codigo, ...apelidos,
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

const categoriaDoModal = (modal: string | null | undefined, codigo: string):
  CategoriaTransporteV2 => {
  // Nome de linha de onibus pode citar outro modal no terminal
  // (ex.: 454 Metrô São Cristóvão); modal vem do campo modal/codigo.
  const texto = normalizarBusca(`${modal ?? ""} ${codigo}`);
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
  const categoria = categoriaDoModal(linha.modal, codigo);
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
  if (categoria === "brt") {
    const apresentacao = apresentarLinhaBusca(
      { codigo, nome: nome || codigo },
      "brt",
    );
    return {
      titulo: apresentacao.displayName,
      // "BRT" sozinho e o rotulo do modal, que a tela ja mostra ao
      // lado; subtitulo de verdade e o nome da linha (ex.: a 10).
      subtitulo:
        apresentacao.displaySubtitle === apresentacao.displayName ||
        apresentacao.displaySubtitle === "BRT"
          ? ""
          : apresentacao.displaySubtitle,
      turistica: false,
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


// Identidade da linha no Radar de Espera: uma fonte so para a escolha
// na tela, a notificacao e a voz dizerem a mesma coisa. VLT e metro se
// chamam pelo numero e pela cor ("Linha 4 Laranja", fala "linha 4
// Laranja"), nunca pela sigla colada no codigo ("VLT4"). Barca se chama
// pelo destino da saida: quem esta em B pega a barca para A, entao o
// nome da linha (que costuma ser B) nao pode ser o anuncio.
export interface IdentidadeRadarLinha {
  categoria: CategoriaTransporteV2;
  /** Texto curto do selo colorido; nao carrega o nome inteiro. */
  badge: string;
  titulo: string;
  detalhe: string;
  /** Como a voz chama a linha, sem prefixo de modal duplicado. */
  fala: string;
  /** Como a notificacao chama a linha. */
  notificacao: string;
  destino: string | null;
}

const limparDestinoRadar = (valor?: string | null): string => `${valor ?? ""}`
  .split("::")[0].trim().replace(/^para\s+/i, "").replace(/\s+/g, " ").trim();

const mesmoLugarRadar = (a: string, b: string): boolean => {
  const x = normalizarBusca(a);
  const y = normalizarBusca(b);
  return Boolean(x && y && (x === y || x.includes(y) || y.includes(x)));
};

// Terminais conhecidos das linhas de barca atuais, so como reserva
// quando o evento/vinculo nao traz o destino da saida. O destino vindo
// do dado sempre vence esta tabela.
const OUTRO_TERMINAL_BARCA: Record<string, string> = {
  "BARCA-ARARIBOIA": "Praça XV",
  "BARCA-CHARITAS": "Praça XV",
  "BARCA-PAQUETA": "Praça XV",
  "BARCA-COCOTA": "Praça XV",
  "BARCA-MANGARATIBA-ILHA-GRANDE": "Ilha Grande",
  "BARCA-ANGRA-ILHA-GRANDE": "Ilha Grande",
};

/**
 * Destino da saida de barca nesta estacao: entre os destinos dos
 * vinculos, o que nao e a propria estacao. Em Arariboia, os vinculos
 * trazem "Arariboia" (chegada) e "Praça XV" (saida); a saida e a
 * segunda. Sem vinculo util, cai no outro terminal conhecido da linha.
 */
export function destinoSaidaBarca(linha: {
  codigo?: string | null;
  nome?: string | null;
  destino?: string | null;
  destinos?: readonly (string | null | undefined)[] | string | null;
  paradaNome?: string | null;
}): string | null {
  const parada = limparDestinoRadar(linha.paradaNome);
  const candidatos = [
    ...(Array.isArray(linha.destinos) ? linha.destinos : [linha.destinos]),
    linha.destino,
  ].flatMap((valor) => `${valor ?? ""}`.split("·"))
    .map(limparDestinoRadar).filter(Boolean);
  const saida = candidatos.find((destino) => !parada || !mesmoLugarRadar(destino, parada));
  if (saida) return saida;
  const codigo = `${linha.codigo ?? ""}`.trim().toUpperCase();
  if (parada && /abraao|ilha grande/.test(normalizarBusca(parada))) {
    if (codigo.includes("MANGARATIBA")) return "Mangaratiba";
    if (codigo.includes("ANGRA")) return "Angra dos Reis";
  }
  const outro = OUTRO_TERMINAL_BARCA[codigo];
  if (outro && (!parada || !mesmoLugarRadar(outro, parada))) return outro;
  // Estacao e o terminal conhecido (ex.: Praça XV): a saida vai para o
  // terminal que da nome a linha.
  if (outro && parada && mesmoLugarRadar(outro, parada)) {
    // Costa Verde: o nome da linha junta os dois terminais; saindo da
    // Ilha Grande, o destino e a cidade de origem do codigo.
    if (codigo.includes("MANGARATIBA")) return "Mangaratiba";
    if (codigo.includes("ANGRA")) return "Angra dos Reis";
    return nomeFinalBarca(codigo, `${linha.nome ?? ""}`);
  }
  return null;
}

export function identidadeRadarLinha(linha: {
  codigo?: string | null;
  nome?: string | null;
  modal?: string | null;
  destino?: string | null;
  destinos?: readonly (string | null | undefined)[] | string | null;
  paradaNome?: string | null;
}): IdentidadeRadarLinha {
  const codigo = `${linha.codigo ?? ""}`.trim();
  const nome = `${linha.nome ?? ""}`.trim();
  const categoria = categoriaDoModal(linha.modal, codigo);
  const destinosTexto = (Array.isArray(linha.destinos) ? linha.destinos : [linha.destinos, linha.destino])
    .map(limparDestinoRadar).filter(Boolean).join(" · ");

  if (categoria === "vlt" || categoria === "metro") {
    const titulo = nomeFinalMetroVlt(codigo, nome, categoria)
      || (categoria === "vlt" ? "VLT" : "Metrô");
    const numero = titulo.match(/([1-4])/)?.[1];
    return {
      categoria,
      badge: numero ?? titulo,
      titulo,
      detalhe: destinosTexto || (categoria === "vlt" ? "VLT" : "Metrô"),
      // Numero e cor, sem repetir a sigla: "linha 4 Laranja".
      fala: titulo.toLocaleLowerCase("pt-BR"),
      notificacao: titulo,
      destino: destinosTexto || null,
    };
  }

  if (categoria === "barca") {
    const destino = destinoSaidaBarca(linha);
    const nomeLinha = nomeFinalBarca(codigo, nome);
    const titulo = destino ? `Barca para ${destino}` : `Barca ${nomeLinha}`;
    return {
      categoria,
      badge: destino && destino.length <= 12 ? destino : "Barca",
      titulo,
      detalhe: `Linha ${nomeLinha} · saída pela grade`,
      // XV e numeral romano: na voz vira Quinze, nunca "xis ve".
      fala: titulo.toLocaleLowerCase("pt-BR")
        .replace(/\bpraça xv\b/giu, "praça quinze"),
      notificacao: titulo,
      destino,
    };
  }

  const apresentacao = apresentarIdentidadeLinha({ codigo, nome, modal: linha.modal });
  const destino = limparDestinoRadar(linha.destino) || null;
  if (categoria === "trem") {
    return {
      categoria,
      badge: apresentacao.titulo,
      titulo: destino ? `Trem para ${destino}` : apresentacao.titulo,
      detalhe: apresentacao.subtitulo || destinosTexto,
      fala: destino ? `trem para ${destino}` : apresentacao.titulo.toLocaleLowerCase("pt-BR"),
      notificacao: destino ? `Trem para ${destino}` : apresentacao.titulo,
      destino,
    };
  }
  return {
    categoria,
    badge: apresentacao.titulo,
    titulo: apresentacao.titulo,
    detalhe: destinosTexto || apresentacao.subtitulo,
    fala: `linha ${apresentacao.titulo}`,
    notificacao: apresentacao.titulo,
    destino,
  };
}
