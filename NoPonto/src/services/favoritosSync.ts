import { ErroConta, type FavoritosContaResposta } from "./contaApi";
import {
  lerFavoritos,
  type LinhaFavorita,
} from "./favoritos";

// Sincronização dos favoritos com a conta.
//
// Estratégia, em linguagem simples:
// - A lista local tem um dono guardado no aparelho: o nick da última
//   conta sincronizada. Sem dono (nunca sincronizou), o primeiro login
//   une os favoritos locais com os do servidor.
// - Com dono igual ao nick que entrou, vale a versão do servidor: o
//   que mudou aqui sem conexão é aplicado por diferença contra a
//   última lista sincronizada (a "base"), nunca por união cega.
// - Com dono diferente, a lista local é da conta anterior e não entra
//   na conta nova: vale a lista do servidor da conta que entrou. Os
//   favoritos da conta anterior continuam guardados nela no servidor.
// - Sair da conta não apaga os favoritos locais nem o dono. Ao entrar
//   de novo na mesma conta, as mudanças feitas sem conta são
//   reconciliadas pela base; ao entrar em outra, não misturam.
// - Conflito (409) reconcilia em três vias: resultado = lista atual do
//   servidor, menos o que a pessoa removeu aqui, mais o que ela
//   adicionou aqui. Remoção feita em outro aparelho não ressuscita,
//   porque item que só está na base e na lista local não é adição.
// - Offline, a fila é a própria lista local mais a base persistida:
//   nada se perde ao fechar o app, e a próxima conexão envia a
//   diferença. Favoritar nunca espera a rede.

export const CHAVE_FAVORITOS_SYNC = "@favoritosSyncConta.v1";

export type EstadoFavoritosSync = {
  status: "desconectado" | "sincronizando" | "sincronizado" | "pendente" | "erro";
  nick: string | null;
};

type ColecaoFavoritosSync = {
  getSnapshot: () => {
    status: "carregando" | "pronto" | "erro";
    linhas: readonly LinhaFavorita[];
  };
  subscribe: (listener: () => void) => () => void;
  hidratar: () => Promise<void>;
  substituir: (linhas: readonly LinhaFavorita[]) => void;
};

type StorageSync = {
  getItem: (chave: string) => Promise<string | null>;
  setItem: (chave: string, valor: string) => Promise<void>;
};

type ApiFavoritosSync = {
  obterFavoritos: (token: string) => Promise<FavoritosContaResposta>;
  enviarFavoritos: (
    token: string,
    versaoBase: number,
    favoritos: readonly LinhaFavorita[],
    unir?: boolean,
  ) => Promise<FavoritosContaResposta>;
};

type EstadoPersistido = {
  donoNick: string;
  versao: number;
  base: LinhaFavorita[];
  pendente: boolean;
};

function ids(linhas: readonly LinhaFavorita[]): Set<string> {
  return new Set(linhas.map((linha) => linha.linhaId));
}

function mesmaLista(
  a: readonly LinhaFavorita[],
  b: readonly LinhaFavorita[],
): boolean {
  if (a.length !== b.length) return false;
  const idsB = ids(b);
  return a.every((linha) => idsB.has(linha.linhaId));
}

// Três vias: servidor atual - remoções locais + adições locais.
export function reconciliarFavoritos(
  base: readonly LinhaFavorita[],
  local: readonly LinhaFavorita[],
  servidor: readonly LinhaFavorita[],
): LinhaFavorita[] {
  const idsBase = ids(base);
  const idsLocal = ids(local);
  const resultado = servidor.filter(
    (linha) => !idsBase.has(linha.linhaId) || idsLocal.has(linha.linhaId),
  );
  const idsResultado = ids(resultado);
  for (const linha of local) {
    if (!idsBase.has(linha.linhaId) && !idsResultado.has(linha.linhaId)) {
      resultado.push(linha);
      idsResultado.add(linha.linhaId);
    }
  }
  return resultado;
}

export function unirFavoritos(
  local: readonly LinhaFavorita[],
  servidor: readonly LinhaFavorita[],
): LinhaFavorita[] {
  const resultado = [...servidor];
  const presentes = ids(resultado);
  for (const linha of local) {
    if (!presentes.has(linha.linhaId)) {
      resultado.push(linha);
      presentes.add(linha.linhaId);
    }
  }
  return resultado;
}

