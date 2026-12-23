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
  barrasGraficoMovimento,
  detalheEmbarquesHora,
  deveBuscarLotacaoJae,
  faixaMovimento,
  horaLotacao,
  normalizarPerfilLotacaoJae,
  textoJanelaBase,
  textoMovimentoHora,
} = carregarTs('lotacaoJae.ts').exports;

// Hora como o backend novo responde, dentro de tiposDia.
function horaResposta(extra = {}) {
  return {
    hora: 7,
    embarquesPorHora: 420,
    embarquesPorViagem: 38,
    nivelLotacao: 'movimentado',
    amostraDias: 28,
    medindo: false,
    ...extra,
  };
}

function resposta(horasUtil, extra = {}) {
  return {
    padraoVersaoId: 'versao-1',
    paradaId: 'estacao-1',
    escopo: 'estacao',
    atualizadoEmUtc: '2026-12-23T06:00:00Z',
    janelaInicio: '2026-10-28',
    baseAte: '2026-12-22',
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

test('normalizar seleciona o tipo de dia, escopo, janela e indice', () => {
  const util = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'util');
  assert.equal(util.padraoVersaoId, 'versao-1');
  assert.equal(util.paradaId, 'estacao-1');
  assert.equal(util.escopo, 'estacao');
  assert.equal(util.indice, 'embarquesPorViagem');
  assert.equal(util.tipoDia, 'util');
  assert.equal(util.atualizadoEm, '2026-12-23T06:00:00Z');
  assert.equal(util.janelaInicio, '2026-10-28');
  assert.equal(util.baseAte, '2026-12-22');
  assert.equal(util.horas[0].embarquesPorHora, 420);
  assert.equal(util.horas[0].embarquesPorViagem, 38);
  assert.equal(util.horas[0].amostraDias, 28);

  const sabado = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'sabado');
  assert.equal(sabado.tipoDia, 'sabado');
});

test('backend antigo sem escopo nem janela: paradaId e estacao, sem inventar janela', () => {
  const antigo = resposta([horaResposta({ nivelLotacao: 'cheio' })]);
  delete antigo.escopo;
  delete antigo.janelaInicio;
  const perfil = normalizarPerfilLotacaoJae(antigo, 'util');
  assert.equal(perfil.escopo, 'estacao');
  assert.equal(perfil.janelaInicio, null);
  assert.equal(textoJanelaBase(perfil), 'Base de embarques até 22/12 · base de até 28 dias por tipo de dia');
  // Nivel antigo "cheio" nao vira frase de veiculo cheio.
  const texto = textoMovimentoHora(perfil, 7);
  assert.doesNotMatch(texto.titulo + texto.detalhe, /cheio|encher|lotação/i);

  const linha = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], { escopo: undefined, paradaId: null, janelaInicio: undefined }),
    'util',
  );
  assert.equal(linha.escopo, 'linha');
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

test('celula medindo nao afirma movimento e hora sem indice fica ainda medindo', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta(),
      horaResposta({ hora: 3, medindo: true }),
      // So embarques por hora num perfil de embarques por viagem:
      // nao empresta o outro indice para altura nem cor.
      horaResposta({ hora: 10, embarquesPorViagem: null }),
    ]),
    'util',
  );
  const medindo = horaLotacao(perfil, 3);
  assert.equal(medindo.medindo, true);
  assert.equal(medindo.embarquesPorViagem, null);
  assert.equal(textoMovimentoHora(perfil, 3).faixa, null);
  assert.match(textoMovimentoHora(perfil, 3).titulo, /Ainda medindo o movimento às 3h/);
  assert.match(textoMovimentoHora(perfil, 10).titulo, /Ainda medindo/);
  const { barras } = barrasGraficoMovimento(perfil, 240, 100);
  assert.deepEqual(barras.map((barra) => barra.hora), [7]);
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
  // Datas fora do formato nao viram data inventada.
  const semBase = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], { baseAte: 'ontem', janelaInicio: 'antes' }),
    'util',
  );
  assert.equal(semBase.baseAte, null);
  assert.equal(semBase.janelaInicio, null);
});

test('frase de relance diz faixa e pico, sem numero de embarques', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 7, embarquesPorViagem: 70, embarquesPorHora: 700 }),
      horaResposta({ hora: 12, embarquesPorViagem: 20, embarquesPorHora: 200 }),
      horaResposta({ hora: 23, embarquesPorViagem: 5, embarquesPorHora: 30 }),
    ], { escopo: 'linha', paradaId: null }),
    'util',
  );
  const pico = textoMovimentoHora(perfil, 7);
  assert.equal(pico.titulo, 'Movimento forte às 7h nesta linha');
  assert.match(pico.detalhe, /maior movimento em dia útil/);
  assert.doesNotMatch(pico.titulo + pico.detalhe, /embarques|cheio|%/);
  assert.equal(textoMovimentoHora(perfil, 12).titulo, 'Movimento moderado às 12h nesta linha');
  assert.match(textoMovimentoHora(perfil, 12).detalhe, /abaixo do pico das 7h/i);
  assert.equal(textoMovimentoHora(perfil, 23).faixa, 'tranquilo');
  assert.match(textoMovimentoHora(perfil, 23).detalhe, /Bem abaixo do pico/);
});

