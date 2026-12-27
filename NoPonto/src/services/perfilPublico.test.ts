import test from "node:test";
import assert from "node:assert/strict";
import {
  criarPerfilPublicoApi,
  interpretarPerfilPublicoConta,
  interpretarPerfilUsuario,
  normalizarInstagram,
  validarDenuncia,
  validarPerfilPublico,
  interpretarMotivosDenuncia,
  motivosDenuncia,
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
    mostrarFavoritosPublico: false,
    instagram: "@ana.rio",
    avatarTipo: "opcao",
    avatarCor: "#A03C58",
    avatarOpcao: "vlt",
  });
  assert.equal(salvo.avatarOpcao, "vlt");
  assert.match(chamadas[0].url, /\/conta\/perfil-publico$/);
  assert.equal(chamadas[0].init.method, "PUT");
  assert.deepEqual(JSON.parse(String(chamadas[0].init.body)), {
    publico: true,
    mostrarFavoritosPublico: false,
    nomePerfil: "ana_no_rio",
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
      tipoAlvo: "comentario",
      avaliacaoId: "av-1",
      motivo: "discurso_odio",
      detalhe: "  texto ofensivo  ",
    },
    "token",
  );
  await api.denunciar(
    { tipoAlvo: "perfil", nomeExibicao: "ana_no_rio", motivo: "impersonacao" },
    "token",
  );
  assert.deepEqual(corpos[0], {
    tipoAlvo: "comentario",
    avaliacaoId: "av-1",
    motivo: "discurso_odio",
    detalhe: "texto ofensivo",
  });
  assert.deepEqual(corpos[1], {
    tipoAlvo: "perfil",
    nomeExibicao: "ana_no_rio",
    motivo: "impersonacao",
  });
  assert.match(
    validarDenuncia({ tipoAlvo: "comentario", motivo: "outro" }) ?? "",
    /identificar o comentário/,
  );
  // Motivo de um tipo não vale para o outro e detalhe passa de 280.
  assert.match(
    validarDenuncia({
      tipoAlvo: "perfil",
      nomeExibicao: "ana_no_rio",
      motivo: "discurso_odio",
    }) ?? "",
    /motivo/,
  );
  assert.match(
    validarDenuncia({
      tipoAlvo: "perfil",
      nomeExibicao: "ana_no_rio",
      motivo: "spam",
      detalhe: "a".repeat(281),
    }) ?? "",
    /280/,
  );
});

test("motivos vêm separados por tipo e a leitura é tolerante", () => {
  assert.deepEqual(
    motivosDenuncia("comentario").map((item) => item.valor),
    [
      "spam",
      "ofensivo",
      "assedio",
      "discurso_odio",
      "dados_pessoais",
      "informacao_falsa",
      "outro",
    ],
  );
  assert.deepEqual(
    motivosDenuncia("perfil").map((item) => item.valor),
    [
      "nome_inadequado",
      "instagram_inadequado",
      "avatar_inadequado",
      "impersonacao",
      "assedio",
      "spam",
      "outro",
    ],
  );
  const listas = interpretarMotivosDenuncia({
    comentario: ["spam", "codigo_novo"],
    perfil: [],
  });
  assert.equal(listas.comentario[0].rotulo, "Spam");
  assert.equal(listas.comentario[1].rotulo, "Codigo novo");
  assert.equal(listas.perfil.length, 7);
});

