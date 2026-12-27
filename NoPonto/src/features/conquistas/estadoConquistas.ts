import AsyncStorage from "@react-native-async-storage/async-storage";
import { trofeus } from "./catalogoConquistas";

// Estado local das conquistas, neste aparelho: cache da conta
// quando ha login (a sincronizacao adota a resposta unida do
// servidor por cima daqui) e fonte inteira quando nao ha conta
// ou o servidor nao responde. Nada aqui se perde por falha de
// rede: o que foi ganho offline sincroniza na proxima chamada.
export const CHAVE_CONQUISTAS = "@noponto/conquistas-v1";
export const MAX_DESTAQUE = 3;

// Versao da marca "celebracao ja vista". A versao 1 era o booleano
// celebracaoVista: ele era gravado ao fechar a primeira celebracao,
// mas a janela podia nunca ter aparecido de verdade (Modal atras de
// outra janela, apresentacao recusada com outra janela aberta,
// toque duplo drenando a fila). Quem esta abaixo da versao atual
// reapresenta os conquistados uma unica vez, na fila persistida;
// fechar uma celebracao exibida grava a versao atual e a
// reapresentacao nao volta. Subir este numero e o jeito controlado
// de reapresentar de novo se um dia precisar.
export const VERSAO_CELEBRACAO_VISTA = 2;

export type EstadoConquistas = {
  conquistados: string[];
  destaque: string[];
  // Pendentes de celebrar, persistidos junto com a concessao: se o
  // app fechar ou outra janela estiver na frente, a celebracao
  // aparece na proxima abertura em vez de se perder.
  celebrar: string[];
  // Marca antiga (versao 1), mantida so para ler estado ja salvo e
  // para uma eventual volta de versao do app nao re-celebrar tudo.
  celebracaoVista?: boolean;
  celebracaoVistaVersao?: number;
};

export const estadoVazio: EstadoConquistas = {
  conquistados: [],
  destaque: [],
  celebrar: [],
};

const idsValidos = new Set(trofeus.map((t) => t.id));

function versaoVistaDe(v: Partial<EstadoConquistas>): number {
  if (typeof v.celebracaoVistaVersao === "number") {
    return Math.max(0, Math.floor(v.celebracaoVistaVersao));
  }
  return v.celebracaoVista ? 1 : 0;
}

export function normalizarEstado(value: unknown): EstadoConquistas {
  if (!value || typeof value !== "object") return { ...estadoVazio };
  const v = value as Partial<EstadoConquistas>;
  const conquistados = Array.isArray(v.conquistados)
    ? [...new Set(v.conquistados.filter((id) => idsValidos.has(id)))]
    : [];
  const destaque = Array.isArray(v.destaque)
    ? [...new Set(v.destaque.filter((id) => conquistados.includes(id)))].slice(
        0,
        MAX_DESTAQUE,
      )
    : [];
  // Abaixo da versao atual da marca, a fila semeia os ja
  // conquistados (uma vez: fechar a primeira exibida grava a versao
  // atual e o resto da fila continua persistido). Na versao atual,
  // so entra na fila quem foi concedido depois, via celebrar salvo.
  const versao = versaoVistaDe(v);
  const filaSalva = Array.isArray(v.celebrar)
    ? v.celebrar.filter((id) => conquistados.includes(id))
    : [];
  const celebrar =
    versao >= VERSAO_CELEBRACAO_VISTA
      ? [...new Set(filaSalva)]
      : [...new Set([...filaSalva, ...conquistados])];
  return {
    conquistados,
    destaque,
    celebrar,
    celebracaoVista: versao >= VERSAO_CELEBRACAO_VISTA,
    celebracaoVistaVersao: versao,
  };
}

// Loja compartilhada do estado: quem salva (tela de conquistas,
// desbloqueio automatico) avisa quem mostra (Perfil, card publico),
// sem precisar fechar e abrir o app nem remontar a tela. O Perfil
// fica congelado fora de foco (freezeOnBlur); ao voltar, o render
// ja pega o estado novo daqui, e o useFocusEffect recarrega do
// armazenamento por cima para cobrir qualquer escrita externa.
let estadoAtual: EstadoConquistas = { ...estadoVazio };
const assinantes = new Set<() => void>();

