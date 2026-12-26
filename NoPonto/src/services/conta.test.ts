import test from "node:test";
import assert from "node:assert/strict";
import {
  avaliarForcaSenha,
  normalizarCodigoRecuperacao,
  normalizarNick,
  validarCodigoRecuperacao,
  validarNick,
  validarNomeExibicao,
  validarSenha,
} from "./contaValidacao";
import { criarContaApi, ErroConta } from "./contaApi";
import { criarContaSessao, type SessaoConta } from "./contaSessao";

function resposta(
  status: number,
  corpo: unknown,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (nome: string) => headers[nome.toLowerCase()] ?? null,
    },
    text: async () => (corpo === null ? "" : JSON.stringify(corpo)),
  } as unknown as Response;
}

test("nick normaliza caixa e @, valida formato e regras de criação", () => {
  assert.equal(normalizarNick(" @Guilherme_838 "), "guilherme_838");
  assert.equal(validarNick("guilherme_838", { criacao: true }), null);
  assert.match(validarNick("ab", { criacao: true }) ?? "", /3 a 20/);
  assert.match(validarNick("joão", { criacao: true }) ?? "", /sem acento/);
  assert.match(validarNick("_ana", { criacao: true }) ?? "", /Não comece/);
  assert.match(validarNick("ana__clara", { criacao: true }) ?? "", /__/);
  assert.match(validarNick("no_ponto", { criacao: true }) ?? "", /indisponível/);
  // Entrar não barra login antigo só por regra nova de criação.
  assert.equal(validarNick("_ana"), null);
});

test("nome de exibição segue o formato e precisa diferir do login", () => {
  assert.equal(validarNomeExibicao("ana_no_rio", "ana_login"), null);
  // Acento é aceito no nome de exibição; o servidor normaliza.
  assert.equal(validarNomeExibicao("aná_no_rio", "ana_login"), null);
  assert.match(validarNomeExibicao("aná", "ana") ?? "", /diferente do login/);
  assert.match(validarNomeExibicao("", "ana") ?? "", /nome de exibição/);
  assert.match(validarNomeExibicao("_ana", "outra") ?? "", /Não comece/);
  assert.match(validarNomeExibicao("ana__rio", "outra") ?? "", /__/);
  assert.match(
    validarNomeExibicao("@ANA", "ana") ?? "",
    /diferente do login.*privado/,
  );
});

test("senha valida limites, igualdade com nick, comum e força simples", () => {
  assert.match(validarSenha("curta", { criacao: true }) ?? "", /pelo menos 10/);
  assert.match(
    validarSenha("x".repeat(129), { criacao: true }) ?? "",
    /no máximo 128/,
  );
  assert.match(
    validarSenha("guilherme838", { criacao: true, nick: "guilherme838" }) ?? "",
    /igual ao login/,
  );
  assert.match(
    validarSenha("senha12345", { criacao: true }) ?? "",
    /muito comum/,
  );
  assert.equal(validarSenha("ônibus da manhã no Rio", { criacao: true }), null);
  // Entrar com senha curta é barrado no aparelho, sem chamar o servidor.
  assert.match(validarSenha("curta") ?? "", /pelo menos 10/);
  assert.equal(validarSenha("senha longa"), null);
  assert.equal(avaliarForcaSenha("curta").nivel, 1);
  assert.ok(avaliarForcaSenha("ônibus da manhã no Rio").nivel >= 3);
  assert.equal(avaliarForcaSenha("Abcdef123!xy").rotulo, "Senha razoável");
});

