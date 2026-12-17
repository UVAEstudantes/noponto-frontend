const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const filename = path.join(__dirname, "tutorialExample.ts");
const m = new Module(filename, module);
m._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  filename,
);
const {
  EXEMPLO_PADRAO,
  ehLinhaNoturna,
  horarioNoturno,
  escolherCodigoExemplo,
  buscarExemploProximo,
} = m.exports;

test("exemplo padrao segue sendo a linha fixa de reserva", () => {
  assert.equal(EXEMPLO_PADRAO.codigo, "838");
  assert.equal(EXEMPLO_PADRAO.paradaNome, null);
});

test("SN so e preferida no horario noturno", () => {
  assert.equal(ehLinhaNoturna("SN884"), true);
  assert.equal(ehLinhaNoturna("884"), false);
  assert.equal(horarioNoturno(23), true);
  assert.equal(horarioNoturno(2), true);
  assert.equal(horarioNoturno(22), false);
  assert.equal(horarioNoturno(12), false);
  assert.equal(escolherCodigoExemplo(["SN884", "884"], 15), "884");
  assert.equal(escolherCodigoExemplo(["884", "SN884"], 23), "SN884");
  assert.equal(escolherCodigoExemplo(["884", "SN884"], 1), "SN884");
});

test("sem linha preferida usa a primeira valida e ignora lixo", () => {
  assert.equal(escolherCodigoExemplo(["SN884"], 15), "SN884");
  assert.equal(escolherCodigoExemplo(["", "  ", "abc"], 15), null);
  assert.equal(escolherCodigoExemplo([], 23), null);
  assert.equal(escolherCodigoExemplo([" sv476 "], 10), "SV476");
});

test("busca usa a parada mais proxima com linha utilizavel", async () => {
  const chamadas = [];
  const consultar = async (endpoint, params) => {
    chamadas.push([endpoint, params]);
    if (endpoint === "/paradas/proximas")
      return [
        { paradaId: "longe", nome: "Parada Longe", distanciaMetros: 900 },
        { paradaId: "perto", nome: "Parada Perto", distanciaMetros: 120 },
        { paradaId: "sem-linha", nome: "Parada Vazia", distanciaMetros: 60 },
      ];
    if (endpoint === "/paradas/sem-linha/linhas") return [];
    if (endpoint === "/paradas/perto/linhas")
      return [{ codigo: "SN884" }, { codigo: "884" }];
    throw new Error("endpoint inesperado " + endpoint);
  };
  const exemplo = await buscarExemploProximo(
    { latitude: -22.9, longitude: -43.2 },
    consultar,
    15,
  );
  assert.deepEqual(exemplo, {
    codigo: "884",
    paradaNome: "Parada Perto",
    distanciaMetros: 120,
  });
  assert.deepEqual(chamadas[0], [
    "/paradas/proximas",
    { lat: -22.9, lng: -43.2, raio: 1500 },
  ]);
});

test("falha de rede ou resposta vazia devolve null sem travar", async () => {
  const posicao = { latitude: -22.9, longitude: -43.2 };
  assert.equal(
    await buscarExemploProximo(posicao, async () => {
      throw new Error("offline");
    }),
    null,
  );
  assert.equal(await buscarExemploProximo(posicao, async () => []), null);
  assert.equal(
    await buscarExemploProximo(posicao, async () => ({ inesperado: true })),
    null,
  );
});
