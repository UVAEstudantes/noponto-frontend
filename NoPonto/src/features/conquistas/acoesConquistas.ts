import { trofeus, type Trofeu } from "./catalogoConquistas";
import {
  trofeusDaAcao,
  trofeusDeAberturaDeLinhas,
  trofeusDeCompartilhamentos,
  trofeusDeFavoritas,
  trofeusDeRadaresAtivos,
  type AcaoConquista,
} from "./regrasConquistas";
import {
  carregarEstadoConquistas,
  estadoConquistasAtual,
  salvarEstadoConquistas,
  VERSAO_CELEBRACAO_VISTA,
} from "./estadoConquistas";
import { lerSessaoGuardada } from "@/src/services/contaSessaoAparelho";
import { sincronizarConquistasConta } from "./sincronizarConquistas";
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
  const id = estadoConquistasAtual().celebrar[0];
  return trofeus.find((trofeu) => trofeu.id === id) ?? null;
}

// Fechar so tira da fila o trofeu que estava na tela. Sem o id, um
// toque duplo no "Boa!" (ou o voltar do Android junto do toque)
// enfileirava dois fechamentos e o segundo drenava a proxima
// celebracao sem ela aparecer. O id esperado trava isso: fechamento
// repetido do mesmo trofeu e ignorado, e se a cabeca da fila ja
// mudou, nada e removido.
let fechandoCelebracaoId: string | null = null;

export function fecharCelebracaoAtual(idEsperado?: string): void {
  const id = idEsperado ?? estadoConquistasAtual().celebrar[0];
  if (!id || fechandoCelebracaoId === id) return;
  fechandoCelebracaoId = id;
  void enfileirar(async () => {
    try {
      const estado = await carregarEstadoConquistas();
      if (estado.celebrar[0] !== id) return;
      await salvarEstadoConquistas(
        {
          ...estado,
          celebrar: estado.celebrar.slice(1),
          // Fechou uma celebracao exibida: grava a versao atual da
          // marca e a reapresentacao unica para. O resto da fila
          // continua persistido, um de cada vez.
          celebracaoVista: true,
          celebracaoVistaVersao: VERSAO_CELEBRACAO_VISTA,
        },
        { filaExplicita: true },
      );
      avisarCelebracao();
    } finally {
      if (fechandoCelebracaoId === id) fechandoCelebracaoId = null;
    }
  }).catch(() => {});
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

const idsDoCatalogo = new Set(trofeus.map((trofeu) => trofeu.id));

async function concederAcoes(acoes: AcaoConquista[]): Promise<string[]> {
  const estado = await carregarEstadoConquistas();
  const conquistados = [...estado.conquistados];
  const novos: string[] = [];
  for (const acao of acoes) {
    for (const id of trofeusDaAcao(acao, conquistados)) {
      // Id fora do catalogo (erro de digitacao numa regra) nao vira
      // conquista fantasma: o estado normalizado descartaria o id e
      // a celebracao nunca apareceria, sem sinal nenhum do erro.
      if (!idsDoCatalogo.has(id)) continue;
      conquistados.push(id);
      novos.push(id);
    }
  }
  if (!novos.length) return [];
  // Concede e enfileira a celebracao no mesmo salvamento: nada se
  // perde se o app fechar antes de a pessoa ver. O aviso vai depois
  // do salvamento, com a fila ja no estado compartilhado, para o
  // hospedeiro mostrar na hora.
  await salvarEstadoConquistas({
    ...estado,
    conquistados,
    celebrar: [...new Set([...estado.celebrar, ...novos])],
  });
  avisarCelebracao();
  // Ganhou conquista: sincroniza com a conta sem esperar abrir o
  // Perfil. Sem conta/offline, fica local e a proxima chamada
  // (login, perfil, outro ganho) manda tudo junto.
  void sincronizarConquistasConta();
  return novos;
}

// Chamar so depois que a acao real deu certo. Falha ao salvar neste
// aparelho nao pode quebrar a acao principal (avaliar, favoritar):
// o trofeu simplesmente tenta de novo na proxima acao/reconciliacao.
export function registrarAcaoConquista(
  acao: AcaoConquista,
): Promise<string[]> {
  return enfileirar(async () => {
    const extras = await progressoDaAcao(acao).catch(() => [] as string[]);
    return concederAcoes([
      acao,
      ...extras.map((id) => ({ tipo: "oculta" as const, id })),
    ]);
  }).catch(() => []);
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
    const totalFavoritas = colecaoFavoritos.getSnapshot().linhas.length;
    if (totalFavoritas > 0) {
      acoes.push({ tipo: "favoritar" });
      // Comuns por contagem: quem ja tinha as favoritas antes
      // desta fatia recebe na reconciliacao, sem precisar
      // favoritar de novo.
      for (const id of trofeusDeFavoritas(totalFavoritas)) {
        acoes.push({ tipo: "oculta", id });
      }
    }
    const programacoes = await carregarSnapshotProgramacoes().catch(
      () => null,
    );
    const radaresAtivos =
      programacoes?.lista.filter((item) => item.estado === "ativa")
        .length ?? 0;
    if (radaresAtivos > 0) {
      acoes.push({ tipo: "radar" });
      for (const id of trofeusDeRadaresAtivos(radaresAtivos)) {
        acoes.push({ tipo: "oculta", id });
      }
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
    // Comuns visiveis da mesma abertura: primeira linha, 25
    // diferentes e 3 modais no dia, com a meta no catalogo.
    ids.push(
      ...trofeusDeAberturaDeLinhas({
        linhasDiferentes: sinais.linhasAbertas.length,
        modaisHoje: sinais.modaisHoje.length,
      }),
    );
    if (ids.length) {
      await concederAcoes(ids.map((id) => ({ tipo: "oculta" as const, id })));
    }
  }).catch(() => {});
}

