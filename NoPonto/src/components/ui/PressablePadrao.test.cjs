/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

function carregar() {
  const filename = path.join(__dirname, "PressablePadrao.tsx");
  const modulo = new Module(filename, module);
  let pressionado = false;
  const react = {
    ...React,
    useState: () => [
      pressionado,
      (valor) => {
        pressionado = typeof valor === "function" ? valor(pressionado) : valor;
      },
    ],
  };
  const mocks = { react, "react-native": { Pressable: "Pressable" } };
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
  const componente = modulo.exports.default;
  return (props) => componente.render(props, null);
}

test("style entregue e objeto (NativeWind mescla o className) e pressed entra no toque", () => {
  const render = carregar();
  const props = { className: "h-12 flex-1", style: { borderRadius: 12 }, children: "ok" };
  let arvore = render(props);
  assert.equal(arvore.type, "Pressable");
  assert.equal(arvore.props.className, "h-12 flex-1");
  assert.deepEqual(arvore.props.android_ripple, { color: "rgba(128,128,128,0.16)" });
  assert.deepEqual(arvore.props.style, { borderRadius: 12 });
  arvore.props.onPressIn({});
  arvore = render(props);
  assert.deepEqual(arvore.props.style, [
    { borderRadius: 12 },
    { opacity: 0.82 },
    { transform: [{ scale: 0.985 }] },
  ]);
  arvore.props.onPressOut({});
  arvore = render(props);
  assert.deepEqual(arvore.props.style, { borderRadius: 12 });
});

test("ripple proprio, semEscala e semRipple sao respeitados", () => {
  const render = carregar();
  const proprio = render({ android_ripple: { color: "red", borderless: true } });
  assert.deepEqual(proprio.props.android_ripple, { color: "red", borderless: true });
  const linhaProps = { semEscala: true, style: { flex: 1 } };
  render(linhaProps).props.onPressIn({});
  assert.deepEqual(render(linhaProps).props.style, [
    { flex: 1 },
    { opacity: 0.82 },
    null,
  ]);
  assert.equal(render({ semRipple: true }).props.android_ripple, undefined);
});

test("desabilitado nao mostra ripple nem pressed e style-funcao recebe o estado", () => {
  const render = carregar();
  const props = {
    disabled: true,
    style: ({ pressed }) => ({ opacity: pressed ? 0.5 : 1 }),
  };
  const arvore = render(props);
  assert.equal(arvore.props.android_ripple, undefined);
  assert.deepEqual(arvore.props.style, { opacity: 1 });
  arvore.props.onPressIn({});
  assert.deepEqual(render(props).props.style, { opacity: 0.5 });
});

test("onPressIn e onPressOut do chamador continuam chamados", () => {
  const render = carregar();
  const eventos = [];
  const arvore = render({
    onPressIn: () => eventos.push("in"),
    onPressOut: () => eventos.push("out"),
  });
  arvore.props.onPressIn({});
  arvore.props.onPressOut({});
  assert.deepEqual(eventos, ["in", "out"]);
});
