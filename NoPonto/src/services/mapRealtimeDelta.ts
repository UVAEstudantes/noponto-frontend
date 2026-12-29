import type { LinhaParaMostrar } from "../components/mapOSM/types";
import type { RailVehicleForMap } from "./railRealtime";
import { rotuloConfianca } from "./confiancaApresentacao";

// Protocolo incremental host -> WebView. O snapshot estrutural continua
// sendo a fonte de geometria/paradas; no realtime so atravessam veiculos
// alterados, removidos e geometria ferroviaria ainda nao enviada.

type Posicao = NonNullable<LinhaParaMostrar["posicoes"]>[number];
type Registro = Record<string, unknown>;

const CAMPOS_POSICAO = [
  "id", "ordem", "codigo", "latitude", "longitude", "direcao",
  "velocidade", "velocidadeMedia", "sentidoNome", "timestamp",
  "proximaParadaNome", "distanciaProximaParadaMetros", "posicaoNaRota",
  "comprimentoRotaMetros", "linhaId", "sentidoId", "padraoOperacionalId",
  "padraoVersaoId", "atualizadoEm", "presencaEstado", "presencaRotulo",
  "gpsAtrasado", "backendUnified", "lastObservedSpeedKmh", "speedObservedAt",
  "gpsWarning", "projectionUntil", "projectionSpeedKmh",
  "projectionMaxMetres", "locationUncertain", "contextConfidence",
  "directionConfidence", "routeConfidence", "physicalRoutePattern",
  "projectionSpeedKind", "motionReason", "motionRemainingMetres",
  "estimatedSpeedKmh", "unifiedSource", "backendRevision",
  "backendMotionEligible", "backendValidUntil", "physicalOnly",
] as const;

const CAMPOS_TREM = [
  "railRunId", "railVehicleId", "trainCode", "linhaId", "sentidoId",
  "padraoVersaoId", "state", "distanceAtReferenceMetres", "referenceTimeUtc",
  "targetDistanceMetres", "targetTimeUtc", "destination", "trainType",
  "platform", "positionSource", "positionQuality", "freshUntilUtc",
  "lastRealtimeEvidenceUtc", "isEstimated", "isClamped",
  "isAtOriginTerminal", "secondsToDeparture", "lineName", "destinationName",
  "platformLabel", "nextStationName", "secondsToNextStation",
  "operationalStatus",
] as const;

