import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";

// Avaliações de linha e de parada/estação. Contrato do backend:
//   GET    /avaliacoes?tipoAlvo=linha|parada&alvoId=<id>&modal=<opcional>
//          &pagina=1&tamanho=10   (público)
//          -> { totalAvaliacoes, media, distribuicao, etiquetas,
//               comentarios: [{ nomeExibicao, nota, etiquetas,
//                               comentario, mesAno }],
//               pagina, tamanho, totalComentarios }
//          Com menos de 5 avaliações media/distribuicao/etiquetas vêm
//          null e os comentários continuam aparecendo; a regra também
//          é aplicada aqui, mesmo se o servidor mandar os números.
//   GET    /conta/avaliacoes/minha?tipoAlvo=...&alvoId=... autenticado
//   PUT    /conta/avaliacoes { tipoAlvo, alvoId, modal?, nota,
//          etiquetas (até 3), comentario } autenticado; cria ou edita
//          a avaliação da conta naquele alvo.
//   DELETE /conta/avaliacoes?tipoAlvo=...&alvoId=... autenticado.
// Alvo da linha é o linhaId estável (sem sentido); parada usa o id da
// parada. A lista pública traz nome de exibição, nunca login.

export type TipoAlvoAvaliacao = "linha" | "parada";

export const COMENTARIO_MAXIMO = 280;
export const MINIMO_PARA_RESUMO = 5;
export const TAMANHO_PAGINA_AVALIACOES = 10;

// Etiquetas fechadas por tipo de alvo, no máximo 3 por avaliação: a
// tela só oferece estas e o envio só aceita estas.
export const MAXIMO_ETIQUETAS = 3;

export const ETIQUETAS_LINHA = [
  { valor: "pontual", rotulo: "Pontual" },
  { valor: "atrasa_muito", rotulo: "Atrasa muito" },
  { valor: "lotada", rotulo: "Lotada" },
  { valor: "confortavel", rotulo: "Confortável" },
  { valor: "ar_condicionado", rotulo: "Ar-condicionado" },
  { valor: "motorista_gentil", rotulo: "Motorista gentil" },
  { valor: "passa_pouco", rotulo: "Passa pouco" },
  { valor: "segura", rotulo: "Segura" },
] as const;

export const ETIQUETAS_PARADA = [
  { valor: "coberta", rotulo: "Coberta" },
  { valor: "iluminada", rotulo: "Iluminada" },
  { valor: "segura", rotulo: "Segura" },
  { valor: "suja", rotulo: "Suja" },
  { valor: "sem_banco", rotulo: "Sem banco" },
  { valor: "acessivel", rotulo: "Acessível" },
  { valor: "movimentada", rotulo: "Movimentada" },
  { valor: "informacao_clara", rotulo: "Informação clara" },
] as const;

export type EtiquetaAvaliacao =
  | (typeof ETIQUETAS_LINHA)[number]["valor"]
  | (typeof ETIQUETAS_PARADA)[number]["valor"];

export function etiquetasDoAlvo(tipoAlvo: TipoAlvoAvaliacao) {
  return tipoAlvo === "linha" ? ETIQUETAS_LINHA : ETIQUETAS_PARADA;
}

const TODAS_ETIQUETAS = [...ETIQUETAS_LINHA, ...ETIQUETAS_PARADA];
const ETIQUETAS_VALIDAS = new Set<string>(
  TODAS_ETIQUETAS.map((etiqueta) => etiqueta.valor),
);

export function rotuloEtiqueta(valor: string): string {
  return (
    TODAS_ETIQUETAS.find((etiqueta) => etiqueta.valor === valor)?.rotulo ??
    valor
  );
}

export type AvaliacaoPublica = {
  id: string;
  nomeExibicao: string;
  nota: number;
  etiquetas: EtiquetaAvaliacao[];
  comentario: string;
  criadoEm?: string;
  mesAno?: string;
  minha: boolean;
  // Só na própria avaliação: oculta pela moderação, editar não
  // volta a mostrar.
  oculta?: boolean;
};

