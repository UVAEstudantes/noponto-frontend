const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'toastLogica.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { duracaoToastMs, deveFecharArrasto } = mod.exports;

test('duracao do toast por tipo e acao', () => {
  assert.equal(duracaoToastMs({ tipo: 'sucesso' }), 3000);
  assert.equal(duracaoToastMs({ tipo: 'erro' }), 5000);
  assert.equal(duracaoToastMs({ tipo: 'sucesso', onAcao: () => {} }), 6000);
  assert.equal(duracaoToastMs({ duracaoMs: 15000 }), 15000);
});

test('arrasto fecha por distancia ou velocidade', () => {
  assert.equal(deveFecharArrasto(80, 0), true);
  assert.equal(deveFecharArrasto(-30, -0.8), true);
  assert.equal(deveFecharArrasto(30, 0.2), false);
  assert.equal(deveFecharArrasto(0, 2), false);
});
