import assert from "node:assert/strict";
import test from "node:test";
import { compactarLinhaEstrutural } from "./mapRealtimeDelta";
import type { LinhaParaMostrar } from "../components/mapOSM/types";

test("trecho antes do embarque atravessa a compactacao estrutural", () => {
  // Regressao: a lista explicita de campos descartava
  // segmentosSuaves, entao o trecho cinza nunca chegava a WebView
  // e so os veiculos apareciam, sem o tracado de onde vem.
  const antes: [number, number][] = [[-22.9, -43.24], [-22.9, -43.2]];
  const linha: LinhaParaMostrar = {
    nome: "855", modal: "onibus", structureKey: "rota:0:855",
    segmentos: [[[-22.9, -43.2], [-22.9, -43.18]]],
    segmentosSuaves: [antes, [[-22.9, -43.2]]],
    paradas: [], mostrarParadas: true, posicoes: [],
  };
  const compacta = compactarLinhaEstrutural(linha);
  assert.deepEqual(compacta.segmentosSuaves, [antes]);
  assert.deepEqual(compacta.segmentos, linha.segmentos);
});

test("linha sem trecho antes nao ganha segmentosSuaves vazio", () => {
  const compacta = compactarLinhaEstrutural({
    nome: "838", segmentos: [[[-22.9, -43.2], [-22.9, -43.18]]],
  });
  assert.equal(compacta.segmentosSuaves, undefined);
});
