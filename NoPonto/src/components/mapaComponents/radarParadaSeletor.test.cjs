/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fonte = fs.readFileSync(path.join(__dirname, 'radarParada.tsx'), 'utf8');
const seletor = fonte.slice(fonte.indexOf('Monitorar parada'));

test('cards do seletor usam style estatico em linha horizontal', () => {
  // Style em funcao no Pressable e ignorado no aparelho e desmonta o
  // card: icone, texto, distancia e selecao caem um embaixo do outro.
  assert.doesNotMatch(seletor, /style=\{\(\{ pressed \}\) =>/);
  assert.equal((seletor.match(/<PressablePadrao semEscala/g) || []).length, 2);
  assert.match(seletor, /style=\{\{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12,/);
  assert.match(seletor, /style=\{\{ flexDirection: "row", alignItems: "center", gap: 10,/);
  assert.match(seletor, /Seleção automática/);
  assert.match(seletor, /Segue a parada elegível mais perto de você/);
});

test('cabecalho do seletor nao mostra modal solto e lista rola sem cortar', () => {
  assert.match(seletor, /!!resumoSeletor\.codigosComuns\.length \|\| !!resumoSeletor\.destinosComuns\.length\) &&/);
  assert.doesNotMatch(seletor, /destinosComuns\.length\n\s*\|\| !!resumoSeletor\.modaisComuns\.length/);
  assert.match(fonte, /paddingBottom: Math\.max\(insets\.bottom \+ 16, 24\)/);
  assert.match(fonte, /maxHeight: Math\.min\(height \* 0\.78/);
  assert.match(seletor, /<ScrollView[^>]*style=\{\{ flexShrink: 1, minHeight: 0 \}\}/);
});
