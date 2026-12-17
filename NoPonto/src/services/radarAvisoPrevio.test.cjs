const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ANTECEDENCIA_AVISO_PREVIO_MS,
  CANAL_PUSH_AVISO_PREVIO,
  CATEGORIA_PUSH_AVISO_PREVIO,
  chaveAvisoPrevio,
  selecionarAvisoPrevio,
  proximoInstanteAvisoPrevio,
  interpretarPushAvisoPrevio,
  solicitarAberturaRadarProgramado,
  assinarAberturaRadarProgramado,
  consumirPedidoAberturaRadarProgramado,
  notificarOcorrenciaSilenciada,
  assinarOcorrenciaSilenciada,
  notificarProgramacoesAlteradas,
  assinarProgramacoesAlteradas,
  textoAvisoPrevio,
} = require('./radarAvisoPrevio.ts');

const inicio = Date.parse('2026-12-16T11:00:00.000Z');
const programacao = (extra = {}) => ({
  id: 'p1', nome: 'Ida para o trabalho', horaLocal: '08:00:00', estado: 'ativa',
  proximaExecucaoUtc: new Date(inicio).toISOString(), ...extra,
});

test('avisa dentro da janela de 30 minutos e nao fora dela', () => {
  const lista = [programacao()];
  assert.equal(selecionarAvisoPrevio(lista, inicio - ANTECEDENCIA_AVISO_PREVIO_MS - 1, new Set()), null);
  const aviso = selecionarAvisoPrevio(lista, inicio - ANTECEDENCIA_AVISO_PREVIO_MS, new Set());
  assert.equal(aviso.nome, 'Ida para o trabalho');
  assert.equal(aviso.horaLocal, '08:00');
  assert.equal(selecionarAvisoPrevio(lista, inicio, new Set()), null);
});

test('nao repete aviso ja mostrado nem avisa programacao pausada', () => {
  const lista = [programacao(), programacao({ id: 'p2', estado: 'pausada' })];
  const jaAvisadas = new Set([chaveAvisoPrevio('p1', new Date(inicio).toISOString())]);
  assert.equal(selecionarAvisoPrevio(lista, inicio - 10 * 60_000, jaAvisadas), null);
});

test('proximo instante agenda o timer para 30 minutos antes', () => {
  const lista = [programacao()];
  assert.equal(
    proximoInstanteAvisoPrevio(lista, inicio - 2 * 60 * 60_000, new Set()),
    inicio - ANTECEDENCIA_AVISO_PREVIO_MS,
  );
  assert.equal(proximoInstanteAvisoPrevio(lista, inicio - 5 * 60_000, new Set()), inicio - 5 * 60_000);
  assert.equal(proximoInstanteAvisoPrevio(lista, inicio + 1, new Set()), null);
});

test('interpreta apenas push de aviso previo com programacao', () => {
  assert.deepEqual(
    interpretarPushAvisoPrevio({
      mode: 'radar-aviso-previo', programacaoId: 'p1',
      ocorrenciaUtc: '2026-12-16T11:00:00.000Z',
    }),
    {
      programacaoId: 'p1', ocorrenciaUtc: '2026-12-16T11:00:00.000Z',
      silenciarToken: null, anteciparToken: null,
    },
  );
  assert.deepEqual(
    interpretarPushAvisoPrevio({ mode: 'radar-aviso-previo', programacaoId: 'p1' }),
    {
      programacaoId: 'p1', ocorrenciaUtc: null,
      silenciarToken: null, anteciparToken: null,
    },
  );
  assert.equal(interpretarPushAvisoPrevio({ mode: 'aviso', programacaoId: 'p1' }), null);
  assert.equal(interpretarPushAvisoPrevio({ mode: 'radar-aviso-previo' }), null);
  assert.equal(interpretarPushAvisoPrevio(null), null);
});

test('pedido de abertura avisa ouvintes, vale para quem monta depois e expira', () => {
  const agora = 1_000_000;
  const recebidos = [];
  const cancelar = assinarAberturaRadarProgramado(p => recebidos.push(p.programacaoId), agora);
  solicitarAberturaRadarProgramado('p1', agora);
  assert.deepEqual(recebidos, ['p1']);
  cancelar();

  const tardios = [];
  const cancelarTardio = assinarAberturaRadarProgramado(p => tardios.push(p.programacaoId), agora + 60_000);
  assert.deepEqual(tardios, ['p1']);
  cancelarTardio();

  assert.equal(consumirPedidoAberturaRadarProgramado(agora + 60_000).programacaoId, 'p1');
  assert.equal(consumirPedidoAberturaRadarProgramado(agora + 60_000), null);

  solicitarAberturaRadarProgramado('p2', agora);
  assert.equal(consumirPedidoAberturaRadarProgramado(agora + 3 * 60_000), null);
});

