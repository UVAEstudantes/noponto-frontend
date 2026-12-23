import type { LinhaSelecionadaInfo } from "../hooks/useMobilidadeRio";
import type { ItinerarioLinha, Parada } from "../types/transporte";
import { rotuloSentidoPublico, type ItinerarioPadraoVersaoV2 } from "../types/estruturaV2";
import type { EventoParadaDto } from "./eventosParada";
import { RADAR_PHYSICAL_MAX_MS } from './radarPassenger';

export const RAIO_RADAR_METROS = 1000;
export const HISTERESE_RADAR_METROS = 60;
export interface VinculoParada { linhaId: string; sentidoId: string; padraoVersaoId: string; padraoOperacionalId?: string | null; destino: string }
export interface ParadaRadar { parada: Parada; distancia: number; vinculos: VinculoParada[] }
export interface CoordenadasRadar { latitude: number; longitude: number }

export function distanciaGeografica(a: CoordenadasRadar, b: CoordenadasRadar) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad)
    * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function paradasElegiveisRadar(linhas: readonly LinhaSelecionadaInfo[], modal: string,
  itinerarios: Record<string, ItinerarioLinha | null>, local: CoordenadasRadar | null,
  realtime: Record<string, ItinerarioPadraoVersaoV2> = {}, raio = RAIO_RADAR_METROS): ParadaRadar[] {
  if (!local) return [];
  const porId = new Map<string, ParadaRadar>();
  for (const linha of linhas.filter((item) => item.ativa && (modal === "todos" || item.modal === modal))) {
    const padroes = itinerarios[linha.linhaId]?.padroesV2 ?? [];
    const sentidos = [...new Set(padroes.map((item) => item.sentidoId))];
    const sentido = linha.modoSentido === "ida" ? sentidos[0]
      : linha.modoSentido === "volta" ? sentidos[1] : null;
    if (linha.modoSentido !== "ambos" && !sentido) continue;
    const estruturas = Object.values(realtime).filter((item) => item.linhaId === linha.linhaId);
    const todos = [...padroes, ...estruturas.map((item) => ({
      sentidoId: item.sentidoId, sentidoNome: rotuloSentidoPublico(item),
      padraoVersaoId: item.padraoVersaoId,
      padraoOperacionalId: item.padraoOperacionalId,
      paradas: item.ocorrencias.map((ocorrencia) => ({ ...ocorrencia, codigo: ocorrencia.codigoParada })),
    }))];
    for (const padrao of todos.filter((item) => !sentido || item.sentidoId === sentido)) {
      for (const parada of padrao.paradas) {
        const distancia = distanciaGeografica(local, parada);
        if (!Number.isFinite(distancia) || distancia > raio) continue;
        const candidato: ParadaRadar = porId.get(parada.paradaId) ?? { parada, distancia, vinculos: [] };
        if (!candidato.vinculos.some((item) => item.linhaId === linha.linhaId
          && item.padraoVersaoId === padrao.padraoVersaoId && item.sentidoId === padrao.sentidoId)) {
          candidato.vinculos.push({ linhaId: linha.linhaId, sentidoId: padrao.sentidoId,
            padraoVersaoId: padrao.padraoVersaoId, padraoOperacionalId: padrao.padraoOperacionalId, destino: padrao.sentidoNome });
        }
        porId.set(parada.paradaId, candidato);
      }
    }
  }
  return [...porId.values()].sort((a, b) => a.distancia - b.distancia
    || a.parada.paradaId.localeCompare(b.parada.paradaId));
}

// Parada observada na tela da linha: escolha manual (setas ou toque no
// mapa) vence; sem ela, a mais perto dentro do raio; longe de todas,
// comeca pela parada inicial do sentido, o terminal, para as setas
// poderem percorrer o itinerario mesmo sem estar perto.
export function escolherParadaObservadaLinha(
  paradas: readonly Parada[],
  manualId: string | null,
  local: CoordenadasRadar | null,
  raio = RAIO_RADAR_METROS,
): Parada | null {
  if (paradas.length === 0) return null;
  const manual = manualId
    ? paradas.find((parada) => String(parada.paradaId) === String(manualId))
    : undefined;
  if (manual) return manual;
  if (local) {
    let melhor: Parada | null = null;
    let menorDistancia = Infinity;
    for (const parada of paradas) {
      const distancia = distanciaGeografica(local, parada);
      if (distancia <= raio && distancia < menorDistancia) {
        melhor = parada;
        menorDistancia = distancia;
      }
    }
    if (melhor) return melhor;
  }
  return [...paradas].sort((a, b) => a.ordem - b.ordem)[0];
}

export function escolherParadaAutomatica(candidatos: readonly ParadaRadar[], atualId?: string | null) {
  const proxima = candidatos[0];
  const atual = candidatos.find((item) => item.parada.paradaId === atualId);
  return atual && proxima && atual.distancia - proxima.distancia < HISTERESE_RADAR_METROS
    ? atual : proxima ?? null;
}

export function resolverParadaMonitorada(candidatos: readonly ParadaRadar[], atualId: string | null,
  manualId?: string | null) {
  return manualId ? candidatos.find((item) => item.parada.paradaId === manualId) ?? null
    : escolherParadaAutomatica(candidatos, atualId);
}

export function chaveContextoRadar(parada: ParadaRadar | null, modal: string): string {
  return parada ? JSON.stringify([modal, parada.parada.paradaId,
    parada.vinculos.map((item) => [item.linhaId, item.sentidoId, item.padraoVersaoId, item.padraoOperacionalId ?? null]).sort()]) : "";
}

