import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  adotarContaTrocada,
  CHAVE_BANNER_PERFIL,
  CHAVE_COR_BANNER_PERFIL,
  adotarRespostaConquistas,
  conquistasContaApi,
  ehBannerServidorId,
  ehCorBannerServidorId,
  ErroConquistasConta,
  montarPedidoSincronizacao,
  type BannerPerfilServidorId,
  type BaseSincronizacaoConquistas,
  type CorBannerPerfilServidorId,
  type MinhasConquistasServidor,
  type PedidoSincronizarConquistas,
  type RaridadeItemServidor,
} from "@/src/services/conquistasConta";
import { lerSessaoGuardada } from "@/src/services/contaSessaoAparelho";
import {
  carregarEstadoConquistas,
  salvarEstadoConquistas,
  VERSAO_CELEBRACAO_VISTA,
} from "./estadoConquistas";

// Sincronização das conquistas com a conta. Quem chama: entrar ou
// criar conta, abrir o Perfil, abrir as Conquistas, ganhar uma
// conquista e mudar destaque/banner/cor. Todas as chamadas caem
// na mesma fila serializada e repetição idêntica em sequência é
// pulada, então focar a tela várias vezes não vira enxurrada.
//
// Falha nunca perde progresso: offline, servidor ainda sem o
// deploy das conquistas (404) ou erro qualquer mantém o estado
// local como está, marca pendente e a próxima chamada tenta de
// novo. A resposta do servidor (já unida) é adotada por cima do
// cache local sem apagar id que ele ignorou.

export type StatusSincronizacaoConquistas =
  | "sem-conta"
  | "sincronizando"
  | "sincronizado"
  | "pendente"
  | "indisponivel";

export type EstadoSincronizacaoConquistas = {
  status: StatusSincronizacaoConquistas;
  // Último estado confirmado pelo servidor (XP/nível/raridades
  // dele); null enquanto nunca sincronizou neste aparelho.
  servidor: MinhasConquistasServidor | null;
  // Raridade do catálogo inteiro (GET público), por id.
  raridadePorId: Record<string, RaridadeItemServidor>;
  raridadeStatus: string | null;
};

const CHAVE_SYNC = "@noponto/conquistas-sync-v1";

let estadoSync: EstadoSincronizacaoConquistas = {
  status: "sem-conta",
  servidor: null,
  raridadePorId: {},
  raridadeStatus: null,
};
const assinantes = new Set<() => void>();

export function estadoSincronizacaoConquistas(): EstadoSincronizacaoConquistas {
  return estadoSync;
}

export function assinarSincronizacaoConquistas(
  ouvinte: () => void,
): () => void {
  assinantes.add(ouvinte);
  return () => {
    assinantes.delete(ouvinte);
  };
}

function publicarSync(
  mudanca: Partial<EstadoSincronizacaoConquistas>,
): void {
  estadoSync = { ...estadoSync, ...mudanca };
  assinantes.forEach((ouvinte) => ouvinte());
}

// Banner/cor adotados do servidor (ou escolhidos aqui) avisam quem
// mostra o card do perfil, sem precisar remontar a tela.
const assinantesBanner = new Set<
  (banner: BannerPerfilServidorId, cor: CorBannerPerfilServidorId) => void
>();

export function assinarBannerCorPerfil(
  ouvinte: (
    banner: BannerPerfilServidorId,
    cor: CorBannerPerfilServidorId,
  ) => void,
): () => void {
  assinantesBanner.add(ouvinte);
  return () => {
    assinantesBanner.delete(ouvinte);
  };
}

function avisarBannerCor(
  banner: BannerPerfilServidorId,
  cor: CorBannerPerfilServidorId,
): void {
  assinantesBanner.forEach((ouvinte) => ouvinte(banner, cor));
}

async function lerBase(): Promise<BaseSincronizacaoConquistas | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_SYNC);
    if (!bruto) return null;
    const valor = JSON.parse(bruto) as Partial<BaseSincronizacaoConquistas>;
    if (typeof valor.donoNick !== "string" || !valor.donoNick) return null;
    return {
      donoNick: valor.donoNick,
      destaque: Array.isArray(valor.destaque)
        ? valor.destaque.filter(
            (id): id is string => typeof id === "string",
          )
        : [],
      banner: ehBannerServidorId(valor.banner) ? valor.banner : "baia",
      corBanner: ehCorBannerServidorId(valor.corBanner)
        ? valor.corBanner
        : "dourado",
    };
  } catch {
    return null;
  }
}

