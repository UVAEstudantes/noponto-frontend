const test = require("node:test");
const assert = require("node:assert/strict");
const { harness, nodes, text, button } = require("../../../scripts/interface-test-harness.cjs");
const settle = () => new Promise((resolve) => setImmediate(resolve));

function perfil(fav = { status: "pronto", linhas: [] }) {
  const navega = [];
  const h = harness("src/features/perfil/PerfilTela.tsx", {
    "expo-router": { router: { navigate: (v) => navega.push(v) } },
    "@/src/hooks/useFavoritos": { useFavoritos: () => fav },
    "../../constants/navegacao": {
      ALTURA_NAVBAR: 58,
      alturaTotalNavBar: (i) => 58 + Math.max(0, i),
    },
    "react-native-safe-area-context": {
      SafeAreaView: "SafeAreaView",
      useSafeAreaInsets: () => ({ top: 0, bottom: 48, left: 0, right: 0 }),
    },
    "./ContaPerfil": { __esModule: true, default: "ContaPerfil" },
    "./PerfilPublicoConta": { __esModule: true, default: "PerfilPublicoConta" },
    "@/src/components/FormularioReporte": { FormularioReporte: "FormularioReporte" },
    "@/src/components/ui/EstrelaFavorito": { __esModule: true, default: "EstrelaFavorito" },
  });
  return { ...h, navega };
}

test("Perfil sem mock no topo: resumo, conta e favoritos reais", async () => {
  const h = perfil({
    status: "pronto",
    linhas: [{ linhaId: "x", codigo: "838", nome: "Pavuna x Leblon", modal: "onibus" }],
  });
  h.render();
  h.flushEffects();
  await settle();
  const tela = text(h.render());
  assert.doesNotMatch(tela, /Demonstração|ilustrativ|retrospectiva|Conquistas|Comunidade|Guilherme Teixeira/);
  assert.ok(nodes(h.render()).find((n) => n.type === "PerfilPublicoConta"));
  assert.equal(nodes(h.render()).find((n) => n.type === "ContaPerfil").props.local, "perfil");
  const favorita = nodes(h.render()).find((n) => n.type === "FavoritaPerfil");
  assert.equal(favorita.props.codigo, "838");
  button(h.render(), "Abrir Linhas").props.onPress();
  assert.deepEqual(h.navega, ["/linhas"]);
});

test("opiniao abre o formulario de reporte direto no Perfil", async () => {
  const h = perfil();
  h.render();
  h.flushEffects();
  await settle();
  assert.match(text(h.render()), /ainda não favoritou/);
  let formulario = nodes(h.render()).find((n) => n.type === "FormularioReporte");
  assert.equal(formulario.props.visivel, false);
  button(h.render(), "Enviar opinião").props.onPress();
  formulario = nodes(h.render()).find((n) => n.type === "FormularioReporte");
  assert.equal(formulario.props.visivel, true);
  assert.equal(formulario.props.contexto, "perfil");
  assert.deepEqual(h.navega, []);
});
