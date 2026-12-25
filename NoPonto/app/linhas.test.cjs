const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const fonte = fs.readFileSync(path.join(__dirname, "linhas.tsx"), "utf8");

test("reporte da linha fica no fim da tela, depois de todas as seções", () => {
  const grade = fonte.indexOf("<GradeHorarios");
  const frequencia = fonte.indexOf("<FrequenciaMovimento");
  const pois = fonte.indexOf("<PoisLista");
  const reporte = fonte.indexOf(
    'accessibilityLabel="Algo errado nesta linha? Avisar o NoPonto"',
  );
  assert.ok(grade > 0 && frequencia > grade && pois > frequencia);
  assert.ok(reporte > pois, "reporte deve vir depois dos POIs");
  // Só uma entrada de reporte na tela.
  assert.equal(fonte.split("Algo errado nesta linha?").length - 1, 2);
});

test("card de reporte abre o formulário com contexto da linha", () => {
  assert.match(fonte, /<Flag size=\{20\}/);
  assert.match(fonte, /Avisar o NoPonto e ajudar a corrigir/);
  assert.match(
    fonte,
    /onPress=\{\(\) => setReporteLinhaAberto\(true\)\}/,
  );
  assert.match(fonte, /contexto="linha"/);
  assert.match(fonte, /linhaCodigo: linhaSelecionada\?\.linha\.codigo/);
  // Cores por token do tema, sem cor fixa: vale nos dois temas.
  const trecho = fonte.slice(
    fonte.indexOf("Reporte da linha fecha a tela"),
    fonte.indexOf("</PressablePadrao>", fonte.indexOf("Algo errado")),
  );
  assert.match(trecho, /cores\.fundoCard/);
  assert.match(trecho, /cores\.textoPrimario/);
  assert.match(trecho, /cores\.textoSecundario/);
  assert.doesNotMatch(trecho, /#[0-9a-fA-F]{3,8}/);
});