export type ResumoAvaliacoes = {
  total: number;
  // Null enquanto houver poucas avaliações para mostrar média.
  media: number | null;
  distribuicao: { nota: number; total: number }[] | null;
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
  etiquetas: readonly string[] = [],
): string | null {
  if (etiquetas.length > MAXIMO_ETIQUETAS) {
    return `Escolha no máximo ${MAXIMO_ETIQUETAS} etiquetas.`;
  }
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

function etiquetasValidas(
  valor: unknown,
  tipoAlvo?: TipoAlvoAvaliacao,
): EtiquetaAvaliacao[] {
  if (!Array.isArray(valor)) return [];
  const validas = tipoAlvo
    ? new Set<string>(etiquetasDoAlvo(tipoAlvo).map((item) => item.valor))
    : ETIQUETAS_VALIDAS;
  const vistas = new Set<string>();
  const resultado: EtiquetaAvaliacao[] = [];
  for (const item of valor) {
    if (typeof item === "string" && validas.has(item) && !vistas.has(item)) {
      vistas.add(item);
      resultado.push(item as EtiquetaAvaliacao);
      if (resultado.length >= MAXIMO_ETIQUETAS) break;
    }
  }
  return resultado;
}

// Só nome de exibição entra: se o servidor mandar login/nick junto,
// ele é descartado aqui e nunca chega à tela.
function avaliacaoValida(
  valor: unknown,
  nomeObrigatorio = true,
  tipoAlvo?: TipoAlvoAvaliacao,
): AvaliacaoPublica | null {
  const corpo = objeto(valor);
  if (!corpo) return null;
  const nomeExibicao =
    typeof corpo.nomeExibicao === "string" ? corpo.nomeExibicao.trim() : "";
  const nota = Number(corpo.nota);
  if (
    (nomeObrigatorio && !nomeExibicao) ||
    !Number.isInteger(nota) ||
    nota < 1 ||
    nota > 5
  ) {
    return null;
  }
  return {
    id: typeof corpo.id === "string" ? corpo.id : "",
    nomeExibicao,
    nota,
    etiquetas: etiquetasValidas(corpo.etiquetas, tipoAlvo),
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
    mesAno:
      typeof corpo.mesAno === "string" && corpo.mesAno.trim()
        ? corpo.mesAno.trim()
        : undefined,
    minha: corpo.minha === true,
    oculta: corpo.oculta === true,
  };
}

function etiquetasResumoValidas(
  valor: unknown,
  tipoAlvo?: TipoAlvoAvaliacao,
): ResumoAvaliacoes["etiquetas"] {
  const validas = tipoAlvo
    ? new Set<string>(etiquetasDoAlvo(tipoAlvo).map((item) => item.valor))
    : ETIQUETAS_VALIDAS;
  const resultado: ResumoAvaliacoes["etiquetas"] = [];
  const registrar = (etiqueta: string, totalBruto: unknown) => {
    const total = Number(totalBruto);
    if (
      validas.has(etiqueta) &&
      Number.isFinite(total) &&
      total > 0 &&
      !resultado.some((item) => item.etiqueta === etiqueta)
    ) {
      resultado.push({
        etiqueta: etiqueta as EtiquetaAvaliacao,
        total: Math.floor(total),
      });
    }
  };
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const registro = objeto(item);
      if (registro && typeof registro.etiqueta === "string") {
        registrar(registro.etiqueta, registro.total ?? registro.quantidade);
      }
    }
  } else {
    const mapa = objeto(valor);
    if (mapa) {
      for (const [etiqueta, total] of Object.entries(mapa)) {
        registrar(etiqueta, total);
      }
    }
  }
  return resultado.sort((a, b) => b.total - a.total);
}

function distribuicaoValida(
  valor: unknown,
): { nota: number; total: number }[] | null {
  const porNota = new Map<number, number>();
  const registrar = (notaBruta: unknown, totalBruto: unknown) => {
    const nota = Number(notaBruta);
    const total = Number(totalBruto);
    if (
      Number.isInteger(nota) &&
      nota >= 1 &&
      nota <= 5 &&
      Number.isFinite(total) &&
      total >= 0
    ) {
      porNota.set(nota, Math.floor(total));
    }
  };
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const registro = objeto(item);
      if (registro) {
        registrar(
          registro.nota ?? registro.estrelas,
          registro.total ?? registro.quantidade,
        );
      }
    }
  } else {
    const mapa = objeto(valor);
    if (mapa) {
      for (const [nota, total] of Object.entries(mapa)) registrar(nota, total);
    }
  }
  if (porNota.size === 0) return null;
  return [5, 4, 3, 2, 1].map((nota) => ({
    nota,
    total: porNota.get(nota) ?? 0,
  }));
}

export function interpretarPaginaAvaliacoes(
  valor: unknown,
  paginaPedida: number,
  tipoAlvo?: TipoAlvoAvaliacao,
): PaginaAvaliacoes {
  const corpo = objeto(valor);
  if (!corpo) {
    throw new ErroAvaliacao(
      "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
      { codigo: "resposta_invalida" },
    );
  }
  const totalBruto = Number(corpo.totalAvaliacoes);
  const total =
    Number.isFinite(totalBruto) && totalBruto > 0
      ? Math.floor(totalBruto)
      : 0;
  const mostrarResumo = total >= MINIMO_PARA_RESUMO;
  const mediaBruta = Number(corpo.media);
  const comentarios = Array.isArray(corpo.comentarios)
    ? corpo.comentarios
        .map((item) => avaliacaoValida(item, true, tipoAlvo))
        .filter((item): item is AvaliacaoPublica => !!item)
    : [];
  const paginaBruta = Number(corpo.pagina);
  const pagina =
    Number.isInteger(paginaBruta) && paginaBruta > 0
      ? paginaBruta
      : paginaPedida;
  const tamanhoBruto = Number(corpo.tamanho);
  const tamanho =
    Number.isInteger(tamanhoBruto) && tamanhoBruto > 0
      ? tamanhoBruto
      : TAMANHO_PAGINA_AVALIACOES;
  const totalComentariosBruto = Number(corpo.totalComentarios);
  const totalComentarios =
    Number.isFinite(totalComentariosBruto) && totalComentariosBruto >= 0
      ? Math.floor(totalComentariosBruto)
      : comentarios.length;
  return {
    resumo: {
      total,
      media:
        mostrarResumo && Number.isFinite(mediaBruta) && mediaBruta > 0
          ? Math.min(5, mediaBruta)
          : null,
      distribuicao: mostrarResumo
        ? distribuicaoValida(corpo.distribuicao)
        : null,
      etiquetas: mostrarResumo
        ? etiquetasResumoValidas(corpo.etiquetas, tipoAlvo)
        : [],
    },
    comentarios,
    minhaAvaliacao: null,
    pagina,
    temMais: pagina * tamanho < totalComentarios,
  };
}

