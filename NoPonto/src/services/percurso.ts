import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import * as Speech from "expo-speech";
import { api } from "./api";
import { criarCanalNotificacaoLocal } from "./notificacaoLocalCanal";
import {
  aplicarRegistroViagem,
  type ClimaResumoPercurso,
  type RegistroViagem,
} from "./percursoCore";

export type { RegistroViagem } from "./percursoCore";

// Percurso guiado no aparelho: notificacao local persistente e
// atualizavel (mesmo identificador, conteudo trocado a cada
// mudanca de fase, como a do Maps), voz opcional pelo
// expo-speech que ja existe e historico local de tempo e valor.
// Nada de dependencia nativa nova: o canal reusa o desenho do
// Radar (handler compartilhado, fila por identidade).
const canal = criarCanalNotificacaoLocal(
  "noponto-percurso",
  "percurso-rotina",
  "revisaoPercurso",
  () => true,
  {
    nome: "Viagem em andamento",
    descricao: "Etapa atual, descida e chegada do percurso guiado",
    importancia: Notifications.AndroidImportance.LOW,
  },
);

export type AcaoNotificacaoPercurso =
  | "embarquei" | "aindaNao" | "desci" | "cheguei" | "encerrar";

const acao = (
  identifier: AcaoNotificacaoPercurso,
  buttonTitle: string,
  destrutiva = false,
): Notifications.NotificationAction => ({
  identifier,
  buttonTitle,
  options: {
    opensAppToForeground: true,
    isDestructive: destrutiva,
    isAuthenticationRequired: false,
  },
});

// Botoes por etapa registrados uma vez. Abrem o app para a acao
// cair no estado vivo do percurso; sem processo, nao fingimos
// que a viagem avancou sozinha.
let categoriasProntas: Promise<void> | null = null;
function registrarCategoriasPercurso(): Promise<void> {
  categoriasProntas ??= Promise.all([
    Notifications.setNotificationCategoryAsync("percurso_embarque", [
      acao("embarquei", "Embarquei"), acao("encerrar", "Encerrar", true),
    ]),
    Notifications.setNotificationCategoryAsync("percurso_pergunta", [
      acao("embarquei", "Sim, embarquei"), acao("aindaNao", "Ainda não"),
    ]),
    Notifications.setNotificationCategoryAsync("percurso_descida", [
      acao("desci", "Desci"), acao("encerrar", "Encerrar", true),
    ]),
    Notifications.setNotificationCategoryAsync("percurso_chegada", [
      acao("cheguei", "Cheguei"), acao("encerrar", "Encerrar", true),
    ]),
    Notifications.setNotificationCategoryAsync("percurso_chegou", [
      acao("encerrar", "Encerrar e registrar"),
    ]),
  ]).then(() => undefined).catch(() => undefined);
  return categoriasProntas;
}

export function assinarAcoesNotificacaoPercurso(
  aoAgir: (acaoId: AcaoNotificacaoPercurso) => void,
): () => void {
  const assinatura = Notifications.addNotificationResponseReceivedListener(
    (resposta) => {
      if (resposta.notification.request.identifier !== "noponto-percurso")
        return;
      const id = resposta.actionIdentifier as AcaoNotificacaoPercurso;
      if (["embarquei", "aindaNao", "desci", "cheguei", "encerrar"]
        .includes(id)) aoAgir(id);
    },
  );
  return () => assinatura.remove();
}

let ultimaChaveNotificacao = "";

