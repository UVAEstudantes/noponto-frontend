import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import * as FileSystem from "expo-file-system/legacy";
import {
  interpretarCatalogoPrateleira,
  nomeArquivoCache,
  planejarSincronizacao,
  svgSeguro,
  URL_CATALOGO_PRATELEIRA,
  type ArquivoCachePrateleira,
  type CatalogoPrateleira,
  type GeometriaPadraoPrateleira,
  type IndiceCachePrateleira,
  type ItemPrateleira,
} from "./catalogoPrateleira";
import { RESERVA_PRATELEIRA } from "./reservaPrateleira";

// Download e cache da prateleira neste aparelho.
//
// Ordem de preferência, sempre: catálogo novo do site -> cópia em
// cache da última sincronização -> reserva embutida no app. A tela
// nunca fica vazia por falta de rede.
//
// O índice (catálogo + arquivo de cada item) fica no AsyncStorage; as
// imagens ficam em arquivos na pasta interna do app, uma por
// código+versão. Versão nova baixa para arquivo temporário, confere e
// só então substitui: download quebrado não apaga a arte que já
// funcionava. Item que sai do catálogo tem o arquivo apagado.

const CHAVE_INDICE = "@noponto/prateleira-indice-v3";
const VERSAO_CATALOGO_MINIMA = 4;
const PASTA = "prateleira/";
const TAMANHO_MAXIMO = 2 * 1024 * 1024;
const TEMPO_LIMITE_MS = 60000;
const BAIXANDO_AO_MESMO_TEMPO = 4;

export type ItemPrateleiraResolvido = {
  item: ItemPrateleira;
  /** SVG já lido, para desenhar com SvgXml. */
  svg?: string;
  /** Arquivo local (png/webp) ou link remoto, para desenhar com Image. */
  uri?: string;
  origem: "baixado" | "cache" | "reserva";
};

export type ResultadoPrateleira = {
  itens: ItemPrateleiraResolvido[];
  origem: "rede" | "cache" | "reserva";
  atualizadoEm: number | null;
  falhas: number;
  erro?: string;
};

// Mapa codigo -> uri local/remota da ultima sincronizacao ou cache.
// As telas do app (avatar, banner, molduras e insignias) leem daqui;
// sem entrada, cada tela usa a arte local embutida.
let urisPrateleira: Record<string, string> = {};
// Geometria padrao do ultimo catalogo sincronizado (v6: canvas
// 768, centro 384, disco/abertura de 450). Sem sincronizar, quem
// desenha usa o padrao embutido de geometriaMoldura.
let geometriaPrateleira: GeometriaPadraoPrateleira | undefined;
const ouvintesPrateleira = new Set<() => void>();
let sincronizacaoEmAndamento: Promise<ResultadoPrateleira> | null = null;
let tentouSincronizar = false;

function publicarUris(
  itens: ItemPrateleiraResolvido[],
  geometria?: GeometriaPadraoPrateleira,
) {
  // So arte que veio do site (baixada agora ou do cache da ultima
  // sincronizacao) entra no mapa. Item de reserva e a arte local
  // embutida: publica-la aqui faria a tela tratar a reserva como
  // sincronizada (o canvas dela nao e o do site, ver
  // geometriaMoldura) e esconderia a troca quando o site chegar.
  // O mapa e substituido, nao somado: item que saiu do catalogo
  // nao fica valendo pela copia antiga.
  const proximas: Record<string, string> = {};
  for (const r of itens) {
    if (r.uri && r.origem !== "reserva") proximas[r.item.codigo] = r.uri;
  }
  urisPrateleira = proximas;
  if (geometria) geometriaPrateleira = geometria;
  ouvintesPrateleira.forEach((o) => o());
}

/** Geometria do ultimo catalogo sincronizado, se houver. */
export function geometriaPadraoPrateleira():
  | GeometriaPadraoPrateleira
  | undefined {
  return geometriaPrateleira;
}