test('detalhe de embarques e janela/base ficam para ajuda e rodape', () => {
  const perfil = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'util');
  const detalhe = detalheEmbarquesHora(perfil, 7);
  assert.match(detalhe, /~38 embarques por viagem/);
  assert.match(detalhe, /~420 embarques por hora/);
  assert.match(detalhe, /base de 28 dias/);
  assert.equal(
    textoJanelaBase(perfil),
    'Janela de 28/10 a 22/12 · base de até 28 dias por tipo de dia',
  );
  assert.match(detalheEmbarquesHora(perfil, 3), /ainda estamos medindo/);
});

test('altura e cor saem do mesmo indice, com pico no topo do eixo', () => {
  // Nivel do backend discorda de proposito: a faixa segue o indice
  // da altura, nao o nivel que veio na resposta.
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 7, embarquesPorViagem: 70, nivelLotacao: 'tranquilo' }),
      horaResposta({ hora: 12, embarquesPorViagem: 10, nivelLotacao: 'cheio' }),
    ]),
    'util',
  );
  const { barras, picoValor } = barrasGraficoMovimento(perfil, 240, 100);
  assert.equal(picoValor, 70);
  assert.equal(barras[0].faixa, 'forte');
  assert.equal(barras[0].altura, 100);
  assert.equal(barras[0].y, 0);
  assert.equal(barras[1].faixa, 'tranquilo');
  assert.ok(barras[1].altura < barras[0].altura);
  assert.equal(faixaMovimento(14, 70, 'embarquesPorViagem'), 'tranquilo');
  assert.equal(faixaMovimento(35, 70, 'embarquesPorViagem'), 'alto');
  assert.equal(faixaMovimento(60, 70, 'embarquesPorViagem'), 'forte');
});

test('sem embarques por viagem, o indice e embarques por hora', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 7, embarquesPorViagem: null, embarquesPorHora: 800 }),
      horaResposta({ hora: 12, embarquesPorViagem: null, embarquesPorHora: 200 }),
    ]),
    'util',
  );
  assert.equal(perfil.indice, 'embarquesPorHora');
  const { barras, picoValor } = barrasGraficoMovimento(perfil, 240, 100);
  assert.equal(picoValor, 800);
  assert.equal(barras[0].faixa, 'forte');
  assert.equal(barras[1].faixa, 'moderado');
  assert.equal(faixaMovimento(100, 800, 'embarquesPorHora'), 'tranquilo');
});

test('aba Movimento no componente, sem lotacao nem vermelho de perigo', () => {
  const fonte = fs.readFileSync(
    path.join(__dirname, '..', 'components', 'linhasComponents', 'frequenciaMovimento.tsx'),
    'utf8',
  );
  assert.match(fonte, /aba: "movimento", rotulo: "Movimento"/);
  assert.match(fonte, /aba: "frequencia", rotulo: "Frequência"/);
  assert.doesNotMatch(fonte, /rotulo: "Lotação"/);
  assert.doesNotMatch(fonte, /cores\.perigo/);
  assert.doesNotMatch(fonte, /lotação típica|Costuma encher/);
  // Detalhe numerico so entra pela ajuda.
  assert.match(fonte, /detalheEmbarquesHora\(movimento, horaSelecionada\)/);
  // Resumo de relance e janela/base no rodape da aba.
  assert.match(fonte, /resumoMovimento/);
  assert.match(fonte, /janelaBase/);
  // Eixo rotulado com a unidade do indice.
  assert.match(fonte, /unidadeMovimento/);
  assert.match(fonte, /embarques por viagem/);
});

test('lotacaoJaeApi chama o endpoint e so manda paradaId no BRT', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'lotacaoJaeApi.ts'), 'utf8');
  assert.match(fonte, /\/jae\/perfil-lotacao\/por-padrao-versao\//);
  assert.match(fonte, /modal === "brt" \? paradaId : null/);
  // Fallback BRT sem casamento cai no perfil da linha.
  assert.match(fonte, /buscarUmaVez\(padraoVersaoId, null, tipoDia, signal\)/);
  assert.match(fonte, /deveBuscarLotacaoJae/);
});
