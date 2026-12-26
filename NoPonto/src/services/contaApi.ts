import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";
import { lerFavoritos, type LinhaFavorita } from "./favoritos";
import { formatarTempoEspera } from "./tempoEspera";

// Cliente da conta opcional. Fica separado do api.ts genérico porque o
// contrato usa o campo `erro`, DELETE com corpo e mensagens próprias;
// senha e token nunca entram em log nem em mensagem de erro.

export type SessaoContaResposta = {
  // Login privado no contrato; nunca é o nome mostrado a outras pessoas.
  nick: string;
  // Nome público; null em conta antiga que ainda não definiu um.
  nomeExibicao?: string | null;
  token: string;
  expiraEm?: string;
  // Só vem na criação e na recuperação, uma única vez. Nunca é
  // guardado no aparelho junto da sessão.
  codigoRecuperacao?: string;
  // Nome atual do contrato para o codigo de seguranca gerado.
  codigoSeguranca?: string;
};

// Cadastro acima do limite do beta (8 contas novas por dia) não
// cria sessão: a conta entra como solicitação e aguarda aprovação.
// A resposta vem marcada como pendente_aprovacao e sem token.
export type CriacaoContaResposta =
  | ({ pendenteAprovacao: false } & SessaoContaResposta)
  | {
      pendenteAprovacao: true;
      nick: string;
      nomeExibicao: string | null;
    };

export const MENSAGEM_CONTA_PENDENTE_APROVACAO =
  "Sua conta ainda está aguardando aprovação. Quando ela for aprovada, você vai conseguir entrar com seu login e senha. Tente de novo depois.";

export type FavoritosContaResposta = {
  versao: number;
  favoritos: LinhaFavorita[];
};

export type ContaAtual = {
  nick: string;
  nomeExibicao: string | null;
  criadoEm?: string;
};

export class ErroConta extends Error {
  readonly status: number;
  readonly codigo?: string;
  readonly erros: string[];
  readonly retryAfterSeconds?: number;
  // Num 409 de favoritos o servidor devolve a lista atual para a
  // reconciliação acontecer sem uma segunda chamada.
  readonly favoritosAtuais?: FavoritosContaResposta;

  constructor(
    mensagem: string,
    opcoes: {
      status?: number;
      codigo?: string;
      erros?: string[];
      retryAfterSeconds?: number;
      favoritosAtuais?: FavoritosContaResposta;
    } = {},
  ) {
    super(mensagem);
    this.name = "ErroConta";
    this.status = opcoes.status ?? 0;
    this.codigo = opcoes.codigo;
    this.erros = opcoes.erros ?? [mensagem];
    this.retryAfterSeconds = opcoes.retryAfterSeconds;
    this.favoritosAtuais = opcoes.favoritosAtuais;
  }
}

type TransporteConta = (url: string, init: RequestInit) => Promise<Response>;

export type ContaApi = {
  criar: (
    nick: string,
    senha: string,
    nomeExibicao: string,
    instalacaoId: string,
  ) => Promise<CriacaoContaResposta>;
  // Só diz se está livre, sem revelar se o conflito é com o login ou
  // com o nome de exibição de alguém.
  disponibilidade: (
    pedido: { nick?: string; nomeExibicao?: string },
    instalacaoId: string,
  ) => Promise<boolean>;
  definirNomeExibicao: (
    token: string,
    nomeExibicao: string,
  ) => Promise<string>;
  entrar: (
    nick: string,
    senha: string,
    instalacaoId: string,
  ) => Promise<SessaoContaResposta>;
  eu: (token: string) => Promise<ContaAtual>;
  sair: (token: string) => Promise<void>;
  apagar: (
    token: string,
    senhaAtual: string,
    codigoRecuperacao: string,
  ) => Promise<void>;
  recuperar: (
    nick: string,
    codigoRecuperacao: string,
    novaSenha: string,
    instalacaoId?: string,
  ) => Promise<SessaoContaResposta>;
  regenerarCodigoRecuperacao: (
    token: string,
    senhaAtual: string,
  ) => Promise<string>;
  trocarSenha: (
    token: string,
    senhaAtual: string,
    codigoSeguranca: string,
    novaSenha: string,
  ) => Promise<{
    token?: string;
    expiraEm?: string;
    // Codigo novo gerado na troca, mostrado uma unica vez.
    codigoSeguranca?: string;
  }>;
  obterFavoritos: (token: string) => Promise<FavoritosContaResposta>;
  enviarFavoritos: (
    token: string,
    versaoBase: number,
    favoritos: readonly LinhaFavorita[],
    unir?: boolean,
  ) => Promise<FavoritosContaResposta>;
};