test("API monta contrato de criar, entrar, eu, sair e apagar com corpo no DELETE", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const respostas = [
    resposta(201, {
      nick: "ana_login",
      nomeExibicao: "ana",
      token: "token-criar",
      expiraEm: "2027-01-01T00:00:00Z",
    }),
    resposta(200, { nick: "ana_login", nomeExibicao: "ana", token: "token-entrar" }),
    resposta(200, {
      nick: "ana_login",
      nomeExibicao: null,
      criadoEm: "2026-12-25T12:00:00Z",
    }),
    resposta(204, null),
    resposta(204, null),
  ];
  const api = criarContaApi(
    async (url, init) => {
      chamadas.push({ url, init });
      return respostas.shift()!;
    },
    () => "https://api.exemplo.test",
  );

  const criada = await api.criar("ana_login", "senha longa", "ana", "inst-1");
  assert.equal(criada.pendenteAprovacao, false);
  if (criada.pendenteAprovacao) assert.fail("cadastro não deveria estar pendente");
  assert.equal(criada.token, "token-criar");
  assert.equal(criada.nomeExibicao, "ana");
  assert.equal(
    (await api.entrar("ana_login", "senha longa", "inst-1")).token,
    "token-entrar",
  );
  const eu = await api.eu("token-entrar");
  assert.equal(eu.nick, "ana_login");
  assert.equal(eu.nomeExibicao, null);
  assert.equal(eu.criadoEm, "2026-12-25T12:00:00Z");
  await api.sair("token-entrar");
  await api.apagar("token-entrar", "senha longa", "ABCD-2345-6789-EFGH");

  assert.deepEqual(
    chamadas.map(({ url, init }) => [init.method, new URL(url).pathname]),
    [
      ["POST", "/conta/criar"],
      ["POST", "/conta/entrar"],
      ["GET", "/conta/eu"],
      ["POST", "/conta/sair"],
      ["DELETE", "/conta"],
    ],
  );
  assert.deepEqual(JSON.parse(String(chamadas[0].init.body)), {
    nick: "ana_login",
    senha: "senha longa",
    nomeExibicao: "ana",
    instalacaoId: "inst-1",
  });
  assert.deepEqual(JSON.parse(String(chamadas[4].init.body)), {
    senhaAtual: "senha longa",
    codigoRecuperacao: "ABCD-2345-6789-EFGH",
  });
  assert.equal(
    (chamadas[2].init.headers as Record<string, string>).Authorization,
    "Bearer token-entrar",
  );
});

test("API traduz erros do contrato sem expor código desconhecido", async () => {
  const casos: [Response, RegExp, string][] = [
    [resposta(409, { erro: "nick_em_uso" }), /^Esse nome está indisponível\.$/, "nick_em_uso"],
    [
      resposta(401, { erro: "credenciais_invalidas" }),
      /Login ou senha incorretos/,
      "credenciais_invalidas",
    ],
    [
      resposta(401, { erro: "senha_incorreta" }),
      /Senha atual incorreta/,
      "senha_incorreta",
    ],
    [
      resposta(429, { erro: "limite_conta", retryAfterSeconds: 90 }),
      /Aguarde cerca de 2 minutos/,
      "limite_conta",
    ],
    [
      resposta(400, { erros: ["nick_reservado", "codigo_interno"] }),
      /indisponível/,
      "",
    ],
  ];
  for (const [resp, esperado, codigo] of casos) {
    const api = criarContaApi(
      async () => resp,
      () => "https://api.exemplo.test",
    );
    await assert.rejects(
      api.entrar("ana", "senha longa", "inst-1"),
      (erro: unknown) => {
        assert.ok(erro instanceof ErroConta);
        assert.match(erro.message, esperado);
        assert.equal(erro.codigo ?? "", codigo);
        assert.doesNotMatch(erro.message, /codigo_interno/);
        return true;
      },
    );
  }
});

