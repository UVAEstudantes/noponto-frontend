import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";
import { formatarTempoEspera } from "./tempoEspera";
import {
  interpretarAvatarAutor,
  type AvatarAutor,
} from "./perfilPublico";

// Avaliações de linha e de parada/estação. Contrato do backend:
//   GET    /avaliacoes?tipoAlvo=linha|parada&alvoId=<id>&modal=<opcional>
//          &pagina=1&tamanho=10&ordenacao=recentes|antigas|nota_maior|
//          nota_menor&nota=1..5 (filtro opcional)   (público)
//          -> { totalAvaliacoes, media, distribuicao, etiquetas,
//               comentarios: [{ nomeExibicao, nota, etiquetas,
//                               comentario, mesAno }],
//               total, pagina, tamanho, temMais }
//          total e o total da lista ja filtrada/ordenada (pagina e
//          1-based); temMais diz se existe proxima pagina.
//          A lista traz TODAS as avaliacoes visiveis, inclusive as
//          sem comentario (so nota, ou nota e etiquetas): comentario
//          vazio nao esconde a avaliacao da lista nem da contagem.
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

// Etiquetas sugeridas por tipo de alvo, no máximo 3 por avaliação
// no total: a pessoa pode trocar qualquer uma por uma etiqueta
// própria de até 2 palavras.
export const MAXIMO_ETIQUETAS = 3;
// Mesmo teto do backend (AvaliacoesConta.MaximoCaracteresEtiqueta):
// com 28 aqui, etiqueta própria de 25 a 28 caracteres passava na
// tela e o PUT recusava com 400, sem a tela saber o motivo.
export const ETIQUETA_PERSONALIZADA_MAXIMO = 24;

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

export type EtiquetaSugerida =
  | (typeof ETIQUETAS_LINHA)[number]["valor"]
  | (typeof ETIQUETAS_PARADA)[number]["valor"];
// Sugerida ou texto próprio de até 2 palavras.
export type EtiquetaAvaliacao = string;

export type OrdenacaoAvaliacoes =
  | "recentes"
  | "antigas"
  | "nota_maior"
  | "nota_menor";

export const ORDENACOES_AVALIACOES: {
  valor: OrdenacaoAvaliacoes;
  rotulo: string;
}[] = [
  { valor: "recentes", rotulo: "Mais recentes" },
  { valor: "antigas", rotulo: "Mais antigas" },
  { valor: "nota_maior", rotulo: "Maior nota" },
  { valor: "nota_menor", rotulo: "Menor nota" },
];

