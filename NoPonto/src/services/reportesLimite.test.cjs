const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'reportesLimite.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const {
  CHAVE_HISTORICO_REPORTES,
  INTERVALO_MINIMO_REPORTE_MS,
  JANELA_LIMITE_REPORTE_MS,
  MAX_REPORTES_POR_JANELA,
  avaliarLimiteReporte,
  gravarHistoricoReportes,
  lerHistoricoReportes,
  registrarEnvioReporte,
  textoAguardarReporte,
} = mod.exports;

test('uso normal nao bate no limite, incluindo opinioes seguidas do tutorial', () => {
  let historico = [];
  let agora = 1_000_000;
  for (let i = 0; i < MAX_REPORTES_POR_JANELA; i += 1) {
    assert.equal(avaliarLimiteReporte(historico, agora).permitido, true);
    historico = registrarEnvioReporte(historico, agora);
    agora += INTERVALO_MINIMO_REPORTE_MS + 1000;
  }
  assert.equal(historico.length, MAX_REPORTES_POR_JANELA);
});

test('intervalo minimo barra rajada e informa a espera', () => {
  const agora = 1_000_000;
  const avaliacao = avaliarLimiteReporte([agora - 1000], agora);
  assert.equal(avaliacao.permitido, false);
  assert.equal(avaliacao.aguardarMs, INTERVALO_MINIMO_REPORTE_MS - 1000);
  assert.equal(
    avaliarLimiteReporte([agora - INTERVALO_MINIMO_REPORTE_MS], agora).permitido,
    true,
  );
});

test('teto por janela barra ate o envio mais antigo sair da janela', () => {
  const inicio = 1_000_000;
  const historico = Array.from(
    { length: MAX_REPORTES_POR_JANELA },
    (_, i) => inicio + i * (INTERVALO_MINIMO_REPORTE_MS + 1000),
  );
  const agora = historico[historico.length - 1] + INTERVALO_MINIMO_REPORTE_MS + 1000;
  const avaliacao = avaliarLimiteReporte(historico, agora);
  assert.equal(avaliacao.permitido, false);
  assert.equal(avaliacao.aguardarMs, inicio + JANELA_LIMITE_REPORTE_MS - agora);
  // Passada a janela, libera e o historico antigo e podado ao registrar.
  const depois = inicio + JANELA_LIMITE_REPORTE_MS + 1;
  assert.equal(avaliarLimiteReporte(historico, depois).permitido, true);
  assert.ok(registrarEnvioReporte(historico, depois).every(instante => instante > inicio));
});

test('carimbo no futuro nao trava alem da janela e historico corrompido le vazio', async () => {
  const agora = 1_000_000;
  const avaliacao = avaliarLimiteReporte(
    Array.from({ length: MAX_REPORTES_POR_JANELA }, () => agora + 999_999_999),
    agora,
  );
  assert.equal(avaliacao.permitido, false);
  assert.ok(avaliacao.aguardarMs <= JANELA_LIMITE_REPORTE_MS);

  const dados = new Map();
  const storage = {
    getItem: async chave => dados.get(chave) ?? null,
    setItem: async (chave, valor) => { dados.set(chave, valor); },
  };
  await gravarHistoricoReportes(storage, [1, 2, 3]);
  assert.deepEqual(await lerHistoricoReportes(storage), [1, 2, 3]);
  dados.set(CHAVE_HISTORICO_REPORTES, '{quebrado');
  assert.deepEqual(await lerHistoricoReportes(storage), []);
  dados.set(CHAVE_HISTORICO_REPORTES, JSON.stringify([1, 'x', null]));
  assert.deepEqual(await lerHistoricoReportes(storage), [1]);
});

test('espera em linguagem simples', () => {
  assert.equal(textoAguardarReporte(5_000), 'alguns segundos');
  assert.equal(textoAguardarReporte(61_000), '2 minutos');
  assert.equal(textoAguardarReporte(10 * 60_000), '10 minutos');
});
