import test from "node:test";
import assert from "node:assert/strict";
import {
  aplicarRegistroViagem,
  avaliarEmbarque,
  detectarProblemaRota,
  deveFalar,
  textoGuiaCompleto,
  avisoClima,
  calcularSaida,
  chegouAoDestino,
  deveAvisarDescer,
  inferirEmbarque,
  paradasRestantes,
  selecionarVeiculosProximos,
  textoNotificacaoPercurso,
  type RegistroViagem,
} from "./percursoCore";

test("saida calculada pela chegada alvo com margem", () => {
  const agora = new Date(2026, 11, 31, 6, 0, 0);
  const saida = calcularSaida({
    chegadaAlvoLocal: "08:00",
    tempoTotalMinutos: 55,
    margemMinutos: 5,
    agora,
  });
  assert.equal(saida?.saidaLocal, "07:00");
  assert.equal(saida?.minutosAteSaida, 60);
  assert.equal(saida?.dentroDoAlvoSeSairAgora, true);
  const tarde = calcularSaida({
    chegadaAlvoLocal: "08:00",
    tempoTotalMinutos: 55,
    margemMinutos: 5,
    agora: new Date(2026, 11, 31, 7, 30, 0),
  });
  assert.equal(tarde?.minutosAteSaida, -30);
  assert.equal(tarde?.chegadaSeSairAgoraLocal, "08:30");
  assert.equal(tarde?.dentroDoAlvoSeSairAgora, false);
  assert.equal(calcularSaida({
    chegadaAlvoLocal: "25:00", tempoTotalMinutos: 10, agora,
  }), null);
});

test("veiculos perto do embarque: 3, ate 5 se perto, so 2 passados", () => {
  const item = (falta: number) => ({ falta });
  // Longe: so 3 vindo, passados cortados em 2.
  assert.deepEqual(
    selecionarVeiculosProximos(
      [3000, 4000, 5000, 6000, -500, -900, -1500].map(item),
    ).map((v) => v.falta),
    [3000, 4000, 5000, -500, -900],
  );
  // Perto: expande ate 5 vindo.
  assert.deepEqual(
    selecionarVeiculosProximos(
      [200, 600, 1000, 1400, 1900, 2600, -400, -800, -1200].map(item),
    ).map((v) => v.falta),
    [200, 600, 1000, 1400, 1900, -400, -800],
  );
  // Poucos vindo: passados continuam no maximo 2.
  assert.deepEqual(
    selecionarVeiculosProximos([800, -300, -700, -1100].map(item))
      .map((v) => v.falta),
    [800, -300, -700],
  );
});

test("inferencia de embarque pergunta, nunca confirma", () => {
  const base = {
    menorDistanciaEmbarqueMetros: 80,
    distanciaEmbarqueAgoraMetros: 600,
    velocidadeKmh: 28,
    distanciaAoTracadoMetros: 60,
  };
  assert.equal(inferirEmbarque(base), "provavel");
  assert.equal(
    inferirEmbarque({ ...base, velocidadeKmh: 5 }), null); // a pe
  assert.equal(
    inferirEmbarque({ ...base, menorDistanciaEmbarqueMetros: 900 }),
    null); // nunca esteve no embarque
  assert.equal(
    inferirEmbarque({ ...base, distanciaEmbarqueAgoraMetros: 120 }),
    null); // ainda no embarque
  assert.equal(
    inferirEmbarque({ ...base, distanciaAoTracadoMetros: 800 }),
    null); // fora da rota
  assert.equal(
    inferirEmbarque({ ...base, velocidadeKmh: 14 }), "possivel");
});

test("aviso de descida respeita a configuracao", () => {
  assert.equal(deveAvisarDescer("tresAntes", 3, 2000), true);
  assert.equal(deveAvisarDescer("tresAntes", 4, 2000), false);
  assert.equal(deveAvisarDescer("descida", 3, 2000), false);
  assert.equal(deveAvisarDescer("descida", 1, 2000), true);
  assert.equal(deveAvisarDescer("descida", null, 300), true);
  assert.equal(deveAvisarDescer("descida", null, null), false);
});

test("paradas restantes pela posicao e chegada ao destino", () => {
  const paradas = [
    { latitude: -22.9, longitude: -43.2 },
    { latitude: -22.905, longitude: -43.205 },
    { latitude: -22.91, longitude: -43.21 },
    { latitude: -22.92, longitude: -43.22 },
  ];
  assert.equal(
    paradasRestantes({ latitude: -22.905, longitude: -43.205 }, paradas), 2);
  assert.equal(paradasRestantes(null, paradas), null);
  assert.equal(chegouAoDestino(120), true);
  assert.equal(chegouAoDestino(400), false);
  assert.equal(chegouAoDestino(null), false);
});

test("clima: so chuva, nunca ou tudo", () => {
  const chuva = {
    descricao: "Chuva fraca", probabilidadeChuvaPercentual: 80,
    precipitacaoMm: 1.2, temperaturaC: 24,
  };
  assert.equal(avisoClima("chuva", chuva)?.tipo, "chuva");
  assert.equal(avisoClima("nunca", chuva), null);
  const sol = {
    descricao: "Ceu limpo", probabilidadeChuvaPercentual: 10,
    precipitacaoMm: 0, temperaturaC: 33, uv: 10, sensacaoC: 38,
  };
  assert.equal(avisoClima("chuva", sol), null);
  assert.equal(avisoClima("tudo", sol)?.tipo, "sol");
  assert.equal(avisoClima("tudo", null), null);
});