// Progresso das conquistas novas: escada de avaliacoes com teto
// diario, fiel a um modal, tema, tutorial e feriados no Radar.
type Progresso = {
  avaliados: Record<string, string>; // alvo -> modal
  diaAvaliacoes: string;
  avaliacoesHoje: number;
  trocasTema: number;
  tutoriais: number;
  compartilhamentos: number;
};
const CHAVE_PROGRESSO = "@noponto/conquistas-progresso-v1";
const ESCADA: [number, string][] = [
  [5, "olho-vivo"], [10, "fiscal-de-linha"], [25, "arquivo-vivo"],
  [50, "cronista-do-ponto"], [100, "lenda-das-avaliações"],
];
const FIEL: Record<string, string> = {
  onibus: "busologo", brt: "fiel-da-faixa", trem: "ferroviario-de-coracao",
  vlt: "carioca-do-trilho", metro: "toupeira-oficial", barca: "marinheiro-de-baia",
};
async function lerProgresso(): Promise<Progresso> {
  const base: Progresso = { avaliados: {}, diaAvaliacoes: "", avaliacoesHoje: 0, trocasTema: 0, tutoriais: 0, compartilhamentos: 0 };
  try {
    const raw = await AsyncStorage.getItem(CHAVE_PROGRESSO);
    return raw ? { ...base, ...JSON.parse(raw) } : base;
  } catch { return base; }
}
function feriadoDeHoje(agora = new Date()): string | null {
  const ano = agora.getFullYear(), mes = agora.getMonth() + 1, dia = agora.getDate();
  if (mes === 12 && dia === 25) return `feriado-natal-${ano}`;
  if (mes === 1 && dia === 1) return `feriado-ano-novo-${ano}`;
  if (mes === 6 && dia === 24) return `feriado-sao-joao-${ano}`;
  if (mes === 9 && dia === 7) return `feriado-independencia-${ano}`;
  // Terca de Carnaval: 47 dias antes do domingo de Pascoa (Computus).
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mesPascoa = Math.floor((h + l - 7 * m + 114) / 31);
  const diaPascoa = ((h + l - 7 * m + 114) % 31) + 1;
  const carnaval = new Date(ano, mesPascoa - 1, diaPascoa - 47);
  if (carnaval.getMonth() === agora.getMonth() && carnaval.getDate() === dia) {
    return `feriado-carnaval-${ano}`;
  }
  return null;
}
async function progressoDaAcao(acao: AcaoConquista): Promise<string[]> {
  const ids: string[] = [];
  if (acao.tipo === "radar") {
    const feriado = feriadoDeHoje();
    if (feriado) ids.push(feriado);
    // Dose dupla e guardiao da rotina contam os Radares ativos
    // de verdade no snapshot, nao quantas vezes a acao disparou.
    const programacoes = await carregarSnapshotProgramacoes().catch(
      () => null,
    );
    const ativos =
      programacoes?.lista.filter((item) => item.estado === "ativa")
        .length ?? 0;
    ids.push(...trofeusDeRadaresAtivos(ativos));
    return ids;
  }
  if (acao.tipo === "favoritar") {
    await colecaoFavoritos.hidratar().catch(() => {});
    return trofeusDeFavoritas(colecaoFavoritos.getSnapshot().linhas.length);
  }
  if (
    acao.tipo !== "avaliar" &&
    acao.tipo !== "tema" &&
    acao.tipo !== "tutorial" &&
    acao.tipo !== "compartilhar"
  )
    return ids;
  const prog = await lerProgresso();
  const hoje = new Date().toISOString().slice(0, 10);
  if (acao.tipo === "tema") {
    prog.trocasTema += 1;
    if (prog.trocasTema >= 20) ids.push("interruptor-cansado");
  } else if (acao.tipo === "tutorial") {
    prog.tutoriais += 1;
    if (prog.tutoriais >= 5) ids.push("repetente-voluntario");
  } else if (acao.tipo === "compartilhar") {
    prog.compartilhamentos = (prog.compartilhamentos ?? 0) + 1;
    ids.push(...trofeusDeCompartilhamentos(prog.compartilhamentos));
  } else if (acao.nova && acao.publicada && acao.alvoId) {
    const chave = `${acao.tipoAlvo ?? "linha"}:${acao.alvoId}`;
    if (!(chave in prog.avaliados)) {
      if (prog.diaAvaliacoes !== hoje) { prog.diaAvaliacoes = hoje; prog.avaliacoesHoje = 0; }
      // Teto diario anti-farm: so 5 alvos novos por dia contam.
      if (prog.avaliacoesHoje < 5) {
        prog.avaliacoesHoje += 1;
        prog.avaliados[chave] = (acao.modal ?? "").toLowerCase();
        const total = Object.keys(prog.avaliados).length;
        for (const [meta, id] of ESCADA) if (total >= meta) ids.push(id);
        const modais = Object.values(prog.avaliados).filter(Boolean);
        const unico = modais[0];
        if (unico && modais.length >= 5 && modais.every((m) => m === unico) && FIEL[unico]) {
          ids.push(FIEL[unico]);
        }
      }
    }
  }
  await AsyncStorage.setItem(CHAVE_PROGRESSO, JSON.stringify(prog)).catch(() => {});
  return ids;
}
