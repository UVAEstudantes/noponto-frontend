import assert from "node:assert/strict";
import test from "node:test";
import { contarLinhasDoModal, limiteDoModalAtingido } from "./limiteLinhas";

const dezOnibus = Array.from({ length: 10 }, () => ({ modal: "onibus" }));

test("10 linhas de onibus nao bloqueiam barca", () => {
  assert.equal(contarLinhasDoModal(dezOnibus, "onibus"), 10);
  assert.equal(limiteDoModalAtingido(dezOnibus, "onibus"), true);
  assert.equal(limiteDoModalAtingido(dezOnibus, "barca"), false);
});

test("limite fecha no decimo do mesmo modal", () => {
  const linhas = [...dezOnibus.slice(0, 9), { modal: "barca" }];
  assert.equal(limiteDoModalAtingido(linhas, "onibus"), false);
  assert.equal(limiteDoModalAtingido([...linhas, { modal: "onibus" }], "onibus"), true);
});
