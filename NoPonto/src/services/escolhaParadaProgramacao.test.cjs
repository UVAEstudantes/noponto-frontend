const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
function load(filename) {
  const m = new Module(filename, module);
  m.paths = module.paths;
  m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return m.exports;
}
const servico = load(path.join(__dirname, 'escolhaParadaProgramacao.ts'));
const parada = { paradaId: 'p-1', nome: 'Parada', latitude: 0, longitude: 0, ordem: 0, posicaoLinha: 0 };

test('confirmar entrega a parada e encerra o modo de escolha', async () => {
  const estados = [];
  const cancelar = servico.assinarEscolhaParadaProgramacao(p => estados.push(p));
  const promessa = servico.solicitarEscolhaParadaProgramacao({ rotaRetorno: '/favoritos' });
  servico.confirmarEscolhaParadaProgramacao(parada);
  assert.deepEqual(await promessa, parada);
  assert.deepEqual(estados, [null, { rotaRetorno: '/favoritos' }, null]);
  cancelar();
});

test('cancelar devolve null e pedido novo cancela o anterior', async () => {
  const primeira = servico.solicitarEscolhaParadaProgramacao();
  const segunda = servico.solicitarEscolhaParadaProgramacao();
  assert.equal(await primeira, null);
  servico.cancelarEscolhaParadaProgramacao();
  assert.equal(await segunda, null);
});

test('paradas com o mesmo nome viram lista navegavel sem repetir a mesma', () => {
  const paradas = [
    { paradaId: 'a', nome: 'Passagem Franca' },
    { paradaId: 'b', nome: 'Fragoso' },
    { paradaId: 'c', nome: 'passagem  franca' },
    { paradaId: 'a', nome: 'Passagem Franca' },
    { paradaId: 'd', nome: 'Pássagem Franca' },
  ];
  const grupo = servico.paradasComMesmoNome(paradas, paradas[2]);
  assert.deepEqual(grupo.paradas.map(p => p.paradaId), ['a', 'c', 'd']);
  assert.equal(grupo.indice, 1);
  assert.equal(servico.paradasComMesmoNome(paradas, paradas[1]), null);
});

test('modo de escolha busca parada pelo nome e explica mapa sem marcadores', () => {
  const mapa = fs.readFileSync(path.join(__dirname, '../../app/index.tsx'), 'utf8');
  const secoes = fs.readFileSync(path.join(__dirname, '../components/searchSections.tsx'), 'utf8');
  assert.match(mapa, /buscarParadasProgramacao\(busca, 1, controller\.signal\)/);
  assert.match(mapa, /paradasBuscadas=\{pedidoEscolhaParada \? paradasBuscadasClassificadas : \[\]\}/);
  assert.match(mapa, /Carregando paradas no mapa/);
  assert.match(mapa, /Nenhuma parada visível aqui\. Busque pelo nome ou aproxime o mapa\./);
  assert.match(mapa, /const mostrarParadas = l\.mostrarParadas \|\| Boolean\(pedidoEscolhaParada\)/);
  assert.match(secoes, /Confira o nome da parada ou toque numa parada no mapa\./);
  // Homonimas da busca: grupo guardado na selecao, setas focam a
  // camera e a folha mostra a posicao na lista.
  assert.match(mapa, /paradasComMesmoNome\(paradasBuscadasClassificadas, parada\)/);
  assert.match(mapa, /navegacaoHomonimas=\{pedidoEscolhaParada && homonimasEscolha/);
  const folha = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/paradaSheet.tsx'), 'utf8');
  assert.match(folha, /paradas com este nome/);
  assert.match(folha, /Parada anterior com o mesmo nome/);
  assert.match(folha, /Próxima parada com o mesmo nome/);
});

test('homonimas distinguem modal e linha observada, observadas primeiro', () => {
  const paradas = [
    { paradaId: 'trem', nome: 'Fragoso', latitude: 0, longitude: 0,
      modais: ['trem'], linhas: [{ linhaId: 'ramal', codigo: 'Japeri' }] },
    { paradaId: 'outra', nome: 'Fragoso', latitude: 0, longitude: 0,
      modais: ['onibus'], linhas: [{ linhaId: 'outra-linha', codigo: '123' }] },
    { paradaId: 'minha-1', nome: 'Fragoso', latitude: 0, longitude: 0,
      modais: ['onibus'], linhas: [{ linhaId: 'linha-a', codigo: '838' }] },
    { paradaId: 'minha-2', nome: 'Fragoso', latitude: 0, longitude: 0,
      modais: ['brt'], linhas: [{ linhaId: 'linha-b', codigo: 'BRT-1' }] },
    { paradaId: 'metro', nome: 'Fragoso', latitude: 0, longitude: 0,
      modais: ['metro'], linhas: [{ linhaId: 'linha-2', codigo: 'Linha 2' }] },
  ];
  const classificadas = servico.classificarParadasEscolha(
    paradas, new Set(['linha-a', 'linha-b']));
  assert.deepEqual(classificadas.map(p => p.paradaId),
    ['minha-1', 'minha-2', 'trem', 'outra', 'metro']);
  assert.deepEqual(classificadas[0].linhasObservadas, ['838']);
  assert.equal(servico.descricaoParadaEscolha(classificadas[0]),
    'Ônibus · sua linha 838');
  assert.equal(servico.descricaoParadaEscolha(classificadas[1]),
    'BRT · sua linha BRT-1');
  assert.equal(servico.descricaoParadaEscolha(classificadas[2]),
    'Trem · linhas Japeri');
  assert.equal(servico.descricaoParadaEscolha(classificadas[3]),
    'Ônibus · linhas 123');
  assert.equal(servico.descricaoParadaEscolha(classificadas[4]),
    'Metrô · linhas Linha 2');
  const grupo = servico.paradasComMesmoNome(classificadas, classificadas[2]);
  assert.deepEqual(grupo.paradas.map(p => p.paradaId),
    ['minha-1', 'minha-2', 'trem', 'outra', 'metro']);
});
