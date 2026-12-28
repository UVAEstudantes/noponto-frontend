import { rotuloSentidoPublico } from "../types/estruturaV2";
import type { ItinerarioPadraoVersaoV2 } from "../types/estruturaV2";
import type { ItinerarioLinha, ModalApiTransporte } from "../types/transporte";

type Storage = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void>; getAllKeys(): Promise<readonly string[]> };
const prefix = "@itinerario-versao:v1:";
// Até 24 versões de 200 mil caracteres cada (linhas salvas podem passar
// de 10 somando modais e favoritas, cada uma com 2+ padrões);
// metadados mutáveis ficam fora.
export async function itinerarioPersistido<T>(storage: Storage, versao: string, carregar: () => Promise<T | null>, valido: (v: unknown) => v is T): Promise<T | null> {
  const key = prefix + versao;
  try {
    const raw = await storage.getItem(key);
    if (raw) {
      try { const value: unknown = JSON.parse(raw); if (valido(value)) return value; } catch {}
      await storage.removeItem(key);
    }
  } catch { /* Falha local não impede carregar a rota. */ }
  const value = await carregar();
  if (value == null) return null;
  try {
    const raw = JSON.stringify(value);
    if (raw.length <= 200000) {
      await storage.setItem(key, raw);
      const keys = (await storage.getAllKeys()).filter(k => k.startsWith(prefix) && k !== key).sort();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - 23)).map(k => storage.removeItem(k)));
    }
  } catch { /* Cache é opcional, inclusive quando o armazenamento está cheio. */ }
  return value;
}

// Mapa da linha: o que o servidor responde na descoberta (sentidos,
// padrões, versão atual de cada um e terminais oficiais), guardado
// por linhaId. Com ele, a abertura monta o itinerário das linhas
// salvas só do aparelho — geometria e paradas vêm do cache por
// versão acima — e a descoberta no servidor vira atualização em
// segundo plano (stale-while-revalidate), não pré-requisito. Só
// estrutura pública da linha; nada do usuário entra aqui.
export interface EscolhaItinerarioLinha {
  sentidoId: string;
  padraoOperacionalId: string;
  padraoVersaoId: string;
  rotulo: string;
}

export interface MapaItinerarioLinha {
  linhaId: string;
  codigo: string;
  modal: ModalApiTransporte;
  terminaisOficiais: string[];
  escolhas: EscolhaItinerarioLinha[];
  salvoEm: number;
}

const prefixoMapa = "@itinerario-linha:v1:";
// Linhas salvas (10 por modal) + favoritas visíveis (10): 24 mapas
// cobrem o uso normal sem crescer sem limite no aparelho.
const MAX_MAPAS_LINHA = 24;
const MODAIS: readonly string[] = ["onibus", "brt", "trem", "metro", "vlt", "barca"];

function textoCurto(valor: unknown, maximo: number): valor is string {
  return typeof valor === "string" && valor.trim().length > 0 && valor.length <= maximo;
}

export function validarMapaItinerarioLinha(
  valor: unknown,
  linhaId: string,
  codigo: string,
  modal: ModalApiTransporte,
): MapaItinerarioLinha | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const mapa = valor as Partial<MapaItinerarioLinha>;
  if (mapa.linhaId !== linhaId || mapa.codigo !== codigo || mapa.modal !== modal
    || !MODAIS.includes(mapa.modal)
    || typeof mapa.salvoEm !== "number" || !Number.isFinite(mapa.salvoEm)
    || !Array.isArray(mapa.terminaisOficiais) || mapa.terminaisOficiais.length > 8
    || !mapa.terminaisOficiais.every((terminal) => textoCurto(terminal, 120))
    || !Array.isArray(mapa.escolhas) || mapa.escolhas.length === 0 || mapa.escolhas.length > 24) {
    return null;
  }
  const escolhas: EscolhaItinerarioLinha[] = [];
  for (const escolha of mapa.escolhas) {
    if (!escolha || typeof escolha !== "object"
      || !textoCurto(escolha.sentidoId, 200)
      || !textoCurto(escolha.padraoOperacionalId, 200)
      || !textoCurto(escolha.padraoVersaoId, 200)
      || !textoCurto(escolha.rotulo, 120)) {
      return null;
    }
    escolhas.push({
      sentidoId: escolha.sentidoId,
      padraoOperacionalId: escolha.padraoOperacionalId,
      padraoVersaoId: escolha.padraoVersaoId,
      rotulo: escolha.rotulo,
    });
  }
  return {
    linhaId,
    codigo,
    modal,
    terminaisOficiais: [...mapa.terminaisOficiais],
    escolhas,
    salvoEm: mapa.salvoEm,
  };
}

// Leitura tolerante: cache corrompido, de outra linha/modal ou
// ilegível é descartado e a descoberta no servidor assume, como
// antes deste cache existir.
export async function lerMapaItinerarioLinha(
  storage: Storage,
  linhaId: string,
  codigo: string,
  modal: ModalApiTransporte,
): Promise<MapaItinerarioLinha | null> {
  const chave = prefixoMapa + linhaId;
  try {
    const bruto = await storage.getItem(chave);
    if (!bruto) return null;
    let valor: unknown = null;
    try { valor = JSON.parse(bruto); } catch { /* descartado abaixo */ }
    const mapa = validarMapaItinerarioLinha(valor, linhaId, codigo, modal);
    if (!mapa) await storage.removeItem(chave).catch(() => {});
    return mapa;
  } catch {
    return null;
  }
}

