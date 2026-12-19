const test = require('node:test');
const assert = require('node:assert/strict');
const { interpretarPushFimProximo, textoFimProximo } = require('./radarFimProximo.ts');

test('push de fim proximo com tipo, sessao, fim e tokens assinados', () => {
  const push = interpretarPushFimProximo({
    tipo: 'radar_fim_proximo',
    sessaoId: 'sessao-1',
    fimUtc: '2026-12-19T20:00:00Z',
    estenderToken: 'token-estender',
    pararToken: 'token-parar',
  });
  assert.deepEqual(push, {
    sessaoId: 'sessao-1',
    fimUtc: '2026-12-19T20:00:00Z',
    estenderToken: 'token-estender',
    pararToken: 'token-parar',
  });
});

test('push de fim proximo aceita mode e grafias de token; lixo nao vira aviso', () => {
  const push = interpretarPushFimProximo({
    mode: 'radar_fim_proximo', sessionId: 'sessao-2',
    tokenEstender: 'a', encerrarToken: 'b', fimUtc: 'invalido',
  });
  assert.equal(push.sessaoId, 'sessao-2');
  assert.equal(push.estenderToken, 'a');
  assert.equal(push.pararToken, 'b');
  assert.equal(push.fimUtc, null);
  assert.equal(interpretarPushFimProximo({ tipo: 'radar_fim_proximo' }), null);
  assert.equal(interpretarPushFimProximo({ mode: 'remote-radar', sessaoId: 'x' }), null);
  assert.equal(interpretarPushFimProximo(null), null);
});

test('texto do fim proximo mostra hora e minutos restantes', () => {
  const agora = Date.parse('2026-12-19T19:50:00Z');
  const texto = textoFimProximo('2026-12-19T20:00:00Z', agora);
  assert.match(texto.titulo, /^Radar termina às \d{2}:\d{2}$/);
  assert.match(texto.descricao, /Faltam cerca de 10 min/);
  assert.equal(textoFimProximo(null, agora).titulo, 'Radar termina em breve');
});
