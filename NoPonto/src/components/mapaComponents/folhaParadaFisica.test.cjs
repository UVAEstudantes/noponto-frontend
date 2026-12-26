/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function carregar() {
  const filename = path.join(__dirname, "folhaParadaFisica.ts");
  const modulo = new Module(filename, module);
  modulo._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return modulo.exports;
}

const { decidirDestinoFolha, alturaComRubberBand, alturaDoDestino,
  correspondeFiltroLinha,
  RUBBER_ACIMA_PX, RUBBER_ABAIXO_PX } = carregar();

// Alturas tipicas de um aparelho alto: peek de 260 e expandida de 620.
const alturas = { recolhida: 260, expandida: 620 };

test("soltar sem velocidade encaixa no snap mais perto", () => {
  assert.equal(decidirDestinoFolha(260, 0, alturas), "recolhida");
  assert.equal(decidirDestinoFolha(620, 0, alturas), "expandida");
  assert.equal(decidirDestinoFolha(450, 0, alturas), "expandida");
  assert.equal(decidirDestinoFolha(430, 0, alturas), "recolhida");
  assert.equal(decidirDestinoFolha(180, 0, alturas), "recolhida");
  assert.equal(decidirDestinoFolha(120, 0, alturas), "fechada");
});

test("flick para cima expande sem arrastar ate a metade", () => {
  // De 300px, metade do caminho seria 440; o flick decide antes.
  assert.equal(decidirDestinoFolha(300, -1000, alturas), "expandida");
  assert.equal(decidirDestinoFolha(300, -200, alturas), "recolhida");
});

test("flick para baixo recolhe a expandida e fecha a recolhida", () => {
  assert.equal(decidirDestinoFolha(560, 1200, alturas), "recolhida");
  assert.equal(decidirDestinoFolha(220, 800, alturas), "fechada");
  assert.equal(decidirDestinoFolha(220, 100, alturas), "recolhida");
});

test("flick forte da expandida recolhe, nao fecha direto", () => {
  assert.equal(decidirDestinoFolha(620, 2500, alturas), "recolhida");
});

test("arrastar abaixo da recolhida fecha ao passar da metade do peek", () => {
  assert.equal(decidirDestinoFolha(131, 0, alturas), "recolhida");
  assert.equal(decidirDestinoFolha(129, 0, alturas), "fechada");
});

test("rubber-band e identidade dentro do intervalo util", () => {
  assert.equal(alturaComRubberBand(0, alturas), 0);
  assert.equal(alturaComRubberBand(260, alturas), 260);
  assert.equal(alturaComRubberBand(620, alturas), 620);
});

test("rubber-band resiste acima da expandida com teto", () => {
  const pouco = alturaComRubberBand(660, alturas);
  assert.ok(pouco > 620 && pouco < 660);
  assert.equal(alturaComRubberBand(2000, alturas), 620 + RUBBER_ACIMA_PX);
});

test("rubber-band resiste abaixo de fechada com teto", () => {
  const pouco = alturaComRubberBand(-40, alturas);
  assert.ok(pouco < 0 && pouco > -40);
  assert.equal(alturaComRubberBand(-2000, alturas), -RUBBER_ABAIXO_PX);
});

test("alturaDoDestino cobre os tres destinos", () => {
  assert.equal(alturaDoDestino("fechada", alturas), 0);
  assert.equal(alturaDoDestino("recolhida", alturas), 260);
  assert.equal(alturaDoDestino("expandida", alturas), 620);
});

test("filtro de chip casa por codigo ou linhaId, sem confundir SV866 com 866", () => {
  const filtro = { linhaId: "onibus:SV866", codigo: "SV866" };
  assert.equal(correspondeFiltroLinha(null, [{ codigo: "838" }]), true);
  assert.equal(correspondeFiltroLinha(filtro, [{ codigo: "SV866" }]), true);
  assert.equal(correspondeFiltroLinha(filtro, [{ codigo: "866" }]), false);
  assert.equal(
    correspondeFiltroLinha(filtro, [{ linhaId: "onibus:SV866", codigo: "866" }]),
    true,
  );
  assert.equal(correspondeFiltroLinha(filtro, [{ codigo: "855" }]), false);
});
