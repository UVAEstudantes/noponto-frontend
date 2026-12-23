import { diagnosticoEventosRadar } from "./diagnosticoEventosRadar";
import { api } from "./api";
import type { RailVehicleForMap } from "./railRealtime";
import type { VeiculoMapaRodoviario } from "./veiculosMapa";
import { rotuloConfianca } from "./confiancaApresentacao";
import { instanteEventoRadar } from "./radarParada";

export type TipoEventoParada = "ARRIVAL" | "DEPARTURE";

export interface EventoParadaDto {
  eventId: string; eventType: TipoEventoParada; linhaId: string; codigoLinha: string;
  modal: "onibus" | "brt" | "vlt" | "trem" | "metro" | "barca"; tipoRota: "onibus" | "brt" | "vlt" | "trem" | "metro" | "barca"; sentidoId: string;
  padraoOperacionalId?: string | null; padraoVersaoId: string; paradaId: string;
  ocorrenciaParadaPadraoId: string; vehicleId?: string | null; railVehicleId?: string | null;
  expectedRunId?: string | null; codigoVeiculo?: string | null; trainCode?: string | null;
  scheduledAt?: string | null; estimatedAt?: string | null; secondsUntilEvent?: number | null;
  predictionValidUntilUtc?: string | null;
  source: string; quality: string; lastRealtimeEvidenceUtc?: string | null;
  operationalStatus?: string | null; scheduledStopId?: string | null;
  destinationName?: string | null; lineName?: string | null;
  isEstimated: boolean; distanciaRestanteMetros?: number | null;
  stationRole?: "Origin" | "Intermediate" | "Destination";
  nextVehiclesMode?: "Departures" | "Arrivals";
}

export interface ContextoEventosParada {
  linhas: { linhaId: string; padraoVersaoIds: string[] }[];
}

export function filtrarEventosPorContexto(
  eventos: EventoParadaDto[],
  contexto: ContextoEventosParada,
) {
  const linhas = new Map(
    contexto.linhas.map((linha) => [linha.linhaId, new Set(linha.padraoVersaoIds)]),
  );
  return eventos.filter((evento) => {
    const padroes = linhas.get(evento.linhaId);
    if (!padroes) return false;
    return padroes.size === 0 || padroes.has(evento.padraoVersaoId);
  });
}

const consultasEventos = new Map<string, Promise<EventoParadaDto[]>>();
export function buscarEventosParada(paradaId: string): Promise<EventoParadaDto[]> {
  const pendente = consultasEventos.get(paradaId);
  if (pendente) return pendente;
  const dev = typeof __DEV__ !== "undefined" && __DEV__;
  const ticket = dev ? diagnosticoEventosRadar.ticket(paradaId) : -1;
  const started = Date.now();
  let recorded = false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const consulta = api.get<EventoParadaDto[]>(`/paradas/${paradaId}/eventos`, { signal: controller.signal })
    .then((result) => {
      const events = result.ok ? ordenarEventosParada(result.data ?? []) : [];
      if (dev) diagnosticoEventosRadar.response(paradaId, ticket, started, Date.now(), result.status, result.ok, events);
      recorded = true;
      if (!result.ok) throw new Error(result.error ?? "Falha ao carregar eventos da parada");
      return events;
    }).catch(error => {
      if (dev && !recorded) diagnosticoEventosRadar.response(paradaId, ticket, started, Date.now(), 0, false, []);
      throw error;
    }).finally(() => {
      clearTimeout(timeout);
      consultasEventos.delete(paradaId);
    });
  consultasEventos.set(paradaId, consulta);
  return consulta;
}

export function ordenarEventosParada(eventos: EventoParadaDto[], recebidoEm = Date.now()) {
  const time = (event: EventoParadaDto) => instanteEventoRadar(event, recebidoEm) ?? Infinity;
  return [...eventos].sort((a, b) => time(a) - time(b) || a.eventId.localeCompare(b.eventId));
}

export function rotuloQualidadeEvento(event: EventoParadaDto) {
  // Barca nao tem posicao em tempo real: e sempre grade programada.
  if (event.modal === "barca" || event.tipoRota === "barca") return "Programado";
  const label = rotuloConfianca(event.source, event.quality, event.operationalStatus);
  return event.modal === "trem" && event.operationalStatus == null && label === "Ao vivo" ? "Estimado" : label;
}

export function modoListaEventos(eventos: readonly EventoParadaDto[]) {
  return eventos.length > 0
    && eventos.every((event) => event.nextVehiclesMode === "Departures")
    ? "Departures" as const
    : "Arrivals" as const;
}

export type ReferenciaVeiculoRenderizado =
  | { runtime: "rodoviario"; ordem: string }
  | { runtime: "ferroviario"; idVisual: string; railVehicleId: string; railRunId: string };

export function localizarVeiculoDoEvento(event: EventoParadaDto,
  road: readonly VeiculoMapaRodoviario[], rail: readonly RailVehicleForMap[]): ReferenciaVeiculoRenderizado | null {
  if (event.modal === "trem") {
    const found = rail.find((vehicle) =>
      (event.railVehicleId != null && vehicle.railVehicleId === event.railVehicleId)
      || (event.expectedRunId != null && vehicle.railRunId === event.expectedRunId));
    return found ? { runtime: "ferroviario", idVisual: `rail:${found.railVehicleId || found.railRunId}`,
      railVehicleId: found.railVehicleId, railRunId: found.railRunId } : null;
  }
  const identity = event.vehicleId ?? event.codigoVeiculo;
  const found = identity ? road.find((vehicle) => vehicle.ordem === identity) : null;
  return found ? { runtime: "rodoviario", ordem: found.ordem } : null;
}
