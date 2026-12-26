const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Sem keyboardShouldPersistTaps="handled", o padrao "never" faz o
// primeiro toque com o teclado aberto so fechar o teclado e engolir
// o clique no botao. Toda lista do app mantem o padrao handled.
function arquivosTsx(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const caminho = path.join(dir, item.name);
    if (item.isDirectory()) return arquivosTsx(caminho);
    return item.name.endsWith(".tsx") ? [caminho] : [];
  });
}

test("toda ScrollView e FlatList aceita o primeiro clique com teclado aberto", () => {
  const raiz = path.join(__dirname, "..", "..");
  const faltando = [];
  for (const arquivo of [
    ...arquivosTsx(path.join(raiz, "app")),
    ...arquivosTsx(path.join(raiz, "src")),
  ]) {
    const conteudo = fs.readFileSync(arquivo, "utf8");
    for (const trecho of conteudo.matchAll(/<(ScrollView|FlatList)\b[^>]*>/gs)) {
      const tag = trecho[0];
      // Referencia de tipo (useRef<ScrollView>, RefObject<ScrollView>)
      // nao e lista na tela.
      if (tag.includes("|") || /^<(ScrollView|FlatList)>$/.test(tag.trim())) continue;
      if (!tag.includes("keyboardShouldPersistTaps")) {
        const linha = conteudo.slice(0, trecho.index).split("\n").length;
        faltando.push(`${path.relative(raiz, arquivo)}:${linha}`);
      }
    }
  }
  assert.deepEqual(faltando, []);
});
