// Prateleira de imagens externas do NoPonto.
//
// As artes (avatares, banners, molduras e insígnias) vivem no site
// (repo noponto-website, pasta public/app) e são servidas pelo GitHub
// Pages. O app baixa o catálogo, baixa cada imagem ativa e guarda em
// cache no aparelho (prateleiraAparelho). Trocar uma arte no site e
// subir a `versao` do item no catálogo troca a imagem no app sem APK
// novo. Sem rede e sem cache, vale a reserva embutida
// (reservaPrateleira).
//
// Este arquivo é a parte pura: interpretar e validar o catálogo e
// planejar o que baixar. Nada aqui toca rede ou disco, para dar para
// testar sem aparelho.

export const URL_CATALOGO_PRATELEIRA =
  "https://uvaestudantes.github.io/noponto-website/app/catalogo.json";

// Só aceita imagem do próprio site: catálogo adulterado ou com link
// para fora não faz o app baixar arquivo de terceiro.
const PREFIXO_ASSETS =
  "https://uvaestudantes.github.io/noponto-website/app/assets/";

export type TipoPrateleira =
  | "avatar"
  | "banner"
  | "moldura-perfil"
  | "moldura-conquista"
  | "insignia"
  // Fundo do card de compartilhar perfil, um por estilo, nos
  // codigos do catalogo v6 (ver CODIGOS_FUNDO_CARD abaixo). Sem
  // o fundo sincronizado, o card usa o cenario desenhado no app.
  | "fundo-card";

export const TIPOS_PRATELEIRA: TipoPrateleira[] = [
  "avatar",
  "banner",
  "moldura-perfil",
  "moldura-conquista",
  "insignia",
  "fundo-card",
];

export type FormatoPrateleira = "svg" | "png" | "webp";

export type ItemPrateleira = {
  codigo: string;
  nome: string;
  tipo: TipoPrateleira;
  nivel: number;
  colecao: string;
  versao: number;
  /** URL absoluta já resolvida a partir do link relativo do catálogo. */
  link: string;
  ativo: boolean;
  formato: FormatoPrateleira;
  largura: number;
  altura: number;
};

/**
 * Geometria padrao das artes, como o site publica em
 * `geometriaPadrao` (catalogo v6: canvas 768, centro 384,384,
 * disco do avatar/insignia e abertura das molduras com 450px,
 * disco do banner com 708px). As fracoes sao derivadas aqui para
 * quem desenha nao refazer a conta em cada tela.
 */
export type GeometriaPadraoPrateleira = {
  canvasQuadrado: number;
  centroX: number;
  centroY: number;
  diametroAbertura: number;
  diametroDisco: number;
  diametroDiscoBanner: number;
  fracaoAbertura: number;
  fracaoDisco: number;
  fracaoCentroX: number;
  fracaoCentroY: number;
  fracaoDiscoBanner: number;
};

export type CatalogoPrateleira = {
  versaoCatalogo: number;
  itens: ItemPrateleira[];
  /** Ausente em catalogo antigo: vale o padrao embutido no app. */
  geometriaPadrao?: GeometriaPadraoPrateleira;
};

/**
 * Codigo do fundo do card por estilo do card de compartilhar,
 * exatamente como publicado no catalogo v6. Os ids internos dos
 * estilos (mapa, rio, noite, rota) nao sao os sufixos do site.
 */
export const CODIGOS_FUNDO_CARD: Record<string, string> = {
  mapa: "fundo-card-mapa-escuro",
  rio: "fundo-card-rio-claro",
  classico: "fundo-card-classico",
  noite: "fundo-card-onibus-noite",
  medalha: "fundo-card-medalha",
  rota: "fundo-card-rota-rio",
};

export function codigoFundoCard(estilo: string): string {
  return CODIGOS_FUNDO_CARD[estilo] ?? `fundo-card-${estilo}`;
}

/** Arquivo já baixado neste aparelho, por código do item. */
export type ArquivoCachePrateleira = {
  versao: number;
  arquivo: string;
  formato: FormatoPrateleira;
};

