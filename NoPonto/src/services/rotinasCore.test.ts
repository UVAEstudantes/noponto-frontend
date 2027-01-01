import test from "node:test";
import assert from "node:assert/strict";
import { aplicarRotina, normalizarRotina, type RotinaRota } from "./rotinasCore";

const casa = { nome: "Casa", latitude: -22.9, longitude: -43.2 };
const faculdade = { nome: "Faculdade", latitude: -22.92, longitude: -43.23 };
const rotina: RotinaRota = {
  id: "1", nome: "Faculdade", origem: casa, destino: faculdade,
  horaLocal: "06:30", dias: [1, 2, 3, 4, 5], ativa: true,
};

test("normaliza horario, dias e nome padrao pelo destino", () => {
  const normalizada = normalizarRotina({
    ...rotina, nome: "  ", horaLocal: "29:90", dias: [5, 1, 1, 9],
  });
  assert.equal(normalizada?.nome, "Para Faculdade");
  assert.equal(normalizada?.horaLocal, "08:00");
  assert.deepEqual(normalizada?.dias, [1, 5]);
  assert.equal(normalizarRotina({ ...rotina, destino: null }), null);
  assert.equal(normalizarRotina(null), null);
});

test("salvar a mesma origem e destino atualiza sem duplicar", () => {
  const lista = aplicarRotina([rotina], {
    ...rotina, id: "", nome: "Ida", horaLocal: "07:00",
  });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].id, "1");
  assert.equal(lista[0].nome, "Ida");
  const outra = aplicarRotina(lista, {
    ...rotina, id: "2", origem: faculdade, destino: casa,
  });
  assert.equal(outra.length, 2);
  assert.equal(outra[0].id, "2");
});
