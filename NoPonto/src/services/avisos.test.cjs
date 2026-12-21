const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
function carregarTs(nome) {
  const filename = path.join(__dirname, nome);
  const mod = new Module(filename, module);
  mod.require = id => {
    if (id === './atualizacaoApk') return carregarTs('atualizacaoApk.ts').exports;
    return require(id);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return mod;
}
const mod = carregarTs('avisos.ts');
const { compararVersoes, decidirExibicao, mesclarDecisaoAvisos } = mod.exports;

const versaoInfo = {
  versaoRecente: '2.1.0',
  versaoMinimaSuportada: '2.0.0',
  urlAtualizacao: 'https://exemplo.test/app.apk',
};

test('compararVersoes ordena x.y.z e tolera partes ausentes', () => {
  assert.ok(compararVersoes('2.0.0', '2.1.0') < 0);
  assert.ok(compararVersoes('2.1.0', '2.0.9') > 0);
  assert.equal(compararVersoes('2.1', '2.1.0'), 0);
  assert.equal(compararVersoes('2.1.0', '2.1.0'), 0);
  assert.ok(compararVersoes('10.0.0', '9.9.9') > 0);
});

test('abaixo da minima bloqueia, mesmo dispensando antes', () => {
  const decisao = decidirExibicao('1.9.0', versaoInfo, [], new Set(['atualizacao:2.1.0']));
  assert.equal(decisao.bloqueante.bloqueante, true);
  assert.equal(decisao.bloqueante.url, versaoInfo.urlAtualizacao);
  assert.equal(decisao.fila.length, 0);
});

test('abaixo da recente avisa uma vez por versao', () => {
  const primeira = decidirExibicao('2.0.0', versaoInfo, [], new Set());
  assert.equal(primeira.fila.length, 1);
  assert.equal(primeira.fila[0].chave, 'atualizacao:2.1.0');
  const dispensada = decidirExibicao('2.0.0', versaoInfo, [], new Set(['atualizacao:2.1.0']));
  assert.equal(dispensada.fila.length, 0);
  const novaVersao = decidirExibicao(
    '2.0.0',
    { ...versaoInfo, versaoRecente: '2.2.0' },
    [],
    new Set(['atualizacao:2.1.0']),
  );
  assert.equal(novaVersao.fila.length, 1);
});

test('na versao recente nada e mostrado', () => {
  const decisao = decidirExibicao('2.1.0', versaoInfo, [], new Set());
  assert.equal(decisao.bloqueante, null);
  assert.equal(decisao.fila.length, 0);
});

test('avisos entram na fila por nivel e respeitam dispensa', () => {
  const avisos = [
    { id: 'a1', tipo: 'novidade', titulo: 'Novidade', mensagem: 'm', nivel: 'informativo' },
    { id: 'a2', tipo: 'manutencao', titulo: 'Manutencao', mensagem: 'm', nivel: 'importante' },
    { id: 'a3', tipo: 'problema', titulo: 'Dispensado', mensagem: 'm', nivel: 'importante' },
  ];
  const decisao = decidirExibicao('2.1.0', versaoInfo, avisos, new Set(['aviso:a3']));
  assert.deepEqual(
    decisao.fila.map(item => item.chave),
    ['aviso:a2', 'aviso:a1'],
  );
});

test('aviso obrigatorio bloqueia', () => {
  const avisos = [
    { id: 'a9', tipo: 'problema', titulo: 'Parada geral', mensagem: 'm', nivel: 'obrigatorio' },
  ];
  const decisao = decidirExibicao('2.1.0', null, avisos, new Set());
  assert.equal(decisao.bloqueante.chave, 'aviso:a9');
});

test('sem dados do servidor nada acontece', () => {
  const decisao = decidirExibicao('2.0.0', null, [], new Set());
  assert.equal(decisao.bloqueante, null);
  assert.equal(decisao.fila.length, 0);
});

test('rebusca com app aberto acrescenta aviso novo sem reiniciar o visivel', () => {
  const item = chave => ({ chave, titulo: chave, mensagem: '', nivel: 'informativo', bloqueante: false });
  const atual = { bloqueante: null, fila: [item('aviso:a1')] };
  const nova = { bloqueante: null, fila: [item('aviso:a1'), item('aviso:a2')] };
  const mesclada = mesclarDecisaoAvisos(atual, 0, nova);
  assert.deepEqual(mesclada.decisao.fila.map(i => i.chave), ['aviso:a1', 'aviso:a2']);
  assert.equal(mesclada.indice, 0);
  // Sem novidade, a decisao atual e mantida como esta.
  assert.equal(mesclarDecisaoAvisos(atual, 0, atual).decisao, atual);
});

test('rebusca sem item visivel substitui e bloqueante novo vale na hora', () => {
  const item = chave => ({ chave, titulo: chave, mensagem: '', nivel: 'informativo', bloqueante: false });
  const esgotada = { bloqueante: null, fila: [item('aviso:a1')] };
  const nova = { bloqueante: null, fila: [item('aviso:a2')] };
  assert.deepEqual(mesclarDecisaoAvisos(esgotada, 1, nova), { decisao: nova, indice: 0 });
  assert.deepEqual(mesclarDecisaoAvisos(null, 0, nova), { decisao: nova, indice: 0 });
  const bloqueante = { bloqueante: { ...item('aviso:a9'), bloqueante: true }, fila: [] };
  assert.deepEqual(mesclarDecisaoAvisos(esgotada, 0, bloqueante), { decisao: bloqueante, indice: 0 });
});

test('atualizacao com APK anunciado carrega os dados do download interno', () => {
  const comApk = {
    ...versaoInfo,
    urlApk: 'https://exemplo.test/NoPonto-v2.1.0.apk',
    tamanhoBytes: 123456,
    sha256: 'b'.repeat(64),
  };
  const fila = decidirExibicao('2.0.0', comApk, [], new Set());
  assert.equal(fila.fila[0].atualizacao.urlApk, comApk.urlApk);
  assert.equal(fila.fila[0].atualizacao.tamanhoBytes, 123456);
  const bloqueante = decidirExibicao('1.9.0', comApk, [], new Set());
  assert.equal(bloqueante.bloqueante.atualizacao.sha256, 'b'.repeat(64));
});

test('backend antigo sem APK mantem so a url do site', () => {
  const decisao = decidirExibicao('2.0.0', versaoInfo, [], new Set());
  assert.equal(decisao.fila[0].atualizacao, null);
  assert.equal(decisao.fila[0].url, versaoInfo.urlAtualizacao);
});
