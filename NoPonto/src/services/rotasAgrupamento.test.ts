import assert from "node:assert/strict";
import test from "node:test";
import {
  agruparRotas, aplicarAlternativas, chaveAlternativa,
  nomeLinhaLegivel, proximidadeAoEmbarque,
} from "./rotasAgrupamento";
import type { PernaRota, RotaPlanejada } from "./rotasApi";

const perna = (codigo: string, ajustes: Partial<PernaRota> = {}): PernaRota => ({
  linhaCodigo: codigo, modal: "onibus", sentidoNome: "Centro",
  embarque: { id: "p1", nome: "Rua A", latitude: -22.9, longitude: -43.2 },
  desembarque: { id: "p2", nome: "Rua B", latitude: -22.91, longitude: -43.21 },
  tempoViagemMinutos: 29, tempoEsperaMinutos: 5, tarifa: 4.7, ...ajustes,
});
const rota = (codigo: string, ajustes: Partial<RotaPlanejada> = {}): RotaPlanejada => ({
  baldeacoes: 0, tarifa: 4.7, tempoTotalMinutos: 40, tempoCaminhadaMinutos: 6,
  tempoEsperaMinutos: 5, tempoViagemMinutos: 29,
  pernas: [perna(codigo)], ...ajustes,
});
const codigos = (grupo: ReturnType<typeof agruparRotas>[number]) =>
  grupo.pernasVariaveis[0]?.alternativas.map((a) => a.codigo);

test("alternativas do backend viram chips do mesmo card", () => {
  const comAlternativas = rota("838", { pernas: [perna("838", {
    linhaNomeExibicao: "Ônibus 838",
    alternativas: [perna("866"), perna("SV866"), perna("884")] })] });
  const grupos = agruparRotas([comAlternativas]);
  assert.equal(grupos.length, 1);
  assert.deepEqual(codigos(grupos[0]), ["838", "866", "SV866", "884"]);
});

test("principal e a de veiculo mais perto do embarque", () => {
  const comAlternativas = rota("838", { pernas: [perna("838", {
    alternativas: [perna("884")] })] });
  const grupos = agruparRotas([comAlternativas], {
    [chaveAlternativa(0, 0, "838")]: 9, [chaveAlternativa(0, 0, "884")]: 2 });
  assert.deepEqual(codigos(grupos[0]), ["884", "838"]);
  assert.equal(aplicarAlternativas(grupos[0], {}).pernas?.[0].linhaCodigo, "884");
});

test("trocar alternativa ajusta tempo total por viagem + espera", () => {
  const comAlternativas = rota("838", { pernas: [perna("838", {
    alternativas: [perna("884", { tempoViagemMinutos: 33, tempoEsperaMinutos: 2 })] })] });
  const grupo = agruparRotas([comAlternativas])[0];
  const trocada = aplicarAlternativas(grupo, { 0: "884" });
  assert.equal(trocada.tempoTotalMinutos, 41);
  assert.equal(trocada.tempoEsperaMinutos, 2);
  assert.equal(trocada.tempoViagemMinutos, 33);
});

test("fallback agrupa opcoes antigas equivalentes num card so", () => {
  const grupos = agruparRotas([rota("838"), rota("866"), rota("SV866"), rota("884")]);
  assert.equal(grupos.length, 1);
  assert.deepEqual(codigos(grupos[0]), ["838", "866", "SV866", "884"]);
});

test("fallback sem tempo real ordena pela menor espera", () => {
  const grupos = agruparRotas([
    rota("838", { tempoTotalMinutos: 47, tempoEsperaMinutos: 12,
      pernas: [perna("838", { tempoEsperaMinutos: 12 })] }),
    rota("884"),
  ]);
  assert.equal(codigos(grupos[0])?.[0], "884");
});