test("sessão persiste token e nick, restaura confirmando e descarta 401", async () => {
  let guardado: string | null = null;
  let euStatus = 200;
  const api = {
    criar: async () => ({
      pendenteAprovacao: false as const,
      nick: "ana_login",
      nomeExibicao: "ana",
      token: "token-1",
      expiraEm: "2027-01-01T00:00:00Z",
    }),
    entrar: async () => ({ nick: "ana_login", nomeExibicao: "ana", token: "token-2" }),
    eu: async () => {
      if (euStatus === 401) throw new ErroConta("expirou", { status: 401 });
      return {
        nick: "ana_login",
        nomeExibicao: "ana",
        criadoEm: "2026-12-25T12:00:00Z",
      };
    },
    sair: async () => {},
    apagar: async () => {},
    recuperar: async () => ({
      nick: "ana",
      token: "token-recuperado",
      codigoRecuperacao: "WXYZ-2345-6789-ABCD",
    }),
    regenerarCodigoRecuperacao: async () => "EFGH-2345-6789-JKLM",
    trocarSenha: async () => ({}),
    disponibilidade: async () => true,
    definirNomeExibicao: async (_token: string, nomeExibicao: string) =>
      nomeExibicao,
    obterFavoritos: async () => ({ versao: 0, favoritos: [] }),
    enviarFavoritos: async () => ({ versao: 1, favoritos: [] }),
  };
  const sessao = criarContaSessao({
    api,
    armazenamento: {
      ler: async () => guardado,
      gravar: async (valor) => {
        guardado = valor;
      },
      apagar: async () => {
        guardado = null;
      },
    },
    obterInstalacaoId: async () => "inst-1",
    agora: () => Date.parse("2026-12-25T12:00:00Z"),
  });

  const criada = await sessao.criar("@Ana_Login", "senha longa", "@Ana");
  assert.equal(criada.pendenteAprovacao, false);
  if (criada.pendenteAprovacao) assert.fail("cadastro não deveria estar pendente");
  assert.equal(criada.sessao.nick, "ana_login");
  assert.equal(criada.sessao.nomeExibicao, "ana");
  assert.deepEqual(JSON.parse(guardado!), {
    nick: "ana_login",
    nomeExibicao: "ana",
    token: "token-1",
    expiraEm: "2027-01-01T00:00:00Z",
  });
  const restaurada = await sessao.restaurar();
  assert.equal(restaurada.sessao?.nomeExibicao, "ana");
  assert.equal(restaurada.sessao?.criadoEm, "2026-12-25T12:00:00Z");
  const renomeada = await sessao.definirNomeExibicao(
    restaurada.sessao!,
    "@Ana_No_Rio",
  );
  assert.equal(renomeada.nomeExibicao, "ana_no_rio");
  assert.equal(JSON.parse(guardado!).nomeExibicao, "ana_no_rio");
  assert.equal(restaurada.naoConfirmada, false);

  euStatus = 401;
  const expirada = await sessao.restaurar();
  assert.equal(expirada.sessao, null);
  assert.equal(expirada.expirou, true);
  assert.equal(guardado, null);
});

test("sessão offline mantém login local e sair apaga mesmo sem revogar", async () => {
  const inicial: SessaoConta = { nick: "ana", token: "token-1" };
  let guardado: string | null = JSON.stringify(inicial);
  const sessao = criarContaSessao({
    api: {
      criar: async () => ({ pendenteAprovacao: false as const, nick: "ana", token: "token-1" }),
      entrar: async () => ({ nick: "ana", token: "token-1" }),
      eu: async () => {
        throw new ErroConta("sem conexão", { codigo: "sem_conexao" });
      },
      sair: async () => {
        throw new ErroConta("sem conexão", { codigo: "sem_conexao" });
      },
      apagar: async () => {},
      recuperar: async () => ({ nick: "ana", token: "token-1" }),
      regenerarCodigoRecuperacao: async () => "EFGH-2345-6789-JKLM",
      trocarSenha: async () => ({}),
      disponibilidade: async () => true,
    definirNomeExibicao: async (_token: string, nomeExibicao: string) =>
      nomeExibicao,
    obterFavoritos: async () => ({ versao: 0, favoritos: [] }),
      enviarFavoritos: async () => ({ versao: 1, favoritos: [] }),
    },
    armazenamento: {
      ler: async () => guardado,
      gravar: async (valor) => {
        guardado = valor;
      },
      apagar: async () => {
        guardado = null;
      },
    },
    obterInstalacaoId: async () => "inst-1",
  });

  const restaurada = await sessao.restaurar();
  assert.equal(restaurada.sessao?.nick, "ana");
  assert.equal(restaurada.naoConfirmada, true);
  assert.deepEqual(await sessao.sair(inicial), { revogouNoServidor: false });
  assert.equal(guardado, null);
});

