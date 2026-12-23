import assert from "node:assert/strict";
import test from "node:test";
import { adaptarVeiculosBarca } from "./barcasVeiculos";

const agora = Date.parse("2026-12-22T23:02:00-03:00");
const arariboia = {
  ordem: "estimado:BARCA-ARARIBOIA:202612230200",
  codigoLinha: "BARCA-ARARIBOIA",
  tipoRota: "barca" as const,
  linhaId: "linha-1",
  sentidoId: "sentido-1",
  padraoVersaoId: "versao-1",
  latitude: -22.89,
  longitude: -43.12,
  velocidade: 18,
  timestampGps: "2026-12-23T02:02:00Z",
  timestampServidor: "2026-12-23T02:02:00Z",
  bearing: 95,
  posicaoNaRota: 0.4,
};

test("barca estimada vira veiculo do mapa rotulado pela grade", () => {
  const [veiculo] = adaptarVeiculosBarca([arariboia], new Set(["BARCA-ARARIBOIA"]), agora);
  assert.equal(veiculo.linha, "BARCA-ARARIBOIA");
  assert.equal(veiculo.tipoRota, "barca");
  assert.equal(veiculo.fontePosicao, "ScheduledEstimated");
  assert.equal(veiculo.statusFonte, "Programado");
  assert.equal(veiculo.direcao, 95);
  assert.equal(veiculo.padraoVersaoId, "versao-1");
});

test("so entram linhas visiveis e posicoes validas", () => {
  const veiculos = adaptarVeiculosBarca([
    arariboia,
    { ...arariboia, ordem: "estimado:BARCA-PAQUETA:1", codigoLinha: "BARCA-PAQUETA" },
    { ...arariboia, ordem: "", codigoLinha: "BARCA-ARARIBOIA" },
    { ...arariboia, ordem: "x", latitude: Number.NaN },
  ], new Set(["BARCA-ARARIBOIA"]), agora);
  assert.equal(veiculos.length, 1);
  assert.deepEqual(adaptarVeiculosBarca(null, new Set(["BARCA-ARARIBOIA"]), agora), []);
});

test("timestamp do servidor a frente do aparelho nao descarta a barca", () => {
  const [veiculo] = adaptarVeiculosBarca(
    [{ ...arariboia, timestampGps: new Date(agora + 30_000).toISOString() }],
    new Set(["BARCA-ARARIBOIA"]),
    agora,
  );
  assert.equal(veiculo.timestamp, agora);
});
