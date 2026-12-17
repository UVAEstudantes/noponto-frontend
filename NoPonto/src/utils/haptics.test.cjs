/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function carregar(mock) {
  const filename = path.join(__dirname, "haptics.ts");
  const modulo = new Module(filename, module);
  modulo.require = (id) => {
    assert.equal(id, "expo-haptics");
    return mock;
  };
  modulo._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return modulo.exports;
}

const base = {
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
};

test("tick tem intervalo minimo para nao vibrar continuo no arrasto rapido", () => {
  let selecoes = 0;
  const { hapticTick } = carregar({
    ...base,
    selectionAsync: async () => { selecoes++; },
    impactAsync: async () => {},
  });
  hapticTick();
  hapticTick();
  hapticTick();
  assert.equal(selecoes, 1);
});

test("encaixe e confirmacao usam intensidades distintas", () => {
  const impactos = [];
  const { hapticEncaixe, hapticConfirmacao } = carregar({
    ...base,
    selectionAsync: async () => {},
    impactAsync: async (estilo) => { impactos.push(estilo); },
  });
  hapticEncaixe();
  hapticConfirmacao();
  assert.deepEqual(impactos, ["light", "medium"]);
});

test("falha do aparelho sem suporte nao propaga erro", async () => {
  const rejeita = async () => { throw new Error("sem suporte"); };
  const { hapticTick, hapticEncaixe, hapticConfirmacao } = carregar({
    ...base,
    selectionAsync: rejeita,
    impactAsync: rejeita,
  });
  hapticTick();
  hapticEncaixe();
  hapticConfirmacao();
  await new Promise((resolve) => setImmediate(resolve));
});
