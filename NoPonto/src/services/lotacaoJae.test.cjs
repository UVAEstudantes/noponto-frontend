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
  formatarValorIndice,
  horaLotacao,
  normalizarPerfilLotacaoJae,
  textoJanelaBase,
  textoLimiaresMovimento,
  textoMovimentoHora,
  resumoMovimentoRapido,
} = carregarTs('lotacaoJae.ts').exports;

// Hora como o backend novo responde, dentro de tiposDia: indice
// fechado com viagens das mesmas datas, faixa pelos limiares do
// modal e amostra/cobertura da celula.
function horaResposta(extra = {}) {
  return {
    hora: 7,
    embarquesPorHora: 420,
    embarquesPorViagem: 38,
    faixaMovimento: 'moderado_movimento',
    coberturaGps: 0.9,
    amostraViagens: 300,
    amostraDiasGps: 36,
    motivoSemIndice: null,
    nivelLotacao: 'moderado',
    amostraDias: 28,
    medindo: false,
    ...extra,
  };
}

// Hora sem indice: so embarques, com o motivo do backend.
function horaSemIndice(extra = {}) {
  return horaResposta({
    embarquesPorViagem: null,
    faixaMovimento: null,
    coberturaGps: null,
    amostraViagens: 0,
    amostraDiasGps: 0,
    motivoSemIndice: 'sem_viagens_mesmas_datas',
    nivelLotacao: null,
    ...extra,
  });
}

function resposta(horasUtil, extra = {}) {
  return {
    padraoVersaoId: 'versao-1',
    paradaId: 'estacao-1',
    modal: 'brt',
    escopo: 'estacao',
    atualizadoEmUtc: '2026-12-23T06:00:00Z',
    janelaInicio: '2026-10-28',
    baseAte: '2026-12-22',
    base: 'movimento',
    limiaresVersao: '2026-12-23-v1',
    tiposDia: [
      { tipoDia: 'util', horas: horasUtil },
      {
        tipoDia: 'sabado',
        horas: [horaResposta({ embarquesPorViagem: 12, faixaMovimento: 'pouco_movimento', nivelLotacao: 'tranquilo' })],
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
  assert.equal(util.modal, 'brt');
  assert.equal(util.base, 'movimento');
  assert.equal(util.limiaresVersao, '2026-12-23-v1');
  assert.equal(util.indice, 'embarquesPorViagem');
  assert.equal(util.tipoDia, 'util');
  assert.equal(util.atualizadoEm, '2026-12-23T06:00:00Z');
  assert.equal(util.janelaInicio, '2026-10-28');
  assert.equal(util.baseAte, '2026-12-22');
  assert.equal(util.horas[0].embarquesPorHora, 420);
  assert.equal(util.horas[0].embarquesPorViagem, 38);
  assert.equal(util.horas[0].faixaMovimento, 'moderado_movimento');
  assert.equal(util.horas[0].coberturaGps, 0.9);
  assert.equal(util.horas[0].amostraViagens, 300);
  assert.equal(util.horas[0].amostraDiasGps, 36);
  assert.equal(util.horas[0].motivoSemIndice, null);
  assert.equal(util.horas[0].amostraDias, 28);

  const sabado = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'sabado');
  assert.equal(sabado.tipoDia, 'sabado');
});

test('backend antigo sem escopo nem janela: paradaId e estacao, sem inventar janela', () => {
  const antigo = resposta([
    horaResposta({ nivelLotacao: 'cheio', faixaMovimento: undefined, motivoSemIndice: undefined }),
  ]);
  delete antigo.escopo;
  delete antigo.janelaInicio;
  delete antigo.base;
  delete antigo.limiaresVersao;
  const perfil = normalizarPerfilLotacaoJae(antigo, 'util');
  assert.equal(perfil.escopo, 'estacao');
  assert.equal(perfil.janelaInicio, null);
  assert.equal(perfil.base, null);
  // Sem base/faixa do backend novo, nao inventa faixa do pico nem
  // dos limiares antigos: embarques por hora, barra neutra.
  assert.equal(perfil.indice, 'embarquesPorHora');
  assert.equal(barrasGraficoMovimento(perfil, 240, 100).barras[0].faixa, null);
  assert.equal(textoJanelaBase(perfil), 'Base de embarques até 22/12 · base de até 28 dias por tipo de dia');
  // Nivel antigo "cheio" nao vira frase de veiculo cheio.
  const texto = textoMovimentoHora(perfil, 7);
  assert.doesNotMatch(texto.titulo + texto.detalhe, /cheio|encher|lotação/i);

  const linha = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], { escopo: undefined, paradaId: null, janelaInicio: undefined, base: undefined }),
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
      // Sem indice nesta hora, com motivo: nao empresta o outro
      // indice para altura nem cor.
      horaSemIndice({ hora: 10, motivoSemIndice: 'amostra_insuficiente' }),
    ], { escopo: 'linha', paradaId: null }),
    'util',
  );
  const medindo = horaLotacao(perfil, 3);
  assert.equal(medindo.medindo, true);
  assert.equal(medindo.embarquesPorViagem, null);
  assert.equal(textoMovimentoHora(perfil, 3).faixa, null);
  assert.match(textoMovimentoHora(perfil, 3).titulo, /Ainda medindo o movimento às 3h/);
  const semIndice = textoMovimentoHora(perfil, 10);
  assert.equal(semIndice.faixa, null);
  assert.match(semIndice.titulo, /às 10h nesta linha: embarques típicos de ~420 por hora, ainda sem faixa/);
  assert.match(semIndice.detalhe, /viagens observadas o bastante/);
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
      horaResposta({ hora: 7, embarquesPorViagem: 70, embarquesPorHora: 700, faixaMovimento: 'muito_movimento' }),
      horaResposta({ hora: 12, embarquesPorViagem: 20, embarquesPorHora: 200, faixaMovimento: 'moderado_movimento' }),
      horaResposta({ hora: 23, embarquesPorViagem: 5, embarquesPorHora: 30, faixaMovimento: 'pouco_movimento' }),
    ], { escopo: 'linha', paradaId: null }),
    'util',
  );
  const pico = textoMovimentoHora(perfil, 7);
  assert.equal(pico.titulo, 'Muito movimento às 7h nesta linha');
  assert.equal(pico.rotulo, 'Movimento · nesta linha');
  assert.equal(pico.valor, 'Muito');
  assert.equal(pico.complemento, 'às 7h · pico em dia útil');
  assert.equal(textoMovimentoHora(perfil, 12).valor, 'Moderado');
  assert.equal(textoMovimentoHora(perfil, 23).valor, 'Pouco');
  assert.match(pico.detalhe, /maior movimento em dia útil/);
  assert.doesNotMatch(pico.titulo + pico.detalhe, /embarques|cheio|%/);
  assert.equal(textoMovimentoHora(perfil, 12).titulo, 'Movimento moderado às 12h nesta linha');
  assert.match(textoMovimentoHora(perfil, 12).detalhe, /abaixo do pico das 7h/i);
  assert.equal(textoMovimentoHora(perfil, 23).faixa, 'pouco_movimento');
  assert.equal(textoMovimentoHora(perfil, 23).titulo, 'Pouco movimento às 23h nesta linha');
  assert.match(textoMovimentoHora(perfil, 23).detalhe, /Bem abaixo do pico/);
});

