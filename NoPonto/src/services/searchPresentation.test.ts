import assert from "node:assert/strict";
import test from "node:test";
import { apresentarIdentidadeLinha, apresentarLinhaBusca, apresentarResultadosBackend, deveFecharBuscaAoOcultarTeclado, filtrarCatalogoBusca, filtrarLinhasPorCategoria, placeholderPodeAlternar } from "./searchPresentation";

const line = (nome: string, modal = "Trem") => ({ codigo: nome, nome,
  tipoRota: modal === "Trem" ? "train" : modal === "BRT" ? "brt" : "regular", modal });
const catalog = [line("TREM-SANTA-CRUZ"), line("TREM-SARACURUNA"), line("TREM-SÃO-GONÇALO")];
test("partial rail search is accent insensitive", () => {
  assert.deepEqual(filtrarCatalogoBusca(catalog, "sa", "trem").map(x => x.nome), ["TREM-SANTA-CRUZ", "TREM-SARACURUNA"]);
  assert.deepEqual(filtrarCatalogoBusca(catalog, "san", "trem").map(x => x.nome), ["TREM-SANTA-CRUZ"]);
  assert.equal(filtrarCatalogoBusca(catalog, "sao", "trem")[0].nome, "TREM-SÃO-GONÇALO");
});
test("results and suggestions stay inside active modal", () => {
  const mixed = [...catalog, line("BRT-TRANSCARIOCA", "BRT")];
  assert.deepEqual(filtrarLinhasPorCategoria(mixed, "trem").map(x => x.nome), catalog.map(x => x.nome));
  assert.deepEqual(filtrarLinhasPorCategoria(mixed, "brt").map(x => x.nome), ["BRT-TRANSCARIOCA"]);
});
test("keyboard dismiss closes search without racing result selection", () => {
  assert.equal(deveFecharBuscaAoOcultarTeclado(false), true);
  assert.equal(deveFecharBuscaAoOcultarTeclado(true), false);
});
test("presentation hides technical name without changing canonical data", () => {
  const source = line("TREM-SANTA-CRUZ");
  const view = apresentarLinhaBusca(source, "trem");
  assert.equal(view.displayName, "Santa Cruz");
  assert.equal(view.displaySubtitle, "Ramal Santa Cruz");
  assert.equal(source.nome, "TREM-SANTA-CRUZ");
});
test("valid backend response is presented without local-catalog elimination", () => {
  const remote = line("Deodoro");
  remote.codigo = "TREM-DEODORO";
  assert.equal(apresentarResultadosBackend([remote], "trem")[0].displayName, "Deodoro");
});
test("road presentation uses canonical code and name, never terminal summary", () => {
  const view = apresentarLinhaBusca({ codigo: "884", nome: "Sepetiba - Terminal Campo Grande",
    tipoRota: "regular", modal: "Ônibus", terminalA: "Sepetiba", terminalB: "Terminal Campo Grande" }, "onibus");
  assert.equal(view.displayName, "884");
  assert.equal(view.displaySubtitle, "Sepetiba - Terminal Campo Grande");
  assert.notEqual(view.displaySubtitle, "Ônibus");
});
test("road and BRT examples preserve exact canonical fields", () => {
  const examples = [
    ["SV866", "Terminal Campo Grande - Terminal Pingo d'Água", "onibus"],
    ["884", "Sepetiba - Terminal Campo Grande", "onibus"],
    ["SN884", "Sepetiba - Terminal Campo Grande", "onibus"],
    ["10", "Santa Cruz - Terminal Alvorada", "brt"],
  ] as const;
  examples.forEach(([codigo, nome, categoria]) => {
    const view = apresentarLinhaBusca({ codigo, nome, tipoRota: categoria === "brt" ? "brt" : "regular",
      modal: categoria === "brt" ? "BRT" : "Ônibus" }, categoria);
    assert.deepEqual([view.displayName, view.displaySubtitle], [codigo, nome]);
  });
});
test("rail keeps friendly Santa Cruz and Guapimirim labels", () => {
  assert.deepEqual(apresentarLinhaBusca(line("TREM-SANTA-CRUZ"), "trem"),
    { displayName: "Santa Cruz", displaySubtitle: "Ramal Santa Cruz" });
  assert.deepEqual(apresentarLinhaBusca(line("TREM-GUAPIMIRIM"), "trem"),
    { displayName: "Guapimirim", displaySubtitle: "Extensão Guapimirim" });
});
test("placeholder remains stable while typing", () => {
  assert.equal(placeholderPodeAlternar(""), true);
  assert.equal(placeholderPodeAlternar("sa"), false);
});
test("identidade final nunca expoe id tecnico de trem, BRT ou metro", () => {
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "TREM-SANTA-CRUZ", nome: "Ramal Santa Cruz", modal: "trem" }),
    { titulo: "Santa Cruz", subtitulo: "Ramal Santa Cruz", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "TREM-SANTA-CRUZ", nome: "TREM-SANTA-CRUZ", modal: "trem" }),
    { titulo: "Santa Cruz", subtitulo: "Ramal Santa Cruz", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "BRT-TRANSCARIOCA", nome: "Transcarioca", modal: "brt" }),
    { titulo: "Transcarioca", subtitulo: "", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "METRO-LINHA-1-AZUL", nome: "METRO-LINHA-1-AZUL", modal: "metro" }),
    { titulo: "Linha 1 Azul", subtitulo: "Metrô", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "838", nome: "Terminal Campo Grande - Terminal Magarça", modal: "onibus" }),
    { titulo: "838", subtitulo: "Terminal Campo Grande - Terminal Magarça", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "10", nome: "Santa Cruz - Terminal Alvorada", modal: "brt" }),
    { titulo: "10", subtitulo: "Santa Cruz - Terminal Alvorada", turistica: false });
});

