const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'reportes.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const { validarReporte, montarPayloadReporte, LIMITE_TITULO_REPORTE, LIMITE_TEXTO_REPORTE } = mod.exports;

test('rejeita tipo invalido, titulo vazio e descricao vazia', () => {
  assert.equal(validarReporte({ tipo: 'x', titulo: 't', texto: 'd' }).valido, false);
  assert.equal(validarReporte({ tipo: 'problema', titulo: '  ', texto: 'd' }).valido, false);
  assert.equal(validarReporte({ tipo: 'problema', titulo: 't', texto: '   ' }).valido, false);
});

test('rejeita titulo e descricao acima do limite', () => {
  assert.equal(validarReporte({ tipo: 'sugestao', titulo: 'a'.repeat(LIMITE_TITULO_REPORTE + 1), texto: 'd' }).valido, false);
  assert.equal(validarReporte({ tipo: 'outro', titulo: 't', texto: 'a'.repeat(LIMITE_TEXTO_REPORTE + 1) }).valido, false);
});

test('aceita os tres tipos', () => {
  for (const tipo of ['problema', 'sugestao', 'outro'])
    assert.equal(validarReporte({ tipo, titulo: 'Titulo', texto: 'Descricao' }).valido, true);
});

test('payload apara espacos, sem contato e omite contexto e instalacao vazios', () => {
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'problema', titulo: '  Linha some  ', texto: '  detalhe  ', versaoApp: '1.6.0-beta', plataforma: 'android' }),
    { tipo: 'problema', titulo: 'Linha some', texto: 'detalhe', versaoApp: '1.6.0-beta', plataforma: 'android' },
  );
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'sugestao', titulo: 'Ideia', texto: 'detalhe', versaoApp: '1.6.0-beta', plataforma: 'android', contexto: 'mapa', instalacaoId: '11111111-2222-4333-8444-555555555555' }),
    { tipo: 'sugestao', titulo: 'Ideia', texto: 'detalhe', versaoApp: '1.6.0-beta', plataforma: 'android', contexto: 'mapa', instalacaoId: '11111111-2222-4333-8444-555555555555' },
  );
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1.6.0-beta', plataforma: 'android', modeloAparelho: ' Redmi Note 10 Pro ', versaoSistema: 'Android 13' }),
    { tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1.6.0-beta', plataforma: 'android', modeloAparelho: 'Redmi Note 10 Pro', versaoSistema: 'Android 13' },
  );
});

test('payload inclui pacote de diagnostico e omite vazios', () => {
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1.6.0-beta', plataforma: 'android', tipoRede: 'wifi', ultimaFuncionalidade: 'mapa', fluxoLogs: 'log', permissaoNotificacao: 'concedida', tema: 'escuro', escalaFonte: 1.15, tamanhoTela: '393x873' }),
    { tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1.6.0-beta', plataforma: 'android', tipoRede: 'wifi', ultimaFuncionalidade: 'mapa', fluxoLogs: 'log', permissaoNotificacao: 'concedida', tema: 'escuro', escalaFonte: 1.15, tamanhoTela: '393x873' },
  );
  const semDiagnostico = montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', tipoRede: ' ', escalaFonte: NaN });
  assert.equal('tipoRede' in semDiagnostico, false);
  assert.equal('escalaFonte' in semDiagnostico, false);
});

test('payload inclui bateria e omite invalidos', () => {
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', bateriaPercentual: 83.6, bateriaCarregando: false, modoEconomiaBateria: true }),
    { tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', bateriaPercentual: 84, bateriaCarregando: false, modoEconomiaBateria: true },
  );
  const semBateria = montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', bateriaPercentual: NaN });
  assert.equal('bateriaPercentual' in semBateria, false);
});

test('payload inclui chave de idempotencia e omite vazia', () => {
  const chave = '11111111-2222-4333-8444-555555555555';
  assert.deepEqual(
    montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', chaveIdempotencia: chave }),
    { tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', chaveIdempotencia: chave },
  );
  const semChave = montarPayloadReporte({ tipo: 'problema', titulo: 'T', texto: 'd', versaoApp: '1', plataforma: 'android', chaveIdempotencia: '  ' });
  assert.equal('chaveIdempotencia' in semChave, false);
});