test("notificacao do percurso diz a proxima acao", () => {
  assert.match(textoNotificacaoPercurso({
    fase: "aguardando", linha: "838", embarqueNome: "Rua A",
  }).titulo, /838/);
  assert.match(textoNotificacaoPercurso({
    fase: "perguntarEmbarque", linha: "838",
  }).titulo, /embarcou/);
  const descida = textoNotificacaoPercurso({
    fase: "pertoDescida", desembarqueNome: "Rua B",
    proximaLinha: "Trem Santa Cruz",
  });
  assert.match(descida.titulo, /Rua B/);
  assert.match(descida.corpo, /Trem Santa Cruz/);
  assert.match(textoNotificacaoPercurso({
    fase: "chegou", destinoNome: "Faculdade",
  }).titulo, /chegou/);
});

test("registro local guarda tempo e valor, mais recente primeiro", () => {
  const registro = (id: string): RegistroViagem => ({
    id, nome: "Faculdade", origemNome: "Casa", destinoNome: "Faculdade",
    inicioEm: "2026-12-31T09:00:00.000Z",
    fimEm: "2026-12-31T10:00:00.000Z",
    duracaoMinutos: 60, valor: 4.7, linhas: ["838"], chegou: true,
  });
  const lista = aplicarRegistroViagem([registro("1")], registro("2"), 2);
  assert.deepEqual(lista.map((item) => item.id), ["2", "1"]);
  assert.equal(lista[0].valor, 4.7);
});

test("embarque por varios metodos somados", () => {
  const forte = avaliarEmbarque({
    menorDistanciaEmbarqueMetros: 60,
    distanciaEmbarqueAgoraMetros: 700,
    velocidadeKmh: 30,
    distanciaAoTracadoMetros: 50,
    rumoCompativel: true,
    paradasAvancadas: 1,
    veiculoPassou: true,
    minutosEsperando: 4,
  });
  assert.equal(forte.nivel, "provavel");
  assert.ok(forte.metodos.length >= 5);
  // So afastar a pe nao pergunta.
  assert.equal(avaliarEmbarque({
    menorDistanciaEmbarqueMetros: 60,
    distanciaEmbarqueAgoraMetros: 400,
    velocidadeKmh: 5,
    distanciaAoTracadoMetros: 40,
  }).nivel, null);
  // Fora do tracado nao pergunta, mesmo rapido.
  assert.equal(avaliarEmbarque({
    menorDistanciaEmbarqueMetros: 60,
    distanciaEmbarqueAgoraMetros: 900,
    velocidadeKmh: 40,
    distanciaAoTracadoMetros: 900,
    rumoCompativel: false,
  }).nivel, null);
});

test("voz por modo, incluindo guia completo", () => {
  assert.equal(deveFalar("desligada", "veiculo"), false);
  assert.equal(deveFalar("veiculos", "veiculo"), true);
  assert.equal(deveFalar("veiculos", "descida"), false);
  assert.equal(deveFalar("descida", "descida"), true);
  assert.equal(deveFalar("descida", "veiculo"), false);
  assert.equal(deveFalar("problemas", "problema"), true);
  assert.equal(deveFalar("problemas", "descida"), false);
  assert.equal(deveFalar("guia", "embarque"), true);
  assert.equal(deveFalar("guia", "descida"), true);
  assert.equal(deveFalar("guia", "problema"), false);
  assert.equal(deveFalar("tudo", "problema"), true);
});

test("guia completo diz pegar onde e descer onde", () => {
  const inicio = textoGuiaCompleto({
    fase: "aguardando", linha: "838", sentidoNome: "Centro",
    embarqueNome: "Rua A", desembarqueNome: "Rua B",
    destinoNome: "Faculdade", chegadaLocal: "08:00",
  });
  assert.match(inicio, /Pegue o 838, sentido Centro, em Rua A/);
  assert.match(inicio, /Desça em Rua B/);
  assert.match(inicio, /ande até Faculdade/);
  const troca = textoGuiaCompleto({
    fase: "pertoDescida", desembarqueNome: "Rua B",
    proximaLinha: "Trem Santa Cruz", proximoEmbarqueNome: "Estação C",
  });
  assert.match(troca, /descer em Rua B/);
  assert.match(troca, /pegue o Trem Santa Cruz em Estação C/);
});

test("problema da rota detectado sem inventar", () => {
  assert.equal(detectarProblemaRota({
    fase: "emViagem", distanciaAoTracadoMetros: 900,
  })?.tipo, "foraDaRota");
  assert.equal(detectarProblemaRota({
    fase: "aguardando", minutosVeiculoMaisPerto: null,
    esperaEstimadaMinutos: 25,
  })?.tipo, "semVeiculo");
  assert.equal(detectarProblemaRota({
    fase: "aguardando", minutosVeiculoMaisPerto: 4,
    esperaEstimadaMinutos: 25,
  }), null);
  assert.equal(detectarProblemaRota({
    fase: "emViagem", distanciaAoTracadoMetros: 60,
  }), null);
});