const MENSAGENS_CODIGO: Record<string, string> = {
  // Indisponível é sempre genérico: a tela não diz se o conflito é
  // com o login ou com o nome de exibição de outra conta.
  nick_em_uso: "Esse nome está indisponível.",
  nome_em_uso: "Esse nome está indisponível.",
  nome_exibicao_em_uso: "Esse nome está indisponível.",
  nome_indisponivel: "Esse nome está indisponível.",
  indisponivel: "Esse nome está indisponível.",
  nick_invalido:
    "Use de 3 a 20 caracteres, só letras sem acento, números e _.",
  nome_exibicao_invalido:
    "Use de 3 a 20 caracteres, só letras sem acento, números e _.",
  nick_reservado: "Esse nome está indisponível.",
  nome_reservado: "Esse nome está indisponível.",
  senha_curta: "A senha precisa ter pelo menos 10 caracteres.",
  senha_longa: "A senha pode ter no máximo 128 caracteres.",
  senha_comum: "Essa senha é muito comum. Escolha outra.",
  senha_igual_nick: "A senha não pode ser igual ao login.",
  credenciais_invalidas:
    "Login ou senha incorretos. Confira os dois e tente de novo.",
  // Conta criada acima do limite do beta, ainda sem aprovação:
  // entrar só funciona depois que a solicitação for aprovada.
  pendente_aprovacao: MENSAGEM_CONTA_PENDENTE_APROVACAO,
  conta_pendente_aprovacao: MENSAGEM_CONTA_PENDENTE_APROVACAO,
  aguardando_aprovacao: MENSAGEM_CONTA_PENDENTE_APROVACAO,
  aprovacao_pendente: MENSAGEM_CONTA_PENDENTE_APROVACAO,
  senha_incorreta: "Senha atual incorreta. Confira e tente de novo.",
  limite_conta: "Muitas tentativas em pouco tempo.",
  sessao_invalida: "Sua sessão expirou. Entre de novo.",
  token_invalido: "Sua sessão expirou. Entre de novo.",
  nao_autorizado: "Sua sessão expirou. Entre de novo.",
  codigo_invalido:
    "Código de recuperação incorreto. Confira o código e tente de novo.",
  recuperacao_invalida:
    "Não foi possível recuperar com esses dados. Confira o login e o código e tente de novo.",
  codigo_necessario:
    "Sua conta ainda não tem código de segurança. Crie o primeiro código com sua senha atual e depois continue.",
  versao_desatualizada:
    "Os favoritos mudaram em outro aparelho. Sincronizando de novo.",
  favoritos_desatualizados:
    "Os favoritos mudaram em outro aparelho. Sincronizando de novo.",
};

export function textoEsperaConta(segundos?: number): string {
  if (!segundos || !Number.isFinite(segundos) || segundos <= 0) {
    return "Aguarde um pouco e tente de novo.";
  }
  if (segundos < 60) {
    const valor = Math.ceil(segundos);
    return `Aguarde ${valor} ${valor === 1 ? "segundo" : "segundos"} e tente de novo.`;
  }
  const minutos = Math.ceil(segundos / 60);
  if (minutos < 60) {
    return `Aguarde cerca de ${minutos} ${minutos === 1 ? "minuto" : "minutos"} e tente de novo.`;
  }
  // Espera longa em h/min (23h29), nunca "1409 minutos".
  return `Aguarde cerca de ${formatarTempoEspera(segundos)} e tente de novo.`;
}

function mensagemDoCodigo(codigo: string | undefined, status: number): string {
  if (codigo && MENSAGENS_CODIGO[codigo]) return MENSAGENS_CODIGO[codigo];
  if (status === 401)
    return "Login ou senha incorretos. Confira e tente de novo.";
  if (status === 409) return "Isso já mudou no servidor. Confira e tente de novo.";
  if (status === 429) return MENSAGENS_CODIGO.limite_conta;
  if (status >= 500) {
    return "O servidor do NoPonto está indisponível agora. Tente de novo em instantes.";
  }
  if (status === 400) return "Confira os dados e tente de novo.";
  return "Não foi possível concluir agora. Tente de novo em instantes.";
}

