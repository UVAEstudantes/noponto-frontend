import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";

// Avaliações de linha e de parada/estação. Contrato assumido com o
// backend (confirmar na integração):
//   GET    /avaliacoes?tipoAlvo=linha|parada&alvoId=<id>&pagina=1&tamanho=10
//          -> { resumo: { total, media, etiquetas: [{ etiqueta, total }] },
//               comentarios: [{ id, nomeExibicao, nota, etiquetas,
//                               comentario, criadoEm, minha }],
//               minhaAvaliacao: {...} | null, pagina, temMais }
//          O token é opcional na leitura e só serve para vir a própria
//          avaliação; a lista pública traz nome de exibição, nunca login.
//   PUT    /avaliacoes { tipoAlvo, alvoId, nota, etiquetas, comentario }
//          autenticado; cria ou edita a avaliação da conta naquele alvo.
//   DELETE /avaliacoes?tipoAlvo=...&alvoId=... autenticado; apaga a própria.
// Média e etiquetas só aparecem com pelo menos 5 avaliações; a regra
// também é aplicada aqui, mesmo se o servidor mandar os números.

export type TipoAlvoAvaliacao = "linha" | "parada";

export const COMENTARIO_MAXIMO = 280;
export const MINIMO_PARA_RESUMO = 5;
export const TAMANHO_PAGINA_AVALIACOES = 10;

// Etiquetas fechadas: a tela só oferece estas e o envio só aceita
// estas, para o resumo continuar comparável entre alvos.
export const ETIQUETAS_AVALIACAO = [
  { valor: "pontual", rotulo: "Pontual" },
  { valor: "atrasos_frequentes", rotulo: "Atrasos frequentes" },
  { valor: "lotada", rotulo: "Lotada" },
  { valor: "confortavel", rotulo: "Confortável" },
  { valor: "limpa", rotulo: "Limpa" },
  { valor: "insegura", rotulo: "Insegura" },
  { valor: "boa_sinalizacao", rotulo: "Boa sinalização" },
  { valor: "dificil_acesso", rotulo: "Difícil de acessar" },
] as const;

export type EtiquetaAvaliacao = (typeof ETIQUETAS_AVALIACAO)[number]["valor"];

const ETIQUETAS_VALIDAS = new Set<string>(
  ETIQUETAS_AVALIACAO.map((etiqueta) => etiqueta.valor),
);

export function rotuloEtiqueta(valor: string): string {
  return (
    ETIQUETAS_AVALIACAO.find((etiqueta) => etiqueta.valor === valor)
      ?.rotulo ?? valor
  );
}

export type AvaliacaoPublica = {
  id: string;
  nomeExibicao: string;
  nota: number;
  etiquetas: EtiquetaAvaliacao[];
  comentario: string;
  criadoEm?: string;
  minha: boolean;
};

export type ResumoAvaliacoes = {
  total: number;
  // Null enquanto houver poucas avaliações para mostrar média.
  media: number | null;
  etiquetas: { etiqueta: EtiquetaAvaliacao; total: number }[];
};

export type PaginaAvaliacoes = {
  resumo: ResumoAvaliacoes;
  comentarios: AvaliacaoPublica[];
  minhaAvaliacao: AvaliacaoPublica | null;
  pagina: number;
  temMais: boolean;
};

export class ErroAvaliacao extends Error {
  readonly status: number;
  readonly codigo?: string;

  constructor(
    mensagem: string,
    opcoes: { status?: number; codigo?: string } = {},
  ) {
    super(mensagem);
    this.name = "ErroAvaliacao";
    this.status = opcoes.status ?? 0;
    this.codigo = opcoes.codigo;
  }
}

export function validarAvaliacao(
  nota: number,
  comentario: string,
): string | null {
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
    return "Escolha uma nota de 1 a 5 estrelas.";
  }
  if (comentario.trim().length > COMENTARIO_MAXIMO) {
    return `O comentário pode ter no máximo ${COMENTARIO_MAXIMO} caracteres.`;
  }
  return null;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

