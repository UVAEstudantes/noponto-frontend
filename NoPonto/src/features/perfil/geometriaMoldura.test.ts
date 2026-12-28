import test from "node:test";
import assert from "node:assert/strict";
import {
  GEOMETRIA_MOLDURA,
  encaixeAvatarSolto,
  encaixeBanner,
  encaixeCirculoMoldura,
} from "./geometriaMoldura";

test("circulo do meio e o mesmo para moldura de avatar e de conquista", () => {
  // A mesma funcao e a mesma constante desenham os dois: 60% da
  // caixa, centro em 47,5% da altura, em qualquer tamanho.
  for (const caixa of [56, 92, 176, 493]) {
    const encaixe = encaixeCirculoMoldura(caixa, false);
    assert.equal(encaixe.diametro, caixa * 0.6);
    assert.equal(
      encaixe.topo + encaixe.ladoImagem / 2,
      caixa * GEOMETRIA_MOLDURA.centroY,
    );
    assert.equal(encaixe.esquerda + encaixe.ladoImagem / 2, caixa / 2);
  }
});

test("arte do site entra ampliada pelo respiro e a cena preenche o circulo", () => {
  const caixa = 200;
  const site = encaixeCirculoMoldura(caixa, true);
  const local = encaixeCirculoMoldura(caixa, false);
  // Diametro visivel identico nas duas origens.
  assert.equal(site.diametro, local.diametro);
  // A cena do site (86,5% do canvas) cai exatamente no circulo:
  // canto quadrado/preto fica fora do recorte.
  assert.ok(
    Math.abs(site.ladoImagem * GEOMETRIA_MOLDURA.respiroArteSite - site.diametro) <
      1e-9,
  );
  assert.equal(local.ladoImagem, local.diametro);
});

test("avatar solto mantem o diametro fixo com ou sem sincronizacao", () => {
  const site = encaixeAvatarSolto(56, true);
  const local = encaixeAvatarSolto(56, false);
  assert.equal(local.ladoImagem, 56);
  assert.equal(local.deslocamento, 0);
  assert.ok(Math.abs(site.ladoImagem * 0.865 - 56) < 1e-9);
  assert.ok(site.deslocamento < 0);
});

test("banner do site compensa o respiro proprio dele", () => {
  const site = encaixeBanner(136, true);
  assert.ok(Math.abs(site.ladoImagem * 0.807 - 136) < 1e-9);
  assert.equal(encaixeBanner(136, false).ladoImagem, 136);
});
