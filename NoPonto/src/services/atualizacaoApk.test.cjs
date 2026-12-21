const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'atualizacaoApk.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { Sha256, ehCanalProducao, extrairAtualizacaoApk, formatarBytes } = mod.exports;

const anuncioValido = {
  versaoRecente: '1.7.29-beta',
  urlApk: 'https://github.com/UVAEstudantes/.github/releases/download/v1.7.29-beta/NoPonto-v1.7.29-beta.apk',
  tamanhoBytes: 12345678,
  sha256: 'A'.repeat(64),
};

test('anuncio completo vira atualizacao baixavel, com hash minusculo', () => {
  const atualizacao = extrairAtualizacaoApk(anuncioValido);
  assert.equal(atualizacao.versao, '1.7.29-beta');
  assert.equal(atualizacao.tamanhoBytes, 12345678);
  assert.equal(atualizacao.sha256, 'a'.repeat(64));
});

test('backend antigo sem campos do APK nao baixa por dentro', () => {
  assert.equal(extrairAtualizacaoApk(null), null);
  assert.equal(extrairAtualizacaoApk({ versaoRecente: '1.7.29-beta' }), null);
  assert.equal(
    extrairAtualizacaoApk({ ...anuncioValido, urlApk: null, tamanhoBytes: null, sha256: null }),
    null,
  );
});

test('anuncio com campo invalido e recusado', () => {
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, urlApk: 'http://exemplo.test/app.apk' }), null);
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, urlApk: 'nao-e-url' }), null);
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, tamanhoBytes: 0 }), null);
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, tamanhoBytes: 1.5 }), null);
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, sha256: 'abc' }), null);
  assert.equal(extrairAtualizacaoApk({ ...anuncioValido, versaoRecente: ' ' }), null);
});

test('so o pacote de producao entra no fluxo', () => {
  assert.equal(ehCanalProducao('com.guilhermedesales.nononto'), true);
  assert.equal(ehCanalProducao('com.guilhermedesales.nononto.dev'), false);
  assert.equal(ehCanalProducao('com.guilhermedesales.nononto.nativeprobe'), false);
  assert.equal(ehCanalProducao(null), false);
  assert.equal(ehCanalProducao(undefined), false);
});

test('formatarBytes usa MB com virgula', () => {
  assert.equal(formatarBytes(0), '0 KB');
  assert.equal(formatarBytes(50 * 1024), '50 KB');
  assert.equal(formatarBytes(12.34 * 1024 * 1024), '12,3 MB');
});

function hashEmPedacos(dados, tamanhoPedaco) {
  const sha = new Sha256();
  for (let offset = 0; offset < dados.length; offset += tamanhoPedaco) {
    sha.atualizar(dados.subarray(offset, offset + tamanhoPedaco));
  }
  return sha.hex();
}

test('sha256 bate com o node em tamanhos de fronteira', () => {
  // 55/56/64 bytes exercitam o padding; o restante, blocos multiplos.
  for (const tamanho of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 65537]) {
    const dados = crypto.randomBytes(tamanho);
    const esperado = crypto.createHash('sha256').update(dados).digest('hex');
    assert.equal(hashEmPedacos(dados, 7), esperado, `tamanho ${tamanho}`);
    assert.equal(hashEmPedacos(dados, 1024), esperado, `tamanho ${tamanho} em pedaco grande`);
  }
});

test('sha256 de texto conhecido', () => {
  const sha = new Sha256();
  sha.atualizar(new TextEncoder().encode('abc'));
  assert.equal(sha.hex(), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
