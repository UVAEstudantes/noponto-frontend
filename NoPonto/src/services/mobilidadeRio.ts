import {
  CoordenadaMapa,
  ItinerarioLinha,
  ItinerarioMapaDto,
  ItinerarioPorLinhaMapaDto,
  LinhaDetalhesDto,
  LinhaSimplesDto,
  LinhaTempoReal,
  ModalApiTransporte,
  ModalTransporteDto,
  OpcaoBusca,
  Parada,
  PoiDto,
  PoiParadaDto,
  ProximoVeiculoParadaDto,
  SentidoSimples,
  SentidosResponse,
  VeiculosLinhaDto,
  VeiculoTempoReal,
} from "@/src/types/transporte";
import { api } from "./api";
import { criarCatalogoCompartilhado } from "./catalogoCompartilhado";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";
import { listarLinhasV2, type FiltrosLinhasV2 } from "./estruturaV2";
import { adaptarPosicaoRodoviariaV2 } from "./veiculosMapa";
import { gpsSnapshotGuard, normalizarCodigoLinha } from "./gpsSnapshotGuard";
import { traceRoadBatch, traceRoadRequest, traceRoadRaw } from './roadPresenceDiagnostics';
import { apresentarLinhaBusca } from "./searchPresentation";
import { criarFiltroModalBusca } from "./searchModalFilter";
import type { CategoriaTransporteV2 } from "@/src/types/estruturaV2";

const TARIFA_PADRAO = 4.7;
const INTERVALO_PADRAO = "~20 min";

const FORMATADOR_NUMERICO = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});

// ─── /modais ───────────────────────────────────────────────────────────────

export const buscarModais = criarCatalogoCompartilhado(async (): Promise<ModalTransporteDto[]> => {
  const response = await api.get<ModalTransporteDto[]>("/modais");
  if (!response.ok || !response.data) return [];
  return response.data;
});

// ─── /linhas ───────────────────────────────────────────────────────────────

export async function buscarLinhasDto(
  nome?: string,
  page: number = 1,
  pageSize: number = 50,
  filtros: FiltrosLinhasV2 = {},
): Promise<LinhaSimplesDto[]> {
  const linhas = await listarLinhasV2(nome, page, pageSize, filtros);
  return linhas.map((linha) => ({
    id: linha.linhaId,
    nome: linha.nome,
    codigo: linha.codigo,
    modalId: linha.modalId,
    tipoRota: linha.tipoRota,
    modal: linha.modal,
    consorcio: linha.consorcio,
    terminalA: linha.terminalA,
    terminalB: linha.terminalB,
  }));
}

export async function buscarDetalhesLinha(
  linhaId: string,
): Promise<LinhaDetalhesDto | null> {
  const response = await api.get<LinhaDetalhesDto>(
    `/linhas/${linhaId}/detalhes`,
  );
  if (!response.ok || !response.data) return null;
  return response.data;
}

// ─── /sentidos ─────────────────────────────────────────────────────────────

export async function buscarSentidosPorLinha(
  linhaId: string,
): Promise<SentidoSimples[]> {
  const response = await api.get<SentidosResponse>("/sentidos", {
    params: { linhaId, page: 1, pageSize: 10 },
  });
  if (!response.ok || !response.data) return [];
  return response.data.itens;
}

// ─── /itinerarios ──────────────────────────────────────────────────────────

export async function buscarMapaPorLinha(
  linhaId: string,
  incluirParadas: boolean = false,
): Promise<ItinerarioPorLinhaMapaDto | null> {
  const response = await api.get<ItinerarioPorLinhaMapaDto>(
    `/itinerarios/por-linha/${linhaId}/mapa`,
    { params: { incluirParadas } },
  );
  if (!response.ok || !response.data) return null;
  return response.data;
}

export async function buscarMapaPorItinerario(
  itinerarioId: string,
  incluirParadas: boolean = false,
): Promise<ItinerarioMapaDto | null> {
  const response = await api.get<ItinerarioMapaDto>(
    `/itinerarios/itinerario/${itinerarioId}/mapa`,
    { params: { incluirParadas } },
  );
  if (!response.ok || !response.data) return null;
  return response.data;
}

// ─── Busca de opções para o input ──────────────────────────────────────────

