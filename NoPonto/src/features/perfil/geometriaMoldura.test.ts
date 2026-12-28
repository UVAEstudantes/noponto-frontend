import test from "node:test";
import assert from "node:assert/strict";
import {
  GEOMETRIA_MOLDURA,
  GEOMETRIA_PADRAO_V6,
  encaixeAvatarSolto,
  encaixeBanner,
  encaixeCirculoMoldura,
} from "./geometriaMoldura";

test("geometria v6 exata: canvas 768, centro 384, disco e abertura de 450", () => {
  assert.equal(GEOMETRIA_PADRAO_V6.canvasQuadrado, 768);
  assert.equal(GEOMETRIA_PADRAO_V6.centroX, 384);
  assert.equal(GEOMETRIA_PADRAO_V6.centroY, 384);
  assert.equal(GEOMETRIA_PADRAO_V6.diametroDisco, 450);
  assert.equal(GEOMETRIA_PADRAO_V6.diametroAbertura, 450);
  assert.equal(GEOMETRIA_MOLDURA.abertura, 0.5859375);
  assert.equal(GEOMETRIA_MOLDURA.centroX, 0.5);
  assert.equal(GEOMETRIA_MOLDURA.centroY, 0.5);
});

test("arte do site entra na mesma caixa da moldura, sem zoom nem recorte", () => {
  for (const caixa of [56, 92, 176, 397]) {
    const site = encaixeCirculoMoldura(caixa, true);
    // Mesma caixa quadrada, mesmo tamanho e mesmo centro da moldura.
    assert.equal(site.ladoImagem, caixa);
    assert.equal(site.esquerda, 0);
    assert.equal(site.topo, 0);
    assert.equal(site.semRecorte, true);
    // O disco de 450/768 cai exatamente na abertura.
    assert.equal(site.diametro, caixa * 0.5859375);
    assert.equal(site.ladoImagem * GEOMETRIA_PADRAO_V6.fracaoDisco, site.diametro);
  }
});

test("reserva local entra recortada no mesmo disco visivel, centrado", () => {
  for (const caixa of [56, 92, 176, 397]) {
    const local = encaixeCirculoMoldura(caixa, false);
    const site = encaixeCirculoMoldura(caixa, true);
    assert.equal(local.diametro, site.diametro);
    assert.equal(local.ladoImagem, local.diametro);
    assert.equal(local.semRecorte, false);
    assert.equal(local.esquerda + local.ladoImagem / 2, caixa / 2);
    assert.equal(local.topo + local.ladoImagem / 2, caixa / 2);
  }
});

test("geometria lida do catalogo manda no encaixe quando presente", () => {
  const doCatalogo = {
    ...GEOMETRIA_PADRAO_V6,
    fracaoAbertura: 0.5,
    fracaoDisco: 0.5,
  };
  const encaixe = encaixeCirculoMoldura(200, true, doCatalogo);
  assert.equal(encaixe.diametro, 100);
  assert.equal(encaixe.ladoImagem, 200);
  assert.equal(encaixeAvatarSolto(80, true, doCatalogo).ladoImagem, 160);
});

test("avatar solto: disco do site mede o diametro pedido, sem recorte", () => {
  const site = encaixeAvatarSolto(56, true);
  const local = encaixeAvatarSolto(56, false);
  assert.equal(local.ladoImagem, 56);
  assert.equal(local.deslocamento, 0);
  assert.equal(local.semRecorte, false);
  assert.ok(Math.abs(site.ladoImagem * 0.5859375 - 56) < 1e-9);
  assert.equal(site.semRecorte, true);
  assert.ok(site.deslocamento < 0);
});

test("banner do site usa o disco de 708/768 do catalogo v6", () => {
  const site = encaixeBanner(136, true);
  assert.ok(Math.abs(site.ladoImagem * (708 / 768) - 136) < 1e-9);
  assert.equal(site.semRecorte, true);
  assert.equal(encaixeBanner(136, false).ladoImagem, 136);
});