test('detalhe de embarques e janela/base ficam para ajuda e rodape', () => {
  const perfil = normalizarPerfilLotacaoJae(resposta([horaResposta()]), 'util');
  const detalhe = detalheEmbarquesHora(perfil, 7);
  assert.match(detalhe, /~38 embarques por viagem/);
  assert.match(detalhe, /~420 embarques por hora/);
  assert.match(detalhe, /300 viagens observadas em 36 dias nas datas da base/);
  assert.match(detalhe, /cobertura de 90% das datas/);
  assert.match(detalhe, /base de 28 dias/);
  assert.equal(
    textoJanelaBase(perfil),
    'Janela de 28/10 a 22/12 · base de até 28 dias por tipo de dia',
  );
  assert.match(detalheEmbarquesHora(perfil, 3), /ainda estamos medindo/);
});

test('altura e cor saem do indice, faixa e a do backend', () => {
  // Faixa discorda de qualquer limiar que a tela pudesse chutar:
  // vale a faixaMovimento da resposta, nao posicao no pico nem
  // tabela local.
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaResposta({ hora: 7, embarquesPorViagem: 70, faixaMovimento: 'pouco_movimento', nivelLotacao: 'tranquilo' }),
      horaResposta({ hora: 12, embarquesPorViagem: 10, faixaMovimento: 'muito_movimento', nivelLotacao: 'cheio' }),
    ], { escopo: 'linha', paradaId: null }),
    'util',
  );
  const { barras, picoValor } = barrasGraficoMovimento(perfil, 240, 100);
  assert.equal(picoValor, 70);
  assert.equal(barras[0].faixa, 'pouco_movimento');
  assert.equal(barras[0].altura, 100);
  assert.equal(barras[0].y, 0);
  assert.equal(barras[1].faixa, 'muito_movimento');
  assert.ok(barras[1].altura < barras[0].altura);
  assert.equal(textoMovimentoHora(perfil, 12).titulo, 'Muito movimento às 12h nesta linha');
});

