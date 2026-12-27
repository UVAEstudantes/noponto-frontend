import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";
import type { EstadoConquistas } from "@/src/features/conquistas/estadoConquistas";

// Conquistas na conta (backend PR #215). O estado que morava só
// neste aparelho (conquistados, destaque de até 3, banner e cor do
// banner) passa a morar na conta; o aparelho vira cache e continua
// sendo a fonte offline. XP e nível o servidor calcula do catálogo
// fechado dele, nunca aceita do cliente.
//
// Contrato:
// - GET  /conta/conquistas (Bearer): estado completo da conta,
//   conquistadas com raridade, destaque, xp, nivel, tituloNivel,
//   xpProximoNivel, banner, corBanner, ignoradas.
// - PUT  /conta/conquistas (Bearer): sincroniza por união com
//   { conquistados, destaque, banner, corBanner }; campo nulo
//   mantém o guardado, destaque enviado substitui (máx. 3), id
//   fora do catálogo do servidor volta em ignoradas sem derrubar
//   o resto. A resposta é o estado já unido, para adotar sem
//   perder progresso local.
// - GET  /perfis/{nomeExibicao}: ganha o bloco conquistas com
//   destaque/xp/nivel/banner/corBanner reais daquela conta (só
//   com o perfil público ligado; privado continua 404).
// - GET  /conquistas/raridade (público): raridade do catálogo
//   inteiro; abaixo de 30 contas ativas o status é
//   "ainda_medindo" e nenhum percentual sai.
//
// Backend ainda sem esse deploy responde 404 nessas rotas e
// offline nem responde: quem chama trata os dois como "fica o
// estado local e tenta de novo depois", nunca como perda.

export const IDS_BANNER_PERFIL = [
  "baia",
  "ceu",
  "busao",
  "trilhos",
  "farol",
] as const;
export type BannerPerfilServidorId = (typeof IDS_BANNER_PERFIL)[number];

export const IDS_COR_BANNER_PERFIL = [
  "dourado",
  "azul",
  "verde",
  "turquesa",
  "roxo",
  "coral",
] as const;
export type CorBannerPerfilServidorId =
  (typeof IDS_COR_BANNER_PERFIL)[number];

// Chaves locais da escolha de banner/cor neste aparelho. Moram
// aqui para a sincronização e as telas do perfil lerem exatamente
// o mesmo lugar, sem a sincronização importar a UI do perfil.
export const CHAVE_BANNER_PERFIL = "@noponto/banner-perfil-v1";
export const CHAVE_COR_BANNER_PERFIL = "@noponto/cor-banner-perfil-v1";

export function ehBannerServidorId(
  valor: unknown,
): valor is BannerPerfilServidorId {
  return IDS_BANNER_PERFIL.some((id) => id === valor);
}

export function ehCorBannerServidorId(
  valor: unknown,
): valor is CorBannerPerfilServidorId {
  return IDS_COR_BANNER_PERFIL.some((id) => id === valor);
}

export type FaixaRaridade =
  | "comum"
  | "incomum"
  | "raro"
  | "epico"
  | "lendario";

export type RaridadeConquista = {
  // "ainda_medindo" enquanto não há contas suficientes; depois
  // "medido" (o servidor decide, o app só mostra).
  status: string;
  percentual: number | null;
  faixa: FaixaRaridade | null;
  amostraMinima: number;
};

export type ConquistaDesbloqueadaServidor = {
  id: string;
  xp: number;
  desbloqueadaEm?: string;
  raridade: RaridadeConquista;
};

export type MinhasConquistasServidor = {
  conquistadas: ConquistaDesbloqueadaServidor[];
  destaque: string[];
  xp: number;
  nivel: number;
  tituloNivel: string;
  xpProximoNivel: number | null;
  banner: BannerPerfilServidorId;
  corBanner: CorBannerPerfilServidorId;
  // Ids que o servidor não conhece (app mais novo que ele): não
  // foram guardados lá, mas continuam valendo neste aparelho.
  ignoradas: string[];
};

