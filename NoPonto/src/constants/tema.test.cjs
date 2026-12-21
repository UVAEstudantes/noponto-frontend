/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function carregarTemas() {
  const filename = path.join(__dirname, "tema.ts");
  const modulo = new Module(filename, module);
  modulo._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return modulo.exports;
}

// Razao de contraste WCAG entre duas cores hex.
function contraste(a, b) {
  const lum = (hex) => {
    const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
  };
  const [maior, menor] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
}

test("tema claro: texto pequeno legivel sobre card e fundo do app", () => {
  const { cores } = carregarTemas().temas.claro;
  for (const fundo of [cores.fundoCard, cores.fundoApp]) {
    assert.ok(contraste(cores.textoSecundario, fundo) >= 4.5, `secundario sobre ${fundo}`);
    assert.ok(contraste(cores.textoDestaque, fundo) >= 4.5, `destaque sobre ${fundo}`);
    assert.ok(contraste(cores.perigo, fundo) >= 4.5, `perigo sobre ${fundo}`);
    // Icone e elemento grafico: piso de 3:1.
    assert.ok(contraste(cores.iconePrimario, fundo) >= 3, `icone primario sobre ${fundo}`);
    assert.ok(contraste(cores.iconeSecundario, fundo) >= 3, `icone secundario sobre ${fundo}`);
  }
});

test("amarelo da marca continua nos fundos e no tema escuro", () => {
  const { temas } = carregarTemas();
  assert.equal(temas.claro.cores.fundoPrimario, "#FFC107");
  assert.equal(temas.escuro.cores.textoDestaque, "#FFC107");
  assert.ok(contraste(temas.escuro.cores.textoDestaque, temas.escuro.cores.fundoCard) >= 4.5);
  assert.ok(contraste(temas.claro.cores.textoSobrePrimario, temas.claro.cores.fundoPrimario) >= 4.5);
});

test("fundo da abertura segue o sistema enquanto o tema carrega e a preferencia depois", () => {
  const { fundoAbertura, temas } = carregarTemas();
  assert.equal(fundoAbertura("claro", true, "dark"), temas.escuro.cores.fundoApp);
  assert.equal(fundoAbertura("escuro", true, "light"), temas.claro.cores.fundoApp);
  assert.equal(fundoAbertura("escuro", false, "light"), temas.escuro.cores.fundoApp);
  assert.equal(fundoAbertura("claro", false, "dark"), temas.claro.cores.fundoApp);
});
