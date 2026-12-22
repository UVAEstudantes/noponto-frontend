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
  CATEGORIAS_POI,
  POIS_LINHA_ENABLED,
  buscarPois,
  categoriasPresentes,
  corGrupoCategoria,
  deveBuscarPois,
  filtrarPois,
  filtrarPoisPorEscopo,
  formatarDistancia,
  grupoDaCategoria,
  gruposPresentes,
  iconeWebCategoria,
  normalizarPois,
  ordenarPois,
  ordenarPoisPor,
  paginarPois,
  rotuloCategoria,
  rotuloParadaModal,
  textoDescida,
  textoResumoPois,
} = carregarTs('pois.ts').exports;

function poi(extra = {}) {
  return {
    poiId: 'poi-1',
    nome: 'Hospital Central',
    categoria: 'hospital',
    prioridade: 1,
    destaque: false,
    latitude: -22.9,
    longitude: -43.2,
    ocorrenciaId: 'oc-1',
    ordemParada: 5,
    paradaId: 'parada-1',
    nomeParada: 'Rua A',
    distanciaAproximadaMetros: 300,
    distanciaAPeMetros: null,
    distanciaTipo: 'aproximada',
    ...extra,
  };
}

test('flag desligada fora do build dev e so busca com flag e versao', () => {
  assert.equal(POIS_LINHA_ENABLED, false);
  assert.equal(deveBuscarPois(false, 'versao-1'), false);
  assert.equal(deveBuscarPois(true, null), false);
  assert.equal(deveBuscarPois(true, ''), false);
  assert.equal(deveBuscarPois(true, 'versao-1'), true);
});

test('categorias fechadas tem rotulo e icone web', () => {
  assert.equal(CATEGORIAS_POI.length, 17);
  assert.equal(rotuloCategoria('clinica_upa'), 'Clínica/UPA');
  assert.equal(rotuloCategoria('mercado_feira'), 'Mercado/Feira');
  assert.equal(iconeWebCategoria('estacao'), 'train');
  assert.equal(iconeWebCategoria('desconhecida'), 'map-pin');
});

test('trem, metro e VLT chamam a parada de estacao', () => {
  assert.equal(rotuloParadaModal('trem'), 'estação');
  assert.equal(rotuloParadaModal('metro'), 'estação');
  assert.equal(rotuloParadaModal('vlt'), 'estação');
  assert.equal(rotuloParadaModal('VLT'), 'estação');
  assert.equal(rotuloParadaModal('onibus'), 'parada');
  assert.equal(rotuloParadaModal('brt'), 'parada');
  assert.equal(rotuloParadaModal(null), 'parada');
  assert.equal(rotuloParadaModal(undefined), 'parada');
});

test('normalizar descarta item invalido e categoria fora da lista', () => {
  const resposta = normalizarPois({
    padraoVersaoId: 'versao-1',
    total: 4,
    truncado: false,
    itens: [
      poi(),
      poi({ poiId: 'poi-2', categoria: 'posto' }),
      poi({ poiId: 'poi-3', latitude: 999 }),
      poi({ poiId: '', nome: 'Sem id' }),
      null,
    ],
  });
  assert.deepEqual(resposta.itens.map((item) => item.poiId), ['poi-1']);
  assert.equal(resposta.total, 4);
});

test('normalizar resposta vazia ou quebrada nao quebra', () => {
  for (const entrada of [null, undefined, 'texto', {}, { itens: 'nada' }]) {
    assert.deepEqual(normalizarPois(entrada).itens, []);
  }
});

test('poi repetido fica com a parada mais perto', () => {
  const resposta = normalizarPois({
    itens: [
      poi({ ordemParada: 3, distanciaAproximadaMetros: 500, nomeParada: 'Longe' }),
      poi({ ordemParada: 8, distanciaAproximadaMetros: 120, nomeParada: 'Perto' }),
    ],
  });
  assert.equal(resposta.itens.length, 1);
  assert.equal(resposta.itens[0].nomeParada, 'Perto');
});

test('ordenacao segue a ordem da parada, depois prioridade e distancia', () => {
  const ordenados = ordenarPois([
    poi({ poiId: 'c', ordemParada: 9 }),
    poi({ poiId: 'b', ordemParada: 2, prioridade: 2, distanciaAproximadaMetros: 100 }),
    poi({ poiId: 'a', ordemParada: 2, prioridade: 1, distanciaAproximadaMetros: 800 }),
    poi({ poiId: 'd', ordemParada: 2, prioridade: 2, distanciaAproximadaMetros: 50 }),
  ]);
  assert.deepEqual(ordenados.map((item) => item.poiId), ['a', 'd', 'b', 'c']);
});

test('filtro so oferece categoria presente, com quantidade', () => {
  const pois = [
    poi({ poiId: '1', categoria: 'farmacia' }),
    poi({ poiId: '2', categoria: 'hospital' }),
    poi({ poiId: '3', categoria: 'farmacia' }),
  ];
  assert.deepEqual(categoriasPresentes(pois), [
    { categoria: 'hospital', rotulo: 'Hospital', quantidade: 1 },
    { categoria: 'farmacia', rotulo: 'Farmácia', quantidade: 2 },
  ]);
  assert.deepEqual(
    filtrarPois(pois, 'farmacia').map((item) => item.poiId),
    ['1', '3'],
  );
  assert.equal(filtrarPois(pois, null).length, 3);
  assert.equal(filtrarPois(pois, 'shopping').length, 0);
});

