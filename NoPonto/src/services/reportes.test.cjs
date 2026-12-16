const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'reportes.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { validarReporte, montarPayloadReporte, LIMITE_TEXTO_REPORTE } = mod.exports;

test('rejeita texto vazio ou so espacos', () => {
  assert.equal(validarReporte('', '').valido, false);
  assert.equal(validarReporte('   ', '').valido, false);
});

test('rejeita texto e contato acima do limite', () => {
  assert.equal(validarReporte('a'.repeat(LIMITE_TEXTO_REPORTE + 1), '').valido, false);
  assert.equal(validarReporte('problema', 'a'.repeat(121)).valido, false);
});

test('aceita reporte simples e com contato', () => {
  assert.equal(validarReporte('onibus nao aparece', '').valido, true);
  assert.equal(validarReporte('onibus nao aparece', 'eu@exemplo.com').valido, true);
});

test('payload apara espacos e omite opcionais vazios', () => {
  assert.deepEqual(
    montarPayloadReporte({ texto: '  problema  ', contato: ' ', versaoApp: '1.6.0-beta', plataforma: 'android' }),
    { texto: 'problema', versaoApp: '1.6.0-beta', plataforma: 'android' },
  );
  assert.deepEqual(
    montarPayloadReporte({ texto: 'problema', contato: ' eu@exemplo.com ', versaoApp: '1.6.0-beta', plataforma: 'android', contexto: 'configuracoes' }),
    { texto: 'problema', contato: 'eu@exemplo.com', versaoApp: '1.6.0-beta', plataforma: 'android', contexto: 'configuracoes' },
  );
});
