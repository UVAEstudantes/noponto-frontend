const test = require('node:test');
const assert = require('node:assert/strict');
const { ALTURA_NAVBAR, alturaTotalNavBar } = require('./navegacao.ts');

test('altura total da NavBar acompanha o inset do aparelho', () => {
  // Sem inset (alguns gestos): so a faixa de abas, nada gigante.
  assert.equal(alturaTotalNavBar(0), ALTURA_NAVBAR);
  // Gesto tipico.
  assert.equal(alturaTotalNavBar(16), ALTURA_NAVBAR + 16);
  // Tres botoes: inset grande entra inteiro na conta.
  assert.equal(alturaTotalNavBar(48), ALTURA_NAVBAR + 48);
  assert.equal(alturaTotalNavBar(-4), ALTURA_NAVBAR);
});
