import { trofeus, type Trofeu } from "./catalogoConquistas";
import { trofeusDaAcao, type AcaoConquista } from "./regrasConquistas";
import {
  carregarEstadoConquistas,
  salvarEstadoConquistas,
} from "./estadoConquistas";
import { lerSessaoGuardada } from "@/src/services/contaSessaoAparelho";
import { colecaoFavoritos } from "@/src/services/favoritosAparelho";
import { carregarSnapshotProgramacoes } from "@/src/services/radarProgramacoesCache";

// Desbloqueio automatico das conquistas: nada de botao manual de
// registrar. Cada acao real do app (criar/entrar na conta, favoritar,
// avaliar, criar e ativar Radar programado) chama registrarAcao e o
// trofeu correspondente entra no estado local deste aparelho, com
// celebracao na hora. Fatos que ja existiam antes desta fatia (conta
// logada, favorita salva, Radar ativo) sao reconhecidos na
// reconciliacao ao focar o Perfil ou abrir as Conquistas.
//
// Sem sinal real no aparelho, sem desbloqueio inventado: "vigilante"
// (denuncia procedente, quem sabe e o servidor) e "teimoso-do-ponto"
// (abrir a mesma parada em 7 dias, hoje nao ha esse registro local)
// continuam fechados ate existir a fonte de verdade deles.

// Fila de celebracao: um trofeu de cada vez, na ordem em que foi
// ganho. O hospedeiro global (CelebracaoConquistasHost no layout)
// mostra o primeiro da fila; fechar avanca para o proximo.
let filaCelebracao: Trofeu[] = [];
const ouvintesCelebracao = new Set<() => void>();

const avisarCelebracao = () =>
  ouvintesCelebracao.forEach((ouvinte) => ouvinte());

export function assinarCelebracoes(ouvinte: () => void): () => void {
  ouvintesCelebracao.add(ouvinte);
  return () => {
    ouvintesCelebracao.delete(ouvinte);
  };
}

export function celebracaoAtual(): Trofeu | null {
  return filaCelebracao[0] ?? null;
}

export function fecharCelebracaoAtual(): void {
  if (!filaCelebracao.length) return;
  filaCelebracao = filaCelebracao.slice(1);
  avisarCelebracao();
}

function enfileirarCelebracoes(ids: string[]): void {
  const novos = ids
    .map((id) => trofeus.find((trofeu) => trofeu.id === id))
    .filter((trofeu): trofeu is Trofeu => !!trofeu)
    .filter(
      (trofeu) => !filaCelebracao.some((atual) => atual.id === trofeu.id),
    );
  if (!novos.length) return;
  filaCelebracao = [...filaCelebracao, ...novos];
  avisarCelebracao();
}

// Escrita serializada: duas acoes quase juntas (avaliar concede
// varios trofeus, favoritar logo depois) nao se atropelam no
// carregar-salvar do estado local.
let cadeia: Promise<unknown> = Promise.resolve();

function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = cadeia.then(tarefa, tarefa);
  cadeia = resultado.catch(() => {});
  return resultado;
}

async function concederAcoes(acoes: AcaoConquista[]): Promise<string[]> {
  const estado = await carregarEstadoConquistas();
  const conquistados = [...estado.conquistados];
  const novos: string[] = [];
  for (const acao of acoes) {
    for (const id of trofeusDaAcao(acao, conquistados)) {
      conquistados.push(id);
      novos.push(id);
    }
  }
  if (!novos.length) return [];
  await salvarEstadoConquistas({ ...estado, conquistados });
  enfileirarCelebracoes(novos);
  return novos;
}

// Chamar so depois que a acao real deu certo. Falha ao salvar neste
// aparelho nao pode quebrar a acao principal (avaliar, favoritar):
// o trofeu simplesmente tenta de novo na proxima acao/reconciliacao.
export function registrarAcaoConquista(
  acao: AcaoConquista,
): Promise<string[]> {
  return enfileirar(() => concederAcoes([acao])).catch(() => []);
}