function traduzirErroServidor(valor: unknown): string | null {
  const item = objeto(valor);
  if (item) {
    return (
      traduzirErroServidor(item.mensagem) ??
      traduzirErroServidor(item.message) ??
      traduzirErroServidor(item.erro) ??
      traduzirErroServidor(item.codigo) ??
      traduzirErroServidor(item.code)
    );
  }
  if (typeof valor !== "string" || !valor.trim()) return null;
  const texto = valor.trim();
  if (MENSAGENS_CODIGO[texto]) return MENSAGENS_CODIGO[texto];
  // Código desconhecido não vai para a tela; frase do servidor, sim.
  if (/^[a-z0-9_]+$/i.test(texto)) return null;
  return texto;
}

function retryAfterSegundos(
  response: Response,
  corpo: Record<string, unknown> | null,
): number | undefined {
  const cabecalho = response.headers.get("retry-after");
  if (cabecalho) {
    const segundos = Number(cabecalho);
    if (Number.isFinite(segundos) && segundos >= 0) return segundos;
    const data = Date.parse(cabecalho);
    if (Number.isFinite(data)) {
      return Math.max(0, Math.ceil((data - Date.now()) / 1000));
    }
  }
  if (
    corpo?.retryAfterSeconds === undefined ||
    corpo?.retryAfterSeconds === null
  )
    return undefined;
  const doCorpo = Number(corpo.retryAfterSeconds);
  return Number.isFinite(doCorpo) && doCorpo >= 0 ? doCorpo : undefined;
}