test("falha ao guardar sessão revoga token e orienta entrar de novo", async () => {
  let revogou = "";
  const sessao = criarContaSessao({
    api: {
      criar: async () => ({ pendenteAprovacao: false as const, nick: "ana", token: "token-novo" }),
      entrar: async () => ({ nick: "ana", token: "token-novo" }),
      eu: async () => ({ nick: "ana", nomeExibicao: null }),
      sair: async (token) => {
        revogou = token;
      },
      apagar: async () => {},
      recuperar: async () => ({ nick: "ana", token: "token-novo" }),
      regenerarCodigoRecuperacao: async () => "EFGH-2345-6789-JKLM",
      trocarSenha: async () => ({}),
      disponibilidade: async () => true,
    definirNomeExibicao: async (_token: string, nomeExibicao: string) =>
      nomeExibicao,
    obterFavoritos: async () => ({ versao: 0, favoritos: [] }),
      enviarFavoritos: async () => ({ versao: 1, favoritos: [] }),
    },
    armazenamento: {
      ler: async () => null,
      gravar: async () => {
        throw new Error("disco");
      },
      apagar: async () => {},
    },
    obterInstalacaoId: async () => "inst-1",
  });
  await assert.rejects(sessao.criar("ana", "senha longa", "ana_rio"), (erro: unknown) => {
    assert.ok(erro instanceof ErroConta);
    assert.equal(erro.codigo, "sessao_nao_guardada");
    assert.match(erro.message, /conta foi criada/);
    return true;
  });
  assert.equal(revogou, "token-novo");
});

test("código de recuperação normaliza traços e caixa e valida formato", () => {
  assert.equal(
    normalizarCodigoRecuperacao("abcd23456789efgh"),
    "ABCD-2345-6789-EFGH",
  );
  assert.equal(
    normalizarCodigoRecuperacao(" abcd-2345 6789-efgh "),
    "ABCD-2345-6789-EFGH",
  );
  assert.equal(validarCodigoRecuperacao("ABCD-2345-6789-EFGH"), null);
  assert.match(validarCodigoRecuperacao("") ?? "", /Digite o código/);
  assert.match(validarCodigoRecuperacao("ABC-123") ?? "", /16 caracteres/);
});