test('distancia aproximada vai rotulada e a pe tem preferencia', () => {
  assert.equal(formatarDistancia(poi()), '~300 m (aprox.)');
  assert.equal(
    formatarDistancia(poi({ distanciaAproximadaMetros: 1400 })),
    '~1,4 km (aprox.)',
  );
  assert.equal(
    formatarDistancia(poi({ distanciaAPeMetros: 420 })),
    '420 m a pé',
  );
});

test('texto de descida nomeia a parada', () => {
  assert.equal(textoDescida(poi()), 'Desça em Rua A · ~300 m (aprox.)');
  assert.equal(textoDescida(poi({ nomeParada: '' })), '~300 m (aprox.)');
});

test('resumo conta o sentido e o que mais aparece', () => {
  const resposta = normalizarPois({
    total: 3,
    truncado: false,
    itens: [
      poi({ poiId: '1', categoria: 'farmacia' }),
      poi({ poiId: '2', categoria: 'farmacia' }),
      poi({ poiId: '3', categoria: 'hospital' }),
    ],
  });
  assert.equal(
    textoResumoPois(resposta),
    '3 pontos neste sentido · 2 farmácia · 1 hospital',
  );
  const truncada = normalizarPois({
    total: 350,
    truncado: true,
    itens: [poi()],
  });
  assert.match(textoResumoPois(truncada), /^1 de 350 pontos neste sentido/);
  assert.equal(textoResumoPois(normalizarPois(null)), '');
});

test('saude junta hospital, clinica/upa e farmacia na mesma cor', () => {
  assert.equal(grupoDaCategoria('hospital'), 'saude');
  assert.equal(grupoDaCategoria('clinica_upa'), 'saude');
  assert.equal(grupoDaCategoria('farmacia'), 'saude');
  assert.equal(iconeWebCategoria('hospital'), 'hospital');
  assert.equal(iconeWebCategoria('clinica_upa'), 'hospital');
  assert.deepEqual(
    corGrupoCategoria('hospital'),
    corGrupoCategoria('clinica_upa'),
  );
  assert.deepEqual(gruposPresentes([
    poi({ poiId: '1', categoria: 'hospital' }),
    poi({ poiId: '2', categoria: 'clinica_upa' }),
    poi({ poiId: '3', categoria: 'shopping' }),
  ]), [
    { grupo: 'saude', rotulo: 'Saúde', quantidade: 2 },
    { grupo: 'compras', rotulo: 'Compras', quantidade: 1 },
  ]);
});

test('busca por nome dentro da linha, sem acento, com grupo e destaque', () => {
  const pois = [
    poi({ poiId: '1', nome: 'Hospital Municipal Rocha Faria', destaque: true }),
    poi({ poiId: '2', nome: 'UPA Campo Grande', categoria: 'clinica_upa' }),
    poi({ poiId: '3', nome: 'Shopping Campo Grande', categoria: 'shopping' }),
  ];
  assert.deepEqual(
    buscarPois(pois, { termo: 'rocha faria' }).map((item) => item.poiId),
    ['1'],
  );
  assert.deepEqual(
    buscarPois(pois, { termo: 'campo grande', grupo: 'saude' })
      .map((item) => item.poiId),
    ['2'],
  );
  assert.deepEqual(
    buscarPois(pois, { somenteDestaques: true }).map((item) => item.poiId),
    ['1'],
  );
  assert.equal(buscarPois(pois, { termo: 'inexistente' }).length, 0);
});

test('relevancia poe destaque e prioridade na frente da distancia', () => {
  const pois = [
    poi({ poiId: 'perto-comum', prioridade: 3, distanciaAproximadaMetros: 50 }),
    poi({ poiId: 'destaque', prioridade: 2, destaque: true, distanciaAproximadaMetros: 700 }),
    poi({ poiId: 'prioridade', prioridade: 1, distanciaAproximadaMetros: 900 }),
  ];
  assert.deepEqual(
    ordenarPoisPor(pois, 'relevancia').map((item) => item.poiId),
    ['destaque', 'prioridade', 'perto-comum'],
  );
  assert.deepEqual(
    ordenarPoisPor(pois, 'distancia').map((item) => item.poiId),
    ['perto-comum', 'destaque', 'prioridade'],
  );
});

test('paginacao mostra uma pagina por vez', () => {
  const pois = Array.from({ length: 20 }, (_, i) =>
    poi({ poiId: String(i), ordemParada: i }));
  const primeira = paginarPois(pois, 1);
  assert.equal(primeira.exibidos.length, 8);
  assert.equal(primeira.total, 20);
  assert.equal(primeira.temMais, true);
  const terceira = paginarPois(pois, 3);
  assert.equal(terceira.exibidos.length, 20);
  assert.equal(terceira.temMais, false);
});


test('escopo por parada mostra so lugares com descida nela', () => {
  const pois = [poi({ poiId: '1', paradaId: 'a' }), poi({ poiId: '2', paradaId: 'b' })];
  assert.deepEqual(filtrarPoisPorEscopo(pois, 'parada', 'a').map((item) => item.poiId), ['1']);
  assert.equal(filtrarPoisPorEscopo(pois, 'linha', 'a').length, 2);
  assert.equal(filtrarPoisPorEscopo(pois, 'parada', null).length, 2);
});
