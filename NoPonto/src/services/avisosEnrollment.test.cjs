const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'avisosEnrollment.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { precisaRegistrarToken } = mod.exports;

test('registra token novo ou alterado', () => {
  assert.equal(precisaRegistrarToken('ExpoPushToken[a]', null), true);
  assert.equal(precisaRegistrarToken('ExpoPushToken[b]', 'ExpoPushToken[a]'), true);
});

test('nao registra token igual, vazio ou ausente', () => {
  assert.equal(precisaRegistrarToken('ExpoPushToken[a]', 'ExpoPushToken[a]'), false);
  assert.equal(precisaRegistrarToken('', null), false);
  assert.equal(precisaRegistrarToken(null, null), false);
  assert.equal(precisaRegistrarToken(undefined, 'ExpoPushToken[a]'), false);
});
