import test from "node:test";
import assert from "node:assert/strict";
import {
  criarAvaliacoesApi,
  etiquetasDoAlvo,
  ErroAvaliacao,
  interpretarPaginaAvaliacoes,
  mesAnoAvaliacao,
  normalizarEtiquetaPersonalizada,
  normalizarModalAvaliacao,
  validarAvaliacao,
  validarEtiquetaPersonalizada,
} from "./avaliacoes";

function resposta(status: number, corpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => (corpo === null ? "" : JSON.stringify(corpo)),
  } as unknown as Response;
}

test("resumo esconde média, distribuição e etiquetas com menos de cinco", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 3,
      media: 4.7,
      distribuicao: { "5": 3 },
      etiquetas: [{ etiqueta: "pontual", total: 3 }],
      comentarios: [
        {
          nomeExibicao: "ana_no_rio",
          nick: "login_privado",
          nota: 5,
          etiquetas: ["pontual", "três palavras aqui"],
          comentario: "Passou no horário.",
          mesAno: "2026-12",
        },
      ],
      pagina: 1,
      tamanho: 10,
      totalComentarios: 3,
    },
    1,
  );
  assert.equal(pagina.resumo.total, 3);
  assert.equal(pagina.resumo.media, null);
  assert.equal(pagina.resumo.distribuicao, null);
  assert.deepEqual(pagina.resumo.etiquetas, []);
  assert.equal(pagina.comentarios[0].nomeExibicao, "ana_no_rio");
  assert.equal(pagina.comentarios[0].mesAno, "2026-12");
  assert.deepEqual(pagina.comentarios[0].etiquetas, ["pontual"]);
  assert.equal("nick" in pagina.comentarios[0], false);
  assert.equal(pagina.temMais, false);
});

test("resumo mostra média, distribuição e etiquetas a partir de cinco", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 8,
      media: 4.25,
      distribuicao: { "5": 4, "4": 2, "3": 1, "2": 1, "1": 0 },
      etiquetas: [
        { etiqueta: "lotada", total: 2 },
        { etiqueta: "pontual", total: 5 },
        { etiqueta: "bem ventilada", total: 9 },
        { etiqueta: "três palavras aqui", total: 7 },
      ],
      comentarios: [],
      pagina: 1,
      tamanho: 10,
      totalComentarios: 25,
    },
    1,
  );
  assert.equal(pagina.resumo.media, 4.25);
  assert.deepEqual(pagina.resumo.distribuicao, [
    { nota: 5, total: 4 },
    { nota: 4, total: 2 },
    { nota: 3, total: 1 },
    { nota: 2, total: 1 },
    { nota: 1, total: 0 },
  ]);
  assert.deepEqual(pagina.resumo.etiquetas, [
    { etiqueta: "bem ventilada", total: 9 },
    { etiqueta: "pontual", total: 5 },
    { etiqueta: "lotada", total: 2 },
  ]);
  assert.equal(pagina.temMais, true);
});

test("etiquetas sugeridas mudam por tipo de alvo e param em três no total", () => {
  assert.deepEqual(
    etiquetasDoAlvo("linha").map((item) => item.valor),
    [
      "pontual",
      "atrasa_muito",
      "lotada",
      "confortavel",
      "ar_condicionado",
      "motorista_gentil",
      "passa_pouco",
      "segura",
    ],
  );
  assert.deepEqual(
    etiquetasDoAlvo("parada").map((item) => item.valor),
    [
      "coberta",
      "iluminada",
      "segura",
      "suja",
      "sem_banco",
      "acessivel",
      "movimentada",
      "informacao_clara",
    ],
  );
  assert.match(
    validarAvaliacao(5, "", ["pontual", "lotada", "segura", "confortavel"]) ??
      "",
    /máximo 3/,
  );
});

