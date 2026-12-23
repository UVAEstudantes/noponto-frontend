const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// O MapLibre posiciona a raiz de cada marcador com position:absolute
// (.maplibregl-marker) e reescreve o transform dela a cada frame do
// mapa. Nosso <style> entra depois do CSS do MapLibre, entao declarar
// position, transform ou transition na raiz sobrescreve esse
// posicionamento: position:relative joga o marcador no fluxo do
// container (deslocamento acumulado pela altura dos marcadores
// anteriores, o bug dos POIs no escopo Linha toda) e transition no
// transform faz o marcador atrasar ao mover/girar o mapa.
const estilos = fs.readFileSync(__dirname + "/mapStyles.ts", "utf8");

function regra(seletor) {
  const escapado = seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const achado = estilos.match(
    new RegExp("(?:^|\\n)\\s*" + escapado + "\\{([^}]*)\\}"),
  );
  assert.ok(achado, `regra ${seletor} nao encontrada`);
  return achado[1];
}

for (const raiz of [".poi-marker", ".poi-marker-selecionado", ".user-container"]) {
  test(`raiz de marcador ${raiz} nao mexe no posicionamento do MapLibre`, () => {
    const corpo = regra(raiz);
    assert.doesNotMatch(corpo, /(^|;)position\s*:/);
    assert.doesNotMatch(corpo, /(^|;)transform\s*:/);
    assert.doesNotMatch(corpo, /(^|;)transition\s*:/);
  });
}

test("escala de toque e selecao do POI fica no pin interno", () => {
  assert.match(regra(".poi-marker:active .poi-marker-inner"), /scale\(\.94\)/);
  assert.match(
    regra(".poi-marker-selecionado .poi-marker-inner"),
    /rotate\(-45deg\) scale\(1\.14\)/,
  );
  assert.match(regra(".poi-marker-inner"), /transition:transform/);
});
