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
  LOTACAO_JAE_ENABLED,
  deveBuscarLotacaoJae,
  horaLotacao,
  normalizarPerfilLotacaoJae,
  barrasGraficoLotacao,
  fraseNivelLotacao,
  textoLotacaoHora,
} = carregarTs('lotacaoJae.ts').exports;

// Hora como o backend responde, dentro de tiposDia.
function horaResposta(extra = {}) {
  return {
    hora: 7,
    embarquesPorHora: 420,
    embarquesPorViagem: 38,
    nivelLotacao: 'cheio',
    amostraDias: 28,
    medindo: false,
    ...extra,
  };
}

function resposta(horasUtil, extra = {}) {
  return {
    padraoVersaoId: 'versao-1',
    paradaId: 'estacao-1',
    atualizadoEmUtc: '2026-12-23T06:00:00Z',
    baseAte: '2026-12-22',
    escopo: 'estacao',
    tiposDia: [
      { tipoDia: 'util', horas: horasUtil },
      {
        tipoDia: 'sabado',
        horas: [horaResposta({ embarquesPorViagem: 12, nivelLotacao: 'tranquilo' })],
      },
      { tipoDia: 'domingo', horas: [] },
    ],
    ...extra,
  };
}

test('flag ligada por padrao e busca em onibus e BRT', () => {
  assert.equal(LOTACAO_JAE_ENABLED, true);
  assert.equal(deveBuscarLotacaoJae(true, 'brt', 'versao-1', 'estacao-1'), true);
  assert.equal(deveBuscarLotacaoJae(false, 'brt', 'versao-1', 'estacao-1'), false);
  assert.equal(deveBuscarLotacaoJae(true, 'onibus', 'versao-1', null), true);
  assert.equal(deveBuscarLotacaoJae(true, 'metro', 'versao-1', 'estacao-1'), false);
  assert.equal(deveBuscarLotacaoJae(true, 'brt', '', 'estacao-1'), false);
  assert.equal(deveBuscarLotacaoJae(true, 'brt', 'versao-1', null), true);
  assert.equal(deveBuscarLotacaoJae(true, null, 'versao-1', 'estacao-1'), false);
});

test('normalizar seleciona o tipo de dia e mantem a base do Jae', () => {
  const util = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'util');
  assert.equal(util.padraoVersaoId, 'versao-1');
  assert.equal(util.paradaId, 'estacao-1');
  assert.equal(util.tipoDia, 'util');
  assert.equal(util.atualizadoEm, '2026-12-23T06:00:00Z');
  assert.equal(util.baseAte, '2026-12-22');
  assert.equal(util.escopo, 'estacao');
  assert.equal(util.horas[0].embarquesPorHora, 420);
  assert.equal(util.horas[0].embarquesPorViagem, 38);
  assert.equal(util.horas[0].nivel, 'cheio');
  assert.equal(util.horas[0].amostraDias, 28);

  const sabado = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'sabado');
  assert.equal(sabado.tipoDia, 'sabado');
  assert.equal(sabado.horas[0].nivel, 'tranquilo');
});

test('normalizar ordena, descarta hora invalida ou repetida e aceita numero em texto', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 18, embarquesPorViagem: '20', nivelLotacao: 'moderado' }),
      horaResposta(),
      horaResposta({ hora: 7, embarquesPorViagem: 99 }),
      horaResposta({ hora: 24 }),
      horaResposta({ hora: -1 }),
    ]),
    'util',
  );
  assert.deepEqual(perfil.horas.map((item) => item.hora), [7, 18]);
  assert.equal(perfil.horas[1].embarquesPorViagem, 20);
});

test('celula medindo nao afirma lotacao e nivel invalido ou sem numero cai', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta(),
      horaResposta({ hora: 3, medindo: true }),
      horaResposta({ hora: 9, nivelLotacao: 'lotado' }),
      horaResposta({
        hora: 10,
        embarquesPorHora: null,
        embarquesPorViagem: null,
        nivelLotacao: 'cheio',
      }),
    ]),
    'util',
  );
  const medindo = horaLotacao(perfil, 3);
  assert.equal(medindo.medindo, true);
  assert.equal(medindo.embarquesPorViagem, null);
  assert.equal(medindo.nivel, null);
  assert.equal(horaLotacao(perfil, 9).nivel, null);
  assert.equal(horaLotacao(perfil, 10).nivel, null);
  assert.equal(textoLotacaoHora(medindo), null);
});