/**
 * Geometria padrao do catalogo, re-renderizando quando a
 * prateleira sincroniza. Undefined ate sincronizar: quem desenha
 * cai no padrao v6 embutido (geometriaMoldura).
 */
export function useGeometriaPadraoPrateleira():
  | GeometriaPadraoPrateleira
  | undefined {
  useVersaoPrateleira();
  return geometriaPrateleira;
}

export function uriPrateleira(codigo: string): string | undefined {
  return urisPrateleira[codigo];
}

/** Arte da prateleira para o codigo, com reserva local imediata. */
/** Abertura do app: cache primeiro, sincroniza em fundo sem bloquear. */
export function iniciarPrateleiraAutomatica() {
  if (tentouSincronizar) return;
  tentouSincronizar = true;
  void lerPrateleiraGuardada().then((r) => publicarUris(r.itens)).catch(() => {});
  void sincronizarPrateleira().catch(() => {});
}

/**
 * Re-renderiza quando a prateleira sincroniza. Para telas que leem
 * varios codigos de uma vez com uriPrateleira (editar perfil, dados
 * do card de compartilhar), sem um hook por imagem.
 */
export function useVersaoPrateleira(): number {
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    const ouvir = () => setVersao((v) => v + 1);
    ouvintesPrateleira.add(ouvir);
    if (!tentouSincronizar) {
      tentouSincronizar = true;
      void lerPrateleiraGuardada().then((r) => publicarUris(r.itens));
      void sincronizarPrateleira().catch(() => {});
    }
    return () => { ouvintesPrateleira.delete(ouvir); };
  }, []);
  return versao;
}

export type ImagemPrateleira = {
  uri: string | undefined;
  /** true quando a arte veio do site (cache ou download), nao da reserva local. */
  sincronizada: boolean;
};

/**
 * Arte da prateleira com a origem: quem desenha avatar/insignia/
 * banner precisa saber se veio do site, porque so a arte do site
 * segue a geometria padrao de mesma caixa (geometriaMoldura); a
 * reserva local entra recortada no disco visivel.
 */
export function useImagemPrateleiraOrigem(
  codigo: string | undefined,
  reservaLocal: string | undefined,
): ImagemPrateleira {
  useVersaoPrateleira();
  const sincronizada = codigo ? urisPrateleira[codigo] : undefined;
  return sincronizada
    ? { uri: sincronizada, sincronizada: true }
    : { uri: reservaLocal, sincronizada: false };
}

export function useImagemPrateleira(
  codigo: string | undefined,
  reservaLocal: string | undefined,
): string | undefined {
  return useImagemPrateleiraOrigem(codigo, reservaLocal).uri;
}

function pastaCache(): string | null {
  const base = FileSystem.documentDirectory;
  return base ? `${base}${PASTA}` : null;
}

async function lerIndice(): Promise<IndiceCachePrateleira | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_INDICE);
    if (!bruto) return null;
    const valor = JSON.parse(bruto) as Partial<IndiceCachePrateleira>;
    // O catálogo guardado passa pela mesma interpretação do que vem
    // da rede: cache adulterado ou de formato antigo é descartado.
    const catalogo = interpretarCatalogoPrateleira(
      valor.catalogo
        ? {
            versaoCatalogo: valor.catalogo.versaoCatalogo,
            geometriaPadrao: (valor.catalogo as { geometriaPadrao?: unknown })
              .geometriaPadrao,
            itens: valor.catalogo.itens?.map((item) => ({
              ...item,
              // No índice o link já está absoluto; a interpretação
              // resolve de novo e confere o prefixo do site.
              link: item.link.replace(
                "https://uvaestudantes.github.io/noponto-website/app/",
                "",
              ),
            })),
          }
        : null,
    );
    if (!catalogo || catalogo.versaoCatalogo < VERSAO_CATALOGO_MINIMA || !valor.arquivos || typeof valor.arquivos !== "object") {
      return null;
    }
    const arquivos: Record<string, ArquivoCachePrateleira> = {};
    for (const [codigo, arquivo] of Object.entries(valor.arquivos)) {
      if (
        arquivo &&
        Number.isInteger(arquivo.versao) &&
        typeof arquivo.arquivo === "string" &&
        /^[a-z0-9-]+\.(svg|png|webp)$/.test(arquivo.arquivo) &&
        (arquivo.formato === "svg" ||
          arquivo.formato === "png" ||
          arquivo.formato === "webp")
      ) {
        arquivos[codigo] = arquivo;
      }
    }
    return {
      catalogo,
      arquivos,
      atualizadoEm:
        typeof valor.atualizadoEm === "number" ? valor.atualizadoEm : 0,
    };
  } catch {
    return null;
  }
}