test("validação local de nota e comentário e mês/ano público", () => {
  assert.match(validarAvaliacao(0, "") ?? "", /1 a 5/);
  assert.match(validarAvaliacao(6, "") ?? "", /1 a 5/);
  assert.match(validarAvaliacao(5, "x".repeat(281)) ?? "", /280/);
  assert.equal(validarAvaliacao(5, "x".repeat(280)), null);
  assert.equal(mesAnoAvaliacao("2026-12-25T12:00:00Z"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("2026-12"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("25/12/2026"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("12/2026"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("Dezembro de 2026"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("ontem"), null);
  assert.equal(mesAnoAvaliacao(undefined), null);
});

test("API lista público, busca a minha e salva/apaga na rota da conta", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const respostas = [
    resposta(200, {
      totalAvaliacoes: 0,
      media: null,
      distribuicao: null,
      etiquetas: null,
      comentarios: [],
      pagina: 1,
      tamanho: 10,
      totalComentarios: 0,
    }),
    resposta(200, {
      nomeExibicao: "ana",
      nota: 4,
      etiquetas: ["coberta"],
      comentario: "Minha.",
      mesAno: "2026-12",
      oculta: true,
    }),
    resposta(200, {
      nomeExibicao: "ana",
      nota: 5,
      etiquetas: ["coberta", "iluminada", "segura", "suja"],
      comentario: "Boa.",
    }),
    resposta(204, null),
  ];
  const api = criarAvaliacoesApi(
    async (url, init) => {
      chamadas.push({ url, init });
      return respostas.shift()!;
    },
    () => "https://api.exemplo.test",
  );

  const pagina = await api.listar("linha", "linha-838", 1, "token", "onibus");
  assert.equal(pagina.minhaAvaliacao?.nota, 4);
  assert.equal(pagina.minhaAvaliacao?.minha, true);
  assert.equal(pagina.minhaAvaliacao?.oculta, true);
  // Etiqueta de parada não entra em avaliação de linha.
  assert.deepEqual(pagina.minhaAvaliacao?.etiquetas, []);
  const salva = await api.salvar("token", {
    tipoAlvo: "parada",
    alvoId: "parada-1",
    nota: 5,
    etiquetas: ["coberta", "iluminada", "segura", "suja"],
    comentario: "  Boa.  ",
  });
  assert.equal(salva?.nomeExibicao, "ana");
  await api.apagar("token", "parada", "parada-1");

  assert.deepEqual(
    chamadas.map(({ url, init }) => [
      init.method,
      `${new URL(url).pathname}?${new URL(url).searchParams.toString()}`,
    ]),
    [
      ["GET", "/avaliacoes?tipoAlvo=linha&alvoId=linha-838&modal=onibus&pagina=1&tamanho=10&ordenacao=recentes"],
      ["GET", "/conta/avaliacoes/minha?tipoAlvo=linha&alvoId=linha-838&modal=onibus"],
      ["PUT", "/conta/avaliacoes?"],
      ["DELETE", "/conta/avaliacoes?tipoAlvo=parada&alvoId=parada-1"],
    ],
  );
  // Envio corta em 3 etiquetas mesmo se a tela deixar passar mais.
  assert.deepEqual(JSON.parse(String(chamadas[2].init.body)), {
    tipoAlvo: "parada",
    alvoId: "parada-1",
    nota: 5,
    etiquetas: ["coberta", "iluminada", "segura"],
    comentario: "Boa.",
  });
  assert.equal(
    (chamadas[1].init.headers as Record<string, string>).Authorization,
    "Bearer token",
  );
});

test("sem nome de exibição e offline têm mensagens claras", async () => {
  const semNome = criarAvaliacoesApi(
    async () => resposta(403, { erro: "avaliacoes_bloqueadas" }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(
    semNome.salvar("token", {
      tipoAlvo: "linha",
      alvoId: "1",
      nota: 5,
      etiquetas: [],
      comentario: "",
    }),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroAvaliacao);
      assert.match(erro.message, /bloqueadas para a sua conta/);
      return true;
    },
  );
  const offline = criarAvaliacoesApi(
    async () => {
      throw new Error("rede");
    },
    () => "https://api.exemplo.test",
  );
  await assert.rejects(offline.listar("parada", "1", 1), (erro: unknown) => {
    assert.ok(erro instanceof ErroAvaliacao);
    assert.equal(erro.codigo, "sem_conexao");
    assert.match(erro.message, /Sem conexão/);
    return true;
  });
});

test("etiqueta personalizada tem até 2 palavras e conta no limite de três", () => {
  assert.equal(normalizarEtiquetaPersonalizada("  bem   ventilada "), "bem ventilada");
  assert.equal(normalizarEtiquetaPersonalizada("três palavras aqui"), null);
  assert.match(validarEtiquetaPersonalizada("três palavras aqui") ?? "", /2 palavras/);
  assert.equal(validarAvaliacao(5, "", ["pontual", "bem ventilada"]), null);
  assert.match(
    validarAvaliacao(5, "", ["pontual", "lotada", "bem ventilada", "segura"]) ?? "",
    /máximo 3/,
  );
});

test("listar manda ordenação e filtro de nota na query", async () => {
  const urls: string[] = [];
  const api = criarAvaliacoesApi(
    async (url) => {
      urls.push(url);
      return resposta(200, {
        totalAvaliacoes: 0,
        media: null,
        distribuicao: null,
        etiquetas: null,
        comentarios: [],
        pagina: 1,
        tamanho: 10,
        totalComentarios: 0,
      });
    },
    () => "https://api.exemplo.test",
  );
  await api.listar("parada", "parada-1", 1, undefined, undefined, {
    ordenacao: "nota_maior",
    nota: 5,
  });
  await api.listar("parada", "parada-1", 2, undefined, undefined, {
    ordenacao: "antigas",
    nota: null,
  });
  assert.match(urls[0], /ordenacao=nota_maior&nota=5/);
  assert.match(urls[1], /ordenacao=antigas/);
  assert.doesNotMatch(urls[1], /&nota=/);
});

test("avaliação só nota ou nota e etiqueta aparece na lista e na contagem", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 2,
      media: null,
      distribuicao: null,
      etiquetas: null,
      comentarios: [
        {
          nomeExibicao: "ana_no_rio",
          nota: 5,
          etiquetas: [],
          comentario: "",
          mesAno: "2026-12",
        },
        {
          nomeExibicao: "bia",
          nota: 4,
          etiquetas: ["pontual"],
          comentario: null,
          mesAno: "2026-12",
        },
      ],
      pagina: 1,
      tamanho: 10,
      totalComentarios: 0,
    },
    1,
    "linha",
  );
  assert.equal(pagina.resumo.total, 2);
  assert.equal(pagina.comentarios.length, 2);
  assert.equal(pagina.comentarios[0].comentario, "");
  assert.deepEqual(pagina.comentarios[1].etiquetas, ["pontual"]);
  assert.equal(pagina.comentarios[1].mesAno, "2026-12");
});

test("campo avaliacoes da lista também é aceito, sem comentário", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 1,
      avaliacoes: [
        { nomeExibicao: "ana", nota: 3, etiquetas: ["lotada"], mesAno: "2026-12" },
      ],
      pagina: 1,
      tamanho: 10,
    },
    1,
    "linha",
  );
  assert.equal(pagina.comentarios.length, 1);
  assert.equal(pagina.comentarios[0].nota, 3);
  assert.equal(pagina.temMais, false);
});