function etiquetasValidas(valor: unknown): EtiquetaAvaliacao[] {
  if (!Array.isArray(valor)) return [];
  const vistas = new Set<string>();
  const resultado: EtiquetaAvaliacao[] = [];
  for (const item of valor) {
    if (typeof item === "string" && ETIQUETAS_VALIDAS.has(item) && !vistas.has(item)) {
      vistas.add(item);
      resultado.push(item as EtiquetaAvaliacao);
    }
  }
  return resultado;
}

// Só nome de exibição entra: se o servidor mandar login/nick junto,
// ele é descartado aqui e nunca chega à tela.
function avaliacaoValida(valor: unknown): AvaliacaoPublica | null {
  const corpo = objeto(valor);
  if (!corpo) return null;
  const nomeExibicao =
    typeof corpo.nomeExibicao === "string" ? corpo.nomeExibicao.trim() : "";
  const nota = Number(corpo.nota);
  if (!nomeExibicao || !Number.isInteger(nota) || nota < 1 || nota > 5) {
    return null;
  }
  return {
    id: typeof corpo.id === "string" ? corpo.id : "",
    nomeExibicao,
    nota,
    etiquetas: etiquetasValidas(corpo.etiquetas),
    comentario:
      typeof corpo.comentario === "string"
        ? corpo.comentario.trim().slice(0, COMENTARIO_MAXIMO)
        : "",
    criadoEm:
      typeof corpo.criadoEm === "string" && corpo.criadoEm
        ? corpo.criadoEm
        : typeof corpo.atualizadoEm === "string" && corpo.atualizadoEm
          ? corpo.atualizadoEm
          : undefined,
    minha: corpo.minha === true,
  };
}

export function interpretarPaginaAvaliacoes(
  valor: unknown,
  paginaPedida: number,
): PaginaAvaliacoes {
  const corpo = objeto(valor);
  if (!corpo) {
    throw new ErroAvaliacao(
      "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
      { codigo: "resposta_invalida" },
    );
  }
  const resumoBruto = objeto(corpo.resumo) ?? {};
  const totalBruto = Number(resumoBruto.total);
  const total =
    Number.isFinite(totalBruto) && totalBruto > 0
      ? Math.floor(totalBruto)
      : 0;
  const mediaBruta = Number(resumoBruto.media);
  const mostrarResumo = total >= MINIMO_PARA_RESUMO;
  const etiquetasResumo: ResumoAvaliacoes["etiquetas"] = [];
  if (mostrarResumo && Array.isArray(resumoBruto.etiquetas)) {
    for (const item of resumoBruto.etiquetas) {
      const registro = objeto(item);
      const etiqueta =
        typeof registro?.etiqueta === "string" ? registro.etiqueta : "";
      const quantidade = Number(registro?.total);
      if (
        ETIQUETAS_VALIDAS.has(etiqueta) &&
        Number.isFinite(quantidade) &&
        quantidade > 0
      ) {
        etiquetasResumo.push({
          etiqueta: etiqueta as EtiquetaAvaliacao,
          total: Math.floor(quantidade),
        });
      }
    }
    etiquetasResumo.sort((a, b) => b.total - a.total);
  }
  const comentarios = Array.isArray(corpo.comentarios)
    ? corpo.comentarios
        .map(avaliacaoValida)
        .filter((item): item is AvaliacaoPublica => !!item)
    : [];
  const minha = avaliacaoValida(corpo.minhaAvaliacao);
  if (minha) minha.minha = true;
  const paginaBruta = Number(corpo.pagina);
  return {
    resumo: {
      total,
      media:
        mostrarResumo && Number.isFinite(mediaBruta) && mediaBruta > 0
          ? Math.min(5, mediaBruta)
          : null,
      etiquetas: etiquetasResumo,
    },
    comentarios,
    minhaAvaliacao: minha,
    pagina:
      Number.isInteger(paginaBruta) && paginaBruta > 0
        ? paginaBruta
        : paginaPedida,
    temMais: corpo.temMais === true,
  };
}

