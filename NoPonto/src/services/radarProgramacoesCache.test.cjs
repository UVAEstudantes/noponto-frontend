const test = require('node:test');
const assert = require('node:assert/strict');
const { criarHarness, adiada } = require('../hooks/radarTestHarness.cjs');

const programacao = (id = 'p1') => ({
  id, nome: 'Trabalho', fuso: 'America/Sao_Paulo', horaLocal: '08:00:00',
  dataLocal: null, dias: [1, 2, 3, 4, 5], estado: 'ativa', revisao: 1,
  configuracao: {
    paradaId: 'parada', contextos: [], linhasSelecionadas: ['838', '838'],
    linhasPrioritarias: ['838', '838'], antecedenciaMinutos: 5,
  },
  proximaExecucaoUtc: null, ultimaOcorrenciaUtc: null, ultimoResultado: null,
});

function montar(inicial = null) {
  const h = criarHarness();
  const disco = new Map(inicial ? [['@radarProgramacoesSnapshotV1', JSON.stringify(inicial)]] : []);
  const cache = h.carregar('../services/radarProgramacoesCache.ts', {
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: async chave => disco.get(chave) ?? null,
        setItem: async (chave, valor) => { disco.set(chave, valor); },
      },
    },
  });
  return { cache, disco };
}

test('normaliza snapshot removendo duplicadas, locais e entradas invalidas', () => {
  const { cache } = montar();
  const snapshot = cache.normalizarSnapshotProgramacoes({
    atualizadoEm: 100,
    lista: [programacao(), programacao(), programacao('local:123'), null, { id: 'quebrada' }],
    nomesParadas: { parada: 'Terminal', vazia: '' },
    nomesLinhas: { 838: '838 · Terminal', invalida: 42 },
  });
  assert.equal(snapshot.lista.length, 1);
  assert.deepEqual(snapshot.lista[0].configuracao.linhasSelecionadas, ['838']);
  assert.deepEqual(snapshot.nomesParadas, { parada: 'Terminal' });
  assert.deepEqual(snapshot.nomesLinhas, { 838: '838 · Terminal' });
  assert.equal(cache.normalizarSnapshotProgramacoes(null), null);
  assert.equal(cache.normalizarSnapshotProgramacoes({ atualizadoEm: 'x', lista: [] }), null);
});

test('carrega do disco, salva e avisa assinantes', async () => {
  const inicial = { atualizadoEm: 100, lista: [programacao()], nomesParadas: {}, nomesLinhas: {} };
  const { cache, disco } = montar(inicial);
  const vistos = [];
  const desassinar = cache.assinarSnapshotProgramacoes(s => vistos.push(s.atualizadoEm));
  const carregado = await cache.carregarSnapshotProgramacoes();
  assert.equal(carregado.lista[0].id, 'p1');
  assert.equal(cache.snapshotProgramacoesEmMemoria(), carregado);
  await cache.salvarSnapshotProgramacoes({ ...carregado, atualizadoEm: 200, lista: [] });
  assert.deepEqual(vistos, [100, 200]);
  assert.equal(JSON.parse(disco.get('@radarProgramacoesSnapshotV1')).atualizadoEm, 200);
  desassinar();
});

test('atualizacao deduplica em andamento e respeita frescor sem gastar rede', async () => {
  const { cache } = montar();
  const espera = adiada();
  let buscas = 0;
  const buscar = async () => {
    buscas++;
    await espera.promise;
    return { atualizadoEm: 1000, lista: [programacao()], nomesParadas: {}, nomesLinhas: {} };
  };
  const primeira = cache.atualizarSnapshotProgramacoes(buscar, { agora: 1000 });
  const segunda = cache.atualizarSnapshotProgramacoes(buscar, { agora: 1000 });
  espera.resolve();
  assert.equal((await primeira).atualizadoEm, 1000);
  assert.equal(await segunda, await primeira);
  assert.equal(buscas, 1);
  // Dentro da janela de frescor nao busca de novo; forcando, busca.
  await cache.atualizarSnapshotProgramacoes(buscar, { agora: 1000 + 60_000 });
  assert.equal(buscas, 1);
  await cache.atualizarSnapshotProgramacoes(
    async () => { buscas++; return { atualizadoEm: 2000, lista: [], nomesParadas: {}, nomesLinhas: {} }; },
    { agora: 1000 + 60_000, forcar: true },
  );
  assert.equal(buscas, 2);
});
