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

test("chegada alvo e configuracoes do percurso normalizam com padrao", () => {
  const antiga = normalizarRotina(rotina);
  assert.equal(antiga?.chegadaAlvoLocal, null);
  assert.equal(antiga?.clima, "chuva");
  assert.equal(antiga?.avisoDescer, "tresAntes");
  assert.equal(antiga?.voz, false);
  assert.equal(antiga?.notificacao, true);
  const nova = normalizarRotina({
    ...rotina, chegadaAlvoLocal: "08:00", margemMinutos: 99,
    clima: "tudo", avisoDescer: "descida", voz: true,
    notificacao: false,
  });
  assert.equal(nova?.chegadaAlvoLocal, "08:00");
  assert.equal(nova?.margemMinutos, 60);
  assert.equal(nova?.clima, "tudo");
  assert.equal(nova?.avisoDescer, "descida");
  assert.equal(nova?.voz, true);
  assert.equal(nova?.notificacao, false);
  assert.equal(
    normalizarRotina({ ...rotina, chegadaAlvoLocal: "99:99" })
      ?.chegadaAlvoLocal, null);
});

test("vozModo guia completo e migracao do voz antigo", () => {
  assert.equal(normalizarRotina({ ...rotina, vozModo: "guia" })?.vozModo, "guia");
  assert.equal(normalizarRotina({ ...rotina, vozModo: "veiculos" })?.voz, true);
  assert.equal(normalizarRotina({ ...rotina, voz: true })?.vozModo, "tudo");
  assert.equal(normalizarRotina(rotina)?.vozModo, "desligada");
});