async function buscarCatalogo(): Promise<{ catalogo: CatalogoPrateleira | null; erro?: string }> {
  let ultimoErro = "sem resposta do site";
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
    try {
      const resposta = await fetch(`${URL_CATALOGO_PRATELEIRA}?t=${Date.now()}`, {
        signal: controle.signal,
        headers: { "Cache-Control": "no-cache" },
      });
      if (!resposta.ok) { ultimoErro = `site respondeu ${resposta.status}`; continue; }
      const catalogo = interpretarCatalogoPrateleira(await resposta.json());
      if (catalogo) return { catalogo };
      ultimoErro = "catálogo do site veio inválido ou vazio";
    } catch (e) {
      ultimoErro = e instanceof Error && e.name === "AbortError"
        ? "tempo esgotado baixando o catálogo (arquivo grande, rede lenta)"
        : e instanceof Error ? e.message : "falha de rede";
    } finally { clearTimeout(relogio); }
  }
  return { catalogo: null, erro: ultimoErro };
}

async function baixarItem(
  item: ItemPrateleira,
  pasta: string,
): Promise<ArquivoCachePrateleira | null> {
  const nome = nomeArquivoCache(item);
  const temporario = `${pasta}${nome}.baixando`;
  try {
    if (item.link.startsWith("data:image/webp;base64,")) {
      await FileSystem.writeAsStringAsync(temporario, item.link.split(",", 2)[1], { encoding: FileSystem.EncodingType.Base64 });
    } else {
    const resultado = await FileSystem.downloadAsync(
      `${item.link}?v=${item.versao}`,
      temporario,
    );
    if (resultado.status !== 200) throw new Error(`HTTP ${resultado.status}`);
    }
    const info = await FileSystem.getInfoAsync(temporario);
    if (!info.exists || info.isDirectory || !info.size || info.size > TAMANHO_MAXIMO) {
      throw new Error("arquivo fora do tamanho esperado");
    }
    if (item.formato === "svg") {
      const texto = await FileSystem.readAsStringAsync(temporario);
      if (!svgSeguro(texto)) throw new Error("svg recusado na conferência");
    }
    await FileSystem.moveAsync({ from: temporario, to: `${pasta}${nome}` });
    return { versao: item.versao, arquivo: nome, formato: item.formato };
  } catch {
    await FileSystem.deleteAsync(temporario, { idempotent: true }).catch(
      () => {},
    );
    return null;
  }
}

async function resolverDoCache(
  item: ItemPrateleira,
  arquivo: ArquivoCachePrateleira,
  pasta: string,
  origem: "baixado" | "cache",
): Promise<ItemPrateleiraResolvido | null> {
  const uri = `${pasta}${arquivo.arquivo}`;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) return null;
    if (arquivo.formato === "svg") {
      const svg = await FileSystem.readAsStringAsync(uri);
      return svgSeguro(svg) ? { item, svg, origem } : null;
    }
    return { item, uri, origem };
  } catch {
    return null;
  }
}

