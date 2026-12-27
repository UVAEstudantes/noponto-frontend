import test from "node:test";
import assert from "node:assert/strict";
import {
  adotarContaTrocada,
  adotarRespostaConquistas,
  criarConquistasContaApi,
  ErroConquistasConta,
  interpretarConquistasPublicas,
  interpretarMinhasConquistas,
  interpretarRaridades,
  montarPedidoSincronizacao,
  textoRaridade,
} from "./conquistasConta";
import type { EstadoConquistas } from "@/src/features/conquistas/estadoConquistas";

function resposta(status: number, corpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => (corpo === null ? "" : JSON.stringify(corpo)),
  } as unknown as Response;
}

const estadoLocal: EstadoConquistas = {
  conquistados: ["primeira-linha", "conta-criada"],
  destaque: ["primeira-linha"],
  celebrar: ["conta-criada"],
  celebracaoVistaVersao: 2,
};

test("GET /conta/conquistas manda Bearer e lê o estado completo", async () => {
  const chamadas: [string, RequestInit][] = [];
  const api = criarConquistasContaApi(
    async (url, init) => {
      chamadas.push([url, init]);
      return resposta(200, {
        conquistadas: [
          {
            id: "primeira-linha",
            xp: 10,
            desbloqueadaEm: "2026-12-27T00:00:00Z",
            raridade: {
              status: "ainda_medindo",
              percentual: null,
              faixa: null,
              amostraMinima: 30,
            },
          },
        ],
        destaque: ["primeira-linha", "nao-conquistada"],
        xp: 10,
        nivel: 1,
        tituloNivel: "Turista",
        xpProximoNivel: 100,
        banner: "farol",
        corBanner: "roxo",
        ignoradas: ["trofeu-do-futuro"],
      });
    },
    () => "https://api.exemplo/",
  );
  const minhas = await api.obter("token-da-conta");
  assert.equal(chamadas[0][0], "https://api.exemplo/conta/conquistas");
  assert.equal(chamadas[0][1].method, "GET");
  assert.equal(
    (chamadas[0][1].headers as Record<string, string>).Authorization,
    "Bearer token-da-conta",
  );
  assert.equal(minhas.banner, "farol");
  assert.equal(minhas.corBanner, "roxo");
  assert.equal(minhas.xpProximoNivel, 100);
  assert.deepEqual(minhas.ignoradas, ["trofeu-do-futuro"]);
  // Destaque de conquista que não veio junto é descartado.
  assert.deepEqual(minhas.destaque, ["primeira-linha"]);
  assert.equal(
    textoRaridade(minhas.conquistadas[0].raridade),
    "raridade ainda medindo",
  );
});

test("PUT /conta/conquistas sincroniza por união com o corpo do contrato", async () => {
  let corpoEnviado: unknown = null;
  const api = criarConquistasContaApi(
    async (_url, init) => {
      corpoEnviado = JSON.parse(String(init.body));
      return resposta(200, {
        conquistadas: [],
        destaque: [],
        xp: 0,
        nivel: 1,
        tituloNivel: "Turista",
        xpProximoNivel: 100,
        banner: "baia",
        corBanner: "dourado",
        ignoradas: [],
      });
    },
    () => "https://api.exemplo/",
  );
  await api.sincronizar("token", {
    conquistados: ["a", "b"],
    destaque: ["a"],
    banner: "ceu",
    corBanner: null,
  });
  assert.deepEqual(corpoEnviado, {
    conquistados: ["a", "b"],
    destaque: ["a"],
    banner: "ceu",
    corBanner: null,
  });
});

test("backend sem o deploy (404) e offline são indisponível, sem perder o local", async () => {
  const api404 = criarConquistasContaApi(
    async () => resposta(404, { erro: "nao_encontrado" }),
    () => "https://api.exemplo/",
  );
  await assert.rejects(
    () => api404.obter("token"),
    (falha: unknown) =>
      falha instanceof ErroConquistasConta && falha.indisponivel,
  );
  const apiOffline = criarConquistasContaApi(
    async () => {
      throw new Error("sem rede");
    },
    () => "https://api.exemplo/",
  );
  await assert.rejects(
    () => apiOffline.raridades(),
    (falha: unknown) =>
      falha instanceof ErroConquistasConta &&
      falha.indisponivel &&
      falha.status === 0,
  );
  const api401 = criarConquistasContaApi(
    async () => resposta(401, { erro: "sessao_invalida" }),
    () => "https://api.exemplo/",
  );
  await assert.rejects(
    () => api401.obter("token"),
    (falha: unknown) =>
      falha instanceof ErroConquistasConta && !falha.indisponivel,
  );
});

test("raridade pública: ainda medindo até a amostra, percentual depois", async () => {
  const api = criarConquistasContaApi(
    async (url) => {
      assert.equal(url, "https://api.exemplo/conquistas/raridade");
      return resposta(200, {
        status: "ainda_medindo",
        amostraMinima: 30,
        conquistas: [
          { id: "primeira-linha", percentual: null, faixa: null },
        ],
      });
    },
    () => "https://api.exemplo/",
  );
  const raridades = await api.raridades();
  assert.equal(raridades.status, "ainda_medindo");
  assert.equal(raridades.amostraMinima, 30);
  assert.equal(
    textoRaridade(raridades.conquistas[0]),
    "raridade ainda medindo",
  );
  assert.equal(
    textoRaridade({ id: "x", percentual: 62.4, faixa: "comum" }),
    "comum · 62% das contas têm",
  );
  assert.equal(
    textoRaridade({ id: "x", percentual: 4.25, faixa: "epico" }),
    "épico · 4,3% das contas têm",
  );
  assert.equal(textoRaridade(undefined), "raridade ainda medindo");
  // Percentual fora do formato não vira número inventado.
  const torta = interpretarRaridades({
    status: "medido",
    amostraMinima: 30,
    conquistas: [{ id: "x", percentual: "muito", faixa: "raro" }],
  });
  assert.equal(torta.conquistas[0].percentual, null);
  assert.equal(torta.conquistas[0].faixa, null);
});

