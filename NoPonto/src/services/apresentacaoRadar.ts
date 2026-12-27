import type { ChegadaParadaInfo } from "../components/mapaComponents/paradaSheet";
import type { LinhaSelecionadaInfo } from "../hooks/useMobilidadeRio";
import type { RailVehicleForMap } from "./railRealtime";
import type { VeiculoMapaRodoviario } from "./veiculosMapa";
import { localizarVeiculoDoEvento, rotuloQualidadeEvento, type EventoParadaDto } from "./eventosParada";
import { instanteEventoRadar, type ParadaRadar, type VinculoParada } from "./radarParada";
import type { StatusConsultaParada } from "../hooks/useConsultaEventosParada";
import { formatarTempoEspera } from "./tempoEspera";

// Titulo da lista de chegadas da folha da parada, pelo modal do lugar:
// VLT nao e onibus, metro nao e trem e barca sai da grade. Modal
// desconhecido ou misto cai no generico, nunca em onibus.
export function tituloProximosVeiculos(modal: string | null | undefined): string {
  switch ((modal ?? "").toLowerCase()) {
    case "onibus": return "Próximos ônibus";
    case "brt": return "Próximos ônibus do BRT";
    case "trem": return "Próximos trens";
    case "metro": return "Próximos metrôs";
    case "vlt": return "Próximos VLTs";
    case "barca":
    case "barcas": return "Próximas saídas";
    default: return "Próximos veículos";
  }
}

export function resumoConsultaParada(status: StatusConsultaParada, atualizadoEm: number | null) {
  const horario = atualizadoEm == null ? null : new Date(atualizadoEm)
    .toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const ultimaConsulta = horario ? `Última consulta às ${horario}.` : "Nenhuma consulta concluída.";
  if (status === "indisponivel") return "Consulta indisponível neste contexto.";
  if (status === "carregando") return "Consultando próximos veículos…";
  if (status === "atualizando") return `Atualizando… ${ultimaConsulta}`;
  if (status === "erro") return `Falha ao atualizar. ${ultimaConsulta}`;
  if (status === "pausado") return `Consulta pausada. ${ultimaConsulta}`;
  return ultimaConsulta;
}

// Frescor do dado da folha da parada em linguagem relativa: "agora",
// "ha X s/min" e, quando o dado ja e velho ou a conexao caiu, o
// horario absoluto do ultimo dado conhecido. Nunca promete dado novo
// quando a consulta falhou ou esta offline.
export function textoFrescorConsulta(
  status: StatusConsultaParada,
  atualizadoEm: number | null,
  agora: number,
  semConexao = false,
) {
  if (status === "indisponivel") return "Consulta indisponível neste contexto.";
  const horario = atualizadoEm == null ? null : new Date(atualizadoEm)
    .toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const idadeMs = atualizadoEm == null ? null : Math.max(0, agora - atualizadoEm);
  const relativo = idadeMs == null ? null
    : idadeMs < 10_000 ? "agora"
    : idadeMs < 60_000 ? `há ${Math.floor(idadeMs / 1000)} s`
    : idadeMs < 3_600_000 ? `há ${Math.floor(idadeMs / 60_000)} min`
    : `às ${horario}`;
  if (semConexao) {
    return relativo == null
      ? "Sem conexão. Nenhum dado recebido ainda."
      : `Sem conexão · último dado ${relativo} (${horario}).`;
  }
  if (status === "carregando") return "Consultando próximos veículos…";
  if (status === "atualizando") {
    return relativo == null ? "Atualizando…" : `Atualizando… último dado ${relativo}.`;
  }
  if (status === "erro") {
    return relativo == null
      ? "Falha ao atualizar. Nenhuma consulta concluída."
      : `Falha ao atualizar · exibindo dados de ${relativo === "agora" ? "agora há pouco" : relativo}.`;
  }
  if (status === "pausado") {
    return relativo == null ? "Consulta pausada." : `Consulta pausada · último dado ${relativo}.`;
  }
  return relativo == null ? "Nenhuma consulta concluída." : `Atualizado ${relativo}.`;
}

