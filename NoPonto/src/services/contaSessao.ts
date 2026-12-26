import { ErroConta, type ContaApi } from "./contaApi";
import {
  normalizarCodigoRecuperacao,
  normalizarNick,
  normalizarNomeExibicao,
} from "./contaValidacao";

// Sessão da conta neste aparelho. O armazenamento seguro entra por
// injeção (contaSessaoAparelho), para a regra ficar testável sem
// carregar módulo nativo. Favoritos e métricas não passam por aqui:
// nesta etapa eles continuam locais.

export type SessaoConta = {
  // Login privado; o nome público é nomeExibicao (null em conta antiga).
  nick: string;
  nomeExibicao?: string | null;
  token: string;
  expiraEm?: string;
  criadoEm?: string;
};

export type ArmazenamentoSessao = {
  ler: () => Promise<string | null>;
  gravar: (valor: string) => Promise<void>;
  apagar: () => Promise<void>;
};

export type ResultadoRestaurarSessao = {
  sessao: SessaoConta | null;
  // Sessão guardada existia, mas o servidor não a reconhece mais.
  expirou: boolean;
  // Sem confirmar no servidor (offline, por exemplo): a sessão local
  // foi mantida para não deslogar a pessoa por falta de rede.
  naoConfirmada: boolean;
};

// O código de recuperação só existe neste retorno, para a tela
// mostrar uma vez. Ele nunca entra no armazenamento da sessão.
export type ResultadoAutenticacao = {
  sessao: SessaoConta;
  codigoRecuperacao?: string;
};

// Cadastro acima do limite do beta vira solicitação de aprovação:
// não há token, nada é guardado no aparelho e a tela só avisa.
export type ResultadoCriacaoConta =
  | ({ pendenteAprovacao: false } & ResultadoAutenticacao)
  | {
      pendenteAprovacao: true;
      nick: string;
      nomeExibicao: string | null;
    };

export type ContaSessao = {
  restaurar: () => Promise<ResultadoRestaurarSessao>;
  criar: (
    nick: string,
    senha: string,
    nomeExibicao: string,
  ) => Promise<ResultadoCriacaoConta>;
  disponibilidade: (pedido: {
    nick?: string;
    nomeExibicao?: string;
  }) => Promise<boolean>;
  definirNomeExibicao: (
    sessao: SessaoConta,
    nomeExibicao: string,
  ) => Promise<SessaoConta>;
  entrar: (nick: string, senha: string) => Promise<ResultadoAutenticacao>;
  recuperar: (
    nick: string,
    codigoRecuperacao: string,
    novaSenha: string,
  ) => Promise<ResultadoAutenticacao>;
  regenerarCodigoRecuperacao: (
    sessao: SessaoConta,
    senhaAtual: string,
  ) => Promise<string>;
  trocarSenha: (
    sessao: SessaoConta,
    senhaAtual: string,
    codigoRecuperacao: string,
    novaSenha: string,
  ) => Promise<{ sessao: SessaoConta; codigoRecuperacao?: string }>;
  sair: (sessao: SessaoConta) => Promise<{ revogouNoServidor: boolean }>;
  apagarConta: (
    sessao: SessaoConta,
    senhaAtual: string,
    codigoRecuperacao: string,
  ) => Promise<{ sessaoLocalRemovida: boolean }>;
};

function interpretarSessao(bruto: string | null): SessaoConta | null {
  if (!bruto) return null;
  try {
    const valor = JSON.parse(bruto) as Partial<SessaoConta>;
    if (
      typeof valor.nick !== "string" ||
      !valor.nick.trim() ||
      typeof valor.token !== "string" ||
      !valor.token
    ) {
      return null;
    }
    return {
      nick: valor.nick.trim(),
      nomeExibicao:
        typeof valor.nomeExibicao === "string" && valor.nomeExibicao.trim()
          ? valor.nomeExibicao.trim()
          : null,
      token: valor.token,
      expiraEm:
        typeof valor.expiraEm === "string" && valor.expiraEm
          ? valor.expiraEm
          : undefined,
      criadoEm:
        typeof valor.criadoEm === "string" && valor.criadoEm
          ? valor.criadoEm
          : undefined,
    };
  } catch {
    return null;
  }
}