test("contrato de paginação: total, pagina, tamanho e temMais do backend", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 42,
      media: 4.2,
      distribuicao: { "5": 20, "4": 10, "3": 6, "2": 4, "1": 2 },
      etiquetas: [],
      comentarios: [
        { nomeExibicao: "ana", nota: 5, etiquetas: [], comentario: "", mesAno: "2026-12" },
      ],
      total: 20,
      pagina: 2,
      tamanho: 10,
      temMais: false,
    },
    2,
    "linha",
  );
  // total e o da lista filtrada, nao o total geral do resumo.
  assert.equal(pagina.resumo.total, 42);
  assert.equal(pagina.total, 20);
  assert.equal(pagina.pagina, 2);
  assert.equal(pagina.tamanho, 10);
  assert.equal(pagina.temMais, false);

  // temMais explicito vence a derivacao por pagina/tamanho/total.
  const comMais = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 10,
      comentarios: [],
      total: 10,
      pagina: 1,
      tamanho: 10,
      temMais: true,
    },
    1,
    "linha",
  );
  assert.equal(comMais.temMais, true);
});

test("comentário traz o avatar do autor e descarta o login", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      totalAvaliacoes: 1,
      comentarios: [
        {
          id: "av-1",
          nomeExibicao: "ana_no_rio",
          nick: "login_privado",
          nota: 5,
          comentario: "Passou no horário.",
          avatarTipo: "opcao",
          avatarCor: "#A03C58",
          avatarOpcao: "trem",
        },
        {
          id: "av-2",
          nomeExibicao: "bia",
          nota: 4,
          comentario: "Sem avatar no contrato antigo.",
        },
      ],
      pagina: 1,
      tamanho: 10,
      total: 2,
    },
    1,
    "linha",
  );
  assert.deepEqual(pagina.comentarios[0].avatar, {
    avatarTipo: "opcao",
    avatarCor: "#A03C58",
    avatarOpcao: "trem",
  });
  assert.equal(pagina.comentarios[1].avatar.avatarTipo, "iniciais");
  assert.equal("nick" in pagina.comentarios[0], false);
});

