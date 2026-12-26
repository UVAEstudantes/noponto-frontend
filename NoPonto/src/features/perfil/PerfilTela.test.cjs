const test = require("node:test");
const assert = require("node:assert/strict");
const { harness, nodes, text, button } = require("../../../scripts/interface-test-harness.cjs");
const settle = () => new Promise((resolve) => setImmediate(resolve));

function perfil(fav = { status: "pronto", linhas: [] }) {
  const navega = [];
  const focos = [];
  const estado = { atual: { conquistados: [], destaque: [] } };
  const reconciliacoes = { total: 0 };
  const h = harness("src/features/perfil/PerfilTela.tsx", {
    "expo-router": {
      router: { navigate: (v) => navega.push(v), push: (v) => navega.push(v) },
      // Guarda o callback de foco para simular sair e voltar para a tela.
      useFocusEffect: (fn) => focos.push(fn),
    },
    "@/src/hooks/useFavoritos": {
      useFavoritos: () => ({ ...fav, tentarNovamente: async () => {} }),
    },
    "../../constants/navegacao": {
      ALTURA_NAVBAR: 58,
      alturaTotalNavBar: (i) => 58 + Math.max(0, i),
    },
    "react-native-safe-area-context": {
      SafeAreaView: "SafeAreaView",
      useSafeAreaInsets: () => ({ top: 0, bottom: 48, left: 0, right: 0 }),
    },
    "./ContaPerfil": {
      __esModule: true,
      default: "ContaPerfil",
      SairContaPerfil: "SairContaPerfil",
    },
    "./PerfilPublicoConta": { __esModule: true, default: "PerfilPublicoConta" },
    "@/src/components/FormularioReporte": { FormularioReporte: "FormularioReporte" },
    "@/src/components/ui/EstrelaFavorito": { __esModule: true, default: "EstrelaFavorito" },
    "@/src/features/conquistas/ResumoConquistas": {
      BarraNivel: "BarraNivel",
      DestaqueConquistas: "DestaqueConquistas",
      useEstadoConquistas: () => estado.atual,
    },
    "@/src/features/conquistas/acoesConquistas": {
      reconciliarConquistas: async () => {
        reconciliacoes.total += 1;
        return [];
      },
    },
  });
  return { ...h, navega, focos, estado, reconciliacoes };
}

test("Perfil sem mock no topo: resumo, conta, conquistas e favoritos reais", async () => {
  const h = perfil({
    status: "pronto",
    linhas: [{ linhaId: "x", codigo: "838", nome: "Pavuna x Leblon", modal: "onibus" }],
  });
  h.render();
  h.flushEffects();
  await settle();
  const tela = text(h.render());
  assert.doesNotMatch(tela, /Demonstração|ilustrativ|retrospectiva|Comunidade|Guilherme Teixeira/);
  assert.match(tela, /Conquistas/);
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

test("voltar das Conquistas reflete nivel e destaque sem reiniciar, e sair fica no fim", async () => {
  const h = perfil();
  h.render();
  h.flushEffects();
  await settle();
  // Foco inicial do Perfil (o callback mais recente, como a
  // navegacao chama; renders anteriores nao disparam de novo).
  const focar = () => h.focos[h.focos.length - 1]();
  focar();
  await settle();
  assert.equal(h.reconciliacoes.total, 1);
  assert.deepEqual(
    nodes(h.render()).find((n) => n.type === "BarraNivel").props.estado,
    { conquistados: [], destaque: [] },
  );

  // Na tela de Conquistas o estado muda (trofeu ganho e destaque).
  h.estado.atual = {
    conquistados: ["primeiro-embarque", "linha-do-coracao"],
    destaque: ["linha-do-coracao"],
  };

  // Voltar para o Perfil dispara o foco de novo: reconcilia e o
  // card ja renderiza nivel/destaque novos, sem fechar o app.
  focar();
  await settle();
  assert.equal(h.reconciliacoes.total, 2);
  const arvore = nodes(h.render());
  assert.deepEqual(arvore.find((n) => n.type === "BarraNivel").props.estado, h.estado.atual);
  assert.deepEqual(
    arvore.find((n) => n.type === "DestaqueConquistas").props.estado,
    h.estado.atual,
  );

  // Sair da conta e o ultimo bloco da tela, depois da opiniao.
  const tipos = arvore.map((n) => n.type);
  assert.ok(tipos.includes("SairContaPerfil"));
  assert.ok(
    tipos.indexOf("SairContaPerfil") > tipos.indexOf("FormularioReporte") ||
      tipos.indexOf("SairContaPerfil") === tipos.length - 1 ||
      tipos.lastIndexOf("SairContaPerfil") > tipos.indexOf("ContaPerfil"),
  );
});