test("API monta recuperação, regenerar, trocar senha e favoritos", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const favorita = {
    linhaId: "onibus:838",
    codigo: "838",
    nome: "838",
    modal: "onibus",
    adicionadaEm: "2026-12-25T12:00:00Z",
  };
  const respostas = [
    resposta(200, {
      nick: "ana",
      token: "token-recuperado",
      codigoRecuperacao: "WXYZ-2345-6789-ABCD",
    }),
    resposta(200, { codigoRecuperacao: "EFGH-2345-6789-JKLM" }),
    resposta(200, { codigoRecuperacao: "WXYZ-2345-6789-ABCD" }),
    resposta(200, { versao: 3, favoritos: [favorita] }),
    resposta(200, { versao: 4, favoritos: [favorita] }),
    resposta(409, {
      erro: "versao_desatualizada",
      versao: 5,
      favoritos: [],
    }),
  ];
  const api = criarContaApi(
    async (url, init) => {
      chamadas.push({ url, init });
      return respostas.shift()!;
    },
    () => "https://api.exemplo.test",
  );

  const recuperada = await api.recuperar(
    "ana",
    "ABCD-2345-6789-EFGH",
    "nova senha longa",
    "inst-1",
  );
  assert.equal(recuperada.codigoRecuperacao, "WXYZ-2345-6789-ABCD");
  assert.equal(
    await api.regenerarCodigoRecuperacao("token-recuperado", "nova senha longa"),
    "EFGH-2345-6789-JKLM",
  );
  assert.deepEqual(
    await api.trocarSenha(
      "token-recuperado",
      "nova senha longa",
      "ABCD-2345-6789-EFGH",
      "outra senha longa",
    ),
    {
      token: undefined,
      expiraEm: undefined,
      codigoRecuperacao: "WXYZ-2345-6789-ABCD",
    },
  );
  assert.equal((await api.obterFavoritos("token-recuperado")).versao, 3);
  assert.equal(
    (await api.enviarFavoritos("token-recuperado", 3, [favorita as never], true))
      .versao,
    4,
  );
  // O 409 carrega a lista atual para reconciliar sem nova chamada.
  await assert.rejects(
    api.enviarFavoritos("token-recuperado", 3, []),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroConta);
      assert.equal(erro.status, 409);
      assert.deepEqual(erro.favoritosAtuais, { versao: 5, favoritos: [] });
      return true;
    },
  );

  assert.deepEqual(
    chamadas.map(({ url, init }) => [init.method, new URL(url).pathname]),
    [
      ["POST", "/conta/recuperar"],
      ["POST", "/conta/codigo-recuperacao/regenerar"],
      ["POST", "/conta/trocar-senha"],
      ["GET", "/conta/favoritos"],
      ["PUT", "/conta/favoritos"],
      ["PUT", "/conta/favoritos"],
    ],
  );
  assert.deepEqual(JSON.parse(String(chamadas[0].init.body)), {
    nick: "ana",
    codigoRecuperacao: "ABCD-2345-6789-EFGH",
    novaSenha: "nova senha longa",
    instalacaoId: "inst-1",
  });
  assert.deepEqual(JSON.parse(String(chamadas[2].init.body)), {
    senhaAtual: "nova senha longa",
    codigoRecuperacao: "ABCD-2345-6789-EFGH",
    novaSenha: "outra senha longa",
  });
  assert.deepEqual(JSON.parse(String(chamadas[4].init.body)), {
    versaoBase: 3,
    favoritos: [favorita],
    unir: true,
  });
});

test("apagar com código errado avisa que o código está incorreto", async () => {
  const api = criarContaApi(
    async () => resposta(400, { erro: "codigo_invalido" }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(
    api.apagar("token", "senha longa", "ABCD-2345-6789-EFGH"),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroConta);
      assert.equal(erro.codigo, "codigo_invalido");
      assert.match(erro.message, /Código de recuperação incorreto/);
      assert.doesNotMatch(erro.message, /nick/);
      return true;
    },
  );
});

test("apagar sem código no servidor orienta gerar o código primeiro", async () => {
  const api = criarContaApi(
    async () => resposta(409, { erro: "codigo_necessario" }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(
    api.apagar("token", "senha longa", "ABCD-2345-6789-EFGH"),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroConta);
      assert.equal(erro.status, 409);
      assert.equal(erro.codigo, "codigo_necessario");
      assert.match(erro.message, /Crie o primeiro código/);
      return true;
    },
  );
});

