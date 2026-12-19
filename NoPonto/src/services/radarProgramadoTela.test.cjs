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

const servico = load(path.join(__dirname, 'radarProgramadoTela.ts'));

test('pre-carga importa uma vez e entrega o componente pronto', async () => {
  const componente = () => null;
  let importacoes = 0;
  const carregador = servico.criarCarregadorTelaRadarProgramado(async () => {
    importacoes += 1;
    return { default: componente };
  });
  assert.equal(carregador.precarregada(), null);
  assert.equal(await carregador.carregar(), componente);
  assert.equal(carregador.precarregada(), componente);
  assert.equal(await carregador.carregar(), componente);
  assert.equal(importacoes, 1);
});

test('falha na importacao nao trava as proximas tentativas', async () => {
  const componente = () => null;
  let tentativas = 0;
  const carregador = servico.criarCarregadorTelaRadarProgramado(async () => {
    tentativas += 1;
    if (tentativas === 1) throw new Error('rede');
    return { default: componente };
  });
  await assert.rejects(carregador.carregar());
  assert.equal(carregador.precarregada(), null);
  assert.equal(await carregador.carregar(), componente);
  assert.equal(tentativas, 2);
});

test('abertura aquece componente e dados, Rotinas usa o componente pronto', () => {
  const global = fs.readFileSync(
    path.join(__dirname, '../components/RadarProgramadoGlobal.tsx'), 'utf8');
  const rotinas = fs.readFileSync(
    path.join(__dirname, '../features/rotinas/RotinasTela.tsx'), 'utf8');
  assert.match(global, /carregarTelaRadarProgramado\(\)/);
  assert.match(global, /atualizarProgramacoesRadar\(\)/);
  assert.doesNotMatch(global, /runAfterInteractions/);
  assert.match(rotinas, /telaRadarProgramadoPrecarregada\(\)/);
});
