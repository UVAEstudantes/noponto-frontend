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
  // Fundo do card de compartilhar perfil, um por estilo
  // (codigo fundo-card-<estilo>, ex.: fundo-card-classico).
  // Enquanto o site nao publicar, o card usa o cenario desenhado
  // no app; publicando em webp/png, entra sem APK novo.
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

export type CatalogoPrateleira = {
  versaoCatalogo: number;
  itens: ItemPrateleira[];
};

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
  const bruto = valor as { versaoCatalogo?: unknown; itens?: unknown };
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
  return itens.length ? { versaoCatalogo, itens } : null;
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
