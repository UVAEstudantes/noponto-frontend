import assert from "node:assert/strict";
import test from "node:test";
import { apresentarEventoBarca, chegadasDoRadar, diferenciarCandidatasSeletor, gpsMaisRecentePorLinha, resumoConsultaParada, textoEtaOperacional, textoFrescorConsulta, textoIdadeGps, textoProximaConsulta, tituloProximosVeiculos } from "./apresentacaoRadar";
import type { EventoParadaDto } from "./eventosParada";
import type { RailVehicleForMap } from "./railRealtime";
import type { VeiculoMapaRodoviario } from "./veiculosMapa";
import { passengerRadar } from './radarPassenger';
import type { TerminalRadarVehicle } from './terminalTracking';

const recebidoEm = Date.parse("2026-10-10T12:00:00Z");
const evento: EventoParadaDto = { eventId: "scheduled-run", linhaId: "linha", codigoLinha: "Santa Cruz",
  modal: "trem", tipoRota: "trem", sentidoId: "ida", padraoVersaoId: "v1", paradaId: "parada",
  ocorrenciaParadaPadraoId: "oc", eventType: "DEPARTURE", nextVehiclesMode: "Departures",
  expectedRunId: "run-1", source: "ScheduledEstimated", quality: "ScheduleOnly", isEstimated: true,
  scheduledAt: "2026-10-10T12:02:00Z", distanciaRestanteMetros: null };

test("ParadaSheet recebe identidade, saída e qualidade sem transformar programação em ao vivo", () => {
  const [chegada] = chegadasDoRadar([evento], null, [], recebidoEm, recebidoEm + 30000, [], []);
  assert.equal(chegada.id, evento.eventId);
  assert.equal(chegada.eventType, "DEPARTURE");
  assert.equal(chegada.nextVehiclesMode, "Departures");
  assert.equal(chegada.qualidade, "Programado");
  assert.equal(chegada.etaSeg, 90);
  assert.equal(chegada.distanciaMetros, null);
  assert.equal(chegada.referenciaDisponivel, false);
});

test("apresentação ferroviária preserva estado, identidade e origem/destino fornecidos", () => {
  const [arrival] = chegadasDoRadar([{ ...evento, eventType: "ARRIVAL", stationRole: "Intermediate",
    operationalStatus: "Estimated", scheduledStopId: "scheduled-stop-1", trainCode: "T-12",
    lineName: "Ramal Santa Cruz", destinationName: "Central" }], null, [], recebidoEm,
    recebidoEm + 30000, [], []);
  assert.equal(arrival.operationalStatus, "Estimated");
  assert.equal(arrival.scheduledStopId, "scheduled-stop-1");
  assert.equal(arrival.trainCode, "T-12");
  assert.equal(arrival.lineName, "Ramal Santa Cruz");
  assert.equal(arrival.destino, "Central");
  assert.equal(textoEtaOperacional("Scheduled", "ARRIVAL", 30, "12:02"), "Horário programado às 12:02");
  assert.equal(textoEtaOperacional("Estimated", "ARRIVAL", 30), "Chegada estimada em 1 min");
  assert.equal(textoEtaOperacional("Live", "DEPARTURE", 300), "Previsão atualizada de partida em 5 min");
  assert.equal(textoEtaOperacional("Unknown", "ARRIVAL", 30), "Chegada estimada em 1 min");
  assert.equal(textoEtaOperacional(null, "ARRIVAL", 30, null, true), "Chegada estimada em 1 min");
  // Sem ETA, o card ja mostra "Sem previsão" uma vez; o texto operacional
  // nao repete a mesma frase embaixo.
  assert.equal(textoEtaOperacional("Live", "ARRIVAL", null), "");
  // Espera longa nao sai em minutos crus.
  assert.equal(textoEtaOperacional("Scheduled", "DEPARTURE", 240 * 60), "Partida programada em 4h");
});