test('ocorrencia silenciada avisa ouvintes ate cancelar a assinatura', () => {
  const recebidos = [];
  const cancelar = assinarOcorrenciaSilenciada(id => recebidos.push(id));
  notificarOcorrenciaSilenciada('p1');
  assert.deepEqual(recebidos, ['p1']);
  cancelar();
  notificarOcorrenciaSilenciada('p1');
  assert.deepEqual(recebidos, ['p1']);
});

test('texto do aviso destaca nome e horario com descricao curta', () => {
  // Mesmo texto do titulo/mensagem que o backend manda no push.
  assert.deepEqual(textoAvisoPrevio('Teste', '19:50', 30), {
    titulo: 'Teste · 19:50',
    descricao: 'Radar Programado começa em 30 min',
  });
  // Nome padrao gerado pelo app nao repete o horario.
  assert.equal(textoAvisoPrevio('Radar 08:00', '08:00', 30).titulo, 'Radar Programado · 08:00');
  assert.equal(textoAvisoPrevio('  ', '08:00', 30).titulo, 'Radar Programado · 08:00');
  // Minutos limitados a janela do aviso.
  assert.equal(textoAvisoPrevio('Trabalho', '08:00', 12).descricao,
    'Radar Programado começa em 12 min');
  assert.equal(textoAvisoPrevio('Trabalho', '08:00', 45).descricao,
    'Radar Programado começa em 30 min');
  assert.equal(textoAvisoPrevio('Trabalho', '08:00', 0).descricao,
    'Radar Programado começa em 1 min');
});

test('categoria do push nao tem hifen nem dois pontos e canal e o do backend', () => {
  // Com '-' ou ':' o expo-notifications nao casa a categoria registrada e
  // os botoes somem; canal precisa ser o mesmo channelId que o backend envia.
  assert.equal(CATEGORIA_PUSH_AVISO_PREVIO, 'radar_aviso_previo');
  assert.doesNotMatch(CATEGORIA_PUSH_AVISO_PREVIO, /[-:]/);
  assert.equal(CANAL_PUSH_AVISO_PREVIO, 'radar-aviso-previo-v1');
});

test('servico FCM nativo usa o mesmo modo, categoria e canal do aviso previo', () => {
  // O push chega so com dados e quem monta a notificacao com botoes e o
  // servico FCM delegando ao expo-notifications; se os identificadores
  // divergirem entre JS e Kotlin, a categoria registrada nao casa.
  const fs = require('node:fs');
  const path = require('node:path');
  const servico = fs.readFileSync(path.resolve(
    __dirname,
    '../../modules/radar-native-notification/android/src/main/java/'
      + 'expo/modules/radarnativenotification/RadarFirebaseMessagingService.kt',
  ), 'utf8');
  assert.match(servico, /MODE_AVISO_PREVIO = "radar-aviso-previo"/);
  assert.match(servico, /CATEGORIA_AVISO_PREVIO = "radar_aviso_previo"/);
  assert.match(servico, /CANAL_AVISO_PREVIO = "radar-aviso-previo-v1"/);
  assert.match(servico, /dados\["categoryId"\] = categoria/);
  assert.match(servico, /dados\["channelId"\] = canal/);
});

test('alteracao de programacao avisa ouvintes ate cancelar a assinatura', () => {
  // Criar/editar com o app aberto e o push recebido usam este aviso para o
  // toast reavaliar na hora, sem esperar o timer da lista antiga.
  let chamadas = 0;
  const cancelar = assinarProgramacoesAlteradas(() => { chamadas++; });
  notificarProgramacoesAlteradas();
  assert.equal(chamadas, 1);
  cancelar();
  notificarProgramacoesAlteradas();
  assert.equal(chamadas, 1);
});


test('tokens assinados das acoes sao lidos com tolerancia de grafia', () => {
  const base = { mode: 'radar-aviso-previo', programacaoId: 'p1' };
  assert.equal(
    interpretarPushAvisoPrevio({ ...base, anteciparToken: 'abc' }).anteciparToken,
    'abc',
  );
  assert.equal(
    interpretarPushAvisoPrevio({ ...base, tokenAntecipar: 'def' }).anteciparToken,
    'def',
  );
  assert.equal(
    interpretarPushAvisoPrevio({ ...base, silenciar_token: 'ghi' }).silenciarToken,
    'ghi',
  );
  // Payload antigo sem token de antecipar: null, sem quebrar o aviso.
  assert.equal(
    interpretarPushAvisoPrevio({ ...base, silenciarToken: 'jkl' }).anteciparToken,
    null,
  );
  assert.equal(
    interpretarPushAvisoPrevio({ ...base, anteciparToken: 'x'.repeat(201) }).anteciparToken,
    null,
  );
});