export async function buscarOpcoesPorNome(
  nome: string,
  page: number = 1,
  pageSize: number = 20,
  categoria?: string,
  signal?: AbortSignal,
): Promise<OpcaoBusca[]> {
  if (!nome.trim()) return [];
  const cat = (categoria === "todos" ? undefined : categoria) as CategoriaTransporteV2 | undefined;
  const filtros: FiltrosLinhasV2 = cat ? await filtrosBuscaCategoria(cat) : {};
  const linhas = await buscarLinhasDto(nome, page, pageSize, { ...filtros, signal });
  return linhas.filter((linha) => !filtros.modalId || linha.modalId === filtros.modalId).map((linha) => {
    const linhaCategoria = categoriaLinhaV2({ tipoRota: linha.tipoRota ?? "", modal: linha.modal ?? "" });
    const resolvedPresentation = apresentarLinhaBusca(linha, linhaCategoria);
    return {
      linha,
      nomeExibicao: resolvedPresentation.displayName,
      ...resolvedPresentation,
    };
  });
}

const filtrosBuscaCategoria = criarFiltroModalBusca(buscarModais);

export async function buscarSugestoesBusca(categoria: CategoriaTransporteV2 | "todos", limite = 4) {
  try {
    const filtros = categoria === "todos" ? {} : await filtrosBuscaCategoria(categoria);
    const linhas = await buscarLinhasDto("", 1, limite, filtros);
    return linhas.filter((linha) => !("modalId" in filtros) || linha.modalId === filtros.modalId).map((linha) =>
      apresentarLinhaBusca(linha, categoriaLinhaV2({ tipoRota: linha.tipoRota ?? "", modal: linha.modal ?? "" })).displayName);
  } catch (error) {
    console.warn("Não foi possível carregar sugestões de busca:", error);
    return [];
  }
}

// ─── Itinerário mesclado (ida + volta) ─────────────────────────────────────

