import assert from "node:assert/strict";
import test from "node:test";
import { destinoSaidaBarca, identidadeRadarLinha } from "./searchPresentation";

test("VLT se chama pelo numero e pela cor na tela, notificacao e voz", () => {
  for (const codigo of ["VLT4", "VLT-4", "VLT 4"]) {
    const identidade = identidadeRadarLinha({ codigo, nome: codigo, modal: "vlt",
      destinos: "Praia Formosa · Santos Dumont" });
    assert.equal(identidade.badge, "4");
    assert.equal(identidade.titulo, "Linha 4 Laranja");
    assert.equal(identidade.notificacao, "Linha 4 Laranja");
    assert.equal(identidade.fala, "linha 4 Laranja");
    assert.doesNotMatch(`${identidade.titulo} ${identidade.fala}`, /VLT/);
  }
});

test("barca em B anuncia a saida para A, pelo destino", () => {
  const emArariboia = identidadeRadarLinha({
    codigo: "BARCA-ARARIBOIA", nome: "Arariboia", modal: "barca",
    destinos: "Arariboia · Praça XV", paradaNome: "Arariboia",
  });
  assert.equal(emArariboia.titulo, "Barca para Praça XV");
  assert.equal(emArariboia.fala, "barca para praça quinze");
  assert.equal(emArariboia.badge, "Praça XV");

  const naPracaXV = identidadeRadarLinha({
    codigo: "BARCA-ARARIBOIA", nome: "Arariboia", modal: "barca",
    destinos: "Arariboia · Praça XV", paradaNome: "Praça XV",
  });
  assert.equal(naPracaXV.titulo, "Barca para Arariboia");

  // Sem destino no dado, o outro terminal conhecido resolve a saida.
  assert.equal(destinoSaidaBarca({ codigo: "BARCA-PAQUETA", paradaNome: "Paquetá" }), "Praça XV");
  assert.equal(destinoSaidaBarca({ codigo: "BARCA-PAQUETA", paradaNome: "Praça XV" }), "Paquetá");
  assert.equal(destinoSaidaBarca({
    codigo: "BARCA-MANGARATIBA-ILHA-GRANDE", paradaNome: "Abraão" }), "Mangaratiba");
});

test("onibus mantem codigo no selo e destino no detalhe", () => {
  const identidade = identidadeRadarLinha({ codigo: "838", nome: "838", modal: "onibus",
    destinos: "Terminal Campo Grande" });
  assert.equal(identidade.badge, "838");
  assert.equal(identidade.titulo, "838");
  assert.equal(identidade.detalhe, "Terminal Campo Grande");
});
