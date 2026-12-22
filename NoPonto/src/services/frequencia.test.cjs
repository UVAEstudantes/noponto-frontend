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
  FREQUENCIA_LINHA_ENABLED,
  deveBuscarFrequencia,
  formatarIntervalo,
  horaDaFrequencia,
  intervaloDaHora,
  movimentoDaHora,
  normalizarFrequencia,
  pontosGraficoFrequencia,
  textoDestaqueFrequencia,
  tipoDiaDeHoje,
} = carregarTs('frequencia.ts').exports;

function hora(extra = {}) {
  return {
    hora: 7,
    passagens: 120,
    intervaloTipicoSegundos: 480,
    faixaMinSegundos: 360,
    faixaMaxSegundos: 660,
    viagensPorHora: 7.5,
    ...extra,
  };
}

test('flag desligada fora do build dev e so busca com flag e versao', () => {
  assert.equal(FREQUENCIA_LINHA_ENABLED, false);
  assert.equal(deveBuscarFrequencia(false, 'versao-1'), false);
  assert.equal(deveBuscarFrequencia(true, null), false);
  assert.equal(deveBuscarFrequencia(true, ''), false);
  assert.equal(deveBuscarFrequencia(true, 'versao-1'), true);
});

test('tipo de dia de hoje separa util, sabado e domingo', () => {
  // 2026-12-21 segunda, 2026-12-26 sabado, 2026-12-27 domingo.
  assert.equal(tipoDiaDeHoje(new Date(2026, 11, 21, 12)), 'util');
  assert.equal(tipoDiaDeHoje(new Date(2026, 11, 26, 12)), 'sabado');
  assert.equal(tipoDiaDeHoje(new Date(2026, 11, 27, 12)), 'domingo');
});

test('normalizar ordena, descarta hora invalida ou repetida e aceita numero em texto', () => {
  const resposta = normalizarFrequencia(
    {
      padraoVersaoId: 'versao-1',
      tipoDia: 'util',
      atualizadoEm: '2026-12-22T10:00:00Z',
      horas: [
        hora({ hora: 18, viagensPorHora: '4' }),
        hora(),
        hora({ hora: 7, viagensPorHora: 99 }),
        hora({ hora: 24 }),
        hora({ hora: -1 }),
        'lixo',
        null,
      ],
    },
    'util',
  );
  assert.equal(resposta.padraoVersaoId, 'versao-1');
  assert.equal(resposta.atualizadoEm, '2026-12-22T10:00:00Z');
  assert.deepEqual(resposta.horas.map((item) => item.hora), [7, 18]);
  assert.equal(resposta.horas[0].viagensPorHora, 7.5);
  assert.equal(resposta.horas[1].viagensPorHora, 4);
});

test('resposta fora do contrato ou sem medida vira ainda medindo (null)', () => {
  assert.equal(normalizarFrequencia(null, 'util'), null);
  assert.equal(normalizarFrequencia({}, 'util'), null);
  assert.equal(normalizarFrequencia({ horas: 'x' }, 'util'), null);
  assert.equal(normalizarFrequencia({ horas: [] }, 'util'), null);
  // Hora existe mas sem intervalo nem viagens: nao afirma ritmo.
  assert.equal(
    normalizarFrequencia(
      { horas: [hora({ intervaloTipicoSegundos: null, viagensPorHora: null })] },
      'util',
    ),
    null,
  );
});

test('campo invalido vira null e faixa invertida e descartada', () => {
  const resposta = normalizarFrequencia(
    {
      horas: [
        hora({
          passagens: 0,
          faixaMinSegundos: 900,
          faixaMaxSegundos: 300,
        }),
        hora({ hora: 8, intervaloTipicoSegundos: -5, viagensPorHora: 6 }),
      ],
    },
    'sabado',
  );
  assert.equal(resposta.tipoDia, 'sabado');
  assert.equal(resposta.horas[0].passagens, null);
  assert.equal(resposta.horas[0].faixaMinSegundos, null);
  assert.equal(resposta.horas[0].faixaMaxSegundos, null);
  assert.equal(resposta.horas[1].intervaloTipicoSegundos, null);
  // Sem intervalo direto, deriva das viagens por hora: 3600 / 6.
  assert.equal(intervaloDaHora(resposta.horas[1]), 600);
});

