import assert from "node:assert/strict";
import test from "node:test";
import {
  ehNumeroRepetido,
  trofeusDaAcao,
  trofeusDeAberturaDeLinhas,
  trofeusDeCompartilhamentos,
  trofeusDeFavoritas,
  trofeusDeRadaresAtivos,
} from "./regrasConquistas";

test("conta, favoritar e radar concedem o trofeu de cada acao", () => {
  assert.deepEqual(trofeusDaAcao({ tipo: "conta" }, []), [
    "primeiro-embarque",
  ]);
  assert.deepEqual(trofeusDaAcao({ tipo: "favoritar" }, []), [
    "linha-do-coracao",
  ]);
  assert.deepEqual(trofeusDaAcao({ tipo: "radar" }, []), ["radar-ligado"]);
});

test("acao repetida nao concede de novo", () => {
  assert.deepEqual(
    trofeusDaAcao({ tipo: "favoritar" }, ["linha-do-coracao"]),
    [],
  );
  assert.deepEqual(
    trofeusDaAcao({ tipo: "avaliar", modal: "onibus", nota: 4 }, [
      "primeira-parada",
      "de-busao",
    ]),
    [],
  );
});

test("avaliar concede primeira parada e o trofeu do modal", () => {
  assert.deepEqual(
    trofeusDaAcao({ tipo: "avaliar", modal: "trem", nota: 4 }, []),
    ["primeira-parada", "nos-trilhos"],
  );
  // Parada avaliada nao tem modal: so a primeira parada.
  assert.deepEqual(trofeusDaAcao({ tipo: "avaliar", nota: 3 }, []), [
    "primeira-parada",
  ]);
  assert.deepEqual(
    trofeusDaAcao({ tipo: "avaliar", modal: "Metrô", nota: 4 }, []),
    ["primeira-parada", "debaixo-da-terra"],
  );
});

test("sexto modal avaliado fecha todos os caminhos", () => {
  const cinco = [
    "primeira-parada",
    "de-busao",
    "na-faixa-exclusiva",
    "nos-trilhos",
    "no-trilho-do-centro",
    "debaixo-da-terra",
  ];
  assert.deepEqual(
    trofeusDaAcao({ tipo: "avaliar", modal: "barca", nota: 4 }, cinco),
    ["do-outro-lado-da-baia", "todos-os-caminhos"],
  );
});

test("nota 5 e numero repetido sao os ocultos da avaliacao", () => {
  assert.deepEqual(
    trofeusDaAcao(
      { tipo: "avaliar", modal: "onibus", nota: 5, codigoLinha: "888" },
      [],
    ),
    ["primeira-parada", "de-busao", "ceu-de-nota-5", "numero-da-sorte"],
  );
  assert.equal(ehNumeroRepetido("777"), true);
  assert.equal(ehNumeroRepetido("11"), true);
  assert.equal(ehNumeroRepetido("838"), false);
  assert.equal(ehNumeroRepetido("SV866"), false);
  assert.equal(ehNumeroRepetido("TREM-SANTA-CRUZ"), false);
  assert.equal(ehNumeroRepetido(null), false);
});

test("tema e tutorial concedem a comum visivel de cada acao", () => {
  assert.deepEqual(trofeusDaAcao({ tipo: "tema" }, []), ["mudou-de-roupa"]);
  assert.deepEqual(trofeusDaAcao({ tipo: "tutorial" }, []), [
    "aluno-aplicado",
  ]);
  assert.deepEqual(trofeusDaAcao({ tipo: "tema" }, ["mudou-de-roupa"]), []);
});

test("comuns por contagem so entram na meta visivel", () => {
  assert.deepEqual(trofeusDeFavoritas(4), []);
  assert.deepEqual(trofeusDeFavoritas(5), ["colecionador-de-linhas"]);
  assert.deepEqual(trofeusDeFavoritas(10), [
    "colecionador-de-linhas",
    "mao-cheia-de-estrelas",
  ]);
  assert.deepEqual(trofeusDeRadaresAtivos(1), []);
  assert.deepEqual(trofeusDeRadaresAtivos(3), [
    "radar-em-dose-dupla",
    "guardiao-da-rotina",
  ]);
  assert.deepEqual(
    trofeusDeAberturaDeLinhas({ linhasDiferentes: 0, modaisHoje: 0 }),
    [],
  );
  assert.deepEqual(
    trofeusDeAberturaDeLinhas({ linhasDiferentes: 1, modaisHoje: 2 }),
    ["pe-na-rua"],
  );
  assert.deepEqual(
    trofeusDeAberturaDeLinhas({ linhasDiferentes: 25, modaisHoje: 3 }),
    ["pe-na-rua", "explorador-de-linhas", "turista-dos-modais"],
  );
  assert.deepEqual(trofeusDeCompartilhamentos(2), []);
  assert.deepEqual(trofeusDeCompartilhamentos(3), ["boca-a-boca"]);
});
