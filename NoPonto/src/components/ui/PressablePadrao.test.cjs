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
  const mocks = { react: React, "react-native": { Pressable: "Pressable" } };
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

test("padrao entra com ripple e pressed sutil sem apagar o style proprio", () => {
  const render = carregar();
  const arvore = render({ style: { borderRadius: 12 }, children: "ok" });
  assert.equal(arvore.type, "Pressable");
  assert.deepEqual(arvore.props.android_ripple, { color: "rgba(128,128,128,0.16)" });
  assert.deepEqual(arvore.props.style({ pressed: false }), { borderRadius: 12 });
  assert.deepEqual(arvore.props.style({ pressed: true }), [
    { borderRadius: 12 },
    { opacity: 0.82 },
    { transform: [{ scale: 0.985 }] },
  ]);
});

test("ripple proprio, semEscala e semRipple sao respeitados", () => {
  const render = carregar();
  const proprio = render({ android_ripple: { color: "red", borderless: true } });
  assert.deepEqual(proprio.props.android_ripple, { color: "red", borderless: true });
  const linha = render({ semEscala: true, style: { flex: 1 } });
  assert.deepEqual(linha.props.style({ pressed: true }), [
    { flex: 1 },
    { opacity: 0.82 },
    null,
  ]);
  assert.equal(render({ semRipple: true }).props.android_ripple, undefined);
});

test("desabilitado nao mostra ripple nem pressed e style-funcao e repassado", () => {
  const render = carregar();
  const arvore = render({
    disabled: true,
    style: ({ pressed }) => ({ opacity: pressed ? 0.5 : 1 }),
  });
  assert.equal(arvore.props.android_ripple, undefined);
  assert.deepEqual(arvore.props.style({ pressed: true }), { opacity: 0.5 });
});