test("fallback nao agrupa mudando ponto, valor, modal ou tempo relevante", () => {
  const outraParada = rota("866", { pernas: [perna("866", {
    embarque: { id: "p9", nome: "Rua Z", latitude: -22.95, longitude: -43.25 } })] });
  assert.equal(agruparRotas([rota("838"), outraParada]).length, 2);
  assert.equal(agruparRotas([rota("838"), rota("866", { tarifa: 9.4 })]).length, 2);
  assert.equal(agruparRotas([rota("838"), rota("866", { tempoTotalMinutos: 75 })]).length, 2);
  const outroModal = rota("22", { pernas: [perna("22", { modal: "brt" })] });
  assert.equal(agruparRotas([rota("838"), outroModal]).length, 2);
});

test("nomes de linha em linguagem comum, sem mudar codigo comum", () => {
  assert.equal(nomeLinhaLegivel("TREM-SANTA-CRUZ"), "Trem Santa Cruz");
  assert.equal(nomeLinhaLegivel("METRO-LINHA-1"), "Metrô Linha 1");
  assert.equal(nomeLinhaLegivel("BRT-22"), "BRT 22");
  assert.equal(nomeLinhaLegivel("838"), "838");
  assert.equal(nomeLinhaLegivel("SV866"), "SV866");
});

test("proximidade mede quem vem pelo trecho antes do embarque", () => {
  // Embarque em -43.2; trecho principal vai para leste e o trecho
  // antes vem de oeste. Veiculo a ~3 km a oeste, vindo: sem o
  // trecho antes ele ficava longe do principal e nao contava.
  const pernaGeo = perna("855", {
    geometriaAntesEmbarque: [{ latitude: -22.9, longitude: -43.24 },
      { latitude: -22.9, longitude: -43.22 }, { latitude: -22.9, longitude: -43.2 }],
    geometria: [{ latitude: -22.9, longitude: -43.2 },
      { latitude: -22.9, longitude: -43.18 }] });
  const vindo = proximidadeAoEmbarque(pernaGeo,
    [{ latitude: -22.9, longitude: -43.23, direcao: 90, velocidade: 30 }]);
  assert.ok(vindo != null && vindo > 5 && vindo < 7.5);
  // Quem ja passou do embarque continua fora, mesmo com o antes.
  assert.equal(proximidadeAoEmbarque(pernaGeo,
    [{ latitude: -22.9, longitude: -43.19, direcao: 90, velocidade: 30 }]), null);
  // Sem o trecho antes (backend antigo), o mesmo veiculo nao conta.
  assert.equal(proximidadeAoEmbarque(perna("855", { geometria: pernaGeo.geometria }),
    [{ latitude: -22.9, longitude: -43.23, direcao: 90, velocidade: 30 }]), null);
});

test("alternativa trocada mantem o trecho antes do embarque dela", () => {
  const antes = [{ latitude: -22.9, longitude: -43.22 },
    { latitude: -22.9, longitude: -43.2 }];
  const comAlternativas = rota("838", { pernas: [perna("838", {
    alternativas: [perna("884", { geometriaAntesEmbarque: antes })] })] });
  const trocada = aplicarAlternativas(agruparRotas([comAlternativas])[0], { 0: "884" });
  assert.deepEqual(trocada.pernas?.[0].geometriaAntesEmbarque, antes);
});

test("proximidade ignora veiculo que ja passou do embarque", () => {
  const pernaGeo = perna("838", {
    geometria: [{ latitude: -22.9, longitude: -43.22 },
      { latitude: -22.9, longitude: -43.2 }, { latitude: -22.9, longitude: -43.18 }] });
  const chegando = proximidadeAoEmbarque(pernaGeo,
    [{ latitude: -22.9, longitude: -43.21, direcao: 90, velocidade: 30 }]);
  assert.ok(chegando != null && chegando > 1 && chegando < 3);
  assert.equal(proximidadeAoEmbarque(pernaGeo,
    [{ latitude: -22.9, longitude: -43.19, direcao: 90, velocidade: 30 }]), null);
  assert.equal(proximidadeAoEmbarque(pernaGeo,
    [{ latitude: -22.9, longitude: -43.21, direcao: 270, velocidade: 30 }]), null);
});