function lerPersistido(bruto: string | null): EstadoPersistido | null {
  if (!bruto) return null;
  try {
    const valor = JSON.parse(bruto) as Partial<EstadoPersistido>;
    if (
      typeof valor.donoNick !== "string" ||
      !valor.donoNick ||
      typeof valor.versao !== "number" ||
      !Number.isFinite(valor.versao)
    ) {
      return null;
    }
    return {
      donoNick: valor.donoNick,
      versao: valor.versao,
      base: lerFavoritos(JSON.stringify(valor.base ?? [])),
      pendente: valor.pendente === true,
    };
  } catch {
    return null;
  }
}

export function criarSincronizadorFavoritos(deps: {
  api: ApiFavoritosSync;
  colecao: ColecaoFavoritosSync;
  storage: StorageSync;
  atrasoEnvioMs?: number;
  atrasoRetryMs?: number;
}) {
  const atrasoEnvioMs = deps.atrasoEnvioMs ?? 800;
  const atrasoRetryMs = deps.atrasoRetryMs ?? 30_000;

  let estado: EstadoFavoritosSync = { status: "desconectado", nick: null };
  const listeners = new Set<() => void>();
  let sessao: { token: string; nick: string } | null = null;
  let persistido: EstadoPersistido | null = null;
  let persistidoCarregado = false;
  let aplicandoServidor = false;
  let sincronizando: Promise<void> | null = null;
  let enviando = false;
  let ultimosIds = "";
  let timerEnvio: ReturnType<typeof setTimeout> | null = null;
  let timerRetry: ReturnType<typeof setTimeout> | null = null;
  let geracao = 0;

  const publicar = (proximo: EstadoFavoritosSync) => {
    estado = proximo;
    listeners.forEach((listener) => listener());
  };

  async function carregarPersistido(): Promise<EstadoPersistido | null> {
    if (persistidoCarregado) return persistido;
    persistidoCarregado = true;
    persistido = lerPersistido(
      await deps.storage.getItem(CHAVE_FAVORITOS_SYNC).catch(() => null),
    );
    return persistido;
  }

  async function gravarPersistido(): Promise<void> {
    if (!persistido) return;
    await deps.storage
      .setItem(CHAVE_FAVORITOS_SYNC, JSON.stringify(persistido))
      .catch(() => {});
  }

  function aplicarLista(linhas: readonly LinhaFavorita[]) {
    aplicandoServidor = true;
    try {
      deps.colecao.substituir(linhas);
    } finally {
      aplicandoServidor = false;
    }
  }

  function limparTimers() {
    if (timerEnvio) clearTimeout(timerEnvio);
    if (timerRetry) clearTimeout(timerRetry);
    timerEnvio = null;
    timerRetry = null;
  }

  // "Aguardando conexão" só quando há fila real e a falha foi de
  // rede. Erro do servidor ou de autenticação não é falta de conexão,
  // e fila vazia não fica pendente: o status vira erro e o retry
  // (quando cabe) tenta de novo sem prender a tela nesse texto.
  function falhaDeRede(erro: unknown): boolean {
    return (
      erro instanceof ErroConta &&
      (erro.codigo === "sem_conexao" || erro.status === 0)
    );
  }

  function filaPendenteReal(nick: string): boolean {
    const local = deps.colecao.getSnapshot().linhas;
    if (!persistido) return local.length > 0;
    if (persistido.donoNick !== nick) return false;
    return !mesmaLista(local, persistido.base);
  }

  async function registrarFalha(erro: unknown, nick: string): Promise<void> {
    const filaReal = filaPendenteReal(nick);
    if (
      persistido &&
      persistido.donoNick === nick &&
      persistido.pendente !== filaReal
    ) {
      persistido = { ...persistido, pendente: filaReal };
      await gravarPersistido();
    }
    publicar({
      status: falhaDeRede(erro) && filaReal ? "pendente" : "erro",
      nick,
    });
    // Sessão inválida não adianta repetir; rede e servidor, sim.
    const semSessao =
      erro instanceof ErroConta && (erro.status === 401 || erro.status === 403);
    if (!semSessao) agendarRetry();
  }

  function agendarRetry() {
    if (timerRetry || !sessao) return;
    timerRetry = setTimeout(() => {
      timerRetry = null;
      void sincronizar();
    }, atrasoRetryMs);
    timerRetry.unref?.();
  }

  // Envia a lista desejada; num 409 reconcilia contra a lista atual e
  // tenta de novo, no máximo três vezes, sem ressuscitar removido.
  async function enviarComReconciliacao(
    token: string,
    versaoBase: number,
    desejada: LinhaFavorita[],
    base: readonly LinhaFavorita[],
    unir: boolean,
  ): Promise<FavoritosContaResposta> {
    let versao = versaoBase;
    let lista = desejada;
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        return await deps.api.enviarFavoritos(
          token,
          versao,
          lista,
          unir && tentativa === 0,
        );
      } catch (erro) {
        if (!(erro instanceof ErroConta) || erro.status !== 409) throw erro;
        const atual =
          erro.favoritosAtuais ?? (await deps.api.obterFavoritos(token));
        lista = unir
          ? unirFavoritos(lista, atual.favoritos)
          : reconciliarFavoritos(base, lista, atual.favoritos);
        versao = atual.versao;
      }
    }
    throw new ErroConta(
      "Os favoritos mudaram em outro aparelho. Tente de novo em instantes.",
      { codigo: "versao_desatualizada", status: 409 },
    );
  }

  async function concluirSync(
    resposta: FavoritosContaResposta,
    nick: string,
    localUsada?: readonly LinhaFavorita[],
  ): Promise<void> {
    const atual = deps.colecao.getSnapshot().linhas;
    // Mudança feita enquanto a rede respondia não é sobrescrita: ela
    // fica na lista local, marcada pendente para a próxima rodada.
    const mudouDurante =
      localUsada !== undefined && !mesmaLista(atual, localUsada);
    persistido = {
      donoNick: nick,
      versao: resposta.versao,
      base: resposta.favoritos,
      pendente: mudouDurante,
    };
    await gravarPersistido();
    if (mudouDurante && localUsada) {
      aplicarLista(
        reconciliarFavoritos(localUsada, atual, resposta.favoritos),
      );
      publicar({ status: "sincronizando", nick });
      agendarEnvio();
      return;
    }
    aplicarLista(resposta.favoritos);
    publicar({ status: "sincronizado", nick });
  }

  async function sincronizarInterno(
    unirLocais: boolean,
    minhaGeracao: number,
  ): Promise<void> {
    if (!sessao) return;
    const { token, nick } = sessao;
    publicar({ status: "sincronizando", nick });
    await deps.colecao.hidratar();
    if (deps.colecao.getSnapshot().status !== "pronto") {
      publicar({ status: "erro", nick });
      agendarRetry();
      return;
    }
    const anterior = await carregarPersistido();
    const servidor = await deps.api.obterFavoritos(token);
    if (minhaGeracao !== geracao) return;
    const local = [...deps.colecao.getSnapshot().linhas];

    const mesmoDono = anterior?.donoNick === nick;
    if (!anterior || unirLocais) {
      // Primeiro login (ou conta recém-criada): une local e servidor.
      const unida = unirFavoritos(local, servidor.favoritos);
      const resposta = mesmaLista(unida, servidor.favoritos)
        ? servidor
        : await enviarComReconciliacao(
            token,
            servidor.versao,
            unida,
            servidor.favoritos,
            true,
          );
      if (minhaGeracao !== geracao) return;
      await concluirSync(resposta, nick, local);
      return;
    }

    if (!mesmoDono) {
      // Lista local é de outra conta: não mistura. Vale o servidor.
      await concluirSync(servidor, nick);
      return;
    }

    const desejada = reconciliarFavoritos(
      anterior.base,
      local,
      servidor.favoritos,
    );
    const resposta = mesmaLista(desejada, servidor.favoritos)
      ? servidor
      : await enviarComReconciliacao(
          token,
          servidor.versao,
          desejada,
          anterior.base,
          false,
        );
    if (minhaGeracao !== geracao) return;
    await concluirSync(resposta, nick, local);
  }

  function sincronizar(unirLocais = false): Promise<void> {
    if (!sessao) return Promise.resolve();
    if (sincronizando) {
      // Não perde o pedido: roda de novo quando a rodada atual acabar.
      return sincronizando.then(() => sincronizar(unirLocais));
    }
    const minhaGeracao = geracao;
    sincronizando = sincronizarInterno(unirLocais, minhaGeracao)
      .catch(async (erro) => {
        if (minhaGeracao !== geracao || !sessao) return;
        await registrarFalha(erro, sessao.nick);
      })
      .finally(() => {
        sincronizando = null;
      });
    return sincronizando;
  }

  function agendarEnvio() {
    if (!sessao || timerEnvio) return;
    timerEnvio = setTimeout(() => {
      timerEnvio = null;
      void enviarMudancasLocais();
    }, atrasoEnvioMs);
    timerEnvio.unref?.();
  }

  // Favoritar/desfavoritar logado: envia a lista local com a versão
  // conhecida, sem bloquear a interface.
  async function enviarMudancasLocais(): Promise<void> {
    if (!sessao) return;
    const { token, nick } = sessao;
    const anterior = await carregarPersistido();
    if (!anterior || anterior.donoNick !== nick) {
      await sincronizar();
      return;
    }
    const local = [...deps.colecao.getSnapshot().linhas];
    if (mesmaLista(local, anterior.base)) {
      // Nada para enviar: desfazer a mudança (ou uma marca pendente
      // antiga sem fila) não deixa o status preso em aguardando.
      if (anterior.pendente) {
        persistido = { ...anterior, pendente: false };
        await gravarPersistido();
      }
      publicar({ status: "sincronizado", nick });
      return;
    }
    publicar({ status: "sincronizando", nick });
    enviando = true;
    try {
      const resposta = await enviarComReconciliacao(
        token,
        anterior.versao,
        local,
        anterior.base,
        false,
      );
      if (!sessao || sessao.nick !== nick) return;
      await concluirSync(resposta, nick, local);
    } catch (erro) {
      if (!sessao || sessao.nick !== nick) return;
      await registrarFalha(erro, nick);
    } finally {
      enviando = false;
    }
  }

  deps.colecao.subscribe(() => {
    const snapshot = deps.colecao.getSnapshot();
    if (snapshot.status !== "pronto") return;
    // A coleção também publica salvamento; só mudança de lista conta.
    const idsAtuais = snapshot.linhas.map((linha) => linha.linhaId).join("|");
    if (idsAtuais === ultimosIds) return;
    ultimosIds = idsAtuais;
    if (aplicandoServidor || !sessao) return;
    // Mudança durante sync/envio é detectada ao concluir a rodada.
    if (sincronizando || enviando) return;
    // Marca pendente já na mudança, para fechar o app não perder a fila.
    if (persistido && persistido.donoNick === sessao.nick && !persistido.pendente) {
      persistido = { ...persistido, pendente: true };
      void gravarPersistido();
    }
    publicar({ status: "sincronizando", nick: sessao.nick });
    agendarEnvio();
  });

  return {
    getEstado: () => estado,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // unirLocais: conta recém-criada aproveita os favoritos do aparelho.
    conectar(token: string, nick: string, opcoes: { unirLocais?: boolean } = {}) {
      geracao++;
      limparTimers();
      sessao = { token, nick };
      return sincronizar(opcoes.unirLocais === true);
    },
    // Sair não apaga favoritos locais nem o dono da lista.
    desconectar() {
      geracao++;
      limparTimers();
      sessao = null;
      publicar({ status: "desconectado", nick: null });
    },
    // Retomada imediata (abrir o Perfil, voltar ao primeiro plano,
    // rede voltou): cancela o retry agendado e tenta agora.
    sincronizarAgora: () => {
      if (timerRetry) {
        clearTimeout(timerRetry);
        timerRetry = null;
      }
      return sincronizar();
    },
  };
}

export type SincronizadorFavoritos = ReturnType<
  typeof criarSincronizadorFavoritos
>;
