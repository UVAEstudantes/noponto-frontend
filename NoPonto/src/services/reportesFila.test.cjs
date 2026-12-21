const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.join(__dirname, 'reportesFila.ts');
const mod = new Module(filename, module);
mod._compile(
  ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  filename,
);
const {
  CHAVE_FILA_REPORTES,
  atrasoLimiteTaxa,
  ehChaveIdempotenciaValida,
  atrasoProximaTentativa,
  descartarReportePendente,
  enfileirarReporte,
  lerFilaReportes,
  processarFilaReportes,
  reativarReportePendente,
} = mod.exports;

const entrada = { tipo: 'problema', titulo: 'Linha some', texto: 'detalhe', contexto: 'mapa' };
const armazenamento = () => {
  const dados = new Map();
  return {
    dados,
    getItem: async chave => dados.get(chave) ?? null,
    setItem: async (chave, valor) => { dados.set(chave, valor); },
  };
};

test('enfileirar persiste e sucesso remove da fila', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 1000, 'a');
  assert.equal((await lerFilaReportes(storage)).length, 1);
  const resumo = await processarFilaReportes(storage, async e => {
    assert.deepEqual(e, entrada);
    return { ok: true };
  }, 1000);
  assert.equal(resumo.enviados, 1);
  assert.deepEqual(await lerFilaReportes(storage), []);
});

test('falha temporaria agenda nova tentativa com atraso crescente', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  let chamadas = 0;
  const enviar = async () => { chamadas += 1; return { ok: false, erro: 'sem rede' }; };
  await processarFilaReportes(storage, enviar, 0);
  let [item] = await lerFilaReportes(storage);
  assert.equal(item.tentativas, 1);
  assert.equal(item.proximaTentativaEm, atrasoProximaTentativa(1));
  // Antes do prazo nao tenta de novo.
  await processarFilaReportes(storage, enviar, item.proximaTentativaEm - 1);
  assert.equal(chamadas, 1);
  await processarFilaReportes(storage, enviar, item.proximaTentativaEm);
  [item] = await lerFilaReportes(storage);
  assert.equal(chamadas, 2);
  assert.equal(item.tentativas, 2);
  assert.ok(atrasoProximaTentativa(2) > atrasoProximaTentativa(1));
  assert.equal(item.falhaDefinitiva, false);
});

test('falha definitiva fica guardada, nao retenta sozinha e pode reativar ou descartar', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  let chamadas = 0;
  const enviar = async () => { chamadas += 1; return { ok: false, definitivo: true }; };
  await processarFilaReportes(storage, enviar, 0);
  const [item] = await lerFilaReportes(storage);
  assert.equal(item.falhaDefinitiva, true);
  assert.deepEqual(item.entrada, entrada);
  await processarFilaReportes(storage, enviar, Number.MAX_SAFE_INTEGER);
  assert.equal(chamadas, 1);
  await reativarReportePendente(storage, 'a', 5000);
  const [reativado] = await lerFilaReportes(storage);
  assert.equal(reativado.falhaDefinitiva, false);
  assert.equal(reativado.tentativas, 0);
  assert.equal(reativado.proximaTentativaEm, 5000);
  await descartarReportePendente(storage, 'a');
  assert.deepEqual(await lerFilaReportes(storage), []);
});

test('excecao no envio conta como falha temporaria e fila corrompida le vazia', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  await processarFilaReportes(storage, async () => { throw new Error('rede'); }, 0);
  const [item] = await lerFilaReportes(storage);
  assert.equal(item.tentativas, 1);
  assert.equal(item.falhaDefinitiva, false);
  storage.dados.set(CHAVE_FILA_REPORTES, '{quebrado');
  assert.deepEqual(await lerFilaReportes(storage), []);
  storage.dados.set(CHAVE_FILA_REPORTES, JSON.stringify([{ id: 'x' }, null]));
  assert.deepEqual(await lerFilaReportes(storage), []);
});


test('429 pausa a fila inteira pelo prazo do servidor, sem perder reporte', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  await enfileirarReporte(storage, { ...entrada, titulo: 'Outro' }, 0, 'b');
  const enviados = [];
  const resumo = await processarFilaReportes(storage, async e => {
    enviados.push(e.titulo);
    return { ok: false, limiteTaxa: true, aguardarMs: 180_000, erro: 'pausa' };
  }, 0);
  // So o primeiro disparou; o segundo espera a mesma pausa, sem rajada.
  assert.deepEqual(enviados, ['Linha some']);
  assert.equal(resumo.enviados, 0);
  const fila = await lerFilaReportes(storage);
  assert.equal(fila.length, 2);
  assert.equal(fila[0].aguardandoLimite, true);
  assert.equal(fila[0].falhaDefinitiva, false);
  assert.equal(fila[0].proximaTentativaEm, 180_000);
  assert.equal(fila[1].proximaTentativaEm, 180_000);
  // Antes do prazo nada retenta; no prazo, envia os dois.
  await processarFilaReportes(storage, async () => ({ ok: true }), 179_999);
  assert.equal((await lerFilaReportes(storage)).length, 2);
  const depois = await processarFilaReportes(storage, async () => ({ ok: true }), 180_000);
  assert.equal(depois.enviados, 2);
  assert.deepEqual(await lerFilaReportes(storage), []);
});