test("barca separa saida para o destino de chegada vinda da outra ponta", () => {
  assert.deepEqual(
    apresentarEventoBarca({ eventType: "DEPARTURE", destino: "Praça XV",
      nomeLinha: "Praça XV – Paquetá", nomeParada: "Paquetá" }),
    { titulo: "Saída para Praça XV", selo: "Saída programada", saida: true },
  );
  assert.deepEqual(
    apresentarEventoBarca({ eventType: "ARRIVAL", destino: "Paquetá",
      nomeLinha: "Praça XV – Paquetá", nomeParada: "Paquetá" }),
    { titulo: "Chegada de Praça XV", selo: "Chegada programada", saida: false },
  );
  assert.deepEqual(
    apresentarEventoBarca({ eventType: "DEPARTURE", destino: "Arariboia",
      nomeLinha: "Praça XV – Arariboia", nomeParada: "Praça XV" }),
    { titulo: "Saída para Arariboia", selo: "Saída programada", saida: true },
  );
});
test("foco ferroviário depende do ExpectedRun renderizado, sem aproximação por linha", () => {
  const rail = [{ railVehicleId: "rv-1", railRunId: "run-1", platformLabel: "2" }] as RailVehicleForMap[];
  assert.equal(chegadasDoRadar([evento], null, [], recebidoEm, recebidoEm, [], rail)[0].referenciaDisponivel, true);
  assert.equal(chegadasDoRadar([{ ...evento, expectedRunId: "run-inexistente" }], null, [], recebidoEm,
    recebidoEm, [], rail)[0].referenciaDisponivel, false);
});
test("evento rodoviário preserva distância operacional e identidade exata", () => {
  const road = [{ ordem: "A123" }] as VeiculoMapaRodoviario[];
  const rodoviario = { ...evento, modal: "onibus" as const, tipoRota: "brt" as const,
    vehicleId: "A123", expectedRunId: null, distanciaRestanteMetros: 350 };
  const [chegada] = chegadasDoRadar([rodoviario], null, [], recebidoEm, recebidoEm, road, []);
  assert.equal(chegada.referenciaDisponivel, true);
  assert.equal(chegada.distanciaMetros, 350);
  assert.equal(chegada.vehicleId,'A123');
  assert.equal(chegada.ocorrenciaParadaPadraoId,'oc');
  assert.equal(chegadasDoRadar([{ ...rodoviario, vehicleId: "outro" }], null, [], recebidoEm,
    recebidoEm, road, [])[0].referenciaDisponivel, false);
});

test('reconciliacao fisica preserva vehicleId mesmo sem codigoVeiculo nos dois paineis',()=>{
  const e={...evento,linhaId:'838',vehicleId:'bus-a',codigoVeiculo:null,eventType:'ARRIVAL' as const};
  const fisico:TerminalRadarVehicle={key:'fisico-a',lineId:'838',code:'838',order:'bus-a',physicalAt:recebidoEm,
    validUntil:recebidoEm+60000,terminalId:'parada',terminalName:'Terminal',state:'No terminal',knownPattern:'v1',corridors:[],operationalConfirmed:true};
  const c=chegadasDoRadar([e],null,[],recebidoEm,recebidoEm,[],[]);
  assert.equal(passengerRadar([fisico],c,'parada',recebidoEm).length,1);
  assert.equal(passengerRadar([fisico],c,'parada',recebidoEm,2)[0].kind,'physical');
});

test("disponibilidade para foco acompanha remoção e retorno do veículo renderizado", () => {
  const road = [{ ordem: "A123" }] as VeiculoMapaRodoviario[];
  const e = { ...evento, modal: "onibus" as const, vehicleId: "A123" };
  const apresentar = (veiculos: VeiculoMapaRodoviario[]) =>
    chegadasDoRadar([e], null, [], recebidoEm, recebidoEm, veiculos, [])[0];
  assert.equal(apresentar(road).referenciaDisponivel, true);
  assert.equal(apresentar([]).referenciaDisponivel, false);
  assert.equal(apresentar([]).etaSeg, 120);
  assert.equal(apresentar([]).id, evento.eventId);
  assert.equal(apresentar(road).referenciaDisponivel, true);
  assert.equal(apresentar(road).qualidade, "Programado");
});