test("teclado do metro acha a linha pelo nome final com cor", () => {
  const metro = [
    { codigo: "METRO-1", nome: "Linha 1", tipoRota: "metro", modal: "Metrô" },
    { codigo: "METRO-2", nome: "Linha 2", tipoRota: "metro", modal: "Metrô" },
    { codigo: "METRO-4", nome: "Linha 4", tipoRota: "metro", modal: "Metrô" },
  ];
  assert.deepEqual(filtrarCatalogoBusca(metro, "Linha 1 Azul", "metro").map(x => x.codigo), ["METRO-1"]);
  assert.deepEqual(filtrarCatalogoBusca(metro, "Linha 2 Verde", "metro").map(x => x.codigo), ["METRO-2"]);
  assert.deepEqual(filtrarCatalogoBusca(metro, "Linha 4 Amarela", "metro").map(x => x.codigo), ["METRO-4"]);
  assert.equal(apresentarLinhaBusca(metro[1], "metro").displayName, "Linha 2 Verde");
});
test("identidade final de metro e VLT sem id tecnico", () => {
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "METRO-2", nome: "Linha 2", modal: "metro" }),
    { titulo: "Linha 2 Verde", subtitulo: "Metrô", turistica: false });
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "VLT-1", nome: "Linha 1 Azul", modal: "vlt" }),
    { titulo: "Linha 1 Azul", subtitulo: "VLT", turistica: false });
  assert.equal(apresentarLinhaBusca({ codigo: "VLT-3", nome: "Linha 3 Amarela", tipoRota: "vlt", modal: "VLT" }, "vlt").displayName,
    "Linha 3 Amarela");
});
test("barcas: linha pelo destino, sem id tecnico", () => {
  const barcas = [
    { codigo: "BARCA-ARARIBOIA", nome: "Arariboia", tipoRota: "barca", modal: "Barcas" },
    { codigo: "BARCA-CHARITAS", nome: "Charitas", tipoRota: "barca", modal: "Barcas" },
    { codigo: "BARCA-PAQUETA", nome: "Paquetá", tipoRota: "barca", modal: "Barcas" },
    { codigo: "BARCA-COCOTA", nome: "Cocotá", tipoRota: "barca", modal: "Barcas" },
  ];
  assert.equal(apresentarLinhaBusca(barcas[0], "barca").displayName, "Arariboia");
  assert.equal(apresentarLinhaBusca(barcas[0], "barca").displaySubtitle, "Barcas");
  assert.deepEqual(filtrarCatalogoBusca(barcas, "Paquetá", "barca").map(x => x.codigo), ["BARCA-PAQUETA"]);
  assert.deepEqual(apresentarIdentidadeLinha({ codigo: "BARCA-COCOTA", nome: "Cocotá", modal: "barca" }),
    { titulo: "Cocotá", subtitulo: "Barcas", turistica: false });
});
test("barcas Costa Verde: nome limpo, selo turistica e busca", () => {
  const costaVerde = [
    { codigo: "BARCA-MANGARATIBA-ILHA-GRANDE", nome: "Mangaratiba – Ilha Grande (Turística)", tipoRota: "barca", modal: "Barcas" },
    { codigo: "BARCA-ANGRA-ILHA-GRANDE", nome: "Angra dos Reis – Ilha Grande (Turística)", tipoRota: "barca", modal: "Barcas" },
  ];
  const mangaratiba = apresentarLinhaBusca(costaVerde[0], "barca");
  assert.equal(mangaratiba.displayName, "Mangaratiba – Ilha Grande");
  assert.equal(mangaratiba.displaySubtitle, "Barcas · Turística");
  assert.equal(mangaratiba.turistica, true);
  assert.equal(apresentarLinhaBusca(costaVerde[1], "barca").displayName,
    "Angra dos Reis – Ilha Grande");
  assert.deepEqual(filtrarCatalogoBusca(costaVerde, "Mangaratiba", "barca").map(x => x.codigo),
    ["BARCA-MANGARATIBA-ILHA-GRANDE"]);
  assert.deepEqual(filtrarCatalogoBusca(costaVerde, "Angra dos Reis", "barca").map(x => x.codigo),
    ["BARCA-ANGRA-ILHA-GRANDE"]);
  assert.equal(filtrarCatalogoBusca(costaVerde, "turistica", "barca").length, 2);
  assert.equal(filtrarCatalogoBusca(costaVerde, "costa verde", "barca").length, 2);
  assert.deepEqual(apresentarIdentidadeLinha({ ...costaVerde[1], modal: "barca" }),
    { titulo: "Angra dos Reis – Ilha Grande", subtitulo: "Barcas · Turística", turistica: true });
  // Linha selecionada salva guarda o subtitulo no lugar do nome: o
  // titulo e o selo saem do codigo, sem virar so "Barcas".
  assert.deepEqual(apresentarIdentidadeLinha({
    codigo: "BARCA-MANGARATIBA-ILHA-GRANDE", nome: "Barcas · Turística", modal: "barca",
  }), { titulo: "Mangaratiba – Ilha Grande", subtitulo: "Barcas · Turística", turistica: true });
  assert.deepEqual(apresentarIdentidadeLinha({
    codigo: "BARCA-ARARIBOIA", nome: "Barcas", modal: "barca",
  }), { titulo: "Arariboia", subtitulo: "Barcas", turistica: false });
});