// GPS mais recente por linha nos eventos brutos da consulta, casando o
// vinculo completo (linha, sentido e padrao). Eventos com GPS vencido ja
// sairam da previa; e aqui que a idade dele continua visivel, sem virar
// explicacao para a falta de previsao.
export function gpsMaisRecentePorLinha(
  eventos: readonly EventoParadaDto[],
  vinculos: readonly VinculoParada[],
  agora: number,
): Record<string, number | null> {
  const resultado: Record<string, number | null> = {};
  for (const vinculo of vinculos) resultado[vinculo.linhaId] ??= null;
  for (const evento of eventos) {
    if (!vinculos.some((vinculo) => vinculo.linhaId === evento.linhaId
      && vinculo.sentidoId === evento.sentidoId
      && vinculo.padraoVersaoId === evento.padraoVersaoId)) continue;
    const instante = evento.lastRealtimeEvidenceUtc
      ? Date.parse(evento.lastRealtimeEvidenceUtc) : NaN;
    if (!Number.isFinite(instante) || instante > agora) continue;
    const atual = resultado[evento.linhaId];
    if (atual == null || instante > atual) resultado[evento.linhaId] = instante;
  }
  return resultado;
}

export function textoIdadeGps(instante: number | null | undefined, agora: number) {
  if (instante == null) return "sem horário de GPS nesta consulta";
  const idadeMs = Math.max(0, agora - instante);
  if (idadeMs < 10_000) return "GPS mais recente agora";
  if (idadeMs < 60_000) return `GPS mais recente há ${Math.floor(idadeMs / 1000)} s`;
  if (idadeMs < 3_600_000) return `GPS mais recente há ${Math.floor(idadeMs / 60_000)} min`;
  return `GPS mais recente há ${Math.floor(idadeMs / 3_600_000)} h`;
}

export function textoProximaConsulta(
  status: StatusConsultaParada,
  proximaConsultaEm: number | null | undefined,
  agora: number,
) {
  if (status === "carregando" || status === "atualizando") return "consultando agora";
  if (status === "pausado" || status === "indisponivel") return null;
  if (proximaConsultaEm == null) return null;
  const faltamMs = proximaConsultaEm - agora;
  if (faltamMs <= 0) return "próxima consulta em instantes";
  return `próxima consulta em ${Math.ceil(faltamMs / 1000)} s`;
}

export function chegadasDoRadar(eventos: readonly EventoParadaDto[], parada: ParadaRadar | null,
  linhas: readonly LinhaSelecionadaInfo[], recebidoEm: number, agora: number,
  road: readonly VeiculoMapaRodoviario[], rail: readonly RailVehicleForMap[]): ChegadaParadaInfo[] {
  return eventos.map((evento) => {
    const linha = linhas.find((item) => item.linhaId === evento.linhaId);
    const instante = instanteEventoRadar(evento, recebidoEm, agora);
    const trem = rail.find((item) => (evento.railVehicleId && item.railVehicleId === evento.railVehicleId)
      || (evento.expectedRunId && item.railRunId === evento.expectedRunId));
    return {
      id: evento.eventId, linhaId: evento.linhaId, codigo: evento.codigoLinha,
      modal: evento.modal, tipoRota: evento.tipoRota,
      vehicleId: evento.vehicleId ?? evento.codigoVeiculo ?? null,
      railVehicleId: evento.railVehicleId ?? null, expectedRunId: evento.expectedRunId ?? null,
      scheduledStopId: evento.scheduledStopId ?? null, operationalStatus: evento.operationalStatus ?? null,
      trainCode: evento.trainCode ?? null, lineName: evento.lineName ?? null,
      sentidoId: evento.sentidoId, padraoOperacionalId: evento.padraoOperacionalId,
      ocorrenciaParadaPadraoId: evento.ocorrenciaParadaPadraoId,
      padraoVersaoId:evento.padraoVersaoId,paradaId:evento.paradaId,
      cor: linha?.cor ?? "#94A3B8", assinada: Boolean(linha),
      ordem: evento.codigoVeiculo ?? evento.trainCode ?? undefined,
      eventType: evento.eventType,
      nextVehiclesMode: evento.nextVehiclesMode ?? (evento.eventType === "DEPARTURE" ? "Departures" : "Arrivals"),
      referenciaDisponivel: localizarVeiculoDoEvento(evento, road, rail) != null,
      qualidade: rotuloQualidadeEvento(evento),
      etaSeg: instante == null || instante < agora ? null : Math.ceil((instante - agora) / 1000),
      distanciaMetros: evento.distanciaRestanteMetros != null && evento.distanciaRestanteMetros >= 0
        ? evento.distanciaRestanteMetros : null,
      horarioPrevistoLocal: instante == null || instante < agora ? null : new Date(instante).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      destino: evento.destinationName ?? trem?.destinationName ?? trem?.destination
        ?? parada?.vinculos.find((item) => item.linhaId === evento.linhaId && item.sentidoId === evento.sentidoId
          && item.padraoVersaoId === evento.padraoVersaoId)?.destino ?? null,
      plataforma: trem?.platformLabel ?? null,
      tipoServico: evento.modal === "trem" ? trem?.trainType ?? "Trem" : trem?.trainType ?? null,
    };
  });
}

