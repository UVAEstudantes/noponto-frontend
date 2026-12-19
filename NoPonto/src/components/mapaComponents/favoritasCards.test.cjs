const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("favorita tem hierarquia, selos e acoes proprias", () => {
  const fonte = fs.readFileSync(path.join(__dirname, "linhasContainer.tsx"), "utf8");
  assert.match(fonte, /rotuloVisibilidade/);
  assert.match(fonte, /chip\(selecionada \? "Na lista normal" : "Temporária"\)/);
  assert.match(fonte, /<BotaoFavorito favorita/);
  assert.match(fonte, /Adicionar à lista/);
  assert.match(fonte, /<CheckSelecao selecionado tamanho=\{20\} \/>/);
  assert.doesNotMatch(fonte, /Configuração salva/);
  assert.doesNotMatch(fonte, /\+ Adicionar à lista normal/);
});
