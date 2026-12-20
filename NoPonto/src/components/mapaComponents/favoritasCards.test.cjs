const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("favorita usa a mesma linha simples das outras secoes e abre a configuracao", () => {
  const fonte = fs.readFileSync(path.join(__dirname, "linhasContainer.tsx"), "utf8");
  const secao = fonte.slice(fonte.indexOf("{favoritos.linhas.map"), fonte.indexOf("</> : <>"));
  assert.match(secao, /<LinhaCard/);
  assert.match(secao, /aoAbrirConfig=\{\(\) => \{ setLinhaConfigId\(favorita\.linhaId\)/);
  assert.doesNotMatch(secao, /chip\(|Configurar|Na lista normal|Temporária|Visível no mapa/);
  // Adicionar a lista e a escolha de visiveis moram na configuracao.
  assert.match(fonte, /Adicionar à lista/);
  assert.match(fonte, /aoAdicionarFavorita\?\.\(linhaConfig\.linhaId\)/);
  assert.match(fonte, /Mostrar nesta visualização/);
  assert.match(fonte, /aoEscolherVisibilidadeFavorita\?\.\(linhaConfig\.linhaId\)/);
  assert.doesNotMatch(fonte, /favorita\.codigo \|\| favorita\.nome/);
});
