import test from "node:test";
import assert from "node:assert/strict";
import {
  interpretarCatalogoPrateleira,
  nomeArquivoCache,
  planejarSincronizacao,
  svgSeguro,
} from "./catalogoPrateleira";

const itemSite = {
  codigo: "avatar-pin-onibus",
  nome: "Pin do ônibus",
  tipo: "avatar",
  nivel: 1,
  colecao: "modais",
  versao: 2,
  link: "assets/avatar/pin-onibus.svg",
  ativo: true,
  formato: "svg",
  largura: 512,
  altura: 512,
};

test("catálogo: resolve link relativo e mantém os campos da prateleira", () => {
  const catalogo = interpretarCatalogoPrateleira({
    versaoCatalogo: 3,
    itens: [itemSite],
  });
  assert.equal(catalogo?.versaoCatalogo, 3);
  assert.equal(catalogo?.itens.length, 1);
  const item = catalogo!.itens[0];
  assert.equal(
    item.link,
    "https://uvaestudantes.github.io/noponto-website/app/assets/avatar/pin-onibus.svg",
  );
  assert.equal(nomeArquivoCache(item), "avatar-pin-onibus-v2.svg");
});

test("catálogo: inativo sai, duplicado e link de fora são descartados", () => {
  const catalogo = interpretarCatalogoPrateleira({
    versaoCatalogo: 1,
    itens: [
      itemSite,
      { ...itemSite, codigo: "avatar-pin-brt", ativo: false },
      { ...itemSite, nome: "Duplicado" },
      {
        ...itemSite,
        codigo: "avatar-fora",
        link: "https://exemplo.com/pin-onibus.svg",
      },
      {
        ...itemSite,
        codigo: "banner-errado",
        tipo: "banner",
        link: "assets/avatar/pin-onibus.svg",
      },
      { ...itemSite, codigo: "avatar-sem-versao", versao: 0 },
    ],
  });
  assert.deepEqual(
    catalogo?.itens.map((item) => item.codigo),
    ["avatar-pin-onibus"],
  );
});

test("catálogo inválido ou vazio não vira prateleira", () => {
  assert.equal(interpretarCatalogoPrateleira(null), null);
  assert.equal(interpretarCatalogoPrateleira({ versaoCatalogo: 1, itens: [] }), null);
  assert.equal(
    interpretarCatalogoPrateleira({ versaoCatalogo: 0, itens: [itemSite] }),
    null,
  );
});

test("plano: baixa só versão nova, mantém cache atual e remove quem saiu", () => {
  const catalogo = interpretarCatalogoPrateleira({
    versaoCatalogo: 2,
    itens: [
      itemSite, // versao 2
      {
        ...itemSite,
        codigo: "insignia-estrela",
        tipo: "insignia",
        link: "assets/insignia/estrela.svg",
        versao: 1,
      },
    ],
  })!;
  const plano = planejarSincronizacao(catalogo, {
    "avatar-pin-onibus": {
      versao: 1,
      arquivo: "avatar-pin-onibus-v1.svg",
      formato: "svg",
    },
    "insignia-estrela": {
      versao: 1,
      arquivo: "insignia-estrela-v1.svg",
      formato: "svg",
    },
    "avatar-pin-vlt": {
      versao: 1,
      arquivo: "avatar-pin-vlt-v1.svg",
      formato: "svg",
    },
  });
  assert.deepEqual(plano.baixar.map((i) => i.codigo), ["avatar-pin-onibus"]);
  assert.deepEqual(plano.manter.map((i) => i.codigo), ["insignia-estrela"]);
  assert.deepEqual(plano.remover, ["avatar-pin-vlt"]);
});

test("svg seguro: desenho entra, script e referência externa não", () => {
  assert.equal(svgSeguro('<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>'), true);
  assert.equal(svgSeguro("<svg><script>alert(1)</script></svg>"), false);
  assert.equal(svgSeguro('<svg><image href="https://exemplo.com/x.png"/></svg>'), false);
  assert.equal(svgSeguro("não é svg"), false);
});

test("catálogo: fundo do card entra pelo tipo fundo-card", () => {
  const catalogo = interpretarCatalogoPrateleira({
    versaoCatalogo: 6,
    itens: [
      {
        codigo: "fundo-card-classico",
        nome: "Fundo clássico do card",
        tipo: "fundo-card",
        nivel: 1,
        colecao: "card",
        versao: 1,
        link: "assets/fundo-card/classico.webp",
        ativo: true,
        formato: "webp",
        largura: 1620,
        altura: 1080,
      },
    ],
  });
  assert.deepEqual(
    catalogo?.itens.map((item) => item.codigo),
    ["fundo-card-classico"],
  );
});
