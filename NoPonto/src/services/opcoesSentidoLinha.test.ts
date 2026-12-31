import assert from "node:assert/strict";
import test from "node:test";
import type { PadraoLinhaV2, Parada } from "../types/transporte";
import { agruparOpcoesSentido, opcaoSentidoDoPercurso } from "./opcoesSentidoLinha";

const parada = (nome: string, ordem: number): Parada => ({
  paradaId: `${nome}-${ordem}`, nome, ordem,
  latitude: 0, longitude: 0, posicaoLinha: ordem,
});

const padrao = (
  id: string, sentidoId: string, rotulo: string, sentidoNome: string,
  paradas: string[],
): PadraoLinhaV2 => ({
  sentidoId, sentidoNome, padraoOperacionalId: id, padraoVersaoId: id,
  rotulo, segmentoIndice: 0, paradas: paradas.map(parada),
});

// BRT 22: ida e volta, cada sentido com embarque em duas plataformas
// do mesmo terminal e as mesmas paradas depois disso.
const brt22 = [
  padrao("ida-a16", "ida", "Terminal Jardim Oceânico", "Terminal Jardim Oceânico", [
    "Terminal Alvorada :: Plataforma A16", "Barra Shopping", "Terminal Jardim Oceânico",
  ]),
  padrao("ida-a18", "ida", "Terminal Jardim Oceânico", "Terminal Jardim Oceânico", [
    "Terminal Alvorada :: Plataforma A18", "Barra Shopping", "Terminal Jardim Oceânico",
  ]),
  padrao("volta-a16", "volta", "Terminal Alvorada", "Terminal Alvorada", [
    "Terminal Jardim Oceânico :: Plataforma A16", "Barra Shopping", "Terminal Alvorada",
  ]),
  padrao("volta-a18", "volta", "Terminal Alvorada", "Terminal Alvorada", [
    "Terminal Jardim Oceânico :: Plataforma A18", "Barra Shopping", "Terminal Alvorada",
  ]),
];

test("quatro variantes de embarque viram dois sentidos com detalhe dentro", () => {
  const opcoes = agruparOpcoesSentido(brt22);
  assert.equal(opcoes.length, 2);
  assert.deepEqual(opcoes.map((opcao) => opcao.label), [
    "Terminal Jardim Oceânico", "Terminal Alvorada",
  ]);
  assert.deepEqual(opcoes[0].embarques.map((embarque) => embarque.label), [
    "Plataforma A16", "Plataforma A18",
  ]);
  assert.deepEqual(opcoes[1].embarques.map((embarque) => embarque.padraoVersaoId), [
    "volta-a16", "volta-a18",
  ]);
  assert.equal(opcoes[0].embarqueTitulo, "Embarque");
});

test("sentido escolhido encontra a variante de embarque selecionada", () => {
  const opcoes = agruparOpcoesSentido(brt22);
  const escolhido = opcaoSentidoDoPercurso(opcoes, "ida-a18", "ida");
  assert.equal(escolhido?.sentido.label, "Terminal Jardim Oceânico");
  assert.equal(escolhido?.embarque.label, "Plataforma A18");
  assert.equal(opcaoSentidoDoPercurso(opcoes, null, "ida"), null);
});

test("expresso e parador com paradas diferentes nao sao agrupados", () => {
  const opcoes = agruparOpcoesSentido([
    padrao("expresso", "ida", "Terminal Alvorada", "Terminal Alvorada", [
      "Terminal Jardim Oceânico :: Plataforma A16", "Terminal Alvorada",
    ]),
    padrao("parador", "ida", "Terminal Alvorada", "Terminal Alvorada", [
      "Terminal Jardim Oceânico :: Plataforma A18", "Barra Shopping", "Terminal Alvorada",
    ]),
  ]);
  assert.equal(opcoes.length, 2);
  assert.ok(opcoes.every((opcao) => opcao.embarques.length === 1));
});

test("plataforma solta no rotulo vira detalhe, nao outro sentido", () => {
  const opcoes = agruparOpcoesSentido([
    padrao("a16", "ida", "Terminal Jardim Oceânico A16", "Terminal Jardim Oceânico", [
      "Terminal Alvorada", "Terminal Jardim Oceânico",
    ]),
    padrao("a18", "ida", "Terminal Jardim Oceânico A18", "Terminal Jardim Oceânico", [
      "Terminal Alvorada", "Terminal Jardim Oceânico",
    ]),
  ]);
  assert.equal(opcoes.length, 1);
  assert.equal(opcoes[0].label, "Terminal Jardim Oceânico");
  assert.deepEqual(opcoes[0].embarques.map((embarque) => embarque.label), [
    "Plataforma A16", "Plataforma A18",
  ]);
});

test("repeticao exata sai e linha comum segue com ida e volta", () => {
  const ida = padrao("ida", "ida", "Centro", "Centro", ["Bairro", "Centro"]);
  const volta = padrao("volta", "volta", "Bairro", "Bairro", ["Centro", "Bairro"]);
  const opcoes = agruparOpcoesSentido([ida, ida, volta]);
  assert.deepEqual(opcoes.map((opcao) => [opcao.label, opcao.embarques.length]), [
    ["Centro", 1], ["Bairro", 1],
  ]);
});
