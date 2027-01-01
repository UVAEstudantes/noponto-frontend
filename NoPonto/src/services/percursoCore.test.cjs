const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');

function carregarTs(nome) {
  const filename = path.join(__dirname, nome);
  const mod = new Module(filename, module);
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return mod;
}

const {
  categoriaNotificacaoPercurso,
  formatarDuracaoPercurso,
  textoNotificacaoPercurso,
} = carregarTs('percursoCore.ts').exports;

test('duracao da notificacao e humana', () => {
  assert.equal(formatarDuracaoPercurso(131), '2h11');
  assert.equal(formatarDuracaoPercurso(60), '1h');
  assert.equal(formatarDuracaoPercurso(9), '9 min');
});

test('aguardando mostra linha, embarque, veiculo e chegada', () => {
  const texto = textoNotificacaoPercurso({
    fase: 'aguardando', linha: 'Ônibus 884', embarqueNome: 'Palhano',
    destinoNome: 'UVA', minutosRestantes: 131, chegadaLocal: '03:40',
    veiculoMinutos: 4,
  });
  assert.equal(texto.titulo, 'Ônibus 884 · embarque em Palhano');
  assert.match(texto.corpo, /veículo em ~4 min/);
  assert.match(texto.corpo, /2h11 restantes/);
  assert.doesNotMatch(texto.corpo, /131 min/);
  assert.equal(texto.subtitulo, 'Para UVA');
});

test('descida lidera pelas paradas restantes', () => {
  const texto = textoNotificacaoPercurso({
    fase: 'pertoDescida', desembarqueNome: 'São Cristóvão',
    paradasRestantes: 3, proximaLinha: 'Metrô Linha 1',
  });
  assert.equal(texto.titulo, 'Prepare-se · desça em 3 paradas');
  assert.match(texto.corpo, /São Cristóvão/);
  assert.match(texto.corpo, /Metrô Linha 1/);
});

test('categoria muda os botoes por etapa', () => {
  assert.equal(categoriaNotificacaoPercurso('aguardando'), 'percurso_embarque');
  assert.equal(categoriaNotificacaoPercurso('emViagem'), 'percurso_descida');
  assert.equal(categoriaNotificacaoPercurso('caminhadaFinal'), 'percurso_chegada');
  assert.equal(categoriaNotificacaoPercurso('chegou'), 'percurso_chegou');
});