test("codigo cru de ramal e BRT nunca vira texto da tela", () => {
  // Favorita/perfil/listas: titulo amigavel, sem TREM-/BRT- cru.
  assert.deepEqual(
    apresentarIdentidadeLinha({ codigo: "TREM-SANTA-CRUZ", nome: "", modal: "trem" }),
    { titulo: "Santa Cruz", subtitulo: "Ramal Santa Cruz", turistica: false },
  );
  assert.deepEqual(
    apresentarIdentidadeLinha({ codigo: "TREM-SARACURUNA", nome: "TREM-SARACURUNA", modal: "trem" }),
    { titulo: "Saracuruna", subtitulo: "Ramal Saracuruna", turistica: false },
  );
  assert.deepEqual(
    apresentarIdentidadeLinha({ codigo: "BRT-TRANSCARIOCA", nome: "BRT-TRANSCARIOCA", modal: "brt" }),
    { titulo: "Transcarioca", subtitulo: "", turistica: false },
  );
  assert.deepEqual(
    apresentarIdentidadeLinha({ codigo: "BRT-TRANSOESTE", nome: "", modal: "brt" }),
    { titulo: "Transoeste", subtitulo: "", turistica: false },
  );
  // Busca tambem: nome vazio ou cru nao expõe o id tecnico.
  assert.equal(
    apresentarLinhaBusca({ codigo: "TREM-SANTA-CRUZ", nome: "", modal: "Trem" }, "trem").displayName,
    "Santa Cruz",
  );
  assert.equal(
    apresentarLinhaBusca({ codigo: "BRT-TRANSCARIOCA", nome: "BRT-TRANSCARIOCA", modal: "BRT" }, "brt").displayName,
    "Transcarioca",
  );
});
