import test from "node:test";
import assert from "node:assert/strict";
import {
  criarAvaliacoesApi,
  ErroAvaliacao,
  interpretarPaginaAvaliacoes,
  mesAnoAvaliacao,
  validarAvaliacao,
} from "./avaliacoes";

function resposta(status: number, corpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => (corpo === null ? "" : JSON.stringify(corpo)),
  } as unknown as Response;
}

test("resumo esconde média e etiquetas com menos de cinco avaliações", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      resumo: {
        total: 3,
        media: 4.7,
        etiquetas: [{ etiqueta: "pontual", total: 3 }],
      },
      comentarios: [
        {
          id: "1",
          nomeExibicao: "ana_no_rio",
          nick: "login_privado",
          nota: 5,
          etiquetas: ["pontual", "etiqueta_inventada"],
          comentario: "Passou no horário.",
          criadoEm: "2026-12-25T12:00:00Z",
        },
      ],
      minhaAvaliacao: null,
      pagina: 1,
      temMais: false,
    },
    1,
  );
  assert.equal(pagina.resumo.total, 3);
  assert.equal(pagina.resumo.media, null);
  assert.deepEqual(pagina.resumo.etiquetas, []);
  assert.equal(pagina.comentarios[0].nomeExibicao, "ana_no_rio");
  assert.deepEqual(pagina.comentarios[0].etiquetas, ["pontual"]);
  assert.equal("nick" in pagina.comentarios[0], false);
});

test("resumo mostra média e etiquetas a partir de cinco avaliações", () => {
  const pagina = interpretarPaginaAvaliacoes(
    {
      resumo: {
        total: 8,
        media: 4.25,
        etiquetas: [
          { etiqueta: "lotada", total: 2 },
          { etiqueta: "pontual", total: 5 },
          { etiqueta: "inventada", total: 9 },
        ],
      },
      comentarios: [],
      minhaAvaliacao: {
        id: "9",
        nomeExibicao: "ana",
        nota: 4,
        etiquetas: [],
        comentario: "",
      },
      pagina: 2,
      temMais: true,
    },
    2,
  );
  assert.equal(pagina.resumo.media, 4.25);
  assert.deepEqual(pagina.resumo.etiquetas, [
    { etiqueta: "pontual", total: 5 },
    { etiqueta: "lotada", total: 2 },
  ]);
  assert.equal(pagina.minhaAvaliacao?.minha, true);
  assert.equal(pagina.temMais, true);
});

test("validação local de nota e comentário e mês/ano público", () => {
  assert.match(validarAvaliacao(0, "") ?? "", /1 a 5/);
  assert.match(validarAvaliacao(6, "") ?? "", /1 a 5/);
  assert.match(validarAvaliacao(5, "x".repeat(281)) ?? "", /280/);
  assert.equal(validarAvaliacao(5, "x".repeat(280)), null);
  assert.equal(mesAnoAvaliacao("2026-12-25T12:00:00Z"), "dezembro de 2026");
  assert.equal(mesAnoAvaliacao("data-invalida"), null);
});

test("API lista paginado, salva com PUT e apaga a própria", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const respostas = [
    resposta(200, {
      resumo: { total: 0, media: null, etiquetas: [] },
      comentarios: [],
      minhaAvaliacao: null,
      pagina: 1,
      temMais: false,
    }),
    resposta(200, {
      id: "1",
      nomeExibicao: "ana",
      nota: 5,
      etiquetas: ["pontual"],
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

  await api.listar("linha", "onibus:838", 1, "token");
  const salva = await api.salvar("token", {
    tipoAlvo: "parada",
    alvoId: "parada-1",
    nota: 5,
    etiquetas: ["pontual"],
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
      ["GET", "/avaliacoes?tipoAlvo=linha&alvoId=onibus%3A838&pagina=1&tamanho=10"],
      ["PUT", "/avaliacoes?"],
      ["DELETE", "/avaliacoes?tipoAlvo=parada&alvoId=parada-1"],
    ],
  );
  assert.deepEqual(JSON.parse(String(chamadas[1].init.body)), {
    tipoAlvo: "parada",
    alvoId: "parada-1",
    nota: 5,
    etiquetas: ["pontual"],
    comentario: "Boa.",
  });
  assert.equal(
    (chamadas[0].init.headers as Record<string, string>).Authorization,
    "Bearer token",
  );
});

test("sem nome de exibição e offline têm mensagens claras", async () => {
  const semNome = criarAvaliacoesApi(
    async () => resposta(403, { erro: "nome_exibicao_necessario" }),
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
      assert.match(erro.message, /nome de exibição no Perfil/);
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
