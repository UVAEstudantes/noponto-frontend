/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

function carregar() {
  const filename = path.join(__dirname, "PuxarParaAtualizar.tsx");
  const modulo = new Module(filename, module);
  const mocks = {
    react: React,
    "react-native": { RefreshControl: "RefreshControl" },
    "@/src/hooks/useTema": {
      useTema: () => ({
        cores: { iconePrimario: "#111111", fundoCard: "#ffffff" },
      }),
    },
  };
  modulo.require = (id) => {
    assert.ok(id in mocks, id);
    return mocks[id];
  };
  modulo._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  return modulo.exports.ControlePuxarParaAtualizar;
}

// No Android, o ScrollView/FlatList clona o refreshControl com style
// e a lista como children. Se o controle nao repassar os dois, o
// conteudo da tela some e a aba abre vazia.
test("repassa style e children injetados pelo ScrollView no Android", () => {
  const Controle = carregar();
  const lista = React.createElement("ScrollView", null, "conteudo da tela");
  const arvore = Controle({
    atualizando: false,
    aoPuxar: () => {},
    style: { flex: 1 },
    children: lista,
  });
  assert.equal(arvore.type, "RefreshControl");
  assert.deepEqual(arvore.props.style, { flex: 1 });
  assert.equal(arvore.props.children, lista);
  assert.equal(arvore.props.refreshing, false);
});