// Reconhece fatos que ja sao verdade neste aparelho: conta logada,
// pelo menos uma linha favorita e Radar programado ativo. Idempotente:
// focar o Perfil toda hora nao celebra nada de novo.
export function reconciliarConquistas(): Promise<string[]> {
  return enfileirar(async () => {
    const acoes: AcaoConquista[] = [];
    const sessao = await lerSessaoGuardada().catch(() => null);
    if (sessao) acoes.push({ tipo: "conta" });
    const criadoEm = (sessao as { criadoEm?: string } | null)?.criadoEm;
    if (criadoEm) {
      const criacao = new Date(criadoEm);
      const hoje = new Date();
      if (
        hoje.getFullYear() > criacao.getFullYear() &&
        hoje.getMonth() === criacao.getMonth() &&
        hoje.getDate() === criacao.getDate()
      ) {
        acoes.push({ tipo: "oculta", id: "aniversario-de-ponto" });
      }
    }
    await colecaoFavoritos.hidratar().catch(() => {});
    if (colecaoFavoritos.getSnapshot().linhas.length > 0) {
      acoes.push({ tipo: "favoritar" });
    }
    const programacoes = await carregarSnapshotProgramacoes().catch(
      () => null,
    );
    if (programacoes?.lista.some((item) => item.estado === "ativa")) {
      acoes.push({ tipo: "radar" });
    }
    return acoes.length ? concederAcoes(acoes) : [];
  }).catch(() => []);
}

// Sinais locais das ocultas de abrir linha. Contadores neste
// aparelho, sem rotina detalhada: so modais do dia, ids de linhas
// abertas e sentidos vistos por linha.
import AsyncStorage from "@react-native-async-storage/async-storage";

const CHAVE_SINAIS = "@noponto/conquistas-sinais-v1";

type Sinais = {
  diaModais: string;
  modaisHoje: string[];
  linhasAbertas: string[];
  sentidos: Record<string, string[]>;
};

export function registrarAberturaLinha(dados: {
  linhaId: string;
  modal: string;
  favorita: boolean;
  sentidoId?: string | null;
}): void {
  void enfileirar(async () => {
    const agora = new Date();
    const hora = agora.getHours();
    const dia = agora.toISOString().slice(0, 10);
    let sinais: Sinais = {
      diaModais: dia,
      modaisHoje: [],
      linhasAbertas: [],
      sentidos: {},
    };
    try {
      const raw = await AsyncStorage.getItem(CHAVE_SINAIS);
      if (raw) sinais = { ...sinais, ...JSON.parse(raw) };
    } catch {}
    if (sinais.diaModais !== dia) {
      sinais.diaModais = dia;
      sinais.modaisHoje = [];
    }
    const modal = dados.modal.toLowerCase();
    if (!sinais.modaisHoje.includes(modal)) sinais.modaisHoje.push(modal);
    if (!sinais.linhasAbertas.includes(dados.linhaId)) {
      sinais.linhasAbertas.push(dados.linhaId);
    }
    if (dados.sentidoId) {
      const vistos = sinais.sentidos[dados.linhaId] ?? [];
      if (!vistos.includes(dados.sentidoId)) vistos.push(dados.sentidoId);
      sinais.sentidos[dados.linhaId] = vistos;
    }
    await AsyncStorage.setItem(CHAVE_SINAIS, JSON.stringify(sinais)).catch(
      () => {},
    );
    const ids: string[] = [];
    if (dados.favorita) ids.push("nao-perde-o-bonde");
    if (modal === "barca" && hora >= 17 && hora < 19) {
      ids.push("por-do-sol-na-baia");
    }
    const seis = ["onibus", "brt", "trem", "metro", "vlt", "barca"];
    if (seis.every((m) => sinais.modaisHoje.includes(m))) {
      ids.push("dia-de-todos-os-modais");
    }
    if (hora >= 3 && hora < 4) ids.push("madrugada-no-ponto");
    if ((sinais.sentidos[dados.linhaId]?.length ?? 0) >= 2) {
      ids.push("volta-completa");
    }
    if (sinais.linhasAbertas.length >= 10) ids.push("olho-no-letreiro");
    if (ids.length) {
      await concederAcoes(ids.map((id) => ({ tipo: "oculta" as const, id })));
    }
  }).catch(() => {});
}
