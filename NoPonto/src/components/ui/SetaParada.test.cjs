/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

function carregar() {
  const filename = path.join(__dirname, "SetaParada.tsx");
  const modulo = new Module(filename, module);
  const mocks = {
    react: React,
    "lucide-react-native": { ChevronLeft: "ChevronLeft", ChevronRight: "ChevronRight" },
    "./PressablePadrao": { __esModule: true, default: "PressablePadrao" },
    "../../hooks/useTema": { useTema: () => ({ cores: { iconeSecundario: "#666" } }) },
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
  return modulo.exports.default;
}

test("esquerda volta e direita avanca, com rotulo da acao", () => {
  const SetaParada = carregar();
  const voltar = () => {};
  const avancar = () => {};
  const anterior = SetaParada({ direcao: "anterior", ativo: true, onPress: voltar });
  assert.equal(anterior.props.accessibilityLabel, "Parada anterior");
  assert.equal(anterior.props.onPress, voltar);
  assert.equal(anterior.props.children.type, "ChevronLeft");
  const proxima = SetaParada({ direcao: "proxima", ativo: true, onPress: avancar });
  assert.equal(proxima.props.accessibilityLabel, "Próxima parada");
  assert.equal(proxima.props.onPress, avancar);
  assert.equal(proxima.props.children.type, "ChevronRight");
});

test("sem parada na direcao, a seta fica desabilitada", () => {
  const SetaParada = carregar();
  const arvore = SetaParada({ direcao: "proxima", ativo: false });
  assert.equal(arvore.props.disabled, true);
  assert.deepEqual(arvore.props.accessibilityState, { disabled: true });
});

test("tela de Linhas liga cada seta na acao do seu lado e mantem o arraste", () => {
  const chegada = fs.readFileSync(
    path.join(__dirname, "../linhasComponents/chegada.tsx"), "utf8");
  assert.match(chegada, /direcao === "anterior" \? podeAnterior : podeProxima/);
  assert.match(chegada, /direcao === "anterior" \? onParadaAnterior : onProximaParada/);
  assert.match(chegada, /const avancar = evento\.translationX > 50/);
  assert.match(chegada, /const voltar = evento\.translationX < -50/);
});