// Bloco de conquistas do perfil público de outra pessoa: sem data
// de desbloqueio e sem ignoradas.
export type ConquistasPublicasServidor = Omit<
  MinhasConquistasServidor,
  "conquistadas" | "ignoradas"
> & {
  conquistadas: ConquistaDesbloqueadaServidor[];
};

export type RaridadeItemServidor = {
  id: string;
  percentual: number | null;
  faixa: FaixaRaridade | null;
};

export type RaridadesServidor = {
  status: string;
  amostraMinima: number;
  conquistas: RaridadeItemServidor[];
};

export type PedidoSincronizarConquistas = {
  conquistados: string[];
  // Nulo mantém o destaque guardado; lista (mesmo vazia)
  // substitui. Banner/cor nulos também mantêm.
  destaque: string[] | null;
  banner: BannerPerfilServidorId | null;
  corBanner: CorBannerPerfilServidorId | null;
};

export class ErroConquistasConta extends Error {
  readonly status: number;
  readonly codigo?: string;
  constructor(
    mensagem: string,
    opcoes: { status?: number; codigo?: string } = {},
  ) {
    super(mensagem);
    this.name = "ErroConquistasConta";
    this.status = opcoes.status ?? 0;
    this.codigo = opcoes.codigo;
  }

  // Rota ausente (backend ainda sem o deploy das conquistas) ou
  // sem conexão: o estado local fica como está e a próxima
  // sincronização tenta de novo. Não é erro para mostrar como
  // falha da pessoa.
  get indisponivel(): boolean {
    return (
      this.status === 0 ||
      this.status === 404 ||
      this.status === 405 ||
      this.status === 501 ||
      this.status >= 500
    );
  }
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function numero(valor: unknown): number | null {
  // Nulo é ausência (percentual ainda medindo), nunca zero.
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? valor : null;
  }
  if (typeof valor === "string" && valor.trim() !== "") {
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inteiroNaoNegativo(valor: unknown, padrao = 0): number {
  const n = numero(valor);
  return n === null ? padrao : Math.max(0, Math.floor(n));
}

function listaIds(valor: unknown, maximo?: number): string[] {
  if (!Array.isArray(valor)) return [];
  const ids = [
    ...new Set(
      valor.map((item) => texto(item)).filter((id) => id !== ""),
    ),
  ];
  return maximo === undefined ? ids : ids.slice(0, maximo);
}

const FAIXAS: readonly string[] = [
  "comum",
  "incomum",
  "raro",
  "epico",
  "lendario",
];

function faixaValida(valor: unknown): FaixaRaridade | null {
  const faixa = texto(valor).toLowerCase();
  return FAIXAS.includes(faixa) ? (faixa as FaixaRaridade) : null;
}

function percentualValido(valor: unknown): number | null {
  const n = numero(valor);
  if (n === null) return null;
  return Math.min(100, Math.max(0, n));
}

export function interpretarRaridade(valor: unknown): RaridadeConquista {
  const registro = objeto(valor) ?? {};
  const percentual = percentualValido(registro.percentual);
  return {
    // Sem percentual não há o que mostrar além de "ainda
    // medindo", venha o status que vier.
    status:
      percentual === null
        ? "ainda_medindo"
        : texto(registro.status) || "medido",
    percentual,
    faixa: percentual === null ? null : faixaValida(registro.faixa),
    amostraMinima: inteiroNaoNegativo(registro.amostraMinima, 30),
  };
}

function interpretarConquistadas(
  valor: unknown,
): ConquistaDesbloqueadaServidor[] {
  if (!Array.isArray(valor)) return [];
  const vistas = new Set<string>();
  const conquistadas: ConquistaDesbloqueadaServidor[] = [];
  for (const item of valor) {
    const registro = objeto(item);
    const id = texto(registro?.id);
    if (!registro || !id || vistas.has(id)) continue;
    vistas.add(id);
    conquistadas.push({
      id,
      xp: inteiroNaoNegativo(registro.xp),
      desbloqueadaEm: texto(registro.desbloqueadaEm) || undefined,
      raridade: interpretarRaridade(registro.raridade),
    });
  }
  return conquistadas;
}

function interpretarBlocoConquistas(
  valor: unknown,
): ConquistasPublicasServidor | null {
  const registro = objeto(valor);
  if (!registro) return null;
  const conquistadas = interpretarConquistadas(registro.conquistadas);
  const idsConquistadas = new Set(conquistadas.map((c) => c.id));
  return {
    conquistadas,
    // Destaque só vale para conquista que veio junto.
    destaque: listaIds(registro.destaque, 3).filter((id) =>
      idsConquistadas.has(id),
    ),
    xp: inteiroNaoNegativo(registro.xp),
    nivel: Math.max(1, inteiroNaoNegativo(registro.nivel, 1)),
    tituloNivel: texto(registro.tituloNivel),
    xpProximoNivel:
      registro.xpProximoNivel === null ||
      registro.xpProximoNivel === undefined
        ? null
        : inteiroNaoNegativo(registro.xpProximoNivel),
    banner: ehBannerServidorId(registro.banner)
      ? registro.banner
      : "baia",
    corBanner: ehCorBannerServidorId(registro.corBanner)
      ? registro.corBanner
      : "dourado",
  };
}

export function interpretarMinhasConquistas(
  valor: unknown,
): MinhasConquistasServidor {
  const corpo = objeto(valor) ?? {};
  const bloco = interpretarBlocoConquistas(corpo.conquistas ?? corpo);
  return {
    conquistadas: bloco?.conquistadas ?? [],
    destaque: bloco?.destaque ?? [],
    xp: bloco?.xp ?? 0,
    nivel: bloco?.nivel ?? 1,
    tituloNivel: bloco?.tituloNivel ?? "",
    xpProximoNivel: bloco?.xpProximoNivel ?? null,
    banner: bloco?.banner ?? "baia",
    corBanner: bloco?.corBanner ?? "dourado",
    ignoradas: listaIds(corpo.ignoradas),
  };
}

// Bloco do perfil público: ausente ou fora do formato vira
// undefined (backend antigo, sem o bloco), nunca um bloco vazio
// fingindo que a pessoa não tem conquista nenhuma.
export function interpretarConquistasPublicas(
  valor: unknown,
): ConquistasPublicasServidor | undefined {
  return interpretarBlocoConquistas(valor) ?? undefined;
}

export function interpretarRaridades(
  valor: unknown,
): RaridadesServidor {
  const corpo = objeto(valor) ?? {};
  const conquistas: RaridadeItemServidor[] = [];
  if (Array.isArray(corpo.conquistas)) {
    const vistas = new Set<string>();
    for (const item of corpo.conquistas) {
      const registro = objeto(item);
      const id = texto(registro?.id);
      if (!registro || !id || vistas.has(id)) continue;
      vistas.add(id);
      const percentual = percentualValido(registro.percentual);
      conquistas.push({
        id,
        percentual,
        faixa: percentual === null ? null : faixaValida(registro.faixa),
      });
    }
  }
  return {
    status: texto(corpo.status) || "ainda_medindo",
    amostraMinima: inteiroNaoNegativo(corpo.amostraMinima, 30),
    conquistas,
  };
}

const ROTULO_FAIXA: Record<FaixaRaridade, string> = {
  comum: "comum",
  incomum: "incomum",
  raro: "raro",
  epico: "épico",
  lendario: "lendário",
};

// Texto da raridade para a insígnia/modal: enquanto mede (ou sem
// dado do servidor), o mesmo "ainda medindo" de antes; com
// percentual, faixa e quantas contas têm, sem inventar precisão.
export function textoRaridade(
  raridade:
    | RaridadeConquista
    | RaridadeItemServidor
    | null
    | undefined,
): string {
  if (!raridade || raridade.percentual === null) {
    return "raridade ainda medindo";
  }
  const percentual = raridade.percentual.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: raridade.percentual < 10 ? 1 : 0,
  });
  const faixa = raridade.faixa ? `${ROTULO_FAIXA[raridade.faixa]} · ` : "";
  return `${faixa}${percentual}% das contas têm`;
}

