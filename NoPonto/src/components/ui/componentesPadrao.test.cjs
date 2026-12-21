/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..", "..", "..");
const ler = (relativo) => fs.readFileSync(path.join(raiz, relativo), "utf8");

function arquivosTsx(diretorio) {
  return fs.readdirSync(diretorio, { withFileTypes: true }).flatMap((item) => {
    const caminho = path.join(diretorio, item.name);
    if (item.isDirectory()) return arquivosTsx(caminho);
    return item.name.endsWith(".tsx") ? [caminho] : [];
  });
}

test("estrela marcada e amarelo da marca cheio, sem contorno de outra cor", () => {
  const fonte = ler("src/components/ui/EstrelaFavorito.tsx");
  assert.match(fonte, /color=\{marcada \? cores\.fundoPrimario/);
  assert.match(fonte, /fill=\{marcada \? cores\.fundoPrimario/);
  assert.doesNotMatch(fonte, /iconePrimario|#8A5F00|#B48200|#D69C00/);
});

test("check de selecao e circulo amarelo com check branco", () => {
  const fonte = ler("src/components/ui/CheckSelecao.tsx");
  assert.match(fonte, /borderRadius: tamanho \/ 2/);
  assert.match(fonte, /backgroundColor: selecionado \? cores\.fundoPrimario/);
  assert.match(fonte, /color="#FFFFFF"/);
});

test("nenhuma tela desenha estrela ou check de selecao por conta propria", () => {
  const permitidos = new Set([
    path.join(raiz, "src/components/ui/EstrelaFavorito.tsx"),
    path.join(raiz, "src/components/ui/CheckSelecao.tsx"),
  ]);
  for (const arquivo of arquivosTsx(path.join(raiz, "src"))) {
    if (permitidos.has(arquivo)) continue;
    const fonte = fs.readFileSync(arquivo, "utf8");
    assert.doesNotMatch(fonte, /<Star[\s>]/, arquivo);
    // Check restante e icone de confirmar/sucesso, nunca dentro de
    // circulo ou quadrado de selecao desenhado na tela.
    assert.doesNotMatch(fonte, /borderRadius: ?(6|7|9|11|12)[^}]*\}>\s*\{?\w* ?&& ?<Check/, arquivo);
  }
});

test("estado de erro padrao tem icone, titulo, explicacao e botao de tentar de novo", () => {
  const fonte = ler("src/components/ui/EstadoErro.tsx");
  assert.match(fonte, /TriangleAlert/);
  assert.match(fonte, /cores\.perigo/);
  assert.match(fonte, /cores\.textoPrimario/);
  assert.match(fonte, /cores\.textoSecundario/);
  assert.match(fonte, /backgroundColor: cores\.fundoPrimario/);
  assert.match(fonte, /minHeight: 48/);
  assert.match(fonte, /rotuloAcao = "Tentar novamente"/);
  const folha = ler("src/components/mapaComponents/linhasDaParada.tsx");
  assert.match(folha, /<EstadoErro titulo="Não foi possível consultar as linhas"/);
  assert.doesNotMatch(folha, /Toque para tentar novamente/);
});