async function gravarBase(
  base: BaseSincronizacaoConquistas,
): Promise<void> {
  await AsyncStorage.setItem(CHAVE_SYNC, JSON.stringify(base)).catch(
    () => {},
  );
}

async function lerBannerCorLocal(): Promise<{
  banner: BannerPerfilServidorId | null;
  cor: CorBannerPerfilServidorId | null;
}> {
  const [banner, cor] = await Promise.all([
    AsyncStorage.getItem(CHAVE_BANNER_PERFIL).catch(() => null),
    AsyncStorage.getItem(CHAVE_COR_BANNER_PERFIL).catch(() => null),
  ]);
  return {
    banner: ehBannerServidorId(banner) ? banner : null,
    cor: ehCorBannerServidorId(cor) ? cor : null,
  };
}

// Fila unica da sincronizacao: escolha de banner/cor, ganho,
// destaque e abertura de tela entram na mesma ordem, entao uma
// resposta antiga nunca desfaz uma escolha feita com a
// sincronizacao em voo.
let cadeia: Promise<unknown> = Promise.resolve();

function enfileirarSync(tarefa: () => Promise<void>): Promise<void> {
  const resultado = cadeia.then(tarefa, tarefa);
  cadeia = resultado.catch(() => {});
  return resultado.catch(() => {});
}

function mesmaListaIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

// Escolha de banner/cor feita neste aparelho: grava nas chaves de
// sempre, avisa os cards e sincroniza com a conta (se houver).
// Sem conta ou offline, fica a escolha local e a próxima
// sincronização manda, porque ela difere da base confirmada.
export function registrarEscolhaBannerCor(dados: {
  banner?: BannerPerfilServidorId;
  cor?: CorBannerPerfilServidorId;
}): void {
  void enfileirarSync(async () => {
    if (dados.banner) {
      await AsyncStorage.setItem(CHAVE_BANNER_PERFIL, dados.banner).catch(
        () => {},
      );
    }
    if (dados.cor) {
      await AsyncStorage.setItem(
        CHAVE_COR_BANNER_PERFIL,
        dados.cor,
      ).catch(() => {});
    }
    const atual = await lerBannerCorLocal();
    avisarBannerCor(atual.banner ?? "baia", atual.cor ?? "dourado");
    await sincronizarUmaVez();
  });
}

async function adotarServidor(dados: {
  nick: string;
  servidor: MinhasConquistasServidor;
  trocouConta: boolean;
  // Pedido que gerou esta resposta e base anterior: servem para
  // reconhecer mudanca local feita com a sincronizacao em voo
  // (destaque/banner/cor tocados enquanto o PUT viajava). Essa
  // mudanca nao e desfeita pela resposta antiga; ela difere da
  // base nova e a sincronizacao ja enfileirada pela mudanca a
  // manda em seguida.
  pedido?: PedidoSincronizarConquistas;
  baseAnterior?: BaseSincronizacaoConquistas | null;
}): Promise<void> {
  const { nick, servidor, trocouConta, pedido, baseAnterior } = dados;
  const local = await carregarEstadoConquistas();
  const adotado = trocouConta
    ? adotarContaTrocada({
        servidor,
        versaoCelebracaoVista: VERSAO_CELEBRACAO_VISTA,
      })
    : adotarRespostaConquistas({
        local,
        servidor,
        versaoCelebracaoVista: VERSAO_CELEBRACAO_VISTA,
      });
  if (!trocouConta && pedido) {
    const destaqueEsperado =
      pedido.destaque ?? baseAnterior?.destaque ?? [];
    if (!mesmaListaIds(local.destaque, destaqueEsperado)) {
      adotado.destaque = local.destaque
        .filter((id) => adotado.conquistados.includes(id))
        .slice(0, 3);
    }
  }
  await salvarEstadoConquistas(adotado, {
    filaExplicita: true,
    substituir: trocouConta,
  });
  // Banner/cor do servidor viram a escolha local: é o que outro
  // aparelho escolheu, ou a confirmação do que este mandou. Se a
  // escolha local mudou com o PUT em voo, ela fica e vai na
  // sincronização seguinte.
  const bannerCorAtual = await lerBannerCorLocal();
  const bannerEsperado = pedido
    ? (pedido.banner ?? baseAnterior?.banner ?? null)
    : null;
  const corEsperada = pedido
    ? (pedido.corBanner ?? baseAnterior?.corBanner ?? null)
    : null;
  const bannerFinal =
    !trocouConta &&
    bannerCorAtual.banner &&
    bannerCorAtual.banner !== bannerEsperado
      ? bannerCorAtual.banner
      : servidor.banner;
  const corFinal =
    !trocouConta &&
    bannerCorAtual.cor &&
    bannerCorAtual.cor !== corEsperada
      ? bannerCorAtual.cor
      : servidor.corBanner;
  await Promise.all([
    AsyncStorage.setItem(CHAVE_BANNER_PERFIL, bannerFinal).catch(() => {}),
    AsyncStorage.setItem(CHAVE_COR_BANNER_PERFIL, corFinal).catch(() => {}),
  ]);
  avisarBannerCor(bannerFinal, corFinal);
  await gravarBase({
    donoNick: nick,
    destaque: servidor.destaque,
    banner: servidor.banner,
    corBanner: servidor.corBanner,
  });
  const raridadePorId = { ...estadoSync.raridadePorId };
  for (const conquista of servidor.conquistadas) {
    raridadePorId[conquista.id] = {
      id: conquista.id,
      percentual: conquista.raridade.percentual,
      faixa: conquista.raridade.faixa,
    };
  }
  publicarSync({
    status: "sincronizado",
    servidor,
    raridadePorId,
  });
}