test("resumo identifica consulta HTTP sem prometer evidência operacional recente", () => {
  assert.equal(resumoConsultaParada("carregando", null), "Consultando próximos veículos…");
  assert.equal(resumoConsultaParada("indisponivel", null), "Consulta indisponível neste contexto.");
  assert.equal(resumoConsultaParada("erro", null), "Falha ao atualizar. Nenhuma consulta concluída.");
  const horario = new Date(recebidoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  assert.equal(resumoConsultaParada("sucesso", recebidoEm), `Última consulta às ${horario}.`);
  assert.equal(resumoConsultaParada("atualizando", recebidoEm), `Atualizando… Última consulta às ${horario}.`);
  assert.equal(resumoConsultaParada("erro", recebidoEm), `Falha ao atualizar. Última consulta às ${horario}.`);
});

test("frescor relativo mostra agora, segundos, minutos e horario quando velho", () => {
  assert.equal(textoFrescorConsulta("sucesso", recebidoEm, recebidoEm + 3_000), "Atualizado agora.");
  assert.equal(textoFrescorConsulta("sucesso", recebidoEm, recebidoEm + 25_000), "Atualizado há 25 s.");
  assert.equal(textoFrescorConsulta("sucesso", recebidoEm, recebidoEm + 180_000), "Atualizado há 3 min.");
  const horario = new Date(recebidoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  assert.equal(textoFrescorConsulta("sucesso", recebidoEm, recebidoEm + 7_200_000), `Atualizado às ${horario}.`);
  assert.equal(textoFrescorConsulta("sucesso", null, recebidoEm), "Nenhuma consulta concluída.");
});

test("frescor nao troca dado util por spinner nem esconde falha", () => {
  assert.equal(textoFrescorConsulta("carregando", null, recebidoEm), "Consultando próximos veículos…");
  assert.equal(textoFrescorConsulta("atualizando", recebidoEm, recebidoEm + 25_000),
    "Atualizando… último dado há 25 s.");
  assert.equal(textoFrescorConsulta("erro", recebidoEm, recebidoEm + 120_000),
    "Falha ao atualizar · exibindo dados de há 2 min.");
  assert.equal(textoFrescorConsulta("erro", null, recebidoEm),
    "Falha ao atualizar. Nenhuma consulta concluída.");
  assert.equal(textoFrescorConsulta("pausado", recebidoEm, recebidoEm + 60_000),
    "Consulta pausada · último dado há 1 min.");
});

test("sem conexao mostra o ultimo horario conhecido", () => {
  const horario = new Date(recebidoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  assert.equal(textoFrescorConsulta("erro", recebidoEm, recebidoEm + 120_000, true),
    `Sem conexão · último dado há 2 min (${horario}).`);
  assert.equal(textoFrescorConsulta("sucesso", recebidoEm, recebidoEm + 5_000, true),
    `Sem conexão · último dado agora (${horario}).`);
  assert.equal(textoFrescorConsulta("carregando", null, recebidoEm, true),
    "Sem conexão. Nenhum dado recebido ainda.");
  assert.equal(textoFrescorConsulta("indisponivel", recebidoEm, recebidoEm, true),
    "Consulta indisponível neste contexto.");
});

test("gps mais recente casa linha sentido e padrao, sem emprestar de outro sentido", () => {
  const agora = recebidoEm + 600_000;
  const base = { ...evento, linhaId: "A", sentidoId: "ida", padraoVersaoId: "p1" };
  const eventos = [
    { ...base, eventId: "1", lastRealtimeEvidenceUtc: new Date(agora - 420_000).toISOString() },
    { ...base, eventId: "2", sentidoId: "volta", lastRealtimeEvidenceUtc: new Date(agora - 5_000).toISOString() },
    { ...base, eventId: "3", lastRealtimeEvidenceUtc: "invalido" },
    { ...base, eventId: "4", lastRealtimeEvidenceUtc: new Date(agora + 60_000).toISOString() },
  ];
  const vinculos = [{ linhaId: "A", sentidoId: "ida", padraoVersaoId: "p1", destino: "Centro" },
    { linhaId: "B", sentidoId: "ida", padraoVersaoId: "p2", destino: "Centro" }];
  assert.deepEqual(gpsMaisRecentePorLinha(eventos, vinculos, agora),
    { A: agora - 420_000, B: null });
  assert.equal(textoIdadeGps(agora - 420_000, agora), "GPS mais recente há 7 min");
  assert.equal(textoIdadeGps(null, agora), "sem horário de GPS nesta consulta");
  assert.equal(textoProximaConsulta("sucesso", agora + 12_000, agora), "próxima consulta em 12 s");
  assert.equal(textoProximaConsulta("pausado", agora + 12_000, agora), null);
  assert.equal(textoProximaConsulta("atualizando", null, agora), "consultando agora");
});

test("seletor de parada sobe o comum pro cabecalho e deixa so a diferenca no card", () => {
  const igual = { codigos: ["SV866", "838", "855"], destinos: ["Campo Grande"], modais: ["onibus"] };
  const resultado = diferenciarCandidatasSeletor([
    igual,
    { ...igual },
    { codigos: ["SV866", "838", "855", "397"], destinos: ["Campo Grande", "Candelaria"], modais: ["onibus", "brt"] },
  ]);
  assert.deepEqual(resultado.codigosComuns, ["SV866", "838", "855"]);
  assert.deepEqual(resultado.destinosComuns, ["Campo Grande"]);
  assert.deepEqual(resultado.modaisComuns, ["onibus"]);
  assert.deepEqual(resultado.itens[0], { codigos: [], destinos: [], modais: [] });
  assert.deepEqual(resultado.itens[2], { codigos: ["397"], destinos: ["Candelaria"], modais: ["brt"] });
  // Uma candidata so: tudo e comum e o card fica limpo.
  const unica = diferenciarCandidatasSeletor([igual]);
  assert.deepEqual(unica.codigosComuns, igual.codigos);
  assert.deepEqual(unica.itens[0], { codigos: [], destinos: [], modais: [] });
  assert.deepEqual(diferenciarCandidatasSeletor([]),
    { codigosComuns: [], destinosComuns: [], modaisComuns: [], itens: [] });
});

test("titulo das proximas chegadas segue o modal, nunca onibus por padrao", () => {
  assert.equal(tituloProximosVeiculos("onibus"), "Próximos ônibus");
  assert.equal(tituloProximosVeiculos("brt"), "Próximos ônibus do BRT");
  assert.equal(tituloProximosVeiculos("trem"), "Próximos trens");
  assert.equal(tituloProximosVeiculos("metro"), "Próximos metrôs");
  assert.equal(tituloProximosVeiculos("vlt"), "Próximos VLTs");
  assert.equal(tituloProximosVeiculos("barca"), "Próximas saídas");
  assert.equal(tituloProximosVeiculos("todos"), "Próximos veículos");
  assert.equal(tituloProximosVeiculos(null), "Próximos veículos");
});