// Mês e ano bastam para o comentário público; o dia exato não aparece.
export function mesAnoAvaliacao(criadoEm?: string): string | null {
  if (!criadoEm) return null;
  const anoMes = /^(\d{4})-(\d{2})$/.exec(criadoEm.trim());
  if (anoMes) {
    const data = new Date(Number(anoMes[1]), Number(anoMes[2]) - 1, 1);
    if (!Number.isNaN(data.getTime())) {
      return data.toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric",
      });
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(criadoEm.trim())) {
    // Já veio como texto de mês/ano do servidor.
    return criadoEm.trim();
  }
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
    modal?: string,
  ) => Promise<PaginaAvaliacoes>;
  salvar: (
    token: string,
    pedido: {
      tipoAlvo: TipoAlvoAvaliacao;
      alvoId: string;
      nota: number;
      etiquetas: EtiquetaAvaliacao[];
      comentario: string;
      modal?: string;
    },
  ) => Promise<AvaliacaoPublica | null>;
  apagar: (
    token: string,
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
    modal?: string,
  ) => Promise<void>;
};

const MENSAGENS_CODIGO: Record<string, string> = {
  sessao_invalida: "Sua sessão expirou. Entre de novo no Perfil.",
  nao_autorizado: "Entre na sua conta no Perfil para avaliar.",
  nome_exibicao_necessario:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  sem_nome_exibicao:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  avaliacoes_bloqueadas:
    "As avaliações estão bloqueadas para a sua conta no momento.",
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

  const consulta = (
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
    modal?: string,
  ) =>
    `tipoAlvo=${encodeURIComponent(tipoAlvo)}&alvoId=${encodeURIComponent(alvoId)}` +
    (modal ? `&modal=${encodeURIComponent(modal)}` : "");

  return {
    async listar(tipoAlvo, alvoId, pagina, token, modal) {
      const corpo = await chamar(
        "GET",
        `/avaliacoes?${consulta(tipoAlvo, alvoId, modal)}&pagina=${pagina}&tamanho=${TAMANHO_PAGINA_AVALIACOES}`,
      );
      const resultado = interpretarPaginaAvaliacoes(corpo, pagina, tipoAlvo);
      if (token) {
        // A própria avaliação vem da rota autenticada; sem ela (404)
        // ou com falha nessa leitura, a lista pública continua válida.
        try {
          const minhaBruta = await chamar(
            "GET",
            `/conta/avaliacoes/minha?${consulta(tipoAlvo, alvoId, modal)}`,
            { token },
          );
          const registro = objeto(minhaBruta);
          const minha = avaliacaoValida(
            registro?.avaliacao ?? minhaBruta,
            false,
            tipoAlvo,
          );
          if (minha) {
            minha.minha = true;
            resultado.minhaAvaliacao = minha;
          }
        } catch (falha) {
          if (
            falha instanceof ErroAvaliacao &&
            (falha.status === 401 || falha.status === 403)
          ) {
            throw falha;
          }
        }
      }
      return resultado;
    },
    async salvar(token, pedido) {
      const corpo = await chamar("PUT", "/conta/avaliacoes", {
        token,
        corpo: {
          tipoAlvo: pedido.tipoAlvo,
          alvoId: pedido.alvoId,
          ...(pedido.modal ? { modal: pedido.modal } : {}),
          nota: pedido.nota,
          etiquetas: etiquetasValidas(pedido.etiquetas, pedido.tipoAlvo),
          comentario: pedido.comentario.trim(),
        },
      });
      const registro = objeto(corpo);
      return avaliacaoValida(registro?.avaliacao ?? corpo, false, pedido.tipoAlvo);
    },
    async apagar(token, tipoAlvo, alvoId, modal) {
      await chamar(
        "DELETE",
        `/conta/avaliacoes?${consulta(tipoAlvo, alvoId, modal)}`,
        { token },
      );
    },
  };
}

export const avaliacoesApi = criarAvaliacoesApi(
  (url, init) => gateway.request(url, init),
  () => gateway.base(),
);