let ultimoPedidoConfirmado = "";
let ultimoSucessoEm = 0;

async function sincronizarUmaVez(): Promise<void> {
  const sessao = await lerSessaoGuardada().catch(() => null);
  if (!sessao) {
    publicarSync({ status: "sem-conta" });
    return;
  }
  publicarSync({ status: "sincronizando" });
  try {
    const base = await lerBase();
    if (base && base.donoNick !== sessao.nick) {
      // Conta trocou neste aparelho: nada do estado local (da
      // conta anterior) entra na conta nova. Busca o dela e
      // adota; se falhar, mantém o local e tenta depois, sem
      // mandar nada para a conta errada.
      const servidor = await conquistasContaApi.obter(sessao.token);
      await adotarServidor({ nick: sessao.nick, servidor, trocouConta: true });
      ultimoPedidoConfirmado = "";
      ultimoSucessoEm = Date.now();
      return;
    }
    const [local, bannerCor] = await Promise.all([
      carregarEstadoConquistas(),
      lerBannerCorLocal(),
    ]);
    const pedido = montarPedidoSincronizacao({
      estado: local,
      bannerLocal: bannerCor.banner,
      corBannerLocal: bannerCor.cor,
      base,
    });
    // Mesmo pedido confirmado há poucos segundos (foco repetido,
    // reconciliação + ganho juntos): pula a repetição imediata.
    // Mudança local muda o pedido e sincroniza na hora, e abrir
    // o Perfil depois dessa janela busca o que outro aparelho
    // mudou.
    const assinatura = JSON.stringify(pedido);
    if (
      assinatura === ultimoPedidoConfirmado &&
      Date.now() - ultimoSucessoEm < 5000
    ) {
      publicarSync({ status: "sincronizado" });
      return;
    }
    const servidor = await conquistasContaApi.sincronizar(
      sessao.token,
      pedido,
    );
    await adotarServidor({
      nick: sessao.nick,
      servidor,
      trocouConta: false,
      pedido,
      baseAnterior: base,
    });
    ultimoPedidoConfirmado = assinatura;
    ultimoSucessoEm = Date.now();
  } catch (falha) {
    // Fallback honesto: o estado local continua valendo inteiro.
    // 404/405/5xx/sem conexão = servidor ainda sem as conquistas
    // ou fora do ar; o resto (401, 429) é pendente para tentar
    // de novo na próxima abertura/ganho/mudança.
    publicarSync({
      status:
        falha instanceof ErroConquistasConta && falha.indisponivel
          ? "indisponivel"
          : "pendente",
    });
  }
}

export function sincronizarConquistasConta(): Promise<void> {
  return enfileirarSync(sincronizarUmaVez);
}

// Raridade pública do catálogo inteiro, para a tela mostrar
// também nas ainda não desbloqueadas. Sem login. Falha mantém o
// que já tinha (ou o "ainda medindo" de sempre).
export function carregarRaridadesConquistas(): Promise<void> {
  return conquistasContaApi
    .raridades()
    .then((raridades) => {
      const raridadePorId = { ...estadoSync.raridadePorId };
      for (const item of raridades.conquistas) {
        raridadePorId[item.id] = item;
      }
      publicarSync({
        raridadePorId,
        raridadeStatus: raridades.status,
      });
    })
    .catch(() => {});
}