function numero(valor: unknown): number | null {
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

function arredondar(valor: unknown, casas: number): number | null {
  const n = numero(valor);
  if (n === null) return null;
  const fator = 10 ** casas;
  return Math.round(n * fator) / fator;
}

function copiarCampos(origem: Registro, campos: readonly string[]): Registro {
  const destino: Registro = {};
  for (const campo of campos) {
    const valor = origem[campo];
    if (valor === undefined || valor === null || valor === false) continue;
    destino[campo] = valor;
  }
  return destino;
}

/** Posicao compacta: somente campos lidos pela WebView, sem aliases mortos. */
export function compactarPosicaoMapa(posicao: Posicao): Registro {
  const compacta = copiarCampos(posicao as Registro, CAMPOS_POSICAO);
  // Precisao visual suficiente e estavel entre ticks: ~0,1 m em lat/lng.
  compacta.latitude = arredondar(posicao.latitude, 6);
  compacta.longitude = arredondar(posicao.longitude, 6);
  if (compacta.direcao !== undefined) compacta.direcao = arredondar(posicao.direcao, 1);
  if (compacta.velocidade !== undefined) compacta.velocidade = arredondar(posicao.velocidade, 1);
  if (compacta.velocidadeMedia !== undefined) compacta.velocidadeMedia = arredondar(posicao.velocidadeMedia, 1);
  if (compacta.distanciaProximaParadaMetros !== undefined) {
    compacta.distanciaProximaParadaMetros = arredondar(posicao.distanciaProximaParadaMetros, 0);
  }
  if (compacta.posicaoNaRota !== undefined) compacta.posicaoNaRota = arredondar(posicao.posicaoNaRota, 6);
  if (compacta.comprimentoRotaMetros !== undefined) {
    compacta.comprimentoRotaMetros = arredondar(posicao.comprimentoRotaMetros, 0);
  }
  if (compacta.motionRemainingMetres !== undefined) {
    compacta.motionRemainingMetres = arredondar(posicao.motionRemainingMetres, 0);
  }
  return compacta;
}

function chaveLinha(linha: Pick<LinhaParaMostrar, "structureKey" | "modal" | "nome">) {
  return linha.structureKey || `${linha.modal || ""}:${linha.nome}`;
}

function chaveVeiculo(linha: LinhaParaMostrar, posicao: Posicao, indice: number) {
  const id = posicao.id || posicao.codigo || posicao.ordem || `${linha.nome}-${indice}`;
  return `${linha.modal || "m"}:${linha.nome}:${String(id).trim()}`;
}

function chaveTrem(trem: RailVehicleForMap) {
  return trem.railVehicleId || trem.railRunId;
}

export interface LinhaRealtimeDelta {
  structureKey?: string;
  nome: string;
  modal?: string;
  posicoes: Registro[];
  removidos: string[];
}

export interface MapaRealtimeDelta {
  delta: true;
  linhas: LinhaRealtimeDelta[];
  railVehicles: Registro[];
  railRemovidos: string[];
  railGeometrias: Record<string, [number, number][]>;
  unifiedCodes?: string[];
}

export class MapRealtimeDeltaBuilder {
  private geracao = -1;
  private estrutura = "";
  private veiculos = new Map<string, { serializada: string; nome: string; modal?: string; structureKey?: string }>();
  private trens = new Map<string, string>();
  private geometrias = new Map<string, string>();
  private unifiedCodes = "";

  reset() {
    this.geracao = -1;
    this.estrutura = "";
    this.veiculos.clear();
    this.trens.clear();
    this.geometrias.clear();
    this.unifiedCodes = "";
  }

  build(params: {
    geracao: number;
    estrutura: string;
    linhas: LinhaParaMostrar[];
    railVehicles: RailVehicleForMap[];
    unifiedCodes: string[];
  }): MapaRealtimeDelta | null {
    // Nova WebView ou nova estrutura: a WebView nao tem o cache anterior,
    // entao o primeiro delta de cada geracao/estrutura e completo.
    if (params.geracao !== this.geracao || params.estrutura !== this.estrutura) {
      this.geracao = params.geracao;
      this.estrutura = params.estrutura;
      this.veiculos.clear();
      this.trens.clear();
      this.geometrias.clear();
      this.unifiedCodes = "";
    }

    const linhas: LinhaRealtimeDelta[] = [];
    const veiculosAtuais = new Set<string>();
    const removidosPorLinha = new Map<string, string[]>();

    for (const linha of params.linhas) {
      const alteradas: Registro[] = [];
      (linha.posicoes ?? []).forEach((posicao, indice) => {
        const chave = chaveVeiculo(linha, posicao, indice);
        veiculosAtuais.add(chave);
        const compacta = compactarPosicaoMapa(posicao);
        const serializada = JSON.stringify(compacta);
        if (this.veiculos.get(chave)?.serializada !== serializada) {
          this.veiculos.set(chave, {
            serializada, nome: linha.nome, modal: linha.modal,
            structureKey: linha.structureKey,
          });
          alteradas.push(compacta);
        }
      });
      if (alteradas.length) {
        linhas.push({
          structureKey: linha.structureKey,
          nome: linha.nome,
          modal: linha.modal,
          posicoes: alteradas,
          removidos: [],
        });
      }
    }

    for (const [chave, anterior] of Array.from(this.veiculos.entries())) {
      if (veiculosAtuais.has(chave)) continue;
      this.veiculos.delete(chave);
      const chaveDaLinha = `${anterior.modal || "m"}:${anterior.nome}`;
      const lista = removidosPorLinha.get(chaveDaLinha) ?? [];
      lista.push(chave);
      removidosPorLinha.set(chaveDaLinha, lista);
      if (!linhas.some((linha) => linha.nome === anterior.nome
        && (linha.modal || "m") === (anterior.modal || "m"))) {
        linhas.push({
          structureKey: anterior.structureKey,
          nome: anterior.nome,
          modal: anterior.modal,
          posicoes: [],
          removidos: [],
        });
      }
    }
    for (const linha of linhas) {
      linha.removidos.push(...(removidosPorLinha.get(`${linha.modal || "m"}:${linha.nome}`) ?? []));
    }

    const railVehicles: Registro[] = [];
    const railGeometrias: Record<string, [number, number][]> = {};
    const trensAtuais = new Set<string>();
    for (const trem of params.railVehicles) {
      const chave = chaveTrem(trem);
      if (!chave) continue;
      trensAtuais.add(chave);
      const compacto = copiarCampos(trem as unknown as Registro, CAMPOS_TREM);
      compacto.idVisual = `rail:${chave}`;
      compacto.statusFonte = trem.operationalStatus === "Live" ? "Ao vivo"
        : trem.operationalStatus === "Estimated" ? "Estimado"
        : trem.operationalStatus === "Scheduled" ? "Programado"
        : rotuloConfianca(trem.positionSource, trem.positionQuality);
      const serializado = JSON.stringify(compacto);
      const coords = trem.geometry.coordinates;
      const meio = coords[Math.floor(coords.length / 2)] ?? [];
      const impressao = [coords.length, coords[0]?.join(","), meio.join(","),
        coords[coords.length - 1]?.join(",")].join("|");
      const geometriaNova = this.geometrias.get(trem.padraoVersaoId) !== impressao;
      if (geometriaNova) {
        this.geometrias.set(trem.padraoVersaoId, impressao);
        railGeometrias[trem.padraoVersaoId] = coords;
      }
      if (this.trens.get(chave) !== serializado || geometriaNova) {
        this.trens.set(chave, serializado);
        railVehicles.push(compacto);
      }
    }
    const railRemovidos: string[] = [];
    for (const chave of Array.from(this.trens.keys())) {
      if (!trensAtuais.has(chave)) {
        this.trens.delete(chave);
        railRemovidos.push(chave);
      }
    }
    // Geometria de padrao que saiu de cena nao fica retida no host.
    const padroesAtuais = new Set(params.railVehicles.map((trem) => trem.padraoVersaoId));
    for (const padrao of Array.from(this.geometrias.keys())) {
      if (!padroesAtuais.has(padrao)) this.geometrias.delete(padrao);
    }

    const unified = params.unifiedCodes.join("|");
    const unifiedMudou = unified !== this.unifiedCodes;
    if (unifiedMudou) this.unifiedCodes = unified;

    if (!linhas.length && !railVehicles.length && !railRemovidos.length && !unifiedMudou) {
      return null;
    }
    return {
      delta: true,
      linhas,
      railVehicles,
      railRemovidos,
      railGeometrias,
      ...(unifiedMudou ? { unifiedCodes: params.unifiedCodes } : {}),
    };
  }
}

/** Linha estrutural sem duplicar paradas por padrao nem aliases de geometria. */
export function compactarLinhaEstrutural(linha: LinhaParaMostrar): LinhaParaMostrar {
  const segmentos = linha.segmentos?.filter((segmento) => segmento.length >= 2);
  // Trecho antes do embarque (cinza tracejado da rota) tambem e
  // estrutural: sem ele aqui, o desenho nunca chegava a WebView e
  // so os veiculos apareciam, sem o tracado de onde vem.
  const segmentosSuaves = linha.segmentosSuaves
    ?.filter((segmento) => segmento.length >= 2);
  return {
    structureKey: linha.structureKey,
    nome: linha.nome,
    linhaId: linha.linhaId,
    cor: linha.cor,
    modal: linha.modal,
    segmentos,
    segmentosSuaves: segmentosSuaves?.length ? segmentosSuaves : undefined,
    coordenadas: segmentos?.length ? undefined : linha.coordenadas,
    paradas: linha.paradas,
    mostrarParadas: linha.mostrarParadas,
    modoSentido: linha.modoSentido,
    itinerarioSegmentoMap: linha.itinerarioSegmentoMap,
    itinerarioSentidoMap: linha.itinerarioSentidoMap,
    posicoes: [],
  };
}

export { chaveLinha as chaveLinhaMapa };
