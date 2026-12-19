import { diagnosticoEventosRadar } from "../services/diagnosticoEventosRadar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { buscarEventosParada, type EventoParadaDto } from "../services/eventosParada";
import { chaveContextoRadar, eventosValidosRadar, type ParadaRadar } from "../services/radarParada";

export const INTERVALO_RADAR_MS = 30000;
// ETA e exibido em minutos e a consulta renova a cada 30s; acordar a tela
// raiz a cada segundo so para o relogio era trabalho invisivel. Renders de
// GPS/SignalR continuam lendo Date.now() na hora, este tick e o fallback.
export const RELOGIO_RADAR_MS = 5000;
const SEM_EVENTOS: EventoParadaDto[] = [];
export type StatusConsultaParada = "indisponivel" | "carregando" | "atualizando" | "sucesso" | "erro" | "pausado";
interface Consulta {
  chave: string;
  eventos: EventoParadaDto[];
  recebidoEm: number | null;
  erro: string | null;
  carregando: boolean;
}

// Mesmo ciclo de consulta e relógio para o compacto e qualquer parada aberta no mapa.
export function useConsultaEventosParada(parada: ParadaRadar | null, modal: string, enabled: boolean) {
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [proxima, setProxima] = useState<{ chave: string; em: number } | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const geracao = useRef(0);
  const chave = chaveContextoRadar(parada, modal);
  const paradaId = parada?.parada.paradaId;
  const contextoAtual = useRef({ chave, ativo: enabled && foreground });
  contextoAtual.current = { chave, ativo: enabled && foreground };
  const atualizarRef = useRef<() => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (value) => setForeground(value === "active"));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (typeof __DEV__ !== "undefined" && __DEV__) diagnosticoEventosRadar.select(chave, paradaId ?? "");
    const atual = ++geracao.current;
    if (!enabled || !foreground || !chave) { setConsulta(null); setProxima(null); }
    if (!enabled || !foreground || !chave || !paradaId) return;

    let pendente = false;
    let proximo: ReturnType<typeof setTimeout> | undefined;
    const vigente = () => geracao.current === atual && contextoAtual.current.ativo
      && contextoAtual.current.chave === chave;
    const carregar = async () => {
      if (pendente || !vigente()) return;
      if (proximo) clearTimeout(proximo);
      setProxima(null);
      pendente = true;
      setConsulta((anterior) => ({ chave, eventos: anterior?.chave === chave ? anterior.eventos : [],
        recebidoEm: anterior?.chave === chave ? anterior.recebidoEm : null,
        erro: null, carregando: true }));
      try {
        const eventos = await buscarEventosParada(paradaId);
        if (!vigente()) return;
        const recebidoEm = Date.now();
        setAgora(recebidoEm);
        setConsulta({ chave, eventos, recebidoEm, erro: null, carregando: false });
      } catch {
        if (!vigente()) return;
        // Um erro de atualização não apaga a última resposta deste contexto.
        setConsulta((anterior) => ({ chave, eventos: anterior?.chave === chave ? anterior.eventos : [],
          recebidoEm: anterior?.chave === chave ? anterior.recebidoEm : null,
          erro: "Não foi possível atualizar os próximos veículos.", carregando: false }));
      } finally {
        pendente = false;
        if (vigente()) {
          // Instante real do agendamento: a tela mostra a contagem sem
          // inferir a partir da ultima resposta.
          setProxima({ chave, em: Date.now() + INTERVALO_RADAR_MS });
          proximo = setTimeout(carregar, INTERVALO_RADAR_MS);
        }
      }
    };
    atualizarRef.current = () => carregar();
    void carregar();
    const relogio = setInterval(() => setAgora(Date.now()), RELOGIO_RADAR_MS);
    return () => {
      geracao.current = atual + 1;
      setProxima(null);
      if (proximo) clearTimeout(proximo);
      clearInterval(relogio);
      atualizarRef.current = () => Promise.resolve();
    };
  }, [chave, paradaId, enabled, foreground]);

  const resposta = enabled && consulta?.chave === chave ? consulta : null;
  const agoraEfetivo = Math.max(agora, Date.now());
  const recebidoEm = resposta?.recebidoEm ?? agoraEfetivo;
  const temResposta = resposta?.recebidoEm != null;
  const erro = resposta?.erro ?? null;
  const carregando = Boolean(chave && enabled && foreground && (resposta?.carregando ?? true));
  const statusConsulta: StatusConsultaParada = !chave ? "indisponivel"
    : !enabled || !foreground ? "pausado" : carregando ? temResposta ? "atualizando" : "carregando"
    : erro ? "erro" : "sucesso";
  const eventosRecebidos = resposta?.eventos ?? SEM_EVENTOS;
  const recebidoEmConsulta = resposta?.recebidoEm ?? null;
  // Memoizado em granularidade de 1s, nao pelo Date.now() de cada render:
  // ticks de GPS/snapshot dentro do mesmo segundo reutilizam eventos e
  // eventosPorId. O calculo usa o instante exato, para a expiracao no
  // limite do contrato nao atrasar. A dependencia e a chave (parada +
  // vinculos), nao o objeto parada, cuja identidade muda a cada tick de
  // GPS no modo automatico.
  const segundoAtual = Math.ceil(agoraEfetivo / 1000);
  const eventos = useMemo(() => enabled && foreground
    ? eventosValidosRadar(eventosRecebidos, parada, recebidoEm, agoraEfetivo)
    : SEM_EVENTOS,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [enabled, foreground, eventosRecebidos, chave, recebidoEmConsulta, segundoAtual]);
  // Derivado só dos eventos válidos do contexto atual; não existe mapa mutável de consulta antiga.
  const eventosPorId = useMemo(() => new Map(eventos.map((evento) => [evento.eventId, evento])), [eventos]);
  const atualizar = useCallback(() => atualizarRef.current(), []);
  return { foreground, contextoConsulta: chave, statusConsulta, eventos, eventosRecebidos, eventosPorId, recebidoEm,
    agora: agoraEfetivo, carregando, erro, temResposta, atualizadoEm: resposta?.recebidoEm ?? null,
    consultaConcluida: statusConsulta === "sucesso", atualizar,
    proximaConsultaEm: enabled && foreground && proxima?.chave === chave ? proxima.em : null };
}