test('formato inesperado ou perfil sem medida vira null', () => {
  assert.equal(normalizarPerfilLotacaoJae(null, 'util'), null);
  assert.equal(normalizarPerfilLotacaoJae({}, 'util'), null);
  assert.equal(normalizarPerfilLotacaoJae(resposta([]), 'util'), null);
  assert.equal(normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'domingo'), null);
  assert.equal(
    normalizarPerfilLotacaoJae(resposta([horaResposta({ medindo: true })]), 'util'),
    null,
  );
  // baseAte fora do formato nao vira data inventada.
  const semBase = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], { baseAte: 'ontem' }),
    'util',
  );
  assert.equal(semBase.baseAte, null);
});

test('texto da hora diz costuma e nomeia a base, sem ocupacao inventada', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([horaResposta({ embarquesPorViagem: 13.4, embarquesPorHora: 420.6 })]),
    'util',
  );
  const texto = textoLotacaoHora(horaLotacao(perfil, 7), perfil.escopo);
  assert.equal(texto.titulo, 'Costuma encher neste horário');
  // Media de janela longa le inteira: nada de "13,4 embarques".
  assert.match(texto.detalhe, /~13 embarques por viagem nesta estação/);
  assert.match(texto.detalhe, /~421 embarques por hora/);
  assert.doesNotMatch(texto.detalhe, /\d,\d/);
  assert.match(texto.detalhe, /base de 28 dias/);
  assert.doesNotMatch(texto.detalhe, /%/);

  // Media abaixo de meio embarque nao vira zero.
  const madrugada = normalizarPerfilLotacaoJae(
    resposta([horaResposta({ embarquesPorViagem: 0.4, embarquesPorHora: 0.4 })]),
    'util',
  );
  assert.match(
    textoLotacaoHora(horaLotacao(madrugada, 7)).detalhe,
    /menos de 1 embarques por viagem/,
  );

  // Sem nivel do backend, so os embarques sao afirmados.
  const semNivel = normalizarPerfilLotacaoJae(
    resposta([horaResposta({ nivelLotacao: null })]),
    'util',
  );
  assert.equal(
    textoLotacaoHora(horaLotacao(semNivel, 7)).titulo,
    'Embarques típicos neste horário',
  );
});

test('frase do resumo diz cheia, moderada ou tranquila', () => {
  assert.equal(fraseNivelLotacao('cheio'), 'costuma estar cheia');
  assert.equal(fraseNivelLotacao('movimentado'), 'costuma estar movimentada');
  assert.equal(fraseNivelLotacao('moderado'), 'costuma estar moderada');
  assert.equal(fraseNivelLotacao('tranquilo'), 'costuma estar tranquila');
});

test('barras da lotacao sobem pelo nivel e pulam hora sem nivel', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 7, embarquesPorViagem: 40 }),
      horaResposta({ hora: 8, medindo: true }),
      horaResposta({ hora: 9, nivelLotacao: null }),
      horaResposta({ hora: 12, embarquesPorViagem: 10, nivelLotacao: 'tranquilo' }),
    ]),
    'util',
  );
  const barras = barrasGraficoLotacao(perfil.horas, 240, 100);
  assert.deepEqual(barras.map((barra) => barra.hora), [7, 12]);
  assert.equal(barras[0].nivel, 'cheio');
  assert.ok(barras[0].y > 0 && barras[0].y < barras[1].y);
  assert.deepEqual(barrasGraficoLotacao([], 240, 100), []);
});

test('lotacaoJaeApi chama o endpoint do perfil com a estacao', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'lotacaoJaeApi.ts'), 'utf8');
  assert.match(fonte, /\/jae\/perfil-lotacao\/por-padrao-versao\//);
  assert.match(fonte, /params: paradaId \? \{ paradaId \}/);
  assert.match(fonte, /deveBuscarLotacaoJae/);
  // BRT sem casamento da parada cai no perfil da linha, em vez de
  // deixar aquele sentido so com a frequencia.
  assert.match(fonte, /modal !== "brt" \|\| !paradaId/);
  assert.match(fonte, /buscarUmaVez\(padraoVersaoId, null, tipoDia, signal\)/);
});
