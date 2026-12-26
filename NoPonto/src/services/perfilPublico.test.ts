import test from "node:test";
import assert from "node:assert/strict";
import {
  criarPerfilPublicoApi,
  interpretarPerfilPublicoConta,
  interpretarPerfilUsuario,
  normalizarInstagram,
  validarDenuncia,
  validarPerfilPublico,
  PERFIL_PUBLICO_PADRAO,
} from "./perfilPublico";

function resposta(status: number, corpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => (corpo === null ? "" : JSON.stringify(corpo)),
  } as unknown as Response;
}

test("perfil nasce privado e público exige nome de perfil", () => {
  assert.equal(PERFIL_PUBLICO_PADRAO.publico, false);
  assert.equal(interpretarPerfilPublicoConta({}).publico, false);
  assert.match(
    validarPerfilPublico({ ...PERFIL_PUBLICO_PADRAO, publico: true }) ?? "",
    /nome de perfil/,
  );
  assert.equal(
    validarPerfilPublico({
      ...PERFIL_PUBLICO_PADRAO,
      publico: true,
      nomePerfil: "ana_no_rio",
    }),
    null,
  );
});

test("instagram é opcional, perde o @ e é validado", () => {
  assert.equal(normalizarInstagram(" @ana.rio "), "ana.rio");
  assert.equal(
    validarPerfilPublico({ ...PERFIL_PUBLICO_PADRAO, instagram: "" }),
    null,
  );
  assert.match(
    validarPerfilPublico({
      ...PERFIL_PUBLICO_PADRAO,
      instagram: "ana rio!",
    }) ?? "",
    /Instagram/,
  );
});

test("perfil privado de outra pessoa não expõe instagram nem contagens", () => {
  const perfil = interpretarPerfilUsuario(
    {
      nomeExibicao: "ana_no_rio",
      publico: false,
      instagram: "ana.rio",
      totalAvaliacoes: 9,
      criadoEm: "2026-01-01",
      nick: "login_privado",
      avatarTipo: "opcao",
      avatarOpcao: "barca",
      avatarCor: "#315AA0",
    },
    "ana_no_rio",
  );
  assert.equal(perfil.publico, false);
  assert.equal(perfil.instagram, null);
  assert.equal(perfil.totalAvaliacoes, undefined);
  assert.equal(perfil.membroDesde, undefined);
  assert.equal(perfil.avatarOpcao, "barca");
  assert.equal("nick" in perfil, false);
});

test("perfil público mostra só informações seguras", () => {
  const perfil = interpretarPerfilUsuario(
    {
      nomePerfil: "ana_no_rio",
      publico: true,
      instagram: "@ana.rio",
      totalAvaliacoes: 4,
      membroDesde: "2026-02-01",
      login: "privado",
    },
    "ana_no_rio",
  );
  assert.equal(perfil.instagram, "ana.rio");
  assert.equal(perfil.totalAvaliacoes, 4);
  assert.equal("login" in perfil, false);
});

test("salvar usa o contrato e normaliza o instagram", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const api = criarPerfilPublicoApi(
    async (url, init) => {
      chamadas.push({ url, init });
      return resposta(200, {
        nomePerfil: "ana_no_rio",
        publico: true,
        instagram: "ana.rio",
        avatarTipo: "opcao",
        avatarCor: "#A03C58",
        avatarOpcao: "vlt",
      });
    },
    () => "https://api.exemplo/",
  );
  const salvo = await api.salvar("token", {
    nomePerfil: "ana_no_rio",
    publico: true,
    instagram: "@ana.rio",
    avatarTipo: "opcao",
    avatarCor: "#A03C58",
    avatarOpcao: "vlt",
  });
  assert.equal(salvo.avatarOpcao, "vlt");
  assert.match(chamadas[0].url, /\/conta\/perfil-publico$/);
  assert.equal(chamadas[0].init.method, "PUT");
  assert.deepEqual(JSON.parse(String(chamadas[0].init.body)), {
    nomePerfil: "ana_no_rio",
    publico: true,
    instagram: "ana.rio",
    avatarTipo: "opcao",
    avatarCor: "#A03C58",
    avatarOpcao: "vlt",
  });
});

test("denúncia de comentário e de perfil seguem o contrato", async () => {
  const corpos: unknown[] = [];
  const api = criarPerfilPublicoApi(
    async (_url, init) => {
      corpos.push(JSON.parse(String(init.body)));
      return resposta(201, { ok: true });
    },
    () => "https://api.exemplo/",
  );
  await api.denunciar(
    {
      tipo: "comentario",
      avaliacaoId: "av-1",
      nomeExibicaoAlvo: "ana_no_rio",
      motivo: "racismo",
      descricao: "  texto ofensivo  ",
    },
    "token",
  );
  await api.denunciar(
    { tipo: "perfil", nomeExibicaoAlvo: "ana_no_rio", motivo: "spam" },
    "token",
  );
  assert.deepEqual(corpos[0], {
    tipo: "comentario",
    avaliacaoId: "av-1",
    nomeExibicaoAlvo: "ana_no_rio",
    motivo: "racismo",
    descricao: "texto ofensivo",
  });
  assert.deepEqual(corpos[1], {
    tipo: "perfil",
    nomeExibicaoAlvo: "ana_no_rio",
    motivo: "spam",
  });
  assert.match(
    validarDenuncia({ tipo: "comentario", motivo: "outro" }) ?? "",
    /identificar o comentário/,
  );
});

test("perfil de outra pessoa busca pelo nome de exibição", async () => {
  let url = "";
  const api = criarPerfilPublicoApi(
    async (endereco) => {
      url = endereco;
      return resposta(200, { nomeExibicao: "ana_no_rio", publico: false });
    },
    () => "https://api.exemplo/",
  );
  const perfil = await api.perfilDe("ana_no_rio");
  assert.match(url, /\/perfis\/ana_no_rio$/);
  assert.equal(perfil.publico, false);
});