test("disponibilidade e troca de nome usam o contrato e erro genérico", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const respostas = [
    resposta(200, { disponivel: false }),
    resposta(200, { nomeExibicao: "ana_no_rio" }),
    resposta(409, { erro: "nome_exibicao_em_uso", mensagem: "nome de outra pessoa" }),
    resposta(409, { erros: ["Esse login já existe."] }),
  ];
  const api = criarContaApi(
    async (url, init) => {
      chamadas.push({ url, init });
      return respostas.shift()!;
    },
    () => "https://api.exemplo.test",
  );
  assert.equal(
    await api.disponibilidade({ nick: "ana_login", nomeExibicao: "ana" }, "inst-1"),
    false,
  );
  assert.equal(await api.definirNomeExibicao("token", "ana_no_rio"), "ana_no_rio");
  await assert.rejects(api.definirNomeExibicao("token", "ana"), (erro: unknown) => {
    assert.ok(erro instanceof ErroConta);
    assert.equal(erro.message, "Esse nome está indisponível.");
    return true;
  });
  // Nem frase do servidor dizendo qual nome conflitou chega à tela.
  await assert.rejects(
    api.criar("ana_login", "senha longa", "ana", "inst-1"),
    (erro: unknown) => {
      assert.ok(erro instanceof ErroConta);
      assert.deepEqual(erro.erros, ["Esse nome está indisponível."]);
      return true;
    },
  );
  assert.deepEqual(
    chamadas.map(({ url, init }) => [init.method, new URL(url).pathname]),
    [
      ["POST", "/conta/disponibilidade"],
      ["PUT", "/conta/nome-exibicao"],
      ["PUT", "/conta/nome-exibicao"],
      ["POST", "/conta/criar"],
    ],
  );
  assert.deepEqual(JSON.parse(String(chamadas[0].init.body)), {
    nick: "ana_login",
    nomeExibicao: "ana",
    instalacaoId: "inst-1",
  });
  assert.deepEqual(JSON.parse(String(chamadas[1].init.body)), {
    nomeExibicao: "ana_no_rio",
  });
});

test("limite de tentativas mostra espera longa em h/min, não em minutos", async () => {
  const api = criarContaApi(
    async () =>
      resposta(429, { erro: "limite_conta", retryAfterSeconds: 1409 * 60 }),
    () => "https://api.exemplo.test",
  );
  await assert.rejects(api.entrar("ana", "senha longa", "inst-1"), (erro: unknown) => {
    assert.ok(erro instanceof ErroConta);
    assert.match(erro.message, /Muitas tentativas em pouco tempo/);
    assert.match(erro.message, /Aguarde cerca de 23h29 e tente de novo/);
    assert.doesNotMatch(erro.message, /1409/);
    return true;
  });
});

test("cadastro acima do limite de 3 contas por dia do aparelho volta pendente, sem token e sem guardar sessão", async () => {
  const api = criarContaApi(
    async () =>
      // Contrato do cadastro pendente: 202 só com status, prazo e
      // mensagem, sem token, sem nick e sem nome de exibição.
      resposta(202, {
        status: "pendente_aprovacao",
        expiraEm: "2027-01-01T00:00:00Z",
        mensagem: "Conta aguardando aprovacao.",
      }),
    () => "https://api.exemplo.test",
  );
  const criacao = await api.criar("ana_login", "senha longa", "ana", "inst-1");
  assert.deepEqual(criacao, {
    pendenteAprovacao: true,
    nick: "ana_login",
    nomeExibicao: "ana",
  });
  assert.equal("token" in criacao, false);

  let gravou = false;
  const sessao = criarContaSessao({
    api: {
      criar: async () => ({
        pendenteAprovacao: true as const,
        nick: "ana_login",
        nomeExibicao: "ana",
      }),
      entrar: async () => ({ nick: "ana_login", token: "token" }),
      eu: async () => ({ nick: "ana_login", nomeExibicao: "ana" }),
      sair: async () => {},
      apagar: async () => {},
      recuperar: async () => ({ nick: "ana_login", token: "token" }),
      regenerarCodigoRecuperacao: async () => "EFGH-2345-6789-JKLM",
      trocarSenha: async () => ({}),
      disponibilidade: async () => true,
      definirNomeExibicao: async (_token: string, nomeExibicao: string) =>
        nomeExibicao,
      obterFavoritos: async () => ({ versao: 0, favoritos: [] }),
      enviarFavoritos: async () => ({ versao: 1, favoritos: [] }),
    },
    armazenamento: {
      ler: async () => null,
      gravar: async () => {
        gravou = true;
      },
      apagar: async () => {},
    },
    obterInstalacaoId: async () => "inst-1",
  });
  const resultado = await sessao.criar("ana_login", "senha longa", "ana");
  assert.deepEqual(resultado, {
    pendenteAprovacao: true,
    nick: "ana_login",
    nomeExibicao: "ana",
  });
  assert.equal(gravou, false);
});