// Mês e ano bastam para o comentário público; o dia exato não aparece.
export function mesAnoAvaliacao(criadoEm?: string): string | null {
  if (!criadoEm) return null;
  const data = new Date(criadoEm);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

type TransporteAvaliacoes = (url: string, init: RequestInit) => Promise<Response>;

export type AvaliacoesApi = {
  listar: (
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
    pagina: number,
    token?: string,
  ) => Promise<PaginaAvaliacoes>;
  salvar: (
    token: string,
    pedido: {
      tipoAlvo: TipoAlvoAvaliacao;
      alvoId: string;
      nota: number;
      etiquetas: EtiquetaAvaliacao[];
      comentario: string;
    },
  ) => Promise<AvaliacaoPublica | null>;
  apagar: (
    token: string,
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
  ) => Promise<void>;
};

const MENSAGENS_CODIGO: Record<string, string> = {
  sessao_invalida: "Sua sessão expirou. Entre de novo no Perfil.",
  nao_autorizado: "Entre na sua conta no Perfil para avaliar.",
  nome_exibicao_necessario:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  sem_nome_exibicao:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  nota_invalida: "Escolha uma nota de 1 a 5 estrelas.",
  comentario_longo: `O comentário pode ter no máximo ${COMENTARIO_MAXIMO} caracteres.`,
  etiqueta_invalida: "Escolha apenas as etiquetas da lista.",
  limite_avaliacoes: "Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.",
};

export function criarAvaliacoesApi(
  transporte: TransporteAvaliacoes,
  baseUrl: () => string,
): AvaliacoesApi {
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
          ...(opcoes.token ? { Authorization: `Bearer ${opcoes.token}` } : {}),
        },
        body:
          opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      });
    } catch {
      registrarEventoDiagnostico(
        `${metodo} /avaliacoes -> 0 em ${Date.now() - inicio}ms`,
        "api",
      );
      throw new ErroAvaliacao(
        "Sem conexão com o servidor. Confira a internet e tente de novo.",
        { codigo: "sem_conexao" },
      );
    }
    registrarEventoDiagnostico(
      `${metodo} /avaliacoes -> ${response.status} em ${Date.now() - inicio}ms`,
      "api",
    );
    const texto = await response.text().catch(() => "");
    let corpo: unknown = null;
    if (texto.trim()) {
      try {
        corpo = JSON.parse(texto) as unknown;
      } catch {
        corpo = null;
      }
    }
    if (response.ok) return corpo;
    const registro = objeto(corpo);
    const codigo =
      typeof registro?.erro === "string"
        ? registro.erro
        : typeof registro?.codigo === "string"
          ? registro.codigo
          : undefined;
    const mensagem =
      (codigo && MENSAGENS_CODIGO[codigo]) ||
      (response.status === 401
        ? "Entre na sua conta no Perfil para avaliar."
        : response.status === 429
          ? MENSAGENS_CODIGO.limite_avaliacoes
          : response.status >= 500
            ? "O servidor do NoPonto está indisponível agora. Tente de novo em instantes."
            : "Não foi possível concluir agora. Tente de novo em instantes.");
    throw new ErroAvaliacao(mensagem, { status: response.status, codigo });
  }

  const consulta = (tipoAlvo: TipoAlvoAvaliacao, alvoId: string) =>
    `tipoAlvo=${encodeURIComponent(tipoAlvo)}&alvoId=${encodeURIComponent(alvoId)}`;

  return {
    async listar(tipoAlvo, alvoId, pagina, token) {
      const corpo = await chamar(
        "GET",
        `/avaliacoes?${consulta(tipoAlvo, alvoId)}&pagina=${pagina}&tamanho=${TAMANHO_PAGINA_AVALIACOES}`,
        { token },
      );
      return interpretarPaginaAvaliacoes(corpo, pagina);
    },
    async salvar(token, pedido) {
      const corpo = await chamar("PUT", "/avaliacoes", {
        token,
        corpo: {
          tipoAlvo: pedido.tipoAlvo,
          alvoId: pedido.alvoId,
          nota: pedido.nota,
          etiquetas: etiquetasValidas(pedido.etiquetas),
          comentario: pedido.comentario.trim(),
        },
      });
      const registro = objeto(corpo);
      return avaliacaoValida(registro?.avaliacao ?? corpo);
    },
    async apagar(token, tipoAlvo, alvoId) {
      await chamar("DELETE", `/avaliacoes?${consulta(tipoAlvo, alvoId)}`, {
        token,
      });
    },
  };
}

export const avaliacoesApi = criarAvaliacoesApi(
  (url, init) => gateway.request(url, init),
  () => gateway.base(),
);
