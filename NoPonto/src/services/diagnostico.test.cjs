const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'diagnostico.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const {
  registrarEventoDiagnostico,
  obterFluxoLogsDiagnostico,
  mapearTipoRede,
  mapearPermissaoNotificacao,
  funcionalidadeDaRota,
  MAX_EVENTOS_DIAGNOSTICO,
  LIMITE_FLUXO_LOGS,
} = mod.exports;

test('mapeia tipo de rede', () => {
  assert.equal(mapearTipoRede({ type: 'WIFI', isConnected: true }), 'wifi');
  assert.equal(mapearTipoRede({ type: 'CELLULAR', isConnected: true }), 'dados');
  assert.equal(mapearTipoRede({ type: 'NONE', isConnected: false }), 'sem_conexao');
  assert.equal(mapearTipoRede({ type: 'WIFI', isConnected: false }), 'sem_conexao');
  assert.equal(mapearTipoRede({ type: 'ETHERNET', isConnected: true }), 'outro');
  assert.equal(mapearTipoRede({}), 'outro');
});

test('mapeia permissao de notificacao', () => {
  assert.equal(mapearPermissaoNotificacao({ granted: true, status: 'granted' }), 'concedida');
  assert.equal(mapearPermissaoNotificacao({ granted: false, status: 'undetermined' }), 'nao_solicitada');
  assert.equal(mapearPermissaoNotificacao({ granted: false, status: 'denied' }), 'negada');
});

test('mapeia rota para funcionalidade', () => {
  assert.equal(funcionalidadeDaRota('/'), 'mapa');
  assert.equal(funcionalidadeDaRota('/linhas'), 'linhas');
  assert.equal(funcionalidadeDaRota('/configuracao/'), 'configuracoes');
  assert.equal(funcionalidadeDaRota(null), undefined);
});

test('anel de eventos limita quantidade e tamanho total', () => {
  for (let i = 0; i < MAX_EVENTOS_DIAGNOSTICO + 10; i++)
    registrarEventoDiagnostico(`evento ${i} ${'x'.repeat(300)}`);
  const fluxo = obterFluxoLogsDiagnostico();
  assert.ok(fluxo.length <= LIMITE_FLUXO_LOGS);
  assert.ok(!fluxo.includes('evento 0 '));
  assert.ok(fluxo.includes(`evento ${MAX_EVENTOS_DIAGNOSTICO + 9} `));
});