test("bloco público ausente é undefined; presente é lido com banner e cor", () => {
  assert.equal(interpretarConquistasPublicas(undefined), undefined);
  assert.equal(interpretarConquistasPublicas(null), undefined);
  const bloco = interpretarConquistasPublicas({
    conquistadas: [
      {
        id: "barcas",
        xp: 30,
        raridade: { status: "medido", percentual: 20, faixa: "raro", amostraMinima: 30 },
      },
    ],
    destaque: ["barcas"],
    xp: 30,
    nivel: 1,
    tituloNivel: "Turista",
    xpProximoNivel: 100,
    banner: "trilhos",
    corBanner: "turquesa",
  });
  assert.equal(bloco?.banner, "trilhos");
  assert.equal(bloco?.corBanner, "turquesa");
  assert.deepEqual(bloco?.destaque, ["barcas"]);
  // Banner/cor fora dos ids fechados caem no padrão.
  const padrao = interpretarMinhasConquistas({
    conquistadas: [],
    destaque: [],
    banner: "carnaval",
    corBanner: "neon",
  });
  assert.equal(padrao.banner, "baia");
  assert.equal(padrao.corBanner, "dourado");
});

test("primeira sincronização não apaga destaque/banner da conta com aparelho novo", () => {
  const pedido = montarPedidoSincronizacao({
    estado: { conquistados: [], destaque: [], celebrar: [] },
    bannerLocal: null,
    corBannerLocal: null,
    base: null,
  });
  assert.deepEqual(pedido, {
    conquistados: [],
    destaque: null,
    banner: null,
    corBanner: null,
  });
  // Com escolha feita neste aparelho, ela vai.
  const comEscolha = montarPedidoSincronizacao({
    estado: estadoLocal,
    bannerLocal: "busao",
    corBannerLocal: "coral",
    base: null,
  });
  assert.deepEqual(comEscolha.destaque, ["primeira-linha"]);
  assert.equal(comEscolha.banner, "busao");
  assert.equal(comEscolha.corBanner, "coral");
});

test("com base, só muda o que mudou desde a última confirmação", () => {
  const base = {
    donoNick: "ana",
    destaque: ["primeira-linha"],
    banner: "baia" as const,
    corBanner: "dourado" as const,
  };
  const igual = montarPedidoSincronizacao({
    estado: estadoLocal,
    bannerLocal: "baia",
    corBannerLocal: "dourado",
    base,
  });
  assert.equal(igual.destaque, null);
  assert.equal(igual.banner, null);
  assert.equal(igual.corBanner, null);
  // Limpar o destaque é mudança e vai como lista vazia.
  const limpo = montarPedidoSincronizacao({
    estado: { ...estadoLocal, destaque: [] },
    bannerLocal: "farol",
    corBannerLocal: "dourado",
    base,
  });
  assert.deepEqual(limpo.destaque, []);
  assert.equal(limpo.banner, "farol");
  assert.equal(limpo.corBanner, null);
});

test("adotar a resposta unida não perde local nem celebra o que veio de outro aparelho", () => {
  const adotado = adotarRespostaConquistas({
    local: estadoLocal,
    servidor: interpretarMinhasConquistas({
      conquistadas: [
        { id: "primeira-linha", xp: 10, raridade: {} },
        { id: "de-outro-aparelho", xp: 50, raridade: {} },
      ],
      destaque: ["de-outro-aparelho"],
      xp: 60,
      nivel: 1,
      tituloNivel: "Turista",
      xpProximoNivel: 100,
      banner: "ceu",
      corBanner: "azul",
      ignoradas: ["conta-criada"],
    }),
    versaoCelebracaoVista: 2,
  });
  // União: o ignorado pelo servidor continua valendo aqui.
  assert.deepEqual(
    [...adotado.conquistados].sort(),
    ["conta-criada", "de-outro-aparelho", "primeira-linha"],
  );
  assert.deepEqual(adotado.destaque, ["de-outro-aparelho"]);
  // Só celebra o que já estava pendente neste aparelho.
  assert.deepEqual(adotado.celebrar, ["conta-criada"]);
});

test("destaque local de id ignorado pelo servidor é preservado", () => {
  const adotado = adotarRespostaConquistas({
    local: { ...estadoLocal, destaque: ["conta-criada"] },
    servidor: interpretarMinhasConquistas({
      conquistadas: [{ id: "primeira-linha", xp: 10, raridade: {} }],
      destaque: [],
      banner: "baia",
      corBanner: "dourado",
      ignoradas: ["conta-criada"],
    }),
    versaoCelebracaoVista: 2,
  });
  assert.deepEqual(adotado.destaque, ["conta-criada"]);
});

test("troca de conta adota só o estado da conta nova", () => {
  const adotado = adotarContaTrocada({
    servidor: interpretarMinhasConquistas({
      conquistadas: [{ id: "da-conta-nova", xp: 10, raridade: {} }],
      destaque: ["da-conta-nova"],
      banner: "farol",
      corBanner: "verde",
      ignoradas: [],
    }),
    versaoCelebracaoVista: 2,
  });
  assert.deepEqual(adotado.conquistados, ["da-conta-nova"]);
  assert.deepEqual(adotado.destaque, ["da-conta-nova"]);
  assert.deepEqual(adotado.celebrar, []);
});
