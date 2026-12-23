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
  barrasGraficoFrequencia,
  textoDestaqueFrequencia,
  tipoDiaDeHoje,
} = carregarTs('frequencia.ts').exports;

// Hora ja normalizada (segundos), para destaque e grafico.
function hora(extra = {}) {
  return {
    hora: 7,
    passagens: 120,
    amostraIntervalos: 40,
    medindo: false,
    intervaloTipicoSegundos: 480,
    faixaMinSegundos: 360,
    faixaMaxSegundos: 660,
    viagensPorHora: 7.5,
    ...extra,
  };
}

// Hora como o backend responde (minutos), dentro de tiposDia.
function horaResposta(extra = {}) {
  return {
    hora: 7,
    passagens: 120,
    amostraIntervalos: 40,
    medindo: false,
    intervaloTipicoMinutos: 8,
    intervaloP25Minutos: 6,
    intervaloP75Minutos: 11,
    viagensPorHora: 7.5,
    ...extra,
  };
}

function resposta(horasUtil, extra = {}) {
  return {
    padraoVersaoId: 'versao-1',
    atualizadoEmUtc: '2026-12-22T10:00:00Z',
    tiposDia: [
      { tipoDia: 'util', horas: horasUtil },
      {
        tipoDia: 'sabado',
        horas: [horaResposta({ intervaloTipicoMinutos: 15, viagensPorHora: 4 })],
      },
      { tipoDia: 'domingo', horas: [] },
    ],
    ...extra,
  };
}

test('flag ligada por padrao, igual a dos POIs, e so busca com flag e versao', () => {
  assert.equal(FREQUENCIA_LINHA_ENABLED, true);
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

test('normalizar seleciona o tipo de dia em tiposDia e converte minutos para segundos', () => {
  const util = normalizarFrequencia(resposta([horaResposta()]), 'util');
  assert.equal(util.padraoVersaoId, 'versao-1');
  assert.equal(util.tipoDia, 'util');
  // atualizadoEm interno vem do atualizadoEmUtc do contrato.
  assert.equal(util.atualizadoEm, '2026-12-22T10:00:00Z');
  assert.equal(util.horas[0].passagens, 120);
  assert.equal(util.horas[0].amostraIntervalos, 40);
  assert.equal(util.horas[0].medindo, false);
  assert.equal(util.horas[0].intervaloTipicoSegundos, 480);
  assert.equal(util.horas[0].faixaMinSegundos, 360);
  assert.equal(util.horas[0].faixaMaxSegundos, 660);
  assert.equal(util.horas[0].viagensPorHora, 7.5);

  // Mesmo payload, outro tipo de dia: fatia do sabado, nao a do util.
  const sabado = normalizarFrequencia(resposta([horaResposta()]), 'sabado');
  assert.equal(sabado.tipoDia, 'sabado');
  assert.equal(sabado.horas[0].intervaloTipicoSegundos, 900);
  assert.equal(sabado.horas[0].viagensPorHora, 4);
});

test('normalizar ordena, descarta hora invalida ou repetida e aceita numero em texto', () => {
  const normalizada = normalizarFrequencia(
    resposta([
      horaResposta({ hora: 18, viagensPorHora: '4' }),
      horaResposta(),
      horaResposta({ hora: 7, viagensPorHora: 99 }),
      horaResposta({ hora: 24 }),
      horaResposta({ hora: -1 }),
      'lixo',
      null,
    ]),
    'util',
  );
  assert.deepEqual(normalizada.horas.map((item) => item.hora), [7, 18]);
  assert.equal(normalizada.horas[0].viagensPorHora, 7.5);
  assert.equal(normalizada.horas[1].viagensPorHora, 4);
});

test('resposta fora do contrato ou sem medida vira ainda medindo (null)', () => {
  assert.equal(normalizarFrequencia(null, 'util'), null);
  assert.equal(normalizarFrequencia({}, 'util'), null);
  assert.equal(normalizarFrequencia({ tiposDia: 'x' }, 'util'), null);
  // Contrato antigo (horas soltas, sem tiposDia) nao e aceito.
  assert.equal(normalizarFrequencia({ horas: [horaResposta()] }, 'util'), null);
  // Tipo de dia pedido ausente ou sem horas.
  assert.equal(normalizarFrequencia(resposta([horaResposta()]), 'domingo'), null);
  assert.equal(
    normalizarFrequencia({ tiposDia: [{ tipoDia: 'util', horas: 'x' }] }, 'util'),
    null,
  );
  // Todas as horas medindo: nao afirma ritmo em nenhuma.
  assert.equal(
    normalizarFrequencia(
      resposta([
        horaResposta({
          medindo: true,
          intervaloTipicoMinutos: null,
          intervaloP25Minutos: null,
          intervaloP75Minutos: null,
          viagensPorHora: null,
        }),
      ]),
      'util',
    ),
    null,
  );
  // Medindo mesmo com numero junto: numero nao e afirmado.
  assert.equal(
    normalizarFrequencia(resposta([horaResposta({ medindo: true })]), 'util'),
    null,
  );
});

test('hora medindo entre horas medidas fica sem ritmo, com as contagens', () => {
  const normalizada = normalizarFrequencia(
    resposta([
      horaResposta(),
      horaResposta({
        hora: 3,
        passagens: 2,
        amostraIntervalos: 1,
        medindo: true,
        intervaloTipicoMinutos: null,
        intervaloP25Minutos: null,
        intervaloP75Minutos: null,
        viagensPorHora: null,
      }),
    ]),
    'util',
  );
  const madrugada = normalizada.horas[0];
  assert.equal(madrugada.hora, 3);
  assert.equal(madrugada.medindo, true);
  assert.equal(madrugada.passagens, 2);
  assert.equal(madrugada.amostraIntervalos, 1);
  assert.equal(madrugada.intervaloTipicoSegundos, null);
  assert.equal(madrugada.faixaMinSegundos, null);
  assert.equal(madrugada.faixaMaxSegundos, null);
  assert.equal(madrugada.viagensPorHora, null);
  assert.equal(intervaloDaHora(madrugada), null);
  assert.equal(movimentoDaHora(madrugada), null);
});

test('campo invalido vira null e faixa p25/p75 invertida e descartada', () => {
  const normalizada = normalizarFrequencia(
    resposta([
      horaResposta({
        passagens: 0,
        intervaloP25Minutos: 15,
        intervaloP75Minutos: 5,
      }),
      horaResposta({ hora: 8, intervaloTipicoMinutos: -5, viagensPorHora: 6 }),
    ]),
    'util',
  );
  assert.equal(normalizada.horas[0].passagens, null);
  assert.equal(normalizada.horas[0].faixaMinSegundos, null);
  assert.equal(normalizada.horas[0].faixaMaxSegundos, null);
  assert.equal(normalizada.horas[1].intervaloTipicoSegundos, null);
  // Sem intervalo direto, deriva das viagens por hora: 3600 / 6.
  assert.equal(intervaloDaHora(normalizada.horas[1]), 600);
});

test('frequenciaApi chama o endpoint sem query de tipo de dia', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'frequenciaApi.ts'), 'utf8');
  assert.match(fonte, /\/frequencia\/por-padrao-versao\//);
  assert.doesNotMatch(fonte, /params\s*:/);
  assert.doesNotMatch(fonte, /tipoDia=/);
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
  assert.equal(agora.titulo, 'Agora, a cada ~8 min neste sentido');
  // Coluna de relance: rotulo com quando e escopo (sentido, nao
  // parada), valor e faixa curta; numero inteiro fica no detalhe.
  assert.equal(agora.rotulo, 'Agora · neste sentido');
  assert.equal(agora.valor, 'a cada ~8 min');
  assert.equal(agora.faixa, 'costuma variar de 6 a 11 min');
  assert.equal(agora.complemento, 'costuma variar de 6 a 11 min');
  assert.match(agora.detalhe, /Costuma variar de 6 a 11 min/);
  assert.match(agora.detalhe, /~8 viagens por hora/);
  assert.doesNotMatch(agora.detalhe, /\d,\d/);
  assert.match(agora.detalhe, /120 passagens observadas/);

  const sabado = textoDestaqueFrequencia({
    tipoDia: 'sabado',
    tipoDiaHoje: 'util',
    horaSelecionada: 7,
    horaAtual: 7,
    item,
  });
  assert.equal(sabado.titulo, 'Às 7h no sábado, a cada ~8 min neste sentido');

  const outraHora = textoDestaqueFrequencia({
    tipoDia: 'util',
    tipoDiaHoje: 'util',
    horaSelecionada: 18,
    horaAtual: 7,
    item: hora({ hora: 18 }),
  });
  assert.equal(outraHora.titulo, 'Às 18h em dia útil, a cada ~8 min neste sentido');
  assert.equal(outraHora.rotulo, 'Às 18h em dia útil · neste sentido');

  // Escopo de parada so quando a medida for da parada.
  const naParada = textoDestaqueFrequencia({
    tipoDia: 'util',
    tipoDiaHoje: 'util',
    horaSelecionada: 7,
    horaAtual: 7,
    item,
    escopo: 'parada',
  });
  assert.equal(naParada.titulo, 'Agora, a cada ~8 min nesta parada');
});

