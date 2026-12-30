const test = require('node:test');
const assert = require('node:assert/strict');
const { classificar } = require('./classificar-release.cjs');

const FINGERPRINT_BASE = 'a'.repeat(64);
const FINGERPRINT_NOVO = 'b'.repeat(64);

function baseline(alteracoes = {}) {
  return {
    fingerprint: FINGERPRINT_BASE,
    runtimeVersion: '1.8.2-beta',
    versaoApk: '1.8.14-beta',
    estado: 'publicado',
    plataforma: 'android',
    algoritmo: 'sha256',
    versaoFingerprint: '0.16.7',
    ...alteracoes,
  };
}

function atual(alteracoes = {}) {
  return {
    fingerprint: FINGERPRINT_BASE,
    runtimeVersion: '1.8.2-beta',
    versao: '1.8.15-beta',
    versaoFingerprint: '0.16.7',
    ...alteracoes,
  };
}

test('só JavaScript e assets: OTA somente', () => {
  const resultado = classificar(atual(), baseline(), 'validar-promocao');
  assert.equal(resultado.decisao, 'ota');
  assert.equal(resultado.nativoMudou, false);
  assert.equal(resultado.otaSeguro, true);
  assert.deepEqual(resultado.erros, []);
});

test('promoção sem bump de versão é inconsistente', () => {
  const resultado = classificar(
    atual({ versao: '1.8.14-beta' }),
    baseline(),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'invalido');
  assert.match(resultado.erros.join(' '), /bump de versão/);
});

test('mudança nativa sem runtime nova bloqueia a promoção', () => {
  const resultado = classificar(
    atual({ fingerprint: FINGERPRINT_NOVO }),
    baseline(),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'invalido');
  assert.equal(resultado.nativoMudou, true);
  assert.equal(resultado.otaSeguro, false);
  assert.match(resultado.erros.join(' '), /runtimeVersion continua/);
});

test('mudança nativa sem runtime nova na main gera APK e segura o OTA', () => {
  const resultado = classificar(
    atual({ fingerprint: FINGERPRINT_NOVO }),
    baseline(),
    'decidir-main',
  );
  assert.equal(resultado.decisao, 'apk');
  assert.equal(resultado.otaSeguro, false);
});

test('mudança nativa com runtime nova exige baseline atualizada', () => {
  const resultado = classificar(
    atual({
      fingerprint: FINGERPRINT_NOVO,
      runtimeVersion: '1.8.15-beta',
    }),
    baseline(),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'invalido');
  assert.equal(resultado.otaSeguro, true);
  assert.match(resultado.erros.join(' '), /baseline ainda é a do APK anterior/);
});

test('baseline pendente da própria promoção pede APK', () => {
  const resultado = classificar(
    atual({
      fingerprint: FINGERPRINT_NOVO,
      runtimeVersion: '1.8.15-beta',
    }),
    baseline({
      fingerprint: FINGERPRINT_NOVO,
      runtimeVersion: '1.8.15-beta',
      versaoApk: '1.8.15-beta',
      estado: 'pendente',
    }),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'apk');
  assert.equal(resultado.nativoMudou, true);
  assert.equal(resultado.otaSeguro, true);
  assert.deepEqual(resultado.erros, []);
});

test('baseline pendente antiga bloqueia a próxima promoção', () => {
  const resultado = classificar(
    atual({ versao: '1.8.16-beta' }),
    baseline({ estado: 'pendente' }),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'invalido');
  assert.match(resultado.erros.join(' '), /baseline está pendente/);
});

test('runtime nova sem mudança nativa é inconsistente', () => {
  const resultado = classificar(
    atual({ runtimeVersion: '1.8.15-beta' }),
    baseline(),
    'validar-promocao',
  );
  assert.equal(resultado.decisao, 'invalido');
  assert.match(resultado.erros.join(' '), /sem mudança na camada nativa/);
});

test('baseline inválida nunca vira OTA', () => {
  const resultado = classificar(
    atual(),
    baseline({ fingerprint: 'curto' }),
    'decidir-main',
  );
  assert.equal(resultado.decisao, 'inconclusivo');
  assert.equal(resultado.otaSeguro, false);
});

test('troca da versão do fingerprint é inconclusiva', () => {
  const resultado = classificar(
    atual({ versaoFingerprint: '0.17.0' }),
    baseline(),
    'decidir-main',
  );
  assert.equal(resultado.decisao, 'inconclusivo');
  assert.equal(resultado.otaSeguro, false);
});