function reserva(): ResultadoPrateleira {
  return {
    itens: RESERVA_PRATELEIRA.map(({ item, uri }) => ({
      item,
      uri,
      origem: "reserva" as const,
    })),
    origem: "reserva",
    atualizadoEm: null,
    falhas: 0,
  };
}

/** Só a cópia guardada (ou a reserva), sem tocar a rede. */
export async function lerPrateleiraGuardada(): Promise<ResultadoPrateleira> {
  const pasta = pastaCache();
  const indice = await lerIndice();
  if (!pasta || !indice) return reserva();
  const itens: ItemPrateleiraResolvido[] = [];
  for (const item of indice.catalogo.itens) {
    const arquivo = indice.arquivos[item.codigo];
    if (!arquivo) continue;
    const resolvido = await resolverDoCache(item, arquivo, pasta, "cache");
    if (resolvido) itens.push(resolvido);
  }
  if (!itens.length) return reserva();
  publicarUris(itens, indice.catalogo.geometriaPadrao);
  return { itens, origem: "cache", atualizadoEm: indice.atualizadoEm, falhas: 0 };
}

/**
 * Sincroniza com o site: baixa o catálogo e só as imagens cuja versão
 * mudou. Falha de rede ou de item degrada para cache/reserva, nunca
 * para tela vazia.
 */
export function sincronizarPrateleira(): Promise<ResultadoPrateleira> {
  sincronizacaoEmAndamento ??= sincronizarPrateleiraInterno().finally(() => {
    sincronizacaoEmAndamento = null;
  });
  return sincronizacaoEmAndamento;
}