export async function publicarNotificacaoPercurso(
  titulo: string,
  corpo: string,
  solicitarPermissao = false,
  opcoes?: { subtitulo?: string; categoria?: string; urgente?: boolean },
): Promise<void> {
  const chave = `${titulo}|${corpo}|${opcoes?.categoria ?? ""}`;
  if (chave === ultimaChaveNotificacao && !solicitarPermissao) return;
  ultimaChaveNotificacao = chave;
  await registrarCategoriasPercurso();
  await canal.publicar(
    {
      title: titulo,
      subtitle: opcoes?.subtitulo,
      body: corpo,
      categoryIdentifier: opcoes?.categoria,
      priority: opcoes?.urgente
        ? Notifications.AndroidNotificationPriority.HIGH
        : Notifications.AndroidNotificationPriority.LOW,
      // Persistente enquanto o percurso roda: nao some ao
      // deslizar, atualiza no lugar e encerra com o percurso.
      sticky: true,
      autoDismiss: false,
      color: "#FFC107",
      data: { tipo: "percurso" },
    },
    solicitarPermissao,
  ).catch(() => undefined);
}

export async function encerrarNotificacaoPercurso(): Promise<void> {
  ultimaChaveNotificacao = "";
  await canal.remover().catch(() => undefined);
}

let ultimaFraseFalada = "";

// Voz opcional, so nas viradas de fase e sem repetir a mesma
// frase. A preferencia de voz do Radar nao e mexida aqui.
export function falarPercurso(
  frase: string, ligada: boolean, forcar = false,
): void {
  if (!ligada || !frase || (!forcar && frase === ultimaFraseFalada)) return;
  ultimaFraseFalada = frase;
  Speech.stop();
  Speech.speak(frase, { language: "pt-BR", rate: 1.02 });
}

export function pararVozPercurso(): void {
  ultimaFraseFalada = "";
  Speech.stop();
}

// Clima do destino pelo backend (GET /clima). Backend sem o
// endpoint ou fonte fora devolve null e a tela nao mostra clima:
// aviso de chuva nunca pode quebrar o percurso.
export async function buscarClimaPercurso(
  latitude: number,
  longitude: number,
): Promise<ClimaResumoPercurso | null> {
  try {
    const r = await api.get<any>("/clima", {
      params: { latitude, longitude },
    });
    if (!r.ok || !r.data?.disponivel) return null;
    const atual = r.data.atual ?? {};
    const resumo = r.data.resumoProximas6Horas ?? {};
    return {
      descricao: atual.descricao ?? null,
      temperaturaC: atual.temperaturaC ?? null,
      sensacaoC: resumo.sensacaoMaximaC ?? atual.sensacaoC ?? null,
      probabilidadeChuvaPercentual:
        resumo.maiorProbabilidadeChuvaPercentual ?? null,
      precipitacaoMm: Math.max(
        atual.precipitacaoMm ?? 0,
        resumo.precipitacaoPrevistaMm ?? 0,
      ),
      uv: resumo.uvMaximo ?? atual.uv ?? null,
      ventoKmh: atual.ventoKmh ?? null,
    };
  } catch {
    return null;
  }
}

const CHAVE_HISTORICO = "@percursoHistorico";
const ouvintesHistorico = new Set<(lista: RegistroViagem[]) => void>();
let cacheHistorico: RegistroViagem[] | null = null;

export async function carregarHistoricoViagens(): Promise<RegistroViagem[]> {
  if (cacheHistorico) return cacheHistorico;
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_HISTORICO);
    const lista = bruto ? JSON.parse(bruto) : [];
    cacheHistorico = Array.isArray(lista) ? lista : [];
  } catch {
    cacheHistorico = [];
  }
  return cacheHistorico;
}

export async function registrarViagem(
  registro: RegistroViagem,
): Promise<RegistroViagem[]> {
  const atuais = await carregarHistoricoViagens();
  const lista = aplicarRegistroViagem(atuais, registro);
  cacheHistorico = lista;
  await AsyncStorage.setItem(CHAVE_HISTORICO, JSON.stringify(lista));
  ouvintesHistorico.forEach((ouvinte) => ouvinte(lista));
  return lista;
}

export function assinarHistoricoViagens(
  ouvinte: (lista: RegistroViagem[]) => void,
): () => void {
  ouvintesHistorico.add(ouvinte);
  if (cacheHistorico) ouvinte(cacheHistorico);
  return () => {
    ouvintesHistorico.delete(ouvinte);
  };
}