export async function buscarItinerarioLinhaMesclado(
  linhaId: string,
  linhaCodigo: string,
  modal: ModalApiTransporte,
  incluirParadas: boolean = false,
): Promise<ItinerarioLinha | null> {
  const montarPorLinha = async (): Promise<ItinerarioLinha | null> => {
    const mapaLinha = await buscarMapaPorLinha(linhaId, incluirParadas);
    if (!mapaLinha || !mapaLinha.itinerarios?.length) return null;

    const segmentos: CoordenadaMapa[][] = [];
    const todasParadas: Parada[] = [];
    const paradasPorItinerario: Record<string, Parada[]> = {};
    const itinerarioSentidoMap: Record<string, string> = {};
    let itinerarioIdIda: string | undefined;
    let itinerarioIdVolta: string | undefined;

    mapaLinha.itinerarios.forEach((it) => {
      const coordenadas: CoordenadaMapa[] = (it.geometria ?? [])
        .sort((a, b) => a.ordem - b.ordem)
        .map((g) => [g.latitude, g.longitude]);
      if (coordenadas.length === 0) return;

      const isIda =
        it.sentidoNome?.toUpperCase().includes("IDA") || segmentos.length === 0;

      if (it.itinerarioId && it.sentidoNome) {
        itinerarioSentidoMap[it.itinerarioId] = it.sentidoNome;
      }

      if (isIda) {
        segmentos[0] = coordenadas;
        itinerarioIdIda = it.itinerarioId;
      } else {
        segmentos[1] = coordenadas;
        itinerarioIdVolta = it.itinerarioId;
      }

      if (incluirParadas) {
        if (it.itinerarioId) {
          paradasPorItinerario[it.itinerarioId] = it.paradas ?? [];
        }
        it.paradas?.forEach((parada) => {
          if (!todasParadas.some((p) => p.paradaId === parada.paradaId)) {
            todasParadas.push(parada);
          }
        });
      }
    });

    const filtrados = segmentos.filter(Boolean);
    if (filtrados.length === 0) return null;

    return {
      linha: linhaCodigo,
      modal,
      segmentos: filtrados,
      paradas: incluirParadas ? todasParadas : undefined,
      paradasPorItinerario: incluirParadas ? paradasPorItinerario : undefined,
      itinerarioSentidoMap:
        Object.keys(itinerarioSentidoMap).length > 0
          ? itinerarioSentidoMap
          : undefined,
      itinerarioIdIda,
      itinerarioIdVolta,
      incluiParadas: incluirParadas,
    };
  };

  const detalhes = await buscarDetalhesLinha(linhaId);
  if (!detalhes?.sentidos?.length) {
    return montarPorLinha();
  }

  let itinerarioIdIda: string | undefined;
  let itinerarioIdVolta: string | undefined;

  detalhes.sentidos.forEach((sentido) => {
    const tipo = tipoSentidoPorNome(sentido.nome);
    const itId = sentido.itinerarios?.[0]?.itinerarioId;
    if (!itId) return;
    if (tipo === "ida" && !itinerarioIdIda) itinerarioIdIda = itId;
    if (tipo === "volta" && !itinerarioIdVolta) itinerarioIdVolta = itId;
  });

  if (!itinerarioIdIda && !itinerarioIdVolta) {
    const lista = detalhes.sentidos.reduce(
      (acc, s) => acc.concat(s.itinerarios ?? []),
      [] as { itinerarioId: string }[],
    );
    itinerarioIdIda = lista[0]?.itinerarioId;
    itinerarioIdVolta = lista[1]?.itinerarioId;
  }

  const [mapaIda, mapaVolta] = await Promise.all([
    itinerarioIdIda
      ? buscarMapaPorItinerario(itinerarioIdIda, incluirParadas)
      : Promise.resolve(null),
    itinerarioIdVolta
      ? buscarMapaPorItinerario(itinerarioIdVolta, incluirParadas)
      : Promise.resolve(null),
  ]);

  const segmentos: CoordenadaMapa[][] = [];
  const todasParadas: Parada[] = [];
  const paradasPorItinerario: Record<string, Parada[]> = {};
  const itinerarioSentidoMap: Record<string, string> = {};

  const adicionarMapa = (
    mapa: ItinerarioMapaDto | null,
    idx: number,
    itinerarioId?: string,
  ) => {
    if (!mapa) return;
    const coordenadas: CoordenadaMapa[] = (mapa.geometria ?? [])
      .sort((a, b) => a.ordem - b.ordem)
      .map((g) => [g.latitude, g.longitude]);
    if (coordenadas.length === 0) return;
    segmentos[idx] = coordenadas;

    if (itinerarioId && mapa.sentidoNome) {
      itinerarioSentidoMap[itinerarioId] = mapa.sentidoNome;
    }

    if (incluirParadas) {
      if (itinerarioId) {
        paradasPorItinerario[itinerarioId] = mapa.paradas ?? [];
      }
      mapa.paradas?.forEach((parada) => {
        if (!todasParadas.some((p) => p.paradaId === parada.paradaId)) {
          todasParadas.push(parada);
        }
      });
    }
  };

  adicionarMapa(mapaIda, 0, itinerarioIdIda);
  adicionarMapa(mapaVolta, 1, itinerarioIdVolta);

  const filtrados = segmentos.filter(Boolean);
  if (filtrados.length === 0) {
    return montarPorLinha();
  }

  return {
    linha: linhaCodigo,
    modal,
    segmentos: filtrados,
    paradas: incluirParadas ? todasParadas : undefined,
    paradasPorItinerario: incluirParadas ? paradasPorItinerario : undefined,
    itinerarioSentidoMap:
      Object.keys(itinerarioSentidoMap).length > 0
        ? itinerarioSentidoMap
        : undefined,
    itinerarioIdIda,
    itinerarioIdVolta,
    incluiParadas: incluirParadas,
  };
}

// ─── POIs ───────────────────────────────────────────────────────────────────

export async function buscarPoisPorItinerario(
  itinerarioId: string,
  sort: string = "prioridade",
): Promise<PoiDto[]> {
  const response = await api.get<PoiDto[]>(
    `/pois/por-itinerario/${itinerarioId}`,
    { params: { sort } },
  );
  if (!response.ok || !response.data) return [];
  return response.data;
}

export async function buscarPoisPorParada(
  paradaId: string,
): Promise<PoiParadaDto[]> {
  const response = await api.get<PoiParadaDto[]>(
    `/pois/por-parada/${paradaId}`,
  );
  if (!response.ok || !response.data) return [];
  return response.data;
}

// ─── /paradas ─────────────────────────────────────────────────────────────

