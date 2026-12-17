/* global __dirname */
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

// Renderiza o select com tema controlado, sem montar a arvore nativa.
function carregar(cores) {
  const filename = path.join(__dirname, "select.tsx");
  const modulo = new Module(filename, module);
  let aberto = false;
  const react = {
    ...React,
    useState: () => [aberto, (valor) => { aberto = valor; }],
  };
  const icone = (nome) => nome;
  const mocks = {
    react,
    "react-native": { Pressable: "Pressable", ScrollView: "ScrollView", View: "View", Text: "Text" },
    "lucide-react-native": {
      ArrowLeftRight: icone("ArrowLeftRight"), ArrowRightLeft: icone("ArrowRightLeft"),
      Check: icone("Check"), ChevronDown: icone("ChevronDown"), ChevronUp: icone("ChevronUp"),
    },
    "@/src/hooks/useTema": { useTema: () => ({ cores }) },
    "@/src/components/ui/PressablePadrao": { __esModule: true, default: "PressablePadrao" },
  };
  modulo.require = (id) => {
    assert.ok(id in mocks, id);
    return mocks[id];
  };
  modulo._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.React,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  const componente = modulo.exports.default;
  return {
    render: (props) => componente(props),
    abrir: () => { aberto = true; },
  };
}

function achatar(arvore) {
  if (!arvore || typeof arvore !== "object") return [];
  return [arvore, ...React.Children.toArray(arvore.props?.children).flatMap(achatar)];
}

const temas = {
  claro: { fundoInput: "rgba(255,255,255,0.8)", fundoCard: "#FFFFFF", fundoSecundario: "#E4E4E4",
    textoPrimario: "#1E1E1E", textoSecundario: "#5F6368", textoDestaque: "#7A5200",
    iconeSecundario: "#5F6368", borda: "#DEDEDE", bordaSuave: "#E4E4E4" },
  escuro: { fundoInput: "rgba(36,38,43,0.8)", fundoCard: "#1E1E1E", fundoSecundario: "#2C3036",
    textoPrimario: "#F2F4F7", textoSecundario: "#B2BAC2", textoDestaque: "#FFC107",
    iconeSecundario: "#D0D6DC", borda: "#343A40", bordaSuave: "#2A2F35" },
};

for (const [nome, cores] of Object.entries(temas)) {
  test(`select de percurso usa fundo/texto/chevron do tema ${nome}, sem cor fixa`, () => {
    const { render, abrir } = carregar(cores);
    const props = {
      placeholder: "Selecione o percurso",
      options: [{ label: "Terminal Deodoro", value: "ida" }, { label: "Terminal Campo Grande", value: "volta" }],
      value: "ida",
      onChange: () => {},
    };
    let nos = achatar(render(props));
    const botao = nos.find((no) => no.type === "PressablePadrao");
    // Regressao 1.7.4: bg-white na className deixava a pilula branca no
    // tema escuro com o texto claro quase invisivel.
    assert.equal(botao.props.className, undefined);
    assert.equal(botao.props.style.backgroundColor, cores.fundoInput);
    assert.equal(botao.props.style.flexDirection, "row");
    const texto = nos.find((no) => no.type === "Text");
    assert.equal(texto.props.children, "Terminal Deodoro");
    assert.equal(texto.props.style.color, cores.textoPrimario);
    const chevron = nos.find((no) => no.type === "ChevronDown");
    assert.equal(chevron.props.color, cores.iconeSecundario);

    abrir();
    nos = achatar(render(props));
    const opcoes = nos.filter((no) => no.type === "Pressable");
    assert.equal(opcoes.length, 2);
    assert.equal(opcoes[0].props.style.backgroundColor, cores.fundoSecundario);
    assert.equal(opcoes[0].props.accessibilityState.selected, true);
    assert.ok(nos.some((no) => no.type === "Check" && no.props.color === cores.textoDestaque));
    for (const rotulo of nos.filter((no) => no.type === "Text").slice(1)) {
      assert.equal(rotulo.props.style.color, cores.textoPrimario);
    }
  });
}

test("placeholder usa texto secundario do tema", () => {
  const { render } = carregar(temas.escuro);
  const nos = achatar(render({ placeholder: "Selecione o percurso", options: [], value: null }));
  const texto = nos.find((no) => no.type === "Text");
  assert.equal(texto.props.children, "Selecione o percurso");
  assert.equal(texto.props.style.color, temas.escuro.textoSecundario);
});