function sessaoExpiradaLocalmente(sessao: SessaoConta, agora: number): boolean {
  if (!sessao.expiraEm) return false;
  const expira = Date.parse(sessao.expiraEm);
  return Number.isFinite(expira) && expira <= agora;
}

export function criarContaSessao(deps: {
  api: ContaApi;
  armazenamento: ArmazenamentoSessao;
  obterInstalacaoId: () => Promise<string>;
  agora?: () => number;
}): ContaSessao {
  const agora = deps.agora ?? Date.now;

  async function guardar(sessao: SessaoConta): Promise<void> {
    await deps.armazenamento.gravar(JSON.stringify(sessao));
  }

  async function guardarOuRevogar(
    sessao: SessaoConta,
    mensagemFalha: string,
  ): Promise<void> {
    try {
      await guardar(sessao);
    } catch {
      // A conta pode já existir no servidor. Revoga o token que não
      // deu para guardar e orienta entrar de novo, sem fingir sucesso.
      await deps.api.sair(sessao.token).catch(() => {});
      throw new ErroConta(mensagemFalha, { codigo: "sessao_nao_guardada" });
    }
  }

  async function criarConta(
    nick: string,
    senha: string,
    nomeExibicao: string,
  ): Promise<ResultadoCriacaoConta> {
    const resposta = await deps.api.criar(
      normalizarNick(nick),
      senha,
      normalizarNomeExibicao(nomeExibicao),
      await deps.obterInstalacaoId(),
    );
    // Limite do beta atingido: solicitação enviada para aprovação,
    // sem token e sem sessão guardada neste aparelho.
    if (resposta.pendenteAprovacao) {
      return {
        pendenteAprovacao: true,
        nick: resposta.nick,
        nomeExibicao: resposta.nomeExibicao,
      };
    }
    const sessao: SessaoConta = {
      nick: resposta.nick,
      nomeExibicao: resposta.nomeExibicao ?? null,
      token: resposta.token,
      expiraEm: resposta.expiraEm,
    };
    await guardarOuRevogar(
      sessao,
      "Sua conta foi criada, mas não foi possível guardar a sessão neste aparelho. Toque em Entrar e use o login e a senha que você acabou de criar.",
    );
    return {
      pendenteAprovacao: false,
      sessao,
      codigoRecuperacao: resposta.codigoRecuperacao,
    };
  }

  async function autenticar(
    acao: "entrar" | "recuperar",
    nick: string,
    senha: string,
    codigoRecuperacao?: string,
  ): Promise<ResultadoAutenticacao> {
    const instalacaoId = await deps.obterInstalacaoId();
    const resposta =
      acao === "recuperar"
        ? await deps.api.recuperar(
            normalizarNick(nick),
            normalizarCodigoRecuperacao(codigoRecuperacao ?? ""),
            senha,
            instalacaoId,
          )
        : await deps.api.entrar(normalizarNick(nick), senha, instalacaoId);
    const sessao: SessaoConta = {
      nick: resposta.nick,
      nomeExibicao: resposta.nomeExibicao ?? null,
      token: resposta.token,
      expiraEm: resposta.expiraEm,
    };
    await guardarOuRevogar(
      sessao,
      acao === "recuperar"
        ? "Sua senha foi trocada, mas não foi possível guardar a sessão neste aparelho. Toque em Entrar e use a nova senha."
        : "Não foi possível guardar a sessão neste aparelho. Tente entrar de novo.",
    );
    return { sessao, codigoRecuperacao: resposta.codigoRecuperacao };
  }

  return {
    async restaurar() {
      let bruto: string | null;
      try {
        bruto = await deps.armazenamento.ler();
      } catch {
        throw new ErroConta(
          "Não foi possível ler a sessão guardada neste aparelho.",
          { codigo: "sessao_ilegivel" },
        );
      }
      const guardada = interpretarSessao(bruto);
      if (!guardada) {
        if (bruto) await deps.armazenamento.apagar().catch(() => {});
        return { sessao: null, expirou: false, naoConfirmada: false };
      }
      if (sessaoExpiradaLocalmente(guardada, agora())) {
        await deps.armazenamento.apagar().catch(() => {});
        return { sessao: null, expirou: true, naoConfirmada: false };
      }
      try {
        const atual = await deps.api.eu(guardada.token);
        const sessao = {
          ...guardada,
          nick: atual.nick,
          nomeExibicao: atual.nomeExibicao,
          criadoEm: atual.criadoEm ?? guardada.criadoEm,
        };
        await guardar(sessao).catch(() => {});
        return { sessao, expirou: false, naoConfirmada: false };
      } catch (erro) {
        if (erro instanceof ErroConta && erro.status === 401) {
          await deps.armazenamento.apagar().catch(() => {});
          return { sessao: null, expirou: true, naoConfirmada: false };
        }
        return { sessao: guardada, expirou: false, naoConfirmada: true };
      }
    },

    criar: (nick, senha, nomeExibicao) =>
      criarConta(nick, senha, nomeExibicao),

    disponibilidade: async (pedido) =>
      deps.api.disponibilidade(
        {
          ...(pedido.nick ? { nick: normalizarNick(pedido.nick) } : {}),
          ...(pedido.nomeExibicao
            ? { nomeExibicao: normalizarNomeExibicao(pedido.nomeExibicao) }
            : {}),
        },
        await deps.obterInstalacaoId(),
      ),

    async definirNomeExibicao(sessao, nomeExibicao) {
      const salvo = await deps.api.definirNomeExibicao(
        sessao.token,
        normalizarNomeExibicao(nomeExibicao),
      );
      const atualizada: SessaoConta = { ...sessao, nomeExibicao: salvo };
      await guardar(atualizada).catch(() => {});
      return atualizada;
    },
    entrar: (nick, senha) => autenticar("entrar", nick, senha),
    recuperar: (nick, codigoRecuperacao, novaSenha) =>
      autenticar("recuperar", nick, novaSenha, codigoRecuperacao),

    regenerarCodigoRecuperacao: (sessao, senhaAtual) =>
      deps.api.regenerarCodigoRecuperacao(sessao.token, senhaAtual),

    async trocarSenha(sessao, senhaAtual, codigoRecuperacao, novaSenha) {
      const resposta = await deps.api.trocarSenha(
        sessao.token,
        senhaAtual,
        normalizarCodigoRecuperacao(codigoRecuperacao),
        novaSenha,
      );
      if (!resposta.token) {
        return { sessao, codigoRecuperacao: resposta.codigoRecuperacao };
      }
      const atualizada: SessaoConta = {
        ...sessao,
        token: resposta.token,
        expiraEm: resposta.expiraEm ?? sessao.expiraEm,
      };
      await guardar(atualizada).catch(() => {});
      return { sessao: atualizada, codigoRecuperacao: resposta.codigoRecuperacao };
    },

    async sair(sessao) {
      let revogouNoServidor = true;
      try {
        await deps.api.sair(sessao.token);
      } catch (erro) {
        // 401 aqui também é sessão encerrada no servidor.
        revogouNoServidor = erro instanceof ErroConta && erro.status === 401;
      }
      await deps.armazenamento.apagar();
      return { revogouNoServidor };
    },

    async apagarConta(sessao, senhaAtual, codigoRecuperacao) {
      await deps.api.apagar(
        sessao.token,
        senhaAtual,
        normalizarCodigoRecuperacao(codigoRecuperacao),
      );
      // Conta apagada no servidor não volta por falha local: o token
      // guardado já não vale e a próxima restauração o descarta.
      const sessaoLocalRemovida = await deps.armazenamento
        .apagar()
        .then(() => true)
        .catch(() => false);
      return { sessaoLocalRemovida };
    },
  };
}
