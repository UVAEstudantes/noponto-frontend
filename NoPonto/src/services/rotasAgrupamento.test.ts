import assert from "node:assert/strict";
import test from "node:test";
import { agruparRotas, nomeLinhaLegivel, proximidadeAoEmbarque } from "./rotasAgrupamento";
import type { RotaPlanejada } from "./rotasApi";

const rota = (codigo: string, ajustes: Partial<RotaPlanejada> = {}): RotaPlanejada => ({
  baldeacoes: 0, tarifa: 4.7, tempoTotalMinutos: 40, tempoCaminhadaMinutos: 6,
  tempoEsperaMinutos: 5,
  pernas: [{ linhaCodigo: codigo, modal: "onibus", sentidoNome: "Centro",
    embarque: { id: "p1", nome: "Rua A", latitude: -22.9, longitude: -43.2 },
    desembarque: { id: "p2", nome: "Rua B", latitude: -22.91, longitude: -43.21 },
    tempoViagemMinutos: 29, tempoEsperaMinutos: 5, tarifa: 4.7 }],
  ...ajustes,
});

test("linhas equivalentes no mesmo embarque viram um card so", () => {
  const grupos = agruparRotas([rota("838"), rota("866"), rota("SV866"), rota("884")]);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].pernaVariavel, 0);
  assert.deepEqual(grupos[0].alternativas.map((a) => a.rota.pernas?.[0].linhaCodigo),
    ["838", "866", "SV866", "884"]);
});

test("principal e a de veiculo mais perto do embarque", () => {
  const grupos = agruparRotas([rota("838"), rota("884")], { "0": 9, "1": 2 });
  assert.deepEqual(grupos[0].alternativas.map((a) => a.indice), [1, 0]);
});

test("sem tempo real, principal e a de menor espera", () => {
  const grupos = agruparRotas([
    rota("838", { tempoTotalMinutos: 47, tempoEsperaMinutos: 12,
      pernas: [{ ...rota("838").pernas![0], tempoEsperaMinutos: 12 }] }),
    rota("884"),
  ]);
  assert.equal(grupos[0].alternativas[0].rota.pernas?.[0].linhaCodigo, "884");
});

test("nao agrupa mudando ponto, valor, modal ou tempo relevante", () => {
  const outraParada = rota("866");
  outraParada.pernas![0].embarque = { id: "p9", nome: "Rua Z", latitude: -22.95, longitude: -43.25 };
  assert.equal(agruparRotas([rota("838"), outraParada]).length, 2);
  assert.equal(agruparRotas([rota("838"), rota("866", { tarifa: 9.4 })]).length, 2);
  assert.equal(agruparRotas([rota("838"), rota("866", { tempoTotalMinutos: 75 })]).length, 2);
  const outroModal = rota("22");
  outroModal.pernas![0].modal = "brt";
  assert.equal(agruparRotas([rota("838"), outroModal]).length, 2);
});

test("nomes de linha em linguagem comum, sem mudar codigo comum", () => {
  assert.equal(nomeLinhaLegivel("TREM-SANTA-CRUZ"), "Trem Santa Cruz");
  assert.equal(nomeLinhaLegivel("METRO-LINHA-1"), "Metrô Linha 1");
  assert.equal(nomeLinhaLegivel("BRT-22"), "BRT 22");
  assert.equal(nomeLinhaLegivel("838"), "838");
  assert.equal(nomeLinhaLegivel("SV866"), "SV866");
});

test("proximidade ignora veiculo que ja passou do embarque", () => {
  const perna = { ...rota("838").pernas![0],
    geometria: [{ latitude: -22.9, longitude: -43.22 },
      { latitude: -22.9, longitude: -43.2 }, { latitude: -22.9, longitude: -43.18 }] };
  const chegando = proximidadeAoEmbarque(perna,
    [{ latitude: -22.9, longitude: -43.21, direcao: 90, velocidade: 30 }]);
  assert.ok(chegando != null && chegando > 1 && chegando < 3);
  assert.equal(proximidadeAoEmbarque(perna,
    [{ latitude: -22.9, longitude: -43.19, direcao: 90, velocidade: 30 }]), null);
  assert.equal(proximidadeAoEmbarque(perna,
    [{ latitude: -22.9, longitude: -43.21, direcao: 270, velocidade: 30 }]), null);
});