// O raio limita descoberta, não o acompanhamento de uma parada explicitamente aberta.
export function paradaDetalhadaRadar(parada: Parada | null, linhas: readonly LinhaSelecionadaInfo[],
  modal: string, itinerarios: Record<string, ItinerarioLinha | null>,
  realtime: Record<string, ItinerarioPadraoVersaoV2> = {}): ParadaRadar | null {
  if (!parada) return null;
  const contexto = paradasElegiveisRadar(linhas, modal, itinerarios, parada, realtime, Infinity)
    .find((item) => item.parada.paradaId === parada.paradaId);
  return contexto ? { ...contexto, parada } : null;
}

/** Physical forecast validity is independent of HTTP freshness and vehicle retention. */
export function previsaoRodoviariaValida(evento: EventoParadaDto, agora: number): boolean {
  if (evento.modal === 'trem' || !['PhysicalCausal','HybridFixed20','HybridRecentEma'].includes(evento.source)) return true;
  const physicalAt = Date.parse(evento.lastRealtimeEvidenceUtc ?? '');
  // Legacy APIs did not publish expiry. Conservative compatibility with the audited physical contract.
  const until = evento.predictionValidUntilUtc == null ? physicalAt + 90_000 : Date.parse(evento.predictionValidUntilUtc);
  return Number.isFinite(physicalAt) && physicalAt <= agora && Number.isFinite(until)
    && until >= physicalAt && until <= physicalAt + 300_000 && agora <= until;
}

export function preservarProgramacaoEvento(evento: EventoParadaDto, agora: number): EventoParadaDto {
  return !previsaoRodoviariaValida(evento, agora) && Number.isFinite(Date.parse(evento.scheduledAt ?? ''))
    ? { ...evento, estimatedAt: null, secondsUntilEvent: null, lastRealtimeEvidenceUtc: null,
        source: 'ScheduledEstimated', quality: 'ScheduleOnly', isEstimated: false } : evento;
}

export function instanteEventoRadar(evento: EventoParadaDto, recebidoEm: number, agora?: number): number | null {
  if (agora != null && !previsaoRodoviariaValida(evento, agora)) {
    const scheduled = Date.parse(evento.scheduledAt ?? '');
    return Number.isFinite(scheduled) ? scheduled : null;
  }
  const data = evento.estimatedAt ?? evento.scheduledAt;
  if (data) {
    const instante = Date.parse(data);
    if (Number.isFinite(instante)) return instante;
  }
  return evento.secondsUntilEvent == null || !Number.isFinite(evento.secondsUntilEvent)
    ? null : recebidoEm + evento.secondsUntilEvent * 1000;
}

export function eventosValidosRadar(eventos: readonly EventoParadaDto[], parada: ParadaRadar | null,
  recebidoEm: number, agora: number): EventoParadaDto[] {
  if (!parada) return [];
  const ids = new Set<string>();
  return eventos.map(evento => preservarProgramacaoEvento(evento, agora)).filter((evento) => {
    if (motivoExclusaoEventoRadar(evento, parada, recebidoEm, agora) || ids.has(evento.eventId)) return false;
    ids.add(evento.eventId);
    return true;
  }).sort((a, b) => (instanteEventoRadar(a, recebidoEm) ?? Infinity)
    - (instanteEventoRadar(b, recebidoEm) ?? Infinity) || a.eventId.localeCompare(b.eventId));
}

/** Um ETA vencido não é prova de passagem. A resposta nova substitui a anterior. */
export function motivoExclusaoEventoRadar(evento: EventoParadaDto, parada: ParadaRadar | null,
  recebidoEm: number, agora: number): string | null {
  if (!parada || evento.paradaId !== parada.parada.paradaId) return 'parada_incompativel';
  if (!Number.isFinite(recebidoEm) || !Number.isFinite(agora) || recebidoEm > agora || agora - recebidoEm > RADAR_PHYSICAL_MAX_MS) return 'consulta_vencida_ou_invalida';
  if (!previsaoRodoviariaValida(evento, agora)) return 'previsao_fisica_vencida_ou_invalida';
  if (evento.lastRealtimeEvidenceUtc != null) {
    const evidencia = Date.parse(evento.lastRealtimeEvidenceUtc);
    if (!Number.isFinite(evidencia) || evidencia > agora || agora - evidencia > RADAR_PHYSICAL_MAX_MS) return 'gps_vencido_ou_invalido';
  }
  if (!parada.vinculos.some(v => v.linhaId === evento.linhaId && v.sentidoId === evento.sentidoId
    && v.padraoVersaoId === evento.padraoVersaoId && (v.padraoOperacionalId == null || v.padraoOperacionalId === evento.padraoOperacionalId))) return 'vinculo_operacional_incompativel';
  return null;
}

export function doisEventosRadar(eventos: readonly EventoParadaDto[], recebidoEm = Date.now()) {
  if (!eventos.length) return [];
  const comTempo = eventos.filter((item) => instanteEventoRadar(item, recebidoEm) != null);
  const disponiveis = comTempo.length >= 2 ? comTempo : eventos;
  const outro = disponiveis.find((item) => item.linhaId !== disponiveis[0].linhaId);
  return [disponiveis[0], ...(outro ? [outro] : disponiveis.slice(1, 2))];
}