export async function salvarMapaItinerarioLinha(
  storage: Storage,
  mapa: MapaItinerarioLinha,
): Promise<void> {
  const valido = validarMapaItinerarioLinha(mapa, mapa.linhaId, mapa.codigo, mapa.modal);
  if (!valido) return;
  try {
    const bruto = JSON.stringify(valido);
    if (bruto.length > 20000) return;
    const chave = prefixoMapa + valido.linhaId;
    await storage.setItem(chave, bruto);
    // Poda os mapas mais antigos além do limite; leitura pequena,
    // só quando passa do teto.
    const chaves = (await storage.getAllKeys()).filter((k) => k.startsWith(prefixoMapa));
    if (chaves.length > MAX_MAPAS_LINHA) {
      const idades = await Promise.all(chaves.map(async (k) => {
        if (k === chave) return { k, salvoEm: valido.salvoEm };
        try {
          const item: unknown = JSON.parse((await storage.getItem(k)) ?? "null");
          const salvoEm = item && typeof item === "object"
            ? (item as { salvoEm?: unknown }).salvoEm : null;
          return { k, salvoEm: typeof salvoEm === "number" && Number.isFinite(salvoEm) ? salvoEm : 0 };
        } catch {
          return { k, salvoEm: 0 };
        }
      }));
      idades.sort((a, b) => a.salvoEm - b.salvoEm);
      await Promise.all(
        idades.slice(0, idades.length - MAX_MAPAS_LINHA)
          .filter(({ k }) => k !== chave)
          .map(({ k }) => storage.removeItem(k).catch(() => {})),
      );
    }
  } catch { /* Cache é opcional, inclusive quando o armazenamento está cheio. */ }
}

// Monta o itinerário da tela a partir do mapa (cache ou descoberta
// fresca) e das estruturas por versão, na mesma ordem das escolhas.
// Estrutura ausente, de outra versão ou sem geometria invalida o
// conjunto inteiro: rota parcial não entra no mapa.
export function montarItinerarioLinha(
  mapa: MapaItinerarioLinha,
  estruturas: readonly (ItinerarioPadraoVersaoV2 | null)[],
): ItinerarioLinha | null {
  if (estruturas.length !== mapa.escolhas.length) return null;
  const segmentos: [number, number][][] = [];
  const paradasPorItinerario: NonNullable<ItinerarioLinha["paradasPorItinerario"]> = {};
  const itinerarioSentidoMap: Record<string, string> = {};
  const padroesV2: NonNullable<ItinerarioLinha["padroesV2"]> = [];
  for (let indice = 0; indice < mapa.escolhas.length; indice++) {
    const escolha = mapa.escolhas[indice];
    const estrutura = estruturas[indice];
    if (!estrutura || estrutura.padraoVersaoId !== escolha.padraoVersaoId
      || estrutura.geometria.tipo !== "LineString"
      || !estrutura.geometria.coordenadas.length) {
      return null;
    }
    const segmento = estrutura.geometria.coordenadas.map(
      ([longitude, latitude]) => [latitude, longitude] as [number, number],
    );
    const paradas = [...estrutura.ocorrencias]
      .sort((a, b) => a.ordem - b.ordem)
      .map((ocorrencia) => ({
        paradaId: ocorrencia.paradaId,
        codigo: ocorrencia.codigoParada,
        nome: ocorrencia.nome,
        ordem: ocorrencia.ordem,
        latitude: ocorrencia.latitude,
        longitude: ocorrencia.longitude,
        posicaoLinha: ocorrencia.posicaoLinha,
        distanciaMetros: ocorrencia.distanciaMetros,
      }));
    const segmentoIndice = segmentos.push(segmento) - 1;
    paradasPorItinerario[escolha.padraoVersaoId] = paradas;
    const sentidoPublico = rotuloSentidoPublico(estrutura, `Sentido ${indice + 1}`);
    itinerarioSentidoMap[escolha.padraoVersaoId] = sentidoPublico;
    padroesV2.push({
      sentidoId: escolha.sentidoId,
      sentidoNome: sentidoPublico,
      padraoOperacionalId: escolha.padraoOperacionalId,
      padraoVersaoId: escolha.padraoVersaoId,
      rotulo: escolha.rotulo,
      segmentoIndice,
      paradas,
    });
  }
  if (padroesV2.length === 0) return null;
  const todasParadas = padroesV2.flatMap((item) => item.paradas)
    .filter((parada, indice, todas) =>
      todas.findIndex((candidata) => candidata.paradaId === parada.paradaId) === indice,
    );
  return {
    terminaisOficiais: mapa.terminaisOficiais,
    linha: mapa.codigo,
    modal: mapa.modal,
    segmentos,
    paradas: todasParadas,
    paradasPorItinerario,
    itinerarioSentidoMap,
    incluiParadas: true,
    padroesV2,
  };
}
