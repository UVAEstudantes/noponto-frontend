import assert from "node:assert/strict";
import test from "node:test";
import { formatarTempoEspera } from "./tempoEspera";

test("espera curta fica em minutos", () => {
  assert.equal(formatarTempoEspera(30), "1 min");
  assert.equal(formatarTempoEspera(12 * 60), "12 min");
  assert.equal(formatarTempoEspera(59 * 60), "59 min");
});

test("espera longa vira hora e minuto", () => {
  assert.equal(formatarTempoEspera(60 * 60), "1h");
  assert.equal(formatarTempoEspera(469 * 60), "7h49");
  assert.equal(formatarTempoEspera(494 * 60), "8h14");
  assert.equal(formatarTempoEspera(26 * 60 * 60), "1d 2h");
  assert.equal(formatarTempoEspera(null), null);
});