// Celebracoes fechadas nesta sessao: uma leitura ou um salvamento
// velho (foto do estado de antes do fechamento) nao pode ressuscitar
// na fila quem a pessoa acabou de ver e fechar.
const fechadasNaSessao = new Set<string>();

export function estadoConquistasAtual(): EstadoConquistas {
  return estadoAtual;
}

export function assinarEstadoConquistas(ouvinte: () => void): () => void {
  assinantes.add(ouvinte);
  return () => {
    assinantes.delete(ouvinte);
  };
}

function semFechadasNaSessao(estado: EstadoConquistas): EstadoConquistas {
  if (!fechadasNaSessao.size) return estado;
  return {
    ...estado,
    celebrar: estado.celebrar.filter((id) => !fechadasNaSessao.has(id)),
  };
}

function publicarEstado(estado: EstadoConquistas): EstadoConquistas {
  const normalizado = semFechadasNaSessao(normalizarEstado(estado));
  const mudou =
    JSON.stringify(normalizado) !== JSON.stringify(estadoAtual);
  estadoAtual = normalizado;
  if (mudou) assinantes.forEach((ouvinte) => ouvinte());
  return estadoAtual;
}

// Leitura e escrita serializadas na mesma cadeia: uma leitura que
// comecou antes de uma concessao nao termina depois dela publicando
// a foto velha (fila vazia) por cima da fila nova, que era um jeito
// de a celebracao sumir sem aparecer ate a proxima abertura.
let cadeiaEstado: Promise<unknown> = Promise.resolve();

function enfileirarEstado<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = cadeiaEstado.then(tarefa, tarefa);
  cadeiaEstado = resultado.catch(() => {});
  return resultado;
}

export function carregarEstadoConquistas(): Promise<EstadoConquistas> {
  return enfileirarEstado(async () => {
    try {
      const raw = await AsyncStorage.getItem(CHAVE_CONQUISTAS);
      return publicarEstado(
        normalizarEstado(raw === null ? null : JSON.parse(raw)),
      );
    } catch {
      return { ...estadoAtual };
    }
  });
}

export function salvarEstadoConquistas(
  estado: EstadoConquistas,
  opcoes?: { filaExplicita?: boolean; substituir?: boolean },
): Promise<EstadoConquistas> {
  return enfileirarEstado(async () => {
    let candidato = estado;
    if (opcoes?.substituir) {
      // Troca de conta neste aparelho: vale exatamente o estado
      // adotado da conta nova, sem unir com o da anterior (que
      // continua guardado nela, no servidor).
      candidato = estado;
    } else if (opcoes?.filaExplicita) {
      // Fechamento de celebracao: a fila nova vale como esta, e o que
      // saiu dela fica registrado para nao voltar por foto velha.
      for (const id of estadoAtual.celebrar) {
        if (!estado.celebrar.includes(id)) fechadasNaSessao.add(id);
      }
    } else {
      // Salvamento comum (destaque, concessao) a partir de uma foto
      // que pode estar velha: conquistados e fila so crescem, e a
      // marca de vista nunca regride. Assim um toque em destaque com
      // estado anterior a concessao nao apaga a celebracao pendente.
      candidato = {
        ...estado,
        conquistados: [
          ...new Set([...estadoAtual.conquistados, ...estado.conquistados]),
        ],
        celebrar: [
          ...new Set([...estadoAtual.celebrar, ...estado.celebrar]),
        ],
        celebracaoVistaVersao: Math.max(
          versaoVistaDe(estadoAtual),
          versaoVistaDe(estado),
        ),
      };
    }
    const normalizado = semFechadasNaSessao(normalizarEstado(candidato));
    await AsyncStorage.setItem(CHAVE_CONQUISTAS, JSON.stringify(normalizado));
    return publicarEstado(normalizado);
  });
}