async function lerCorpo(response: Response): Promise<unknown> {
  const texto = await response.text().catch(() => "");
  if (!texto.trim()) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

// A marca de pendência pode vir como status da resposta ou como
// código; nos dois casos ela vale mais que a falta do token.
function pendenteAprovacao(valor: unknown): boolean {
  const corpo = objeto(valor);
  if (!corpo) return false;
  if (corpo.pendente_aprovacao === true || corpo.pendenteAprovacao === true) {
    return true;
  }
  const campos = [
    corpo.status,
    corpo.estado,
    corpo.situacao,
    corpo.erro,
    corpo.codigo,
  ];
  return campos.some(
    (campo) =>
      campo === "pendente_aprovacao" ||
      campo === "conta_pendente_aprovacao" ||
      campo === "aguardando_aprovacao" ||
      campo === "aprovacao_pendente",
  );
}

function textoDoCorpo(
  corpo: Record<string, unknown> | null,
  campo: string,
): string | null {
  const valor = corpo?.[campo];
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

function erroPendenteAprovacao(): ErroConta {
  return new ErroConta(MENSAGEM_CONTA_PENDENTE_APROVACAO, {
    status: 403,
    codigo: "pendente_aprovacao",
  });
}

function sessaoValida(valor: unknown): SessaoContaResposta {
  const corpo = objeto(valor);
  if (
    !corpo ||
    typeof corpo.nick !== "string" ||
    !corpo.nick.trim() ||
    typeof corpo.token !== "string" ||
    !corpo.token
  ) {
    throw new ErroConta(
      "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
      { codigo: "resposta_invalida" },
    );
  }
  return {
    nick: corpo.nick.trim(),
    nomeExibicao:
      typeof corpo.nomeExibicao === "string" && corpo.nomeExibicao.trim()
        ? corpo.nomeExibicao.trim()
        : null,
    token: corpo.token,
    expiraEm:
      typeof corpo.expiraEm === "string" && corpo.expiraEm
        ? corpo.expiraEm
        : undefined,
    codigoRecuperacao:
      typeof corpo.codigoSeguranca === "string" && corpo.codigoSeguranca.trim()
        ? corpo.codigoSeguranca.trim()
        : typeof corpo.codigoRecuperacao === "string" &&
            corpo.codigoRecuperacao.trim()
          ? corpo.codigoRecuperacao.trim()
          : undefined,
  };
}

function favoritosValidos(valor: unknown): FavoritosContaResposta | null {
  const corpo = objeto(valor);
  if (!corpo || typeof corpo.versao !== "number" || !Number.isFinite(corpo.versao)) {
    return null;
  }
  try {
    return {
      versao: corpo.versao,
      favoritos: lerFavoritos(JSON.stringify(corpo.favoritos ?? [])),
    };
  } catch {
    return null;
  }
}

function codigoRecuperacaoValido(valor: unknown): string {
  const corpo = objeto(valor);
  const codigo =
    typeof corpo?.codigoSeguranca === "string" && corpo.codigoSeguranca.trim()
      ? corpo.codigoSeguranca.trim()
      : typeof corpo?.codigoRecuperacao === "string"
        ? corpo.codigoRecuperacao.trim()
        : "";
  if (!codigo) {
    throw new ErroConta(
      "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
      { codigo: "resposta_invalida" },
    );
  }
  return codigo;
}

export function criarContaApi(
  transporte: TransporteConta,
  baseUrl: () => string,
): ContaApi {
  async function chamar<T>(
    metodo: string,
    rota: string,
    opcoes: { corpo?: unknown; token?: string; nomeGenerico?: boolean } = {},
  ): Promise<T> {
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
        `${metodo} ${rota} -> 0 em ${Date.now() - inicio}ms`,
        "api",
      );
      throw new ErroConta(
        "Sem conexão com o servidor. Confira a internet e tente de novo.",
        { codigo: "sem_conexao" },
      );
    }

    registrarEventoDiagnostico(
      `${metodo} ${rota} -> ${response.status} em ${Date.now() - inicio}ms`,
      "api",
    );
    const corpoBruto = await lerCorpo(response);
    if (response.ok) return corpoBruto as T;

    const corpo = objeto(corpoBruto);
    const codigo =
      typeof corpo?.erro === "string"
        ? corpo.erro
        : typeof corpo?.codigo === "string"
          ? corpo.codigo
          : typeof corpo?.code === "string"
            ? corpo.code
            : undefined;
    const errosBrutos = Array.isArray(corpo?.erros) ? corpo.erros : [];
    const erros = errosBrutos
      .map(traduzirErroServidor)
      .filter((erro): erro is string => !!erro);
    const errosFinais =
      opcoes.nomeGenerico &&
      (response.status === 409 ||
        erros.some((erro) => erro === "Esse nome está indisponível."))
        ? ["Esse nome está indisponível."]
        : erros;
    const espera = retryAfterSegundos(response, corpo);
    let mensagem = errosFinais[0] ?? mensagemDoCodigo(codigo, response.status);
    // Cadastro e troca de nome: conflito não diz qual dos dois nomes
    // está ocupado, nem repete frase do servidor que possa dizer.
    if (
      opcoes.nomeGenerico &&
      (response.status === 409 ||
        (codigo && MENSAGENS_CODIGO[codigo] === "Esse nome está indisponível."))
    ) {
      mensagem = "Esse nome está indisponível.";
    }
    if (response.status === 429) {
      mensagem = `${MENSAGENS_CODIGO.limite_conta} ${textoEsperaConta(espera)}`;
    }
    throw new ErroConta(mensagem, {
      status: response.status,
      codigo,
      erros: errosFinais.length ? errosFinais : [mensagem],
      retryAfterSeconds: espera,
      favoritosAtuais:
        response.status === 409
          ? (favoritosValidos(corpoBruto) ?? undefined)
          : undefined,
    });
  }

  return {
    async criar(nick, senha, nomeExibicao, instalacaoId) {
      const bruto = await chamar("POST", "/conta/criar", {
        corpo: { nick, senha, nomeExibicao, instalacaoId },
        nomeGenerico: true,
      });
      // Limite do beta atingido: solicitação enviada, sem token e
      // sem sessão. A tela avisa e a pessoa tenta entrar depois.
      if (pendenteAprovacao(bruto)) {
        const corpo = objeto(bruto);
        return {
          pendenteAprovacao: true,
          nick: textoDoCorpo(corpo, "nick") ?? nick,
          nomeExibicao: textoDoCorpo(corpo, "nomeExibicao") ?? nomeExibicao,
        };
      }
      return { ...sessaoValida(bruto), pendenteAprovacao: false };
    },
    async disponibilidade(pedido, instalacaoId) {
      const corpo = objeto(
        await chamar("POST", "/conta/disponibilidade", {
          corpo: {
            ...(pedido.nick ? { nick: pedido.nick } : {}),
            ...(pedido.nomeExibicao
              ? { nomeExibicao: pedido.nomeExibicao }
              : {}),
            instalacaoId,
          },
          nomeGenerico: true,
        }),
      );
      if (!corpo || typeof corpo.disponivel !== "boolean") {
        throw new ErroConta(
          "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
          { codigo: "resposta_invalida" },
        );
      }
      return corpo.disponivel;
    },
    async definirNomeExibicao(token, nomeExibicao) {
      const corpo = objeto(
        await chamar("PUT", "/conta/nome-exibicao", {
          token,
          corpo: { nomeExibicao },
          nomeGenerico: true,
        }),
      );
      const salvo =
        typeof corpo?.nomeExibicao === "string" && corpo.nomeExibicao.trim()
          ? corpo.nomeExibicao.trim()
          : nomeExibicao;
      return salvo;
    },
    async entrar(nick, senha, instalacaoId) {
      const bruto = await chamar("POST", "/conta/entrar", {
        corpo: { nick, senha, instalacaoId },
      });
      // Conta ainda aguardando aprovação não entra, mesmo que a
      // resposta venha sem erro HTTP: o aviso precisa ser claro.
      if (pendenteAprovacao(bruto)) throw erroPendenteAprovacao();
      return sessaoValida(bruto);
    },
    async eu(token) {
      const corpo = objeto(await chamar("GET", "/conta/eu", { token }));
      const login =
        typeof corpo?.nick === "string" && corpo.nick.trim()
          ? corpo.nick.trim()
          : typeof corpo?.login === "string" && corpo.login.trim()
            ? corpo.login.trim()
            : "";
      if (!corpo || !login) {
        throw new ErroConta(
          "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
          { codigo: "resposta_invalida" },
        );
      }
      return {
        nick: login,
        nomeExibicao:
          typeof corpo.nomeExibicao === "string" && corpo.nomeExibicao.trim()
            ? corpo.nomeExibicao.trim()
            : null,
        criadoEm:
          typeof corpo.criadoEm === "string" && corpo.criadoEm
            ? corpo.criadoEm
            : undefined,
      };
    },
    async sair(token) {
      await chamar("POST", "/conta/sair", { token });
    },
    async apagar(token, senhaAtual, codigoRecuperacao) {
      await chamar("DELETE", "/conta", {
        token,
        corpo: { senhaAtual, codigoRecuperacao },
      });
    },
    async recuperar(nick, codigoRecuperacao, novaSenha, instalacaoId) {
      const bruto = await chamar("POST", "/conta/recuperar", {
        corpo: {
          nick,
          codigoRecuperacao,
          novaSenha,
          ...(instalacaoId ? { instalacaoId } : {}),
        },
      });
      if (pendenteAprovacao(bruto)) throw erroPendenteAprovacao();
      return sessaoValida(bruto);
    },
    async regenerarCodigoRecuperacao(token, senhaAtual) {
      return codigoRecuperacaoValido(
        await chamar("POST", "/conta/codigo-recuperacao/regenerar", {
          token,
          corpo: { senhaAtual },
        }),
      );
    },
    async trocarSenha(token, senhaAtual, codigoSeguranca, novaSenha) {
      const corpo = objeto(
        await chamar("POST", "/conta/trocar-senha", {
          token,
          corpo: { senhaAtual, codigoSeguranca, novaSenha },
        }),
      );
      // O contrato não promete token novo; se vier, a sessão local
      // passa a usar o novo sem deslogar a pessoa.
      return {
        token:
          typeof corpo?.token === "string" && corpo.token
            ? corpo.token
            : undefined,
        expiraEm:
          typeof corpo?.expiraEm === "string" && corpo.expiraEm
            ? corpo.expiraEm
            : undefined,
        codigoSeguranca:
          typeof corpo?.codigoSeguranca === "string" &&
          corpo.codigoSeguranca.trim()
            ? corpo.codigoSeguranca.trim()
            : typeof corpo?.codigoRecuperacao === "string" &&
                corpo.codigoRecuperacao.trim()
              ? corpo.codigoRecuperacao.trim()
              : undefined,
      };
    },
    async obterFavoritos(token) {
      const favoritos = favoritosValidos(
        await chamar("GET", "/conta/favoritos", { token }),
      );
      if (!favoritos) {
        throw new ErroConta(
          "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
          { codigo: "resposta_invalida" },
        );
      }
      return favoritos;
    },
    async enviarFavoritos(token, versaoBase, favoritos, unir) {
      const resposta = favoritosValidos(
        await chamar("PUT", "/conta/favoritos", {
          token,
          corpo: {
            versaoBase,
            favoritos: [...favoritos],
            ...(unir ? { unir: true } : {}),
          },
        }),
      );
      if (!resposta) {
        throw new ErroConta(
          "O servidor respondeu de um jeito inesperado. Tente de novo em instantes.",
          { codigo: "resposta_invalida" },
        );
      }
      return resposta;
    },
  };
}

export const contaApi = criarContaApi(
  (url, init) => gateway.request(url, init),
  () => gateway.base(),
);
