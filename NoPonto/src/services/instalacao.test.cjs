const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'instalacao.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { ehInstalacaoIdValido, resolverInstalacaoId } = mod.exports;

const SALVO = '11111111-2222-4333-8444-555555555555';
const GERADO = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

test('aceita UUID valido e rejeita vazio, invalido e UUID zero', () => {
  assert.equal(ehInstalacaoIdValido(SALVO), true);
  assert.equal(ehInstalacaoIdValido(''), false);
  assert.equal(ehInstalacaoIdValido(null), false);
  assert.equal(ehInstalacaoIdValido('nao-e-uuid'), false);
  assert.equal(ehInstalacaoIdValido('00000000-0000-0000-0000-000000000000'), false);
});

test('reaproveita o primeiro ID salvo valido sem gerar outro', () => {
  let gerou = false;
  const gerar = () => { gerou = true; return GERADO; };
  assert.equal(resolverInstalacaoId([SALVO, GERADO], gerar), SALVO);
  assert.equal(resolverInstalacaoId([null, SALVO], gerar), SALVO);
  assert.equal(gerou, false);
});

test('gera ID novo quando nao ha salvo valido', () => {
  assert.equal(resolverInstalacaoId([null, 'invalido'], () => GERADO), GERADO);
  assert.equal(resolverInstalacaoId([], () => GERADO), GERADO);
});
