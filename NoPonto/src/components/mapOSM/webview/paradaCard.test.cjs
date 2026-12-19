const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..", "..", "..", "..");
const ler = (relativo) => fs.readFileSync(path.join(raiz, relativo), "utf8");

test("card da parada abre a folha e fechar a folha mantem o card", () => {
  const script = ler("src/components/mapOSM/webview/mapScript.ts");
  const tela = ler("app/index.tsx");
  assert.match(script, /stop_card_click/);
  assert.match(script, /stop_card_close/);
  assert.match(script, /closeOnClick:true/);
  assert.match(tela, /const onParadaCardPress/);
  assert.match(tela, /setParadaExpandida\(!pedidoEscolhaParada\)/);
  const fecharFolha = tela.slice(tela.indexOf("onFechar={() => {"));
  assert.doesNotMatch(fecharFolha.slice(0, 260), /setParadaCard\(null\)/);
});

test("tocar em veiculo fecha o card da parada", () => {
  const script = ler("src/components/mapOSM/webview/mapScript.ts");
  assert.ok((script.match(/fecharCardParada\(\)/g) ?? []).length >= 5);
});