// Paradas perto do usuario para o contexto da busca (GET /paradas/proximas).
export async function buscarParadasProximas(
  latitude: number,
  longitude: number,
  raioMetros = 800,
  signal?: AbortSignal,
): Promise<import("./searchContext").ParadaProxima[]> {
  const response = await api.get<import("./searchContext").ParadaProxima[]>(
    "/paradas/proximas",
    { params: { lat: latitude, lng: longitude, raio: raioMetros }, signal },
  );
  if (!response.ok || !Array.isArray(response.data)) return [];
  return response.data
    .filter((parada) => parada?.paradaId && parada?.nome)
    .sort((a, b) => (a.distanciaMetros ?? Infinity) - (b.distanciaMetros ?? Infinity))
    .slice(0, 5);
}

export async function buscarProximosVeiculosParada(
  paradaId: string,
): Promise<ProximoVeiculoParadaDto[]> {
  const response = await api.get<ProximoVeiculoParadaDto[]>(
    `/paradas/${paradaId}/proximos-veiculos`,
  );
  if (!response.ok || !response.data) return [];
  return response.data;
}

// ─── Veículos ───────────────────────────────────────────────────────────────

export async function buscarVeiculosPorLinha(
  codigoLinha: string,
): Promise<VeiculoTempoReal[]> {
  const codigo = normalizarCodigoLinha(codigoLinha);
  if (!codigo) return [];
  const leitura = gpsSnapshotGuard.capturarLeitura(codigo);
  const response = await api.get<VeiculosLinhaDto>(
    `/veiculos/linha/${encodeURIComponent(codigo)}`,
  );
  if (!response.ok || !response.data || !gpsSnapshotGuard.leituraAtual(leitura)) {
    traceRoadRequest('rest_response',codigo,!response.ok||!response.data?'http_failure_or_missing_body':'late_read_invalidated');return [];
  }
  traceRoadBatch('rest_received',response.data.posicoes);
  if (!response.data.posicoes.length) traceRoadRequest('rest_received',codigo,'empty_http_snapshot_not_explicit_removal');
  return gpsSnapshotGuard.filtrarSnapshot(response.data.posicoes
    .filter((posicao) => {
      const sameLine=normalizarCodigoLinha(posicao.codigoLinha)===codigo;
      if(!sameLine)traceRoadRaw('rest_line_filter',posicao,'different_requested_line',false);
      return sameLine;
    })
    .map((posicao) => adaptarPosicaoRodoviariaV2(posicao)));
}

// ─── Helpers ────────────────────────────────────────────────────────────────

export function chaveLinhaModal(
  linha: string,
  modal: ModalApiTransporte,
): string {
  return `${modal}:${linha.trim().toUpperCase()}`;
}

export function construirLinhasDisponiveis(
  veiculos: VeiculoTempoReal[],
): LinhaTempoReal[] {
  const grupos = new Map<string, VeiculoTempoReal[]>();
  veiculos.forEach((v) => {
    const chave = chaveLinhaModal(v.linha, v.modal);
    const lista = grupos.get(chave) ?? [];
    lista.push(v);
    grupos.set(chave, lista);
  });

  const linhas: LinhaTempoReal[] = Array.from(grupos.entries()).map(
    ([chave]) => {
      const [modal, nome] = chave.split(":") as [ModalApiTransporte, string];
      return {
        id: chave,
        nome,
        modal,
        sentido: "Ida ↔ Volta",
        intervalo: INTERVALO_PADRAO,
        tarifa: TARIFA_PADRAO,
      };
    },
  );

  return linhas.sort((a, b) => {
    if (a.modal !== b.modal) return a.modal.localeCompare(b.modal);
    return FORMATADOR_NUMERICO.compare(a.nome, b.nome);
  });
}

export async function buscarVeiculosTempoReal(): Promise<VeiculoTempoReal[]> {
  // LEGADO/REMOVÍVEL: nunca forneceu fallback real. Mantido exportado apenas
  // para não quebrar consumidores externos durante a transição.
  return [];
}

function tipoSentidoPorNome(nome?: string | null): "ida" | "volta" | null {
  if (!nome) return null;
  const n = nome.toLowerCase();
  if (n.includes("ida") || n.includes("(1)")) return "ida";
  if (n.includes("volta") || n.includes("(0)")) return "volta";
  return null;
}