test('base embarques: sem faixa relativa ao pico, motivo explicado', () => {
  // Estado imediato do backend novo: tabela diaria ainda sem
  // viagens nas datas da janela. Pico nao vira "muito movimento".
  const perfil = normalizarPerfilLotacaoJae(
    resposta([
      horaSemIndice({ hora: 7, embarquesPorHora: 800 }),
      horaSemIndice({ hora: 12, embarquesPorHora: 200 }),
      horaSemIndice({ hora: 23, embarquesPorHora: 20, motivoSemIndice: 'cobertura_gps_baixa', coberturaGps: 0.4, amostraViagens: 50, amostraDiasGps: 10 }),
    ], { escopo: 'linha', paradaId: null, base: 'embarques' }),
    'util',
  );
  assert.equal(perfil.base, 'embarques');
  assert.equal(perfil.indice, 'embarquesPorHora');
  const { barras, picoValor } = barrasGraficoMovimento(perfil, 240, 100);
  assert.equal(picoValor, 800);
  assert.deepEqual(barras.map((barra) => barra.faixa), [null, null, null]);
  const pico = textoMovimentoHora(perfil, 7);
  assert.equal(pico.faixa, null);
  // Sem indice, o relance e a posicao no pico da propria linha,
  // sem faixa inventada nem frase de veiculo cheio; o numero de
  // embarques fica no titulo acessivel e no detalhe.
  assert.equal(pico.rotulo, 'Movimento · nesta linha');
  assert.equal(pico.valor, 'Horário de pico');
  assert.match(pico.complemento, /maior movimento em dia útil/);
  assert.match(pico.titulo, /Horário de pico às 7h nesta linha: embarques típicos de ~800 por hora/);
  assert.equal(textoMovimentoHora(perfil, 12).valor, 'Bem fora do pico');
  assert.equal(textoMovimentoHora(perfil, 12).complemento, 'às 12h · pico às 7h');
  assert.equal(perfil.aceitaJaeInferido, false);
  const comJae = normalizarPerfilLotacaoJae(
    resposta([horaSemIndice({ hora: 7 })], { escopo: 'linha', paradaId: null, aceitaJaeInferido: true }),
    'util',
  );
  assert.equal(comJae.aceitaJaeInferido, true);
  assert.match(pico.detalhe, /sem viagens observadas nas mesmas datas/);
  assert.doesNotMatch(pico.titulo + pico.valor + pico.complemento, /cheio|encher/i);
  assert.doesNotMatch(pico.titulo + pico.detalhe, /muito movimento|pouco movimento|moderado/i);
  assert.match(textoMovimentoHora(perfil, 23).detalhe, /cobertura das viagens observadas/);
  assert.match(textoLimiaresMovimento(perfil), /Ainda sem índice por viagem/);
});

test('base movimento de outro tipo de dia nao inventa faixa neste', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([horaSemIndice({ hora: 7 })], { escopo: 'linha', paradaId: null, base: 'movimento' }),
    'util',
  );
  assert.equal(perfil.indice, 'embarquesPorHora');
  assert.equal(barrasGraficoMovimento(perfil, 240, 100).barras[0].faixa, null);
});

test('limiares: valores da resposta na ajuda, sem inventar numero', () => {
  const comValores = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], {
      escopo: 'linha', paradaId: null,
      limiarModeradoMovimento: 20, limiarMuitoMovimento: 45,
    }),
    'util',
  );
  assert.equal(comValores.limiarModeradoMovimento, 20);
  assert.equal(comValores.limiarMuitoMovimento, 45);
  const texto = textoLimiaresMovimento(comValores);
  assert.match(texto, /moderado a partir de 20/);
  assert.match(texto, /muito a partir de 45 embarques por viagem/);
  // Perfil sem os valores (so limiaresVersao): frase sem numero e
  // sem expor a versao interna.
  const semValores = normalizarPerfilLotacaoJae(
    resposta([horaResposta()], { escopo: 'linha', paradaId: null }),
    'util',
  );
  assert.equal(semValores.limiarModeradoMovimento, null);
  assert.doesNotMatch(textoLimiaresMovimento(semValores), /\d|2026-12-23-v1/);
});