test('movimento deriva do intervalo quando viagens por hora nao veio', () => {
  assert.equal(movimentoDaHora(hora({ viagensPorHora: null })), 7.5);
  assert.equal(
    movimentoDaHora(hora({ viagensPorHora: null, intervaloTipicoSegundos: null })),
    null,
  );
});

test('formatar intervalo le de relance', () => {
  assert.equal(formatarIntervalo(20), 'menos de 1 min');
  assert.equal(formatarIntervalo(480), '8 min');
  assert.equal(formatarIntervalo(3600), '1h');
  assert.equal(formatarIntervalo(4200), '1h10');
});

test('destaque diz agora so na hora atual do tipo de dia de hoje', () => {
  const item = hora();
  const agora = textoDestaqueFrequencia({
    tipoDia: 'util',
    tipoDiaHoje: 'util',
    horaSelecionada: 7,
    horaAtual: 7,
    item,
  });
  assert.equal(agora.titulo, 'Agora, a cada ~8 min');
  assert.match(agora.detalhe, /Faixa usual: 6 min a 11 min/);
  assert.match(agora.detalhe, /7,5 viagens por hora/);
  assert.match(agora.detalhe, /120 passagens observadas/);

  const sabado = textoDestaqueFrequencia({
    tipoDia: 'sabado',
    tipoDiaHoje: 'util',
    horaSelecionada: 7,
    horaAtual: 7,
    item,
  });
  assert.equal(sabado.titulo, 'Às 7h no sábado, a cada ~8 min');

  const outraHora = textoDestaqueFrequencia({
    tipoDia: 'util',
    tipoDiaHoje: 'util',
    horaSelecionada: 18,
    horaAtual: 7,
    item: hora({ hora: 18 }),
  });
  assert.equal(outraHora.titulo, 'Às 18h em dia útil, a cada ~8 min');
});

test('hora sem medida no destaque vira ainda medindo sem numero inventado', () => {
  const destaque = textoDestaqueFrequencia({
    tipoDia: 'domingo',
    tipoDiaHoje: 'util',
    horaSelecionada: 3,
    horaAtual: 7,
    item: null,
  });
  assert.equal(destaque.titulo, 'Às 3h no domingo, ainda medindo');
  assert.doesNotMatch(destaque.titulo, /\d+ min/);
});

test('grafico de area posiciona hora na coluna do dia e pico abaixo do teto', () => {
  const { pontos, caminhoArea, caminhoLinha } = pontosGraficoFrequencia(
    [hora({ hora: 0, viagensPorHora: 2 }), hora({ hora: 12, viagensPorHora: 10 })],
    240,
    100,
  );
  assert.equal(pontos.length, 2);
  assert.equal(pontos[0].x, 5);
  assert.equal(pontos[1].x, 125);
  assert.ok(pontos[1].y > 0 && pontos[1].y < pontos[0].y);
  assert.match(caminhoLinha, /^M5\.0,/);
  assert.match(caminhoArea, /Z$/);
  assert.deepEqual(pontosGraficoFrequencia([], 240, 100), {
    pontos: [],
    caminhoArea: '',
    caminhoLinha: '',
  });
});

test('horaDaFrequencia acha a hora ou devolve null', () => {
  const resposta = normalizarFrequencia({ horas: [hora()] }, 'util');
  assert.equal(horaDaFrequencia(resposta, 7).hora, 7);
  assert.equal(horaDaFrequencia(resposta, 8), null);
  assert.equal(horaDaFrequencia(null, 7), null);
});
