const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

function carregar() {
  const filename = __dirname + '/mapRealtimeDelta.ts';
  const m = new Module(filename, module);
  const original = m.require.bind(m);
  m.require = (id) => id === './confiancaApresentacao'
    ? { rotuloConfianca: () => 'Estimado' }
    : original(id);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  m._compile(code, filename);
  return m.exports;
}

const { MapRealtimeDeltaBuilder, compactarLinhaEstrutural } = carregar();

function posicao(id, latitude = -22.9) {
  return {
    id, ordem: id, latitude, longitude: -43.2, timestamp: 1000,
    velocidade: 30, raw: { enorme: 'x'.repeat(500) },
    terminalPresence: { enorme: true }, presencaIdadeSegundos: 4,
  };
}

function trem(id, distancia = 100) {
  return {
    railRunId: `run-${id}`, railVehicleId: id, trainCode: id,
    linhaId: 'rail', sentidoId: 's', padraoVersaoId: 'padrao',
    state: 'InSegment', distanceAtReferenceMetres: distancia,
    referenceTimeUtc: '2026-12-18T22:00:00Z', targetDistanceMetres: 200,
    targetTimeUtc: '2026-12-18T22:01:00Z', freshUntilUtc: '2026-12-18T22:02:00Z',
    positionSource: 'RealtimeEstimated', positionQuality: 'RealtimeAnchored',
    isEstimated: true, isClamped: false, operationalStatus: 'Estimated',
    geometry: { coordinates: [[-43.7, -22.9], [-43.6, -22.9]], segmentLengths: [1], cumulativeDistances: [0, 1], totalLengthMetres: 1 },
  };
}

test('delta envia completo uma vez, depois so alterados e removidos', () => {
  const builder = new MapRealtimeDeltaBuilder();
  const linha = (posicoes) => [{ structureKey: 's', nome: '838', modal: 'onibus', posicoes }];
  const primeiro = builder.build({
    geracao: 1, estrutura: 's', linhas: linha([posicao('A'), posicao('B')]),
    railVehicles: [trem('T1')], unifiedCodes: ['838'],
  });
  assert.equal(primeiro.linhas[0].posicoes.length, 2);
  assert.equal('raw' in primeiro.linhas[0].posicoes[0], false);
  assert.equal('geometry' in primeiro.railVehicles[0], false);
  assert.deepEqual(Object.keys(primeiro.railGeometrias), ['padrao']);

  const igual = builder.build({
    geracao: 1, estrutura: 's', linhas: linha([posicao('A'), posicao('B')]),
    railVehicles: [trem('T1')], unifiedCodes: ['838'],
  });
  assert.equal(igual, null);

  const alterado = builder.build({
    geracao: 1, estrutura: 's', linhas: linha([posicao('A', -22.91)]),
    railVehicles: [], unifiedCodes: ['838'],
  });
  assert.deepEqual(alterado.linhas[0].posicoes.map((p) => p.id), ['A']);
  assert.deepEqual(alterado.linhas[0].removidos, ['onibus:838:B']);
  assert.deepEqual(alterado.railRemovidos, ['T1']);
  assert.deepEqual(alterado.railGeometrias, {});
});

test('nova geracao reenvia geometria ferroviaria uma vez', () => {
  const builder = new MapRealtimeDeltaBuilder();
  const params = {
    estrutura: 's', linhas: [], railVehicles: [trem('T1')], unifiedCodes: [],
  };
  assert.ok(builder.build({ ...params, geracao: 1 }).railGeometrias.padrao);
  assert.equal(builder.build({ ...params, geracao: 1 }), null);
  assert.ok(builder.build({ ...params, geracao: 2 }).railGeometrias.padrao);
});

test('linha estrutural nao duplica paradas por padrao nem geometria', () => {
  const linha = compactarLinhaEstrutural({
    nome: '838', modal: 'onibus', segmentos: [[[-22.9, -43.2], [-22.91, -43.21]]],
    coordenadas: [[-22.9, -43.2], [-22.91, -43.21]],
    paradas: [{ paradaId: '1', nome: 'A', latitude: -22.9, longitude: -43.2 }],
    paradasPorPadrao: { p: [{ paradaId: '1', nome: 'A', latitude: -22.9, longitude: -43.2 }] },
    terminaisOficiais: ['A'], posicoes: [posicao('A')],
  });
  assert.equal(linha.coordenadas, undefined);
  assert.equal('paradasPorPadrao' in linha, false);
  assert.equal('terminaisOficiais' in linha, false);
  assert.deepEqual(linha.posicoes, []);
});

test('payload delta de tick sem mudanca e zero e 10% alterado fica pequeno', () => {
  const builder = new MapRealtimeDeltaBuilder();
  const linhas = (deslocamento) => Array.from({ length: 10 }, (_, li) => ({
    structureKey: `s${li}`, nome: `L${li}`, modal: 'onibus',
    posicoes: Array.from({ length: 30 }, (_, i) => posicao(
      `V${li}-${i}`, -22.9 - i / 10000 - (i < 3 ? deslocamento : 0),
    )),
  }));
  const completo = builder.build({
    geracao: 1, estrutura: 's', linhas: linhas(0), railVehicles: [], unifiedCodes: [],
  });
  const parcial = builder.build({
    geracao: 1, estrutura: 's', linhas: linhas(0.001), railVehicles: [], unifiedCodes: [],
  });
  assert.ok(JSON.stringify(parcial).length < JSON.stringify(completo).length * 0.2);
});