// Base da última sincronização confirmada neste aparelho: o que o
// servidor já sabe que este aparelho escolheu. É o que separa
// "nunca escolhi aqui" (não mandar, para não apagar a escolha de
// outro aparelho) de "escolhi e mudou" (mandar, inclusive limpar
// o destaque).
export type BaseSincronizacaoConquistas = {
  donoNick: string;
  destaque: string[];
  banner: BannerPerfilServidorId;
  corBanner: CorBannerPerfilServidorId;
};

function mesmaLista(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

// Monta o PUT a partir do estado local. Conquistados sempre vão
// (a união no servidor nunca apaga). Destaque/banner/cor só vão
// quando este aparelho tem uma escolha para afirmar:
// - sem base (primeira sincronização): destaque só se houver
//   algum e banner/cor só se a chave local existe (escolha feita
//   aqui); vazio/padrão de aparelho novo não apaga o que a conta
//   já tinha de outro aparelho;
// - com base: só o que mudou desde a última confirmação, para
//   uma cópia velha não desfazer a troca feita em outro aparelho.
export function montarPedidoSincronizacao(dados: {
  estado: EstadoConquistas;
  bannerLocal: BannerPerfilServidorId | null;
  corBannerLocal: CorBannerPerfilServidorId | null;
  base: BaseSincronizacaoConquistas | null;
}): PedidoSincronizarConquistas {
  const { estado, bannerLocal, corBannerLocal, base } = dados;
  const destaque = estado.destaque.slice(0, 3);
  return {
    conquistados: [...estado.conquistados],
    destaque: base
      ? mesmaLista(destaque, base.destaque)
        ? null
        : destaque
      : destaque.length > 0
        ? destaque
        : null,
    banner:
      bannerLocal === null
        ? null
        : base && bannerLocal === base.banner
          ? null
          : bannerLocal,
    corBanner:
      corBannerLocal === null
        ? null
        : base && corBannerLocal === base.corBanner
          ? null
          : corBannerLocal,
  };
}

// Adota a resposta unida do servidor sem perder progresso local:
// conquistados são a união (id que o servidor ignorou continua
// valendo aqui), destaque é o do servidor (mais o destaque local
// de id ignorado, que o servidor não pôde guardar), e a fila de
// celebração continua só com o que já estava pendente neste
// aparelho — conquista que veio de outro aparelho não celebra de
// novo aqui.
export function adotarRespostaConquistas(dados: {
  local: EstadoConquistas;
  servidor: MinhasConquistasServidor;
  versaoCelebracaoVista: number;
}): EstadoConquistas {
  const { local, servidor, versaoCelebracaoVista } = dados;
  const conquistados = [
    ...new Set([
      ...servidor.conquistadas.map((c) => c.id),
      ...local.conquistados,
    ]),
  ];
  const ignoradas = new Set(servidor.ignoradas);
  const destaque = [...servidor.destaque];
  for (const id of local.destaque) {
    if (
      destaque.length < 3 &&
      ignoradas.has(id) &&
      conquistados.includes(id) &&
      !destaque.includes(id)
    ) {
      destaque.push(id);
    }
  }
  return {
    conquistados,
    destaque: destaque.slice(0, 3),
    celebrar: local.celebrar.filter((id) => conquistados.includes(id)),
    celebracaoVista: true,
    celebracaoVistaVersao: Math.max(
      local.celebracaoVistaVersao ?? 0,
      versaoCelebracaoVista,
    ),
  };
}

// Troca de conta neste aparelho: o estado local é da conta
// anterior e não entra na conta nova (nem por união). Vale o que
// o servidor tem da conta que entrou; o progresso da anterior
// continua guardado nela. Celebração pendente da anterior também
// não atravessa.
export function adotarContaTrocada(dados: {
  servidor: MinhasConquistasServidor;
  versaoCelebracaoVista: number;
}): EstadoConquistas {
  const { servidor, versaoCelebracaoVista } = dados;
  return {
    conquistados: servidor.conquistadas.map((c) => c.id),
    destaque: servidor.destaque.slice(0, 3),
    celebrar: [],
    celebracaoVista: true,
    celebracaoVistaVersao: versaoCelebracaoVista,
  };
}

type Transporte = (url: string, init: RequestInit) => Promise<Response>;

export type ConquistasContaApi = {
  obter: (token: string) => Promise<MinhasConquistasServidor>;
  sincronizar: (
    token: string,
    pedido: PedidoSincronizarConquistas,
  ) => Promise<MinhasConquistasServidor>;
  raridades: () => Promise<RaridadesServidor>;
};

export function criarConquistasContaApi(
  transporte: Transporte,
  baseUrl: () => string,
): ConquistasContaApi {
  async function chamar(
    metodo: string,
    rota: string,
    opcoes: { corpo?: unknown; token?: string } = {},
  ): Promise<unknown> {
    const inicio = Date.now();
    let response: Response;
    try {
      response = await transporte(new URL(rota, baseUrl()).toString(), {
        method: metodo,
        headers: {
          "Content-Type": "application/json",
          ...(opcoes.token
            ? { Authorization: `Bearer ${opcoes.token}` }
            : {}),
        },
        body:
          opcoes.corpo === undefined
            ? undefined
            : JSON.stringify(opcoes.corpo),
      });
    } catch {
      registrarEventoDiagnostico(
        `${metodo} ${rota.split("?")[0]} -> 0 em ${Date.now() - inicio}ms`,
        "api",
      );
      throw new ErroConquistasConta(
        "Sem conexão com o servidor. Suas conquistas ficam salvas neste aparelho e sincronizam depois.",
        { codigo: "sem_conexao" },
      );
    }
    registrarEventoDiagnostico(
      `${metodo} ${rota.split("?")[0]} -> ${response.status} em ${Date.now() - inicio}ms`,
      "api",
    );
    const bruto = await response.text().catch(() => "");
    let corpo: unknown = null;
    if (bruto.trim()) {
      try {
        corpo = JSON.parse(bruto) as unknown;
      } catch {
        corpo = null;
      }
    }
    if (response.ok) return corpo;
    const registro = objeto(corpo);
    const codigo =
      texto(registro?.erro) || texto(registro?.codigo) || undefined;
    throw new ErroConquistasConta(
      response.status === 401
        ? "Sua sessão expirou. Entre de novo para sincronizar as conquistas."
        : response.status === 429
          ? "Muitas sincronizações em pouco tempo. As conquistas ficam neste aparelho e sincronizam depois."
          : "Não foi possível sincronizar as conquistas agora. Elas ficam salvas neste aparelho.",
      { status: response.status, codigo },
    );
  }

  return {
    async obter(token) {
      return interpretarMinhasConquistas(
        await chamar("GET", "/conta/conquistas", { token }),
      );
    },
    async sincronizar(token, pedido) {
      return interpretarMinhasConquistas(
        await chamar("PUT", "/conta/conquistas", {
          token,
          corpo: {
            conquistados: pedido.conquistados,
            destaque: pedido.destaque,
            banner: pedido.banner,
            corBanner: pedido.corBanner,
          },
        }),
      );
    },
    async raridades() {
      return interpretarRaridades(
        await chamar("GET", "/conquistas/raridade"),
      );
    },
  };
}

export const conquistasContaApi = criarConquistasContaApi(
  (url, init) => gateway.request(url, init),
  () => gateway.base(),
);
