const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Opcoes da linha na lista (2026-12-27): toque abre a personalizacao
// completa, mira foca direto, tres pontinhos abrem o mini card com
// favoritar, personalizar e remover. Toast confirma focar/remover;
// favoritar ja avisa pelo useFavoritos, sem duplicar aqui.
const fonte = fs.readFileSync(path.join(__dirname, "linhasContainer.tsx"), "utf8");

test("toque na linha abre a personalizacao completa, nao o mini card", () => {
  assert.match(fonte, /onPress=\{modoRemocao \? undefined : aoAbrirConfig\}/);
  assert.doesNotMatch(fonte, /tutorialControles \? aoAbrirConfig : aoAbrirOpcoes/);
  // Segurar continua abrindo o mini card, igual aos tres pontinhos.
  assert.match(fonte, /function handleLongPress\(\) \{ hapticTick\(\); aoAbrirOpcoes\(\); \}/);
});

test("item da lista tem focar rapido e tres pontinhos sem vazar o toque", () => {
  assert.match(fonte, /accessibilityLabel=\{`Focar linha \$\{codigo\} no mapa`\}/);
  assert.match(fonte, /aoFocar=\{\(\) => focarLinha\(linha\)\}/);
  assert.match(fonte, /aoFocar=\{\(\) => focarLinha\(config\)\}/);
  assert.match(fonte, /accessibilityLabel=\{`Opções rápidas da linha \$\{codigo\}`\}/);
  // Estrela padrao continua na linha (tutorial lineFavorite mira nela).
  assert.match(fonte, /<BotaoFavorito favorita=\{favorita\}/);
});

test("mini card tem favoritar, personalizar e remover com confirmacao", () => {
  assert.match(fonte, /accessibilityLabel=\{favorita \? "Desfavoritar linha" : "Favoritar linha"\}/);
  assert.match(fonte, /<EstrelaFavorito marcada=\{favorita\} tamanho=\{22\} \/>/);
  assert.match(fonte, /accessibilityLabel="Personalizar linha"/);
  assert.doesNotMatch(fonte, /Editar linha/);
  assert.match(fonte, /accessibilityLabel="Remover linha"/);
  assert.match(fonte, /fechar\(\); confirmarRemocao\(linhaOpcoes\)/);
});

test("toast confirma focar e remover; favoritar nao duplica o do hook", () => {
  assert.match(fonte, /titulo: `Focando na linha \$\{titulo\}`/);
  assert.match(fonte, /titulo: `Linha removida: \$\{remocao\.linhaCodigo\}`/);
  assert.doesNotMatch(fonte, /Favorita adicionada|Favorita removida/);
});