test("validação do backend (400 com erros) mostra o motivo, não o genérico", async () => {
  const api = criarAvaliacoesApi(
    async () =>
      resposta(400, {
        erros: [
          "Etiqueta invalida: use ate 2 palavras e no maximo 24 caracteres, so letras, numeros, espaco e hifen.",
        ],
      }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(
    api.salvar("token", {
      tipoAlvo: "linha",
      alvoId: "linha-brt",
      nota: 5,
      etiquetas: ["pontual"],
      comentario: "Teste",
      modal: "brt",
    }),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroAvaliacao);
      assert.equal(erro.status, 400);
      assert.match(erro.message, /Confira as etiquetas/);
      return true;
    },
  );
});

test("troca de nome obrigatória e sessão expirada têm mensagem clara", async () => {
  const pedido = {
    tipoAlvo: "linha" as const,
    alvoId: "linha-brt",
    nota: 5,
    etiquetas: [],
    comentario: "Teste",
    modal: "brt",
  };
  const troca = criarAvaliacoesApi(
    async () => resposta(403, { erro: "troca_nome_necessaria" }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(troca.salvar("token", pedido), (erro: unknown) => {
    assert.ok(erro instanceof ErroAvaliacao);
    assert.match(erro.message, /trocar o nome de exibição/);
    return true;
  });
  const expirada = criarAvaliacoesApi(
    async () => resposta(401, { erro: "sessao_invalida" }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(expirada.salvar("token", pedido), (erro: unknown) => {
    assert.ok(erro instanceof ErroAvaliacao);
    assert.match(erro.message, /sessão expirou/);
    return true;
  });
});

test("modal de exibição normaliza para o código do backend ou some", async () => {
  assert.equal(normalizarModalAvaliacao("BRT"), "brt");
  assert.equal(normalizarModalAvaliacao("Barcas"), "barca");
  assert.equal(normalizarModalAvaliacao("Ônibus"), "onibus");
  assert.equal(normalizarModalAvaliacao("todos"), undefined);
  assert.equal(normalizarModalAvaliacao(undefined), undefined);

  const corpos: unknown[] = [];
  const api = criarAvaliacoesApi(
    async (_url, init) => {
      corpos.push(JSON.parse(String(init.body)));
      return resposta(200, { nomeExibicao: "ana", nota: 5, etiquetas: [] });
    },
    () => "https://api.exemplo.test",
  );
  await api.salvar("token", {
    tipoAlvo: "linha",
    alvoId: "linha-1",
    nota: 5,
    etiquetas: [],
    comentario: "Teste",
    modal: "Barcas",
  });
  assert.deepEqual(corpos[0], {
    tipoAlvo: "linha",
    alvoId: "linha-1",
    modal: "barca",
    nota: 5,
    etiquetas: [],
    comentario: "Teste",
  });
});

test("etiqueta própria segue o teto e o hífen do backend", () => {
  // 24 caracteres entra; 25 a 28 passavam na tela e o PUT recusava.
  assert.equal(normalizarEtiquetaPersonalizada("a".repeat(24)), "a".repeat(24));
  assert.equal(normalizarEtiquetaPersonalizada("a".repeat(25)), null);
  assert.match(validarEtiquetaPersonalizada("a".repeat(25)) ?? "", /24/);
  assert.equal(normalizarEtiquetaPersonalizada("bem-ventilada"), "bem-ventilada");
  assert.equal(normalizarEtiquetaPersonalizada("lotada-"), null);
  assert.equal(normalizarEtiquetaPersonalizada("bem--ventilada"), null);
});
