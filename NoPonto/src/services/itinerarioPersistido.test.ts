import test from "node:test";
import assert from "node:assert/strict";
import {
  itinerarioPersistido,
  lerMapaItinerarioLinha,
  montarItinerarioLinha,
  salvarMapaItinerarioLinha,
  type MapaItinerarioLinha,
} from "./itinerarioPersistido";
import type { ItinerarioPadraoVersaoV2 } from "../types/estruturaV2";

function storageMemoria() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: async (k: string) => map.get(k) ?? null,
      setItem: async (k: string, v: string) => { map.set(k, v); },
      removeItem: async (k: string) => { map.delete(k); },
      getAllKeys: async () => [...map.keys()],
    },
  };
}

test("persiste por versão, recupera corrupção e limita versões", async () => {
  const { map, storage } = storageMemoria();
  const valid = (v: unknown): v is { id: string } => !!v && typeof v === "object" && "id" in v;
  let calls = 0;
  const load = async () => { calls++; return { id: "v1" }; };
  await itinerarioPersistido(storage, "v1", load, valid);
  await itinerarioPersistido(storage, "v1", load, valid);
  assert.equal(calls, 1);
  map.set("@itinerario-versao:v1:v1", "corrupto");
  assert.deepEqual(await itinerarioPersistido(storage, "v1", load, valid), { id: "v1" });
  assert.equal(calls, 2);
  for (let i = 0; i < 40; i++) await itinerarioPersistido(storage, String(i), load, valid);
  assert.equal(map.size, 24);
});

const mapaExemplo: MapaItinerarioLinha = {
  linhaId: "linha-1",
  codigo: "838",
  modal: "onibus",
  terminaisOficiais: ["Terminal Campo Grande", "Centro"],
  salvoEm: 1000,
  escolhas: [
    { sentidoId: "s1", padraoOperacionalId: "p1", padraoVersaoId: "v1", rotulo: "Ida" },
    { sentidoId: "s2", padraoOperacionalId: "p2", padraoVersaoId: "v2", rotulo: "Volta" },
  ],
};

test("mapa da linha: roundtrip e descarte de corrompido ou de outra linha/modal", async () => {
  const { map, storage } = storageMemoria();
  assert.equal(await lerMapaItinerarioLinha(storage, "linha-1", "838", "onibus"), null);
  await salvarMapaItinerarioLinha(storage, mapaExemplo);
  assert.deepEqual(
    await lerMapaItinerarioLinha(storage, "linha-1", "838", "onibus"),
    mapaExemplo,
  );
  // Código/modal diferentes do pedido: não serve e é apagado.
  assert.equal(await lerMapaItinerarioLinha(storage, "linha-1", "999", "onibus"), null);
  assert.equal(map.size, 0);
  await salvarMapaItinerarioLinha(storage, mapaExemplo);
  assert.equal(await lerMapaItinerarioLinha(storage, "linha-1", "838", "brt"), null);
  assert.equal(map.size, 0);
  map.set("@itinerario-linha:v1:linha-1", "{quebrado");
  assert.equal(await lerMapaItinerarioLinha(storage, "linha-1", "838", "onibus"), null);
  assert.equal(map.size, 0);
  // Mapa inválido não é gravado.
  await salvarMapaItinerarioLinha(storage, { ...mapaExemplo, escolhas: [] });
  assert.equal(map.size, 0);
});

test("mapa da linha: poda mantém os 24 mais recentes", async () => {
  const { map, storage } = storageMemoria();
  for (let i = 0; i < 30; i++) {
    await salvarMapaItinerarioLinha(storage, {
      ...mapaExemplo,
      linhaId: `linha-${i}`,
      salvoEm: 1000 + i,
    });
  }
  assert.equal(map.size, 24);
  assert.equal(await lerMapaItinerarioLinha(storage, "linha-0", "838", "onibus"), null);
  assert.ok(await lerMapaItinerarioLinha(storage, "linha-29", "838", "onibus"));
});

function estrutura(versaoId: string, terminal: string): ItinerarioPadraoVersaoV2 {
  return {
    linhaId: "linha-1",
    codigoLinha: "838",
    nomeLinha: "838",
    sentidoId: versaoId === "v1" ? "s1" : "s2",
    nomeSentido: "forward",
    padraoOperacionalId: versaoId === "v1" ? "p1" : "p2",
    chavePadrao: "chave",
    tipoServico: "regular",
    padraoVersaoId: versaoId,
    numeroVersao: 1,
    topologia: "linear",
    comprimentoMetros: 1000,
    ehVersaoAtual: true,
    geometria: { tipo: "LineString", coordenadas: [[-43.5, -22.9], [-43.4, -22.8]] },
    ocorrencias: [
      {
        ocorrenciaId: `${versaoId}-2`, ordem: 2, paradaId: "parada-b",
        codigoParada: "B", nome: terminal, latitude: -22.8, longitude: -43.4,
        posicaoLinha: 1,
      },
      {
        ocorrenciaId: `${versaoId}-1`, ordem: 1, paradaId: "parada-a",
        codigoParada: "A", nome: "Origem", latitude: -22.9, longitude: -43.5,
        posicaoLinha: 0,
      },
    ],
  };
}

test("montarItinerarioLinha: monta do mapa e rejeita estrutura ausente ou trocada", () => {
  const itinerario = montarItinerarioLinha(mapaExemplo, [
    estrutura("v1", "Centro"),
    estrutura("v2", "Terminal Campo Grande"),
  ]);
  assert.ok(itinerario);
  assert.equal(itinerario.linha, "838");
  assert.deepEqual(itinerario.terminaisOficiais, mapaExemplo.terminaisOficiais);
  assert.deepEqual(itinerario.segmentos[0], [[-22.9, -43.5], [-22.8, -43.4]]);
  assert.equal(itinerario.padroesV2?.length, 2);
  assert.equal(itinerario.padroesV2?.[0].sentidoNome, "Centro");
  assert.equal(itinerario.padroesV2?.[0].paradas[0].paradaId, "parada-a");
  // Paradas repetidas entre padrões entram uma vez só.
  assert.equal(itinerario.paradas?.length, 2);
  assert.equal(itinerario.incluiParadas, true);

  assert.equal(montarItinerarioLinha(mapaExemplo, [estrutura("v1", "Centro"), null]), null);
  assert.equal(
    montarItinerarioLinha(mapaExemplo, [estrutura("v2", "X"), estrutura("v1", "Y")]),
    null,
  );
  const semGeometria = estrutura("v1", "Centro");
  semGeometria.geometria = { tipo: "LineString", coordenadas: [] };
  assert.equal(
    montarItinerarioLinha(mapaExemplo, [semGeometria, estrutura("v2", "Y")]),
    null,
  );
});
