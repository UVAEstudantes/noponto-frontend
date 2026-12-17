const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Carrega os modulos reais transpilados, resolvendo o alias @/ e o storage.
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  cache.set(file, m);
  m.require = (id) => {
    if (id === '@react-native-async-storage/async-storage') {
      return { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } };
    }
    const resolved = id.startsWith('@/') ? path.join(__dirname, '../..', id.slice(2))
      : id.startsWith('.') ? path.resolve(path.dirname(file), id) : null;
    if (resolved) {
      for (const candidate of [resolved + '.ts', resolved + '.tsx', resolved]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return load(candidate);
      }
    }
    return Module.prototype.require.call(m, id);
  };
  m._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
  return m.exports;
}

const {
  montarContextoBusca, formatarDistanciaParada, rotuloTipoBusca,
  criarCacheBusca, chaveCacheBusca,
} = load(path.join(__dirname, 'searchContext.ts'));

const historico = [
  { linhaId: '1', categoria: 'onibus', codigo: '838', nome: 'Sepetiba - Terminal Campo Grande', modalId: 'm1', modal: 'onibus', lastSelectedAt: 2, selectionCount: 3 },
  { linhaId: '2', categoria: 'trem', codigo: 'SANTA-CRUZ', nome: 'TREM-SANTA-CRUZ', modalId: 'm2', modal: 'trem', lastSelectedAt: 1, selectionCount: 1 },
];
const favoritos = [
  { linhaId: '1', codigo: '838', nome: 'Sepetiba - Terminal Campo Grande', modal: 'onibus', modalId: 'm1', adicionadaEm: '2026-12-01T00:00:00Z' },
  { linhaId: '3', codigo: 'SV866', nome: 'Campo Grande - Barra', modal: 'onibus', modalId: 'm1', adicionadaEm: '2026-12-01T00:00:00Z' },
  { linhaId: '4', codigo: 'BRT-TRANSCARIOCA', nome: 'Transcarioca', modal: 'brt', modalId: 'm3', adicionadaEm: '2026-12-01T00:00:00Z' },
];
const opcao = (id, codigo) => ({
  linha: { id, codigo, nome: codigo, modalId: 'm1', modal: 'onibus' },
  nomeExibicao: codigo, displayName: codigo, displaySubtitle: codigo, searchTokens: [],
});

test('contexto ao focar: recentes e favoritos da categoria, sem duplicar', () => {
  const ctx = montarContextoBusca({
    historico, favoritos, categoria: 'onibus', query: '',
    resultados: [opcao('1', '838'), opcao('3', 'SV866'), opcao('9', '999')],
  });
  assert.deepEqual(ctx.recentes.map((i) => i.linha.id), ['1']);
  // 838 ja esta em recentes; Transcarioca e de outra categoria.
  assert.deepEqual(ctx.favoritos.map((i) => i.linha.id), ['3']);
  assert.deepEqual(ctx.resultados.map((i) => i.linha.id), ['9']);
});

test('contexto filtra localmente pelo termo digitado', () => {
  const ctx = montarContextoBusca({
    historico, favoritos, categoria: 'todos', query: 'campo',
    resultados: [],
  });
  assert.deepEqual(ctx.recentes.map((i) => i.linha.id), ['1']);
  assert.deepEqual(ctx.favoritos.map((i) => i.linha.id), ['3']);
  const semMatch = montarContextoBusca({
    historico, favoritos, categoria: 'onibus', query: 'xyz', resultados: [],
  });
  assert.equal(semMatch.recentes.length + semMatch.favoritos.length, 0);
});

test('regressao 1.7.4: digitar 010 nao mantem recentes/favoritos 838/855/884', () => {
  const historicoPrint = ['838', '855', '884'].map((codigo, i) => ({
    linhaId: `h${i}`, categoria: 'onibus', codigo,
    nome: `${codigo} - Terminal Campo Grande`, modalId: 'm1', modal: 'onibus',
    lastSelectedAt: 3 - i, selectionCount: 1,
  }));
  const favoritosPrint = ['838', '855'].map((codigo, i) => ({
    linhaId: `f${i}`, codigo, nome: `${codigo} - Sepetiba`,
    modal: 'onibus', modalId: 'm1', adicionadaEm: '2026-12-01T00:00:00Z',
  }));
  // Resultados ainda sao os do termo anterior (838) mais o que casa (010):
  // so o que corresponde ao termo digitado pode ficar na tela.
  const ctx = montarContextoBusca({
    historico: historicoPrint, favoritos: favoritosPrint,
    categoria: 'onibus', query: '010',
    resultados: [opcao('r838', '838'), opcao('r010', '010')],
  });
  assert.deepEqual(ctx.recentes, []);
  assert.deepEqual(ctx.favoritos, []);
  assert.deepEqual(ctx.resultados.map((i) => i.linha.codigo), ['010']);

  // Sem resultado que case, tudo some e a tela mostra o estado vazio.
  const vazio = montarContextoBusca({
    historico: historicoPrint, favoritos: favoritosPrint,
    categoria: 'onibus', query: '010', resultados: [opcao('r838', '838')],
  });
  assert.equal(vazio.recentes.length + vazio.favoritos.length + vazio.resultados.length, 0);

  // Termo por destino, fora de ordem e sem acento, continua casando.
  const destino = montarContextoBusca({
    historico: historicoPrint, favoritos: [], categoria: 'onibus',
    query: 'grande campo', resultados: [],
  });
  assert.equal(destino.recentes.length, 3);
});

test('rotulo de tipo e distancia da parada', () => {
  assert.equal(rotuloTipoBusca('onibus'), 'Ônibus');
  assert.equal(rotuloTipoBusca('brt'), 'BRT');
  assert.equal(rotuloTipoBusca('trem'), 'Trem');
  assert.equal(formatarDistanciaParada(120), '120 m');
  assert.equal(formatarDistanciaParada(1250), '1,3 km');
  assert.equal(formatarDistanciaParada(-1), '');
});

test('cache de busca guarda por categoria e termo normalizado', () => {
  const cacheBusca = criarCacheBusca(2);
  cacheBusca.set(chaveCacheBusca('onibus', 'São Cristóvão'), [opcao('9', '999')]);
  assert.equal(cacheBusca.get(chaveCacheBusca('onibus', 'sao cristovao'))[0].linha.id, '9');
  assert.equal(cacheBusca.get(chaveCacheBusca('trem', 'sao cristovao')), undefined);
  cacheBusca.set('a', []);
  cacheBusca.set('b', []);
  assert.equal(cacheBusca.get(chaveCacheBusca('onibus', 'sao cristovao')), undefined);
});