test('hora sem medida no destaque vira ainda medindo sem numero inventado', () => {
  const destaque = textoDestaqueFrequencia({
    tipoDia: 'domingo',
    tipoDiaHoje: 'util',
    horaSelecionada: 3,
    horaAtual: 7,
    item: null,
  });
  assert.equal(destaque.titulo, 'Às 3h no domingo, ainda medindo neste sentido');
  assert.equal(destaque.valor, 'Ainda medindo');
  assert.doesNotMatch(destaque.titulo, /\d+ min/);
});

test('barras de frequencia posicionam a hora na coluna do dia e o pico abaixo do teto', () => {
  const barras = barrasGraficoFrequencia(
    [hora({ hora: 0, viagensPorHora: 2 }), hora({ hora: 12, viagensPorHora: 10 })],
    240,
    100,
  );
  assert.equal(barras.length, 2);
  assert.equal(barras[0].x, 5);
  assert.equal(barras[1].x, 125);
  assert.ok(barras[1].y > 0 && barras[1].y < barras[0].y);
  // Hora sem medida nao vira barra.
  assert.deepEqual(
    barrasGraficoFrequencia(
      [hora({ viagensPorHora: null, intervaloTipicoSegundos: null })],
      240,
      100,
    ),
    [],
  );
  assert.deepEqual(barrasGraficoFrequencia([], 240, 100), []);
});

test('horaDaFrequencia acha a hora ou devolve null', () => {
  const normalizada = normalizarFrequencia(resposta([horaResposta()]), 'util');
  assert.equal(horaDaFrequencia(normalizada, 7).hora, 7);
  assert.equal(horaDaFrequencia(normalizada, 8), null);
  assert.equal(horaDaFrequencia(null, 7), null);
});