export type IndiceCachePrateleira = {
  catalogo: CatalogoPrateleira;
  arquivos: Record<string, ArquivoCachePrateleira>;
  atualizadoEm: number;
};

const EXTENSAO: Record<FormatoPrateleira, string> = {
  svg: ".svg",
  png: ".png",
  webp: ".webp",
};

function texto(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return limpo && limpo.length <= maximo ? limpo : null;
}

function parNumerico(valor: unknown): [number, number] | null {
  if (!Array.isArray(valor) || valor.length !== 2) return null;
  const [a, b] = valor;
  return typeof a === "number" &&
    typeof b === "number" &&
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    a > 0 &&
    b > 0
    ? [a, b]
    : null;
}

function numeroPositivo(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0
    ? valor
    : null;
}

function campoObjeto(valor: unknown, campo: string): unknown {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)[campo]
    : undefined;
}

/**
 * Le a `geometriaPadrao` do catalogo por whitelist. Qualquer
 * campo fora do esperado descarta a geometria inteira (o app cai
 * no padrao v6 embutido), nunca derruba o catalogo: arte nova com
 * geometria estranha nao pode quebrar a prateleira.
 */
export function interpretarGeometriaPadrao(
  valor: unknown,
): GeometriaPadraoPrateleira | undefined {
  const canvas = parNumerico(campoObjeto(valor, "canvasQuadrado"));
  const centro = parNumerico(campoObjeto(valor, "centro"));
  if (!canvas || canvas[0] !== canvas[1] || !centro) return undefined;
  const lado = canvas[0];
  const abertura =
    numeroPositivo(
      campoObjeto(campoObjeto(valor, "molduraPerfil"), "diametroAbertura"),
    ) ??
    numeroPositivo(
      campoObjeto(campoObjeto(valor, "molduraConquista"), "diametroAbertura"),
    );
  const disco =
    numeroPositivo(campoObjeto(campoObjeto(valor, "avatar"), "diametroDisco")) ??
    numeroPositivo(
      campoObjeto(campoObjeto(valor, "insignia"), "diametroDisco"),
    );
  const discoBanner = numeroPositivo(
    campoObjeto(campoObjeto(valor, "banner"), "diametroDisco"),
  );
  if (!abertura || !disco || !discoBanner) return undefined;
  // Centro dentro do canvas e discos menores que o canvas: fora
  // disso a geometria nao descreve o encaixe de mesma caixa.
  if (
    centro[0] > lado ||
    centro[1] > lado ||
    abertura > lado ||
    disco > lado ||
    discoBanner > lado
  ) {
    return undefined;
  }
  return {
    canvasQuadrado: lado,
    centroX: centro[0],
    centroY: centro[1],
    diametroAbertura: abertura,
    diametroDisco: disco,
    diametroDiscoBanner: discoBanner,
    fracaoAbertura: abertura / lado,
    fracaoDisco: disco / lado,
    fracaoCentroX: centro[0] / lado,
    fracaoCentroY: centro[1] / lado,
    fracaoDiscoBanner: discoBanner / lado,
  };
}

function inteiro(valor: unknown, minimo: number, maximo: number): number | null {
  return typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= minimo &&
    valor <= maximo
    ? valor
    : null;
}

/**
 * Interpreta o JSON do site por whitelist, campo a campo. Item inválido
 * é descartado (não derruba a prateleira inteira); item inativo fica
 * fora da lista, que é o jeito de tirar uma arte de circulação sem
 * apagar o arquivo do site.
 */