export function textoEtaOperacional(status: string | null | undefined, eventType: "ARRIVAL" | "DEPARTURE",
  etaSeconds: number | null, horarioPrevistoLocal?: string | null, isRail = false): string {
  if (etaSeconds == null) return "";
  // Espera longa em hora e minuto: "240 min" nao se le de relance.
  const eta = formatarTempoEspera(etaSeconds) ?? "0 min";
  if (status === "Scheduled") return eventType === "DEPARTURE"
    ? `Partida programada${horarioPrevistoLocal ? ` às ${horarioPrevistoLocal}` : ` em ${eta}`}`
    : `Horário programado${horarioPrevistoLocal ? ` às ${horarioPrevistoLocal}` : ` em ${eta}`}`;
  if (status === "Estimated" || (status != null && status !== "Live") || (isRail && status == null)) return eventType === "DEPARTURE"
    ? `Partida estimada em ${eta}` : `Chegada estimada em ${eta}`;
  if (status === "Live") return eventType === "DEPARTURE"
    ? `Previsão atualizada de partida em ${eta}` : `Previsão atualizada de chegada em ${eta}`;
  return `${eventType === "DEPARTURE" ? "Sai" : "Chega"} em ${eta}`;
}

// Barca em terminal: sair e chegar sao coisas bem diferentes para quem
// embarca. A saida nomeia o destino ("Saida para Praca XV") e a chegada
// nomeia de onde ela vem ("Chegada de Praca XV"), com selo curto do lado
// em que o usuario esta. A origem da chegada sai da outra ponta do nome
// da linha ("Praca XV - Paqueta"), nunca do destino, que e o terminal
// onde ele ja esta.
export function apresentarEventoBarca(evento: {
  eventType: "ARRIVAL" | "DEPARTURE";
  destino?: string | null;
  nomeLinha?: string | null;
  nomeParada?: string | null;
}): { titulo: string; selo: string; saida: boolean } {
  const normalizar = (valor?: string | null) => (valor ?? "").trim()
    .replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  const destino = evento.destino?.split("::")[0].trim() || null;
  const pontas = (evento.nomeLinha ?? "").split(/\s[\u2013\u2014-]\s/)
    .map((parte) => parte.trim()).filter(Boolean);
  const outraPonta = pontas.find((parte) => normalizar(parte) !== normalizar(destino)
    && normalizar(parte) !== normalizar(evento.nomeParada)) ?? null;
  if (evento.eventType === "DEPARTURE") {
    const para = destino ?? outraPonta;
    return { titulo: para ? `Saída para ${para}` : "Saída do terminal",
      selo: "Saída programada", saida: true };
  }
  return { titulo: outraPonta ? `Chegada de ${outraPonta}` : "Chegada ao terminal",
    selo: "Chegada programada", saida: false };
}

// Seletor de parada monitorada: o que todas as candidatas tem igual
// (linhas observadas, destinos, modais) sai uma vez so no cabecalho e
// cada card mostra apenas o que diferencia aquela parada das demais.
// Sem isso, paradas vizinhas da mesma linha repetem os mesmos codigos
// e destinos em todos os cards e o que importa some no meio.
export interface IdentidadeCandidataSeletor {
  codigos: readonly string[];
  destinos: readonly string[];
  modais: readonly string[];
}

export function diferenciarCandidatasSeletor(
  candidatas: readonly IdentidadeCandidataSeletor[],
) {
  const comuns = (extrair: (item: IdentidadeCandidataSeletor) => readonly string[]) =>
    candidatas.length
      ? [...new Set(extrair(candidatas[0]))]
        .filter((valor) => candidatas.every((item) => extrair(item).includes(valor)))
      : [];
  const codigosComuns = comuns((item) => item.codigos);
  const destinosComuns = comuns((item) => item.destinos);
  const modaisComuns = comuns((item) => item.modais);
  const diferentes = (valores: readonly string[], base: readonly string[]) =>
    [...new Set(valores)].filter((valor) => !base.includes(valor));
  return {
    codigosComuns,
    destinosComuns,
    modaisComuns,
    itens: candidatas.map((item) => ({
      codigos: diferentes(item.codigos, codigosComuns),
      destinos: diferentes(item.destinos, destinosComuns),
      modais: diferentes(item.modais, modaisComuns),
    })),
  };
}