// Normaliza a etiqueta própria: espaços únicos, sem pontas, até 2
// palavras. Devolve null quando não serve como etiqueta.
export function normalizarEtiquetaPersonalizada(
  valor: string,
): string | null {
  const limpa = valor.trim().replace(/\s+/g, " ");
  if (!limpa || limpa.length > ETIQUETA_PERSONALIZADA_MAXIMO) return null;
  if (limpa.split(" ").length > 2) return null;
  // Mesma regra do backend: hífen só dentro da palavra. A regra
  // antiga aceitava "lotada-" e "bem--ventilada", que o PUT
  // recusava com 400 depois de a etiqueta já estar escolhida.
  if (
    !/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*(?: [\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*)?$/u.test(
      limpa,
    )
  ) {
    return null;
  }
  return limpa;
}

export function validarEtiquetaPersonalizada(valor: string): string | null {
  const limpa = valor.trim().replace(/\s+/g, " ");
  if (!limpa) return "Escreva a etiqueta antes de adicionar.";
  if (limpa.split(" ").length > 2) {
    return "A etiqueta pode ter no máximo 2 palavras.";
  }
  if (limpa.length > ETIQUETA_PERSONALIZADA_MAXIMO) {
    return `A etiqueta pode ter no máximo ${ETIQUETA_PERSONALIZADA_MAXIMO} caracteres.`;
  }
  if (!normalizarEtiquetaPersonalizada(limpa)) {
    return "Use só letras, números, espaço e hífen na etiqueta.";
  }
  return null;
}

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
  // Avatar do autor como ele escolheu no perfil público.
  avatar: AvatarAutor;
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
  // Total da lista filtrada, pagina atual (1-based), tamanho da
  // pagina e se ha proxima pagina, como o backend responde.
  total: number;
  pagina: number;
  tamanho: number;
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
  for (const etiqueta of etiquetas) {
    if (ETIQUETAS_VALIDAS.has(etiqueta)) continue;
    const invalida = validarEtiquetaPersonalizada(etiqueta);
    if (invalida) return invalida;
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
  const sugeridas = tipoAlvo
    ? new Set<string>(etiquetasDoAlvo(tipoAlvo).map((item) => item.valor))
    : ETIQUETAS_VALIDAS;
  const vistas = new Set<string>();
  const resultado: EtiquetaAvaliacao[] = [];
  for (const item of valor) {
    if (typeof item !== "string") continue;
    // Sugerida do outro alvo não entra; texto próprio válido entra.
    const etiqueta = sugeridas.has(item)
      ? item
      : ETIQUETAS_VALIDAS.has(item)
        ? null
        : normalizarEtiquetaPersonalizada(item);
    if (!etiqueta) continue;
    const chave = etiqueta.toLocaleLowerCase("pt-BR");
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    resultado.push(etiqueta);
    if (resultado.length >= MAXIMO_ETIQUETAS) break;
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
    typeof corpo.nomeExibicao === "string" && corpo.nomeExibicao.trim()
      ? corpo.nomeExibicao.trim()
      : typeof corpo.nome === "string"
        ? corpo.nome.trim()
        : "";
  const nota = Number(corpo.nota ?? corpo.estrelas);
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
    avatar: interpretarAvatarAutor(corpo),
    nota,
    etiquetas: etiquetasValidas(corpo.etiquetas ?? corpo.tags, tipoAlvo),
    // Sem comentario continua sendo avaliacao: texto vazio, item na lista.
    comentario:
      typeof corpo.comentario === "string"
        ? corpo.comentario.trim().slice(0, COMENTARIO_MAXIMO)
        : typeof corpo.texto === "string"
          ? corpo.texto.trim().slice(0, COMENTARIO_MAXIMO)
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
  const sugeridas = tipoAlvo
    ? new Set<string>(etiquetasDoAlvo(tipoAlvo).map((item) => item.valor))
    : ETIQUETAS_VALIDAS;
  const resultado: ResumoAvaliacoes["etiquetas"] = [];
  const registrar = (bruta: string, totalBruto: unknown) => {
    const total = Number(totalBruto);
    const etiqueta = sugeridas.has(bruta)
      ? bruta
      : ETIQUETAS_VALIDAS.has(bruta)
        ? null
        : normalizarEtiquetaPersonalizada(bruta);
    if (
      etiqueta &&
      Number.isFinite(total) &&
      total > 0 &&
      !resultado.some(
        (item) =>
          item.etiqueta.toLocaleLowerCase("pt-BR") ===
          etiqueta.toLocaleLowerCase("pt-BR"),
      )
    ) {
      resultado.push({ etiqueta, total: Math.floor(total) });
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
  const listaBruta = Array.isArray(corpo.avaliacoes)
    ? corpo.avaliacoes
    : Array.isArray(corpo.comentarios)
      ? corpo.comentarios
      : Array.isArray(corpo.itens)
        ? corpo.itens
        : [];
  const comentarios = listaBruta
    .map((item) => avaliacaoValida(item, true, tipoAlvo))
    .filter((item): item is AvaliacaoPublica => !!item);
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
  const totalComentariosBruto = Number(
    corpo.totalComentarios ?? corpo.totalLista,
  );
  const totalComentarios =
    Number.isFinite(totalComentariosBruto) && totalComentariosBruto >= 0
      ? Math.floor(totalComentariosBruto)
      : comentarios.length;
  // total do contrato e o total da lista filtrada. Sem ele, cai no
  // total de comentarios ou, com a lista de avaliacoes (com ou sem
  // comentario), no total de avaliacoes.
  const totalContrato = Number(corpo.total);
  const totalLista =
    Number.isFinite(totalContrato) && totalContrato >= 0
      ? Math.floor(totalContrato)
      : Array.isArray(corpo.avaliacoes)
        ? Math.max(total, totalComentarios)
        : totalComentarios;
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
    total: totalLista,
    pagina,
    tamanho,
    // temMais do backend manda; sem ele, deriva de pagina/tamanho/total.
    temMais:
      typeof corpo.temMais === "boolean"
        ? corpo.temMais
        : pagina * tamanho < totalLista,
  };
}

// Mês e ano bastam para o comentário público; o dia exato não
// aparece, venha a data em ISO, "2026-12", "12/2026" ou "25/12/2026".
export function mesAnoAvaliacao(criadoEm?: string): string | null {
  if (!criadoEm) return null;
  const bruto = criadoEm.trim();
  const formatar = (ano: number, mes: number): string | null => {
    if (mes < 1 || mes > 12 || ano < 2000 || ano > 2100) return null;
    return new Date(ano, mes - 1, 15).toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
  };
  const iso = /^(\d{4})-(\d{2})(?:-\d{2})?/.exec(bruto);
  if (iso) return formatar(Number(iso[1]), Number(iso[2]));
  const barras = /^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/.exec(bruto);
  if (barras) return formatar(Number(barras[2]), Number(barras[1]));
  // Já veio como texto de mês/ano do servidor ("dezembro de 2026").
  if (/^[\p{L}]+ de \d{4}$/u.test(bruto)) return bruto.toLowerCase();
  return null;
}

type TransporteAvaliacoes = (url: string, init: RequestInit) => Promise<Response>;

export type AvaliacoesApi = {
  listar: (
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
    pagina: number,
    token?: string,
    modal?: string,
    opcoes?: { ordenacao?: OrdenacaoAvaliacoes; nota?: number | null },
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
  sessao_invalida: "Sua sessão expirou. Entre de novo no Perfil para avaliar.",
  token_invalido: "Sua sessão expirou. Entre de novo no Perfil para avaliar.",
  nao_autorizado: "Entre na sua conta no Perfil para avaliar.",
  nome_exibicao_necessario:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  sem_nome_exibicao:
    "Defina seu nome de exibição no Perfil antes de avaliar.",
  // Moderação obrigou a troca do nome de exibição: o backend
  // responde 403 troca_nome_necessaria até a troca acontecer.
  troca_nome_necessaria:
    "Sua conta precisa trocar o nome de exibição no Perfil antes de avaliar.",
  avaliacoes_bloqueadas:
    "As avaliações estão bloqueadas para a sua conta no momento.",
  avaliacao_nao_encontrada: "Essa avaliação não foi encontrada.",
  nota_invalida: "Escolha uma nota de 1 a 5 estrelas.",
  comentario_longo: `O comentário pode ter no máximo ${COMENTARIO_MAXIMO} caracteres.`,
  etiqueta_invalida:
    "Confira as etiquetas: no máximo 3, e a própria com até 2 palavras.",
  limite_avaliacoes: "Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.",
  limite_conta: "Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.",
};

// Modal é contexto opcional no backend, com lista fechada
// (onibus, brt, vlt, trem, metro, barca). A tela pode mandar o
// nome de exibição ("Barcas", "Ônibus", "BRT"): normaliza para o
// código e, se não reconhecer, omite em vez de mandar um valor
// que o PUT recusaria com "Modal invalido." — a lista pública
// carrega sem validar o modal, então esse erro só aparecia ao
// publicar.
const MODAIS_AVALIACAO = new Set([
  "onibus",
  "brt",
  "vlt",
  "trem",
  "metro",
  "barca",
]);

export function normalizarModalAvaliacao(
  modal?: string | null,
): string | undefined {
  if (!modal) return undefined;
  const limpo = modal
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const codigo = limpo === "barcas" ? "barca" : limpo;
  return MODAIS_AVALIACAO.has(codigo) ? codigo : undefined;
}

// Recusa de validação do backend vem como 400 { erros: [...] },
// sem campo erro/codigo (AvaliacoesController.Erro). Sem ler esse
// array, qualquer validação virava o genérico "Não foi possível
// concluir agora" e a pessoa não sabia o que corrigir. Traduz as
// frases conhecidas e, no resto, mostra a primeira do servidor,
// como contaApi já faz.
function mensagemDeErrosValidacao(valor: unknown): string | null {
  if (!Array.isArray(valor)) return null;
  const primeiro = valor.find(
    (item): item is string => typeof item === "string" && !!item.trim(),
  );
  if (!primeiro) return null;
  const texto = primeiro.trim();
  if (/etiqueta/i.test(texto)) return MENSAGENS_CODIGO.etiqueta_invalida;
  if (/^nota/i.test(texto)) return MENSAGENS_CODIGO.nota_invalida;
  if (/comentario deve ter no maximo/i.test(texto)) {
    return MENSAGENS_CODIGO.comentario_longo;
  }
  if (/comentario/i.test(texto)) {
    return "Confira o comentário: texto puro, sem HTML, com no máximo um link.";
  }
  if (/modal/i.test(texto)) {
    return "Não foi possível identificar o modal desta linha. Tente de novo.";
  }
  if (/alvoid|tipoalvo/i.test(texto)) {
    return "Não foi possível identificar esta linha ou parada. Volte e abra de novo.";
  }
  return texto;
}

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
    const esperaSegundos = Number(
      registro?.retryAfterSeconds ??
        response.headers.get("retry-after") ??
        NaN,
    );
    const mensagemLimite =
      Number.isFinite(esperaSegundos) && esperaSegundos > 0
        ? `Muitas tentativas em pouco tempo. Aguarde cerca de ${formatarTempoEspera(esperaSegundos)} e tente de novo.`
        : MENSAGENS_CODIGO.limite_avaliacoes;
    const mensagem =
      (response.status === 429
        ? mensagemLimite
        : codigo && MENSAGENS_CODIGO[codigo]) ||
      mensagemDeErrosValidacao(registro?.erros) ||
      (response.status === 401
        ? opcoes.token
          ? "Sua sessão expirou. Entre de novo no Perfil para avaliar."
          : "Entre na sua conta no Perfil para avaliar."
        : response.status === 429
          ? mensagemLimite
          : response.status >= 500
            ? "O servidor do NoPonto está indisponível agora. Tente de novo em instantes."
            : "Não foi possível concluir agora. Tente de novo em instantes.");
    throw new ErroAvaliacao(mensagem, { status: response.status, codigo });
  }

  const consulta = (
    tipoAlvo: TipoAlvoAvaliacao,
    alvoId: string,
    modal?: string,
  ) => {
    const codigo = normalizarModalAvaliacao(modal);
    return (
      `tipoAlvo=${encodeURIComponent(tipoAlvo)}&alvoId=${encodeURIComponent(alvoId)}` +
      (codigo ? `&modal=${encodeURIComponent(codigo)}` : "")
    );
  };

  return {
    async listar(tipoAlvo, alvoId, pagina, token, modal, opcoes) {
      const ordenacao = ORDENACOES_AVALIACOES.some(
        (item) => item.valor === opcoes?.ordenacao,
      )
        ? opcoes?.ordenacao
        : "recentes";
      const notaFiltro =
        opcoes?.nota != null &&
        Number.isInteger(opcoes.nota) &&
        opcoes.nota >= 1 &&
        opcoes.nota <= 5
          ? opcoes.nota
          : null;
      const corpo = await chamar(
        "GET",
        `/avaliacoes?${consulta(tipoAlvo, alvoId, modal)}&pagina=${pagina}&tamanho=${TAMANHO_PAGINA_AVALIACOES}&ordenacao=${ordenacao}` +
          (notaFiltro ? `&nota=${notaFiltro}` : ""),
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
      const modal = normalizarModalAvaliacao(pedido.modal);
      const corpo = await chamar("PUT", "/conta/avaliacoes", {
        token,
        corpo: {
          tipoAlvo: pedido.tipoAlvo,
          alvoId: pedido.alvoId,
          ...(modal ? { modal } : {}),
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