async function sincronizarPrateleiraInterno(): Promise<ResultadoPrateleira> {
  const pasta = pastaCache();
  const { catalogo, erro } = await buscarCatalogo();
  if (!catalogo) {
    const guardada = await lerPrateleiraGuardada();
    return { ...guardada, erro };
  }

  // Sem pasta interna (web), desenha direto do site sem guardar.
  if (!pasta) {
    const itens: ItemPrateleiraResolvido[] = [];
    let falhas = 0;
    for (const item of catalogo.itens) {
      if (item.formato !== "svg") {
        itens.push({ item, uri: item.link.startsWith("data:") ? item.link : `${item.link}?v=${item.versao}`, origem: "baixado" });
        continue;
      }
      try {
        const resposta = await fetch(`${item.link}?v=${item.versao}`);
        const svg = resposta.ok ? await resposta.text() : "";
        if (!svgSeguro(svg)) throw new Error("svg recusado");
        itens.push({ item, svg, origem: "baixado" });
      } catch {
        falhas += 1;
      }
    }
    if (!itens.length) return reserva();
    publicarUris(itens, catalogo.geometriaPadrao);
    return { itens, origem: "rede", atualizadoEm: Date.now(), falhas };
  }

  // Nome próprio para o estreitamento de tipo valer dentro dos
  // trabalhadores assíncronos abaixo.
  const pastaCacheDir: string = pasta;
  await FileSystem.makeDirectoryAsync(pastaCacheDir, {
    intermediates: true,
  }).catch(() => {});
  const indiceAnterior = await lerIndice();
  const arquivosAnteriores = indiceAnterior?.arquivos ?? {};
  const plano = planejarSincronizacao(catalogo, arquivosAnteriores);
  const arquivos: Record<string, ArquivoCachePrateleira> = {};
  const resolvidos = new Map<string, ItemPrateleiraResolvido>();
  let falhas = 0;

  for (const item of plano.manter) {
    const arquivo = arquivosAnteriores[item.codigo];
    const resolvido = await resolverDoCache(item, arquivo, pastaCacheDir, "cache");
    if (resolvido) {
      arquivos[item.codigo] = arquivo;
      resolvidos.set(item.codigo, resolvido);
    } else {
      plano.baixar.push(item); // cache sumiu/corrompeu: baixa de novo
    }
  }

  const fila = [...plano.baixar];
  async function trabalhador() {
    for (;;) {
      const item = fila.shift();
      if (!item) return;
      const baixado = await baixarItem(item, pastaCacheDir);
      if (baixado) {
        const resolvido = await resolverDoCache(item, baixado, pastaCacheDir, "baixado");
        if (resolvido) {
          arquivos[item.codigo] = baixado;
          resolvidos.set(item.codigo, resolvido);
          // Versão antiga do mesmo item não fica ocupando aparelho.
          const antigo = arquivosAnteriores[item.codigo];
          if (antigo && antigo.arquivo !== baixado.arquivo) {
            await FileSystem.deleteAsync(`${pastaCacheDir}${antigo.arquivo}`, {
              idempotent: true,
            }).catch(() => {});
          }
          continue;
        }
      }
      // Não baixou: a cópia antiga, se existir, continua valendo.
      const antigo = arquivosAnteriores[item.codigo];
      const resolvidoAntigo = antigo
        ? await resolverDoCache(item, antigo, pastaCacheDir, "cache")
        : null;
      if (resolvidoAntigo && antigo) {
        arquivos[item.codigo] = antigo;
        resolvidos.set(item.codigo, resolvidoAntigo);
      } else {
        const daReserva = RESERVA_PRATELEIRA.find(
          (entrada) => entrada.item.codigo === item.codigo,
        );
        if (daReserva) {
          resolvidos.set(item.codigo, {
            item,
            uri: daReserva.uri,
            origem: "reserva",
          });
        } else {
          falhas += 1;
        }
      }
    }
  }
  await Promise.all(
    Array.from({ length: BAIXANDO_AO_MESMO_TEMPO }, () => trabalhador()),
  );

  for (const codigo of plano.remover) {
    const arquivo = arquivosAnteriores[codigo];
    if (arquivo) {
      await FileSystem.deleteAsync(`${pastaCacheDir}${arquivo.arquivo}`, {
        idempotent: true,
      }).catch(() => {});
    }
  }

  const itens = catalogo.itens
    .map((item) => resolvidos.get(item.codigo))
    .filter((item): item is ItemPrateleiraResolvido => !!item);
  if (!itens.length) return lerPrateleiraGuardada();

  const atualizadoEm = Date.now();
  // Indice sem as imagens: o catalogo atual embute data URI e passa
  // de 3 MB; guardar isso no AsyncStorage falhava em silencio e a
  // copia nunca existia. No indice vai so o metadado, com link
  // relativo placeholder; a arte fica nos arquivos baixados.
  const catalogoIndice = {
    versaoCatalogo: catalogo.versaoCatalogo,
    // Geometria guardada no formato do site, para a leitura do
    // indice passar pela mesma interpretacao da rede.
    geometriaPadrao: catalogo.geometriaPadrao
      ? {
          canvasQuadrado: [
            catalogo.geometriaPadrao.canvasQuadrado,
            catalogo.geometriaPadrao.canvasQuadrado,
          ],
          centro: [
            catalogo.geometriaPadrao.centroX,
            catalogo.geometriaPadrao.centroY,
          ],
          molduraPerfil: {
            diametroAbertura: catalogo.geometriaPadrao.diametroAbertura,
          },
          avatar: { diametroDisco: catalogo.geometriaPadrao.diametroDisco },
          banner: {
            diametroDisco: catalogo.geometriaPadrao.diametroDiscoBanner,
          },
        }
      : undefined,
    itens: catalogo.itens.map((item) => ({
      ...item,
      link: `assets/${item.tipo}/${item.codigo}.${item.formato}`,
    })),
  } as unknown as CatalogoPrateleira;
  const indice: IndiceCachePrateleira = { catalogo: catalogoIndice, arquivos, atualizadoEm };
  await AsyncStorage.setItem(CHAVE_INDICE, JSON.stringify(indice)).catch(
    () => {},
  );
  publicarUris(itens, catalogo.geometriaPadrao);
  return { itens, origem: "rede", atualizadoEm, falhas };
}
