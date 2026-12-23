import assert from "node:assert/strict";
import test from "node:test";
import { intervaloDaGrade } from "./gradeHorarios";

const saidas = (...horas: string[]) => horas.map((h) => `2026-12-23T${h}:00Z`);

test("intervalo mostra a faixa tipica da grade", () => {
  assert.equal(intervaloDaGrade(saidas("05:40", "06:00", "06:15", "06:30", "06:50")), "15 min–20 min");
});

test("pausa longa nao vira intervalo", () => {
  assert.equal(intervaloDaGrade(saidas("06:30", "06:50", "07:10", "11:40", "16:00", "16:20", "16:40")), "20 min");
});

test("grade esparsa em hora e minuto", () => {
  assert.equal(intervaloDaGrade(saidas("05:10", "06:30", "08:10")), "1h20–1h40");
});

test("sem saidas suficientes nao inventa intervalo", () => {
  assert.equal(intervaloDaGrade(saidas("05:10")), null);
  assert.equal(intervaloDaGrade([]), null);
});