test("perfil público do backend é reconhecido sem campo publico", () => {
  const perfil = interpretarPerfilUsuario(
    {
      nomeExibicao: "ana_no_rio",
      nomePerfil: "Ana do Rio",
      instagram: "ana.rio",
      avatarTipo: "opcao",
      avatarCor: "#315AA0",
      avatarOpcao: "barca",
      membroDesdeMesAno: "2026-02",
      avaliacoes: 4,
      login: "privado",
    },
    "ana_no_rio",
  );
  assert.equal(perfil.publico, true);
  assert.equal(perfil.nomePerfil, "Ana do Rio");
  assert.equal(perfil.instagram, "ana.rio");
  assert.equal(perfil.membroDesde, "2026-02");
  assert.equal(perfil.totalAvaliacoes, 4);
  assert.equal("login" in perfil, false);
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

test("404 de perfil vira privado ou indisponível, sem expor nada", async () => {
  const api = criarPerfilPublicoApi(
    async () => resposta(404, { erro: "perfil_nao_encontrado" }),
    () => "https://api.exemplo/",
  );
  const perfil = await api.perfilDe("ana_no_rio");
  assert.equal(perfil.publico, false);
  assert.equal(perfil.nomeExibicao, "ana_no_rio");
  assert.equal(perfil.nomePerfil, undefined);
  assert.equal(perfil.instagram, null);
  assert.equal(perfil.totalAvaliacoes, undefined);
  assert.equal(perfil.membroDesde, undefined);
});

test("favoritos públicos nascem desligados e vão no salvar", async () => {
  assert.equal(PERFIL_PUBLICO_PADRAO.mostrarFavoritosPublico, false);
  assert.equal(
    interpretarPerfilPublicoConta({}).mostrarFavoritosPublico,
    false,
  );
  assert.equal(
    interpretarPerfilPublicoConta({ mostrarFavoritosPublico: true })
      .mostrarFavoritosPublico,
    true,
  );
  let corpo: Record<string, unknown> = {};
  const api = criarPerfilPublicoApi(
    async (_url, init) => {
      corpo = JSON.parse(String(init.body)) as Record<string, unknown>;
      return resposta(200, { ...corpo });
    },
    () => "https://api.exemplo/",
  );
  const salvo = await api.salvar("token", {
    ...PERFIL_PUBLICO_PADRAO,
    publico: true,
    nomePerfil: "ana_no_rio",
    mostrarFavoritosPublico: true,
  });
  assert.equal(corpo.mostrarFavoritosPublico, true);
  assert.equal(salvo.mostrarFavoritosPublico, true);
});

test("favoritos só aparecem no perfil público de outra pessoa", () => {
  const favoritos = [
    { codigo: "838", nome: "Pavuna x Leblon", modal: "onibus" },
    "855",
    { semCodigo: true },
  ];
  const publico = interpretarPerfilUsuario(
    { nomeExibicao: "ana", nomePerfil: "ana", favoritos },
    "ana",
  );
  assert.deepEqual(publico.favoritos, [
    { codigo: "838", nome: "Pavuna x Leblon", modal: "onibus" },
    { codigo: "855", nome: "", modal: "onibus" },
  ]);
  const privado = interpretarPerfilUsuario(
    { nomeExibicao: "ana", publico: false, favoritos },
    "ana",
  );
  assert.equal(privado.favoritos, undefined);
});

test("conquistas reais só aparecem no perfil público de outra pessoa", () => {
  const conquistas = {
    conquistadas: [
      {
        id: "barcas",
        xp: 30,
        raridade: {
          status: "ainda_medindo",
          percentual: null,
          faixa: null,
          amostraMinima: 30,
        },
      },
    ],
    destaque: ["barcas"],
    xp: 30,
    nivel: 1,
    tituloNivel: "Turista",
    xpProximoNivel: 100,
    banner: "farol",
    corBanner: "coral",
  };
  const publico = interpretarPerfilUsuario(
    { nomeExibicao: "ana", nomePerfil: "ana", conquistas },
    "ana",
  );
  assert.equal(publico.conquistas?.banner, "farol");
  assert.equal(publico.conquistas?.corBanner, "coral");
  assert.equal(publico.conquistas?.xp, 30);
  assert.deepEqual(publico.conquistas?.destaque, ["barcas"]);
  // Privado não expõe conquista, XP, nível, banner nem destaque.
  const privado = interpretarPerfilUsuario(
    { nomeExibicao: "ana", publico: false, conquistas },
    "ana",
  );
  assert.equal(privado.conquistas, undefined);
  // Servidor antigo, sem o bloco: undefined, sem inventar nível.
  const antigo = interpretarPerfilUsuario(
    { nomeExibicao: "ana", nomePerfil: "ana" },
    "ana",
  );
  assert.equal(antigo.conquistas, undefined);
});

test("banner e cor do próprio perfil são lidos quando o servidor manda", () => {
  const perfil = interpretarPerfilPublicoConta({
    nomePerfil: "ana",
    publico: true,
    banner: "trilhos",
    corBanner: "roxo",
  });
  assert.equal(perfil.banner, "trilhos");
  assert.equal(perfil.corBanner, "roxo");
  const semBanner = interpretarPerfilPublicoConta({ nomePerfil: "ana" });
  assert.equal(semBanner.banner, undefined);
  assert.equal(semBanner.corBanner, undefined);
});