export function interpretarCatalogoPrateleira(
  valor: unknown,
): CatalogoPrateleira | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const bruto = valor as {
    versaoCatalogo?: unknown;
    itens?: unknown;
    geometriaPadrao?: unknown;
  };
  const versaoCatalogo = inteiro(bruto.versaoCatalogo, 1, 100000);
  if (versaoCatalogo === null || !Array.isArray(bruto.itens)) return null;

  const itens: ItemPrateleira[] = [];
  const codigos = new Set<string>();
  for (const entrada of bruto.itens) {
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
      continue;
    }
    const item = entrada as Record<string, unknown>;
    const codigo = texto(item.codigo, 80);
    const nome = texto(item.nome, 120);
    const colecao = texto(item.colecao, 60);
    const tipo = TIPOS_PRATELEIRA.includes(item.tipo as TipoPrateleira)
      ? (item.tipo as TipoPrateleira)
      : null;
    const formato =
      item.formato === "svg" || item.formato === "png" || item.formato === "webp"
        ? item.formato
        : null;
    const nivel = inteiro(item.nivel, 0, 1000);
    const versao = inteiro(item.versao, 1, 100000);
    const largura = inteiro(item.largura, 1, 8000) ?? 512;
    const altura = inteiro(item.altura, 1, 8000) ?? 512;
    if (
      !codigo ||
      !/^[a-z][a-zA-Z0-9]*(-[a-zA-Z0-9]+)*$/.test(codigo) ||
      codigos.has(codigo) ||
      !nome ||
      !colecao ||
      !tipo ||
      !formato ||
      nivel === null ||
      versao === null ||
      typeof item.ativo !== "boolean"
    ) {
      continue;
    }
    codigos.add(codigo);
    if (!item.ativo) continue;

    // Link relativo ao catálogo, resolvido e conferido: precisa cair
    // dentro de assets/<tipo>/ do próprio site e bater com o formato.
    const linkBruto = texto(item.link, 3000000);
    if (!linkBruto) continue;
    if (linkBruto.startsWith("data:image/webp;base64,") && formato === "webp") {
      itens.push({ codigo, nome, tipo, nivel, colecao, versao, link: linkBruto, ativo: true, formato, largura, altura });
      continue;
    }
    let link: string;
    try {
      link = new URL(linkBruto, URL_CATALOGO_PRATELEIRA).toString();
    } catch {
      continue;
    }
    if (
      !link.startsWith(`${PREFIXO_ASSETS}${tipo}/`) ||
      !link.endsWith(EXTENSAO[formato])
    ) {
      continue;
    }
    itens.push({
      codigo,
      nome,
      tipo,
      nivel,
      colecao,
      versao,
      link,
      ativo: true,
      formato,
      largura,
      altura,
    });
  }
  if (!itens.length) return null;
  const geometriaPadrao = interpretarGeometriaPadrao(bruto.geometriaPadrao);
  return geometriaPadrao
    ? { versaoCatalogo, itens, geometriaPadrao }
    : { versaoCatalogo, itens };
}

/** Nome do arquivo em cache: código + versão, nunca o nome do site. */
export function nomeArquivoCache(item: ItemPrateleira): string {
  return `${item.codigo}-v${item.versao}${EXTENSAO[item.formato]}`;
}

export type PlanoSincronizacao = {
  /** Itens sem cópia atual no aparelho: baixar. */
  baixar: ItemPrateleira[];
  /** Itens cuja cópia em cache já é a versão do catálogo (ou maior). */
  manter: ItemPrateleira[];
  /** Códigos em cache que saíram do catálogo: apagar o arquivo. */
  remover: string[];
};

export function planejarSincronizacao(
  catalogo: CatalogoPrateleira,
  arquivos: Record<string, ArquivoCachePrateleira>,
): PlanoSincronizacao {
  const baixar: ItemPrateleira[] = [];
  const manter: ItemPrateleira[] = [];
  for (const item of catalogo.itens) {
    const cache = arquivos[item.codigo];
    if (cache && cache.versao >= item.versao && cache.formato === item.formato) {
      manter.push(item);
    } else {
      baixar.push(item);
    }
  }
  const vigentes = new Set(catalogo.itens.map((item) => item.codigo));
  const remover = Object.keys(arquivos).filter((codigo) => !vigentes.has(codigo));
  return { baixar, manter, remover };
}

/** SVG baixado só entra se for desenho: sem script e sem referência externa. */
export function svgSeguro(textoSvg: string): boolean {
  return (
    textoSvg.length > 0 &&
    textoSvg.length <= 2 * 1024 * 1024 &&
    textoSvg.includes("<svg") &&
    !/<script/i.test(textoSvg) &&
    !/(?:href|src)\s*=\s*["']https?:/i.test(textoSvg) &&
    !/data:image/i.test(textoSvg)
  );
}