test('429 sem prazo usa pausa padrao, com piso e teto, e reativar limpa a marca', async () => {
  assert.equal(atrasoLimiteTaxa(undefined, 1), 5 * 60_000);
  assert.equal(atrasoLimiteTaxa(1_000, 1), 60_000);
  assert.equal(atrasoLimiteTaxa(999 * 60_000, 1), 60 * 60_000);
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  await processarFilaReportes(storage, async () => ({ ok: false, limiteTaxa: true }), 0);
  let [item] = await lerFilaReportes(storage);
  assert.equal(item.aguardandoLimite, true);
  assert.equal(item.proximaTentativaEm, 5 * 60_000);
  await reativarReportePendente(storage, 'a', 10_000);
  [item] = await lerFilaReportes(storage);
  assert.equal(item.aguardandoLimite, false);
  assert.equal(item.proximaTentativaEm, 10_000);
});

const CHAVE_A = '11111111-2222-4333-8444-555555555555';
const CHAVE_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

test('chave de idempotencia persiste no item e repete igual em todo retry', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a', CHAVE_A);
  const [item] = await lerFilaReportes(storage);
  assert.equal(item.chaveIdempotencia, CHAVE_A);
  const chaves = [];
  let falhas = 2;
  const enviar = async (e, chave) => {
    chaves.push(chave);
    if (falhas-- > 0) return { ok: false, erro: 'sem rede' };
    // 200 duplicado do backend chega aqui como ok e sai da fila.
    return { ok: true };
  };
  await processarFilaReportes(storage, enviar, 0, () => CHAVE_B);
  let [restante] = await lerFilaReportes(storage);
  await processarFilaReportes(storage, enviar, restante.proximaTentativaEm, () => CHAVE_B);
  [restante] = await lerFilaReportes(storage);
  const resumo = await processarFilaReportes(storage, enviar, restante.proximaTentativaEm, () => CHAVE_B);
  assert.deepEqual(chaves, [CHAVE_A, CHAVE_A, CHAVE_A]);
  assert.equal(resumo.enviados, 1);
  assert.deepEqual(await lerFilaReportes(storage), []);
});

test('item antigo sem chave ganha uma persistida antes do primeiro envio', async () => {
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a');
  const vistas = [];
  const enviar = async (e, chave) => {
    // A chave ja esta gravada quando o envio comeca: crash com a
    // resposta perdida nao gera chave diferente no retry.
    const [gravado] = await lerFilaReportes(storage);
    vistas.push([chave, gravado.chaveIdempotencia]);
    return { ok: false, erro: 'resposta perdida' };
  };
  await processarFilaReportes(storage, enviar, 0, () => CHAVE_A);
  const [item] = await lerFilaReportes(storage);
  await processarFilaReportes(storage, enviar, item.proximaTentativaEm, () => CHAVE_B);
  assert.deepEqual(vistas, [[CHAVE_A, CHAVE_A], [CHAVE_A, CHAVE_A]]);
});

test('chave corrompida e regenerada e chave invalida nunca vai no envio', async () => {
  assert.equal(ehChaveIdempotenciaValida(CHAVE_A), true);
  assert.equal(ehChaveIdempotenciaValida('nao-e-uuid'), false);
  assert.equal(ehChaveIdempotenciaValida('00000000-0000-0000-0000-000000000000'), false);
  assert.equal(ehChaveIdempotenciaValida(undefined), false);
  const storage = armazenamento();
  await enfileirarReporte(storage, entrada, 0, 'a', 'nao-e-uuid');
  const [semChave] = await lerFilaReportes(storage);
  assert.equal('chaveIdempotencia' in semChave, false);
  storage.dados.set(CHAVE_FILA_REPORTES, JSON.stringify([{
    id: 'a', entrada, chaveIdempotencia: 'quebrada', tentativas: 0,
    criadoEm: 0, proximaTentativaEm: 0,
  }]));
  const chaves = [];
  await processarFilaReportes(storage, async (e, chave) => {
    chaves.push(chave);
    return { ok: true };
  }, 0, () => CHAVE_B);
  assert.deepEqual(chaves, [CHAVE_B]);
});

test('falha ao persistir a chave nova nao prende o reporte: envia sem ela', async () => {
  const dados = new Map();
  let gravacoes = 0;
  const storage = {
    dados,
    getItem: async chave => dados.get(chave) ?? null,
    setItem: async (chave, valor) => {
      gravacoes += 1;
      // Falha so na gravacao que persistiria a chave antes do envio.
      if (gravacoes === 2) throw new Error('disco cheio');
      dados.set(chave, valor);
    },
  };
  await enfileirarReporte(storage, entrada, 0, 'a');
  const chaves = [];
  const resumo = await processarFilaReportes(storage, async (e, chave) => {
    chaves.push(chave);
    return { ok: true };
  }, 0, () => CHAVE_A);
  assert.deepEqual(chaves, [undefined]);
  assert.equal(resumo.enviados, 1);
  assert.deepEqual(await lerFilaReportes(storage), []);
});
