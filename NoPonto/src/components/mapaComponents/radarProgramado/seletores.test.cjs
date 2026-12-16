const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarHora, partesHora, formatarDataLocal, partesData, gradeDoMes, dataPassada, deslocarMes, indiceRoleta } = require('./seletores.ts');

test('formata e interpreta horario local', () => {
  assert.equal(formatarHora(8, 5), '08:05');
  assert.deepEqual(partesHora('23:59:00'), { hora: 23, minuto: 59 });
  assert.deepEqual(partesHora('invalido'), { hora: 8, minuto: 0 });
});

test('grade do mes comeca no domingo e completa as semanas', () => {
  const grade = gradeDoMes(2026, 11);
  assert.equal(grade.length % 7, 0);
  assert.equal(grade.filter((dia) => dia !== null).length, 31);
  assert.equal(grade[2], 1);
});

test('data passada e navegacao entre meses', () => {
  const hoje = new Date(2026, 9, 23);
  assert.equal(dataPassada(2026, 9, 22, hoje), true);
  assert.equal(dataPassada(2026, 9, 23, hoje), false);
  assert.deepEqual(deslocarMes(2026, 11, 1), { ano: 2027, mes: 0 });
  assert.deepEqual(deslocarMes(2026, 0, -1), { ano: 2025, mes: 11 });
  assert.equal(formatarDataLocal(2026, 9, 5), '2026-10-05');
  assert.deepEqual(partesData('2026-12-20', hoje), { ano: 2026, mes: 11, dia: 20 });
  assert.deepEqual(partesData(null, hoje), { ano: 2026, mes: 9, dia: 23 });
});

test('indice da roleta arredonda e limita nas pontas', () => {
  assert.equal(indiceRoleta(0, 48, 60), 0);
  assert.equal(indiceRoleta(48 * 30 - 10, 48, 60), 30);
  assert.equal(indiceRoleta(-200, 48, 60), 0);
  assert.equal(indiceRoleta(48 * 99, 48, 60), 59);
  assert.equal(indiceRoleta(Number.NaN, 48, 60), 0);
});
