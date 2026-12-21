const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fonte = fs.readFileSync(path.join(__dirname, 'SkeletonMapa.tsx'), 'utf8');
const linhas = fs.readFileSync(path.resolve(__dirname, '../../../app/linhas.tsx'), 'utf8');

test('skeleton do mapa desenha ruas, quarteiroes, agua e tracado em SVG leve', () => {
  assert.match(fonte, /from "react-native-svg"/);
  assert.doesNotMatch(fonte, /<Image|require\(.*\.(png|jpg|webp)/);
  for (const parte of ['quarteirao', 'parque', 'agua', 'avenida', 'tracado', 'parada'])
    assert.match(fonte, new RegExp(parte), parte);
  assert.match(fonte, /preserveAspectRatio="xMidYMid slice"/);
});

test('skeleton do mapa acompanha os dois temas e respeita movimento reduzido', () => {
  assert.match(fonte, /claro: \{/);
  assert.match(fonte, /escuro: \{/);
  assert.match(fonte, /temaAtual === "escuro"/);
  assert.match(fonte, /useMovimentoReduzido/);
  assert.match(fonte, /if \(movimentoReduzido\) \{[^}]*stopAnimation/);
});

test('Linhas usa o skeleton de mapa antes do foco e ate o mapa ficar pronto', () => {
  assert.equal((linhas.match(/<SkeletonMapa \/>/g) || []).length, 2);
  assert.match(linhas, /jaFocou && !mapaPronto/);
});