test('estacao BRT: embarques da catraca, sem faixa nem motivo de viagens', () => {
  const perfil = normalizarPerfilLotacaoJae(
    resposta([horaSemIndice({ hora: 7, embarquesPorHora: 900 })], { base: 'embarques' }),
    'util',
  );
  assert.equal(perfil.escopo, 'estacao');
  assert.equal(perfil.indice, 'embarquesPorHora');
  const texto = textoMovimentoHora(perfil, 7);
  assert.match(texto.titulo, /Horário de pico às 7h nesta estação/);
  assert.equal(texto.valor, 'Horário de pico');
  assert.match(texto.complemento, /maior movimento/);
  assert.match(texto.detalhe, /embarques da catraca/);
});

test('eixo e resumo em forma curta, inteiro so no detalhe', () => {
  assert.equal(formatarValorIndice(20), '20');
  assert.equal(formatarValorIndice(850), '850');
  assert.equal(formatarValorIndice(1000), '1 mil');
  assert.equal(formatarValorIndice(1282), '1,3 mil');
  assert.equal(formatarValorIndice(12500), '13 mil');
  const perfil = normalizarPerfilLotacaoJae(
    resposta([horaSemIndice({ hora: 17, embarquesPorHora: 1282 })],
      { escopo: 'linha', paradaId: null, base: 'embarques' }),
    'util',
  );
  const texto = textoMovimentoHora(perfil, 17);
  assert.equal(texto.valor, 'Horário de pico');
  assert.match(detalheEmbarquesHora(perfil, 17), /~1\.282 embarques por hora/);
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
  // Resumo de relance em duas colunas; janela/base e detalhe da
  // ajuda, nao do rodape, que e uma linha so.
  assert.match(fonte, /ColunaResumo/);
  assert.match(fonte, /resumoMovimento/);
  assert.match(fonte, /janelaBase/);
  assert.match(fonte, /TopicoAjuda/);
  assert.match(fonte, /sem faixa ainda · toque numa hora/);
  assert.doesNotMatch(fonte, /não é ocupação do veículo nem tempo real/);
  // Eixo rotulado com a unidade do indice.
  assert.match(fonte, /unidadeMovimento/);
  assert.match(fonte, /embarques por viagem/);
  // Legenda so das tres faixas do backend e so com indice fechado;
  // barra sem faixa e neutra, limiares explicados na ajuda.
  assert.match(fonte, /pouco_movimento/);
  assert.match(fonte, /muito_movimento/);
  assert.doesNotMatch(fonte, /"tranquilo"|"forte"|"alto"/);
  assert.match(fonte, /movimento\?\.indice === "embarquesPorViagem"/);
  assert.match(fonte, /textoLimiaresMovimento\(movimento\)/);
});

test('lotacaoJaeApi chama o endpoint e so manda paradaId no BRT', () => {
  const fonte = fs.readFileSync(path.join(__dirname, 'lotacaoJaeApi.ts'), 'utf8');
  assert.match(fonte, /\/jae\/perfil-lotacao\/por-padrao-versao\//);
  assert.match(fonte, /modal === "brt" \? paradaId : null/);
  // Fallback BRT sem casamento cai no perfil da linha.
  assert.match(fonte, /buscarUmaVez\(padraoVersaoId, null, tipoDia, signal\)/);
  assert.match(fonte, /deveBuscarLotacaoJae/);
});

test('resumo rapido compara com a media das horas com embarques', () => {
  const horas = [100, 100, 100, 100, 200].map((embarquesPorHora, i) =>
    horaSemIndice({ hora: 5 + i, embarquesPorHora }),
  );
  const perfil = normalizarPerfilLotacaoJae(
    resposta(horas, { escopo: 'linha', paradaId: null, base: 'embarques' }),
    'util',
  );
  // Media 120; 200 e +67%, arredondado para +65%.
  assert.deepEqual(resumoMovimentoRapido(perfil, 9), {
    titulo: 'Horário de pico',
    apoio: '65% mais embarques que a média do dia',
  });
  assert.equal(resumoMovimentoRapido(perfil, 5).titulo, 'Movimento baixo');
});
