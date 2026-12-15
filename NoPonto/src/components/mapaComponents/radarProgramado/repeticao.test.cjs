const test = require('node:test');
const assert = require('node:assert/strict');
const { presetRepeticao, diasDoPreset, resumoRepeticao } = require('./repeticao.ts');

test('identifica presets a partir dos dias e da data', () => {
  assert.equal(presetRepeticao([1, 2, 3, 4, 5], null), 'seg-sex');
  assert.equal(presetRepeticao([6, 0, 1, 2, 3, 4, 5], null), 'diariamente');
  assert.equal(presetRepeticao([1, 3, 5], null), 'personalizado');
  assert.equal(presetRepeticao([], '2026-12-20'), 'uma-vez');
});

test('preset semanal devolve copia dos dias e manual nao altera', () => {
  const dias = diasDoPreset('seg-sex');
  assert.deepEqual(dias, [1, 2, 3, 4, 5]);
  dias.push(6);
  assert.deepEqual(diasDoPreset('seg-sex'), [1, 2, 3, 4, 5]);
  assert.equal(diasDoPreset('personalizado'), null);
  assert.equal(diasDoPreset('uma-vez'), null);
});

test('resume a repeticao para exibicao', () => {
  assert.equal(resumoRepeticao([1, 2, 3, 4, 5], null), 'Seg. a Sex.');
  assert.equal(resumoRepeticao([0, 1, 2, 3, 4, 5, 6], null), 'Todos os dias');
  assert.equal(resumoRepeticao([5, 1], null), 'Seg · Sex');
  assert.equal(resumoRepeticao([], '2026-12-20'), 'Uma vez · 20/12/2026');
});
