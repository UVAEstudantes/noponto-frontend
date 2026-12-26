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
