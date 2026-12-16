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
const {
  INTERVALO_REVALIDACAO_TOKEN_MS,
  montarMarcadorToken,
  precisaRegistrarToken,
} = mod.exports;

const AGORA = 1_800_000_000_000;
const INSTALACAO = '11111111-2222-4333-8444-555555555555';
const marcador = (token = 'ExpoPushToken[a]', instalacao = INSTALACAO, em = AGORA) =>
  montarMarcadorToken(token, instalacao, em);

test('registra token novo, alterado ou de outra instalacao', () => {
  assert.equal(precisaRegistrarToken('ExpoPushToken[a]', INSTALACAO, null, AGORA), true);
  assert.equal(
    precisaRegistrarToken('ExpoPushToken[b]', INSTALACAO, marcador(), AGORA),
    true,
  );
  assert.equal(
    precisaRegistrarToken('ExpoPushToken[a]', 'outra-instalacao', marcador(), AGORA),
    true,
  );
});

test('nao registra de novo dentro do intervalo de revalidacao', () => {
  assert.equal(
    precisaRegistrarToken(
      'ExpoPushToken[a]',
      INSTALACAO,
      marcador('ExpoPushToken[a]', INSTALACAO, AGORA - INTERVALO_REVALIDACAO_TOKEN_MS + 1),
      AGORA,
    ),
    false,
  );
});

test('revalida apos o intervalo para recuperar vinculo perdido no servidor', () => {
  assert.equal(
    precisaRegistrarToken(
      'ExpoPushToken[a]',
      INSTALACAO,
      marcador('ExpoPushToken[a]', INSTALACAO, AGORA - INTERVALO_REVALIDACAO_TOKEN_MS),
      AGORA,
    ),
    true,
  );
});

test('marcador antigo sem data forca um novo registro', () => {
  assert.equal(
    precisaRegistrarToken(
      'ExpoPushToken[a]',
      INSTALACAO,
      `v2|ExpoPushToken[a]|${INSTALACAO}`,
      AGORA,
    ),
    true,
  );
  assert.equal(
    precisaRegistrarToken('ExpoPushToken[a]', INSTALACAO, 'ExpoPushToken[a]', AGORA),
    true,
  );
});

test('nao registra token ou instalacao vazios ou ausentes', () => {
  assert.equal(precisaRegistrarToken('', INSTALACAO, null, AGORA), false);
  assert.equal(precisaRegistrarToken(null, INSTALACAO, null, AGORA), false);
  assert.equal(precisaRegistrarToken(undefined, INSTALACAO, marcador(), AGORA), false);
  assert.equal(precisaRegistrarToken('ExpoPushToken[a]', '', null, AGORA), false);
  assert.equal(precisaRegistrarToken('ExpoPushToken[a]', null, null, AGORA), false);
});