test("login de conta pendente mostra erro claro de aguardando aprovação", async () => {
  const respostas = [
    resposta(403, {
      erro: "pendente_aprovacao",
      status: "pendente_aprovacao",
      expiraEm: "2027-01-01T00:00:00Z",
      mensagem: "Conta aguardando aprovacao.",
    }),
    resposta(200, { status: "pendente_aprovacao", nick: "ana_login" }),
  ];
  const api = criarContaApi(
    async () => respostas.shift()!,
    () => "https://api.exemplo.test",
  );
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    await assert.rejects(
      api.entrar("ana_login", "senha longa", "inst-1"),
      (erro: unknown) => {
        assert.ok(erro instanceof ErroConta);
        assert.equal(erro.codigo, "pendente_aprovacao");
        assert.match(erro.message, /aguardando aprovação/);
        assert.match(erro.message, /3 contas novas por dia/);
        assert.match(erro.message, /por aparelho, não um limite geral/);
        assert.match(erro.message, /Tente de novo depois/);
        assert.doesNotMatch(erro.message, /incorretos/);
        return true;
      },
    );
  }
});

test("login após aprovação traz codigoRecuperacao uma vez, sem guardar na sessão", async () => {
  // Primeiro login depois da aprovação: o código nasce no login e
  // vem preenchido na resposta da sessão, para mostrar uma vez.
  const api = criarContaApi(
    async () =>
      resposta(200, {
        nick: "ana_login",
        nomeExibicao: "ana",
        token: "token-aprovada",
        expiraEm: "2027-01-01T00:00:00Z",
        codigoRecuperacao: "WXYZ-2345-6789-ABCD",
      }),
    () => "https://api.exemplo.test",
  );
  const entrada = await api.entrar("ana_login", "senha longa", "inst-1");
  assert.equal(entrada.token, "token-aprovada");
  assert.equal(entrada.codigoRecuperacao, "WXYZ-2345-6789-ABCD");

  let guardado: string | null = null;
  const sessao = criarContaSessao({
    api: {
      criar: async () => ({
        pendenteAprovacao: false as const,
        nick: "ana_login",
        token: "token-aprovada",
      }),
      entrar: async () => entrada,
      eu: async () => ({ nick: "ana_login", nomeExibicao: "ana" }),
      sair: async () => {},
      apagar: async () => {},
      recuperar: async () => ({ nick: "ana_login", token: "token" }),
      regenerarCodigoRecuperacao: async () => "EFGH-2345-6789-JKLM",
      trocarSenha: async () => ({}),
      disponibilidade: async () => true,
      definirNomeExibicao: async (_token: string, nomeExibicao: string) =>
        nomeExibicao,
      obterFavoritos: async () => ({ versao: 0, favoritos: [] }),
      enviarFavoritos: async () => ({ versao: 1, favoritos: [] }),
    },
    armazenamento: {
      ler: async () => guardado,
      gravar: async (valor) => {
        guardado = valor;
      },
      apagar: async () => {
        guardado = null;
      },
    },
    obterInstalacaoId: async () => "inst-1",
  });
  const resultado = await sessao.entrar("ana_login", "senha longa");
  assert.equal(resultado.sessao.token, "token-aprovada");
  assert.equal(resultado.codigoRecuperacao, "WXYZ-2345-6789-ABCD");
  // O código é só para mostrar uma vez: não entra no armazenamento.
  assert.doesNotMatch(guardado!, /WXYZ-2345-6789-ABCD/);
  assert.equal("codigoRecuperacao" in JSON.parse(guardado!), false);
});
