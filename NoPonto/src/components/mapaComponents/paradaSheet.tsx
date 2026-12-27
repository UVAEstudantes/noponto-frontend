import LinhasDaParada, { type LinhaFocoParada } from "./linhasDaParada";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTutorial } from "../tutorial/TutorialProvider";
import TutorialTarget from "../tutorial/TutorialTarget";
import {passengerRadar} from '@/src/services/radarPassenger';
import type { PhysicalVehicle } from "@/src/services/physicalPresenceContract";
import {renderTerminalPresenceSection} from './terminalPresenceSection';
import {renderRadarVehicleCard} from './radarVehicleCardView';
import {terminalRadarVehicles,type TerminalPresence} from '@/src/services/terminalTracking';
import { useTema } from "@/src/hooks/useTema";
import { Parada } from "@/src/types/transporte";
import { Bell, Check, ChevronDown, ChevronRight, ChevronUp, Clock3,
  Flag, Map, MapPin, RefreshCw, WifiOff, X } from "lucide-react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Segmentado from "@/src/components/ui/Segmentado";
import AvaliacoesSecao from "@/src/components/AvaliacoesSecao";
import BotaoFechar from "@/src/components/ui/BotaoFechar";
import { FormularioReporte } from "../FormularioReporte";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Dimensions, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  alturaComRubberBand,
  alturaDoDestino,
  correspondeFiltroLinha,
  decidirDestinoFolha,
  type FiltroLinhaFolha,
} from "./folhaParadaFisica";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { StatusConsultaParada } from "@/src/hooks/useConsultaEventosParada";
import { apresentarEventoBarca, textoFrescorConsulta, tituloProximosVeiculos } from "@/src/services/apresentacaoRadar";
import { formatarTempoEspera } from "@/src/services/tempoEspera";
import { gateway } from "@/src/services/gateway";
import type { VinculoParada } from '@/src/services/radarParada';
import { identidadeModalMapa } from '@/src/constants/modaisMapa';
import { hapticEncaixe } from "../../utils/haptics";
import { alturaTotalNavBar } from "../../constants/navegacao";
import SetaParada from "../ui/SetaParada";

export interface LinhaParadaInfo {
  linhaId: string;
  codigo: string;
  nomeExibicao: string;
  cor: string;
  ativa: boolean;
}

export interface ChegadaParadaInfo {
  id: string;
  modal?: "onibus" | "brt" | "vlt" | "trem" | "metro" | "barca";
  tipoRota?: "onibus" | "brt" | "vlt" | "trem" | "metro" | "barca";
  vehicleId?: string | null;
  railVehicleId?: string | null;
  expectedRunId?: string | null;
  scheduledStopId?: string | null;
  operationalStatus?: string | null;
  trainCode?: string | null;
  lineName?: string | null;
  sentidoId?: string;
  padraoOperacionalId?: string | null;
  ocorrenciaParadaPadraoId?: string;
  padraoVersaoId?:string;
  paradaId?:string;
  linhaId?: string;
  codigo: string;
  cor: string;
  assinada?: boolean;
  ordem?: string;
  eventType: "ARRIVAL" | "DEPARTURE";
  nextVehiclesMode: "Departures" | "Arrivals";
  referenciaDisponivel: boolean;
  qualidade: "Programado" | "Estimado" | "Ao vivo";
  etaSeg: number | null;
  distanciaMetros: number | null;
  horarioPrevistoLocal?: string | null;
  confianca?: string | null;
  status?: number | null;
  proximaParadaNome?: string | null;
  destino?: string | null;
  tipoServico?: string | null;
  plataforma?: string | null;
}

interface Props {
  reduzirMovimento?: boolean;
  agora?: number;
  vinculos?: readonly VinculoParada[];
  terminalPresence?:TerminalPresence[];
  onTerminalVehicle?:(vehicle:TerminalPresence)=>void;
  physicalVehicles?: PhysicalVehicle[];
  physicalModal?: string;
  visivel: boolean;
  parada: Parada | null;
  linhas: LinhaParadaInfo[];
  chegadas: ChegadaParadaInfo[];
  carregandoChegadas?: boolean;
  erroChegadas?: string | null;
  atualizadoEm?: number | null;
  statusConsulta: StatusConsultaParada;
  contextoIndisponivel?: boolean;
  onRecuperarContexto?: () => void;
  onMonitorarRadar?: () => void;
  onConfirmarEscolhaParada?: () => void;
  onCancelarEscolhaParada?: () => void;
  // Paradas com o mesmo nome vindas da busca, para pular entre elas
  // sem sair da escolha.
  navegacaoHomonimas?: {
    indice: number;
    total: number;
    descricao?: string;
    onAnterior: () => void;
    onProxima: () => void;
  };
  onAtualizar?: () => void | Promise<void>;
  nativeProbeEnabled?: boolean;
  nativeProbeReady?: boolean;
  nativeProbeActive?: boolean;
  nativeProbeStarting?: boolean;
  onStartNativeProbe?: () => void;
  onFocarVeiculo?: (chegada: ChegadaParadaInfo) => void;
  onFocarLinha?: (linha: LinhaFocoParada) => void;
  expandido: boolean;
  onToggleExpandir: () => void;
  onFechar: () => void;
}

function formatEta(segundos: number | null): string {
  if (segundos == null) return "--";
  if (segundos >= 3600) return formatarTempoEspera(segundos) ?? "--";
  const total = Math.max(0, Math.round(segundos));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min > 0) return `${min}m ${sec < 10 ? "0" : ""}${sec}s`;
  return `${sec}s`;
}

function diagnosticarRefreshTrem(evento: string, dados: Record<string, unknown> = {}) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.info('[trem-refresh]', evento, dados);
}

function erroRefreshTrem(error: unknown) {
  const name = error instanceof Error ? error.name : 'Error';
  const message = error instanceof Error ? error.message : String(error);
  const errorMessage = message.replace(/\bBearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:access_token|token|api_key|key|password)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/https?:\/\/[^\s]+/gi, value => {
      try { const url = new URL(value); url.username = ''; url.password = ''; url.search = ''; url.hash = ''; return url.toString(); }
      catch { return '[URL]'; }
    });
  return { errorName: name, errorMessage };
}

function formatStatus(status?: number | null): string | null {
  if (status == null || status === 0) return null;
  if (status === 1) return "Sem sinal";
  if (status === 2) return "Inativo";
  return "Indefinido";
}

function formatConfianca(valor?: string | null): string | null {
  if (!valor) return null;
  return valor.charAt(0).toUpperCase() + valor.slice(1);
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function rgbToHex(r: number, g: number, b: number) {
  return (
    "#" +
    [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")
  );
}

function misturar(hex: string, fundo: string, alpha: number) {
  const c = hexToRgb(hex);
  const f = hexToRgb(fundo);
  return rgbToHex(
    c.r * alpha + f.r * (1 - alpha),
    c.g * alpha + f.g * (1 - alpha),
    c.b * alpha + f.b * (1 - alpha),
  );
}

// Skeleton da primeira carga no formato do card de chegada: a folha
// abre na hora e so a lista, que depende da rede, espera. Com dado ja
// conhecido ele nunca aparece; refresh mantem os cards na tela.
function ChegadasSkeleton({ cores }: { cores: ReturnType<typeof useTema>["cores"] }) {
  return (
    <View accessibilityLabel="Carregando próximos veículos" style={{ gap: 8 }}>
      {[0, 1, 2].map((linha) => (
        <View
          key={linha}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            padding: 12,
            borderRadius: 14,
            backgroundColor: cores.fundoCard,
            borderWidth: 1,
            borderColor: cores.bordaSuave,
          }}
        >
          <Skeleton style={{ width: 38, height: 38, borderRadius: 19}} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton style={{ width: linha === 1 ? "42%" : "58%", height: 13, borderRadius: 5}} />
            <Skeleton style={{ width: "34%", height: 11, borderRadius: 5}} />
          </View>
          <Skeleton style={{ width: 44, height: 13, borderRadius: 5}} />
        </View>
      ))}
    </View>
  );
}

const ParadaSheet = ({
  reduzirMovimento = false,
  agora,
  vinculos,
  terminalPresence = [],
  onTerminalVehicle,
  physicalModal = "onibus",
  visivel,
  parada,
  linhas,
  chegadas,
  carregandoChegadas,
  erroChegadas,
  atualizadoEm,
  statusConsulta,
  contextoIndisponivel = false,
  onRecuperarContexto,
  onMonitorarRadar,
  onConfirmarEscolhaParada,
  onCancelarEscolhaParada,
  navegacaoHomonimas,
  onAtualizar,
  nativeProbeEnabled = false,
  nativeProbeReady = false,
  nativeProbeActive = false,
  nativeProbeStarting = false,
  onStartNativeProbe,
  onFocarVeiculo,
  onFocarLinha,
  expandido,
  onToggleExpandir,
  onFechar,
}: Props) => {
  const tutorial = useTutorial();
  const tutorialActive = Boolean(tutorial.step);
  const invalidateTutorialTargets = tutorial.invalidateTargets;
  const { cores, temaAtual } = useTema();
  const physicalNow = agora ?? Date.now();
  const terminalVehicles = contextoIndisponivel||!['onibus','todos'].includes(physicalModal)?[]:terminalRadarVehicles(terminalPresence,parada?.paradaId,vinculos??linhas.filter(l=>l.ativa).map(l=>({linhaId:l.linhaId})),chegadas,physicalNow);
  const ferroviaria = physicalModal === 'trem' || chegadas.some(c => c.modal === 'trem');
  // Modal do titulo: o modal selecionado na tela manda, para o icone
  // da parada ser o mesmo do filtro aberto; so sem selecao (todos/
  // favoritos) o unico modal das chegadas decide. Barca pela grade e
  // saida programada.
  const modaisChegadas = [...new Set(chegadas.map(c => c.modal ?? c.tipoRota).filter(Boolean))];
  const modalTitulo = physicalModal && physicalModal !== 'todos' && physicalModal !== 'favoritos' ? physicalModal
    : modaisChegadas.length === 1 ? modaisChegadas[0]
    : ferroviaria ? 'trem'
    : chegadas.length > 0 && chegadas.every(c => c.nextVehiclesMode === "Departures") ? 'barca'
    : null;
  const identidadeParada = identidadeModalMapa(modalTitulo);
  const IconeParada = identidadeParada.Icon;
  const sentidos = [...new globalThis.Map((vinculos ?? []).map(v => [v.sentidoId, v])).values()];
  const opcoesSentido = sentidos.map(v => ({ ...v,
    rotulo: /santa\s*cruz/i.test(v.destino) ? 'Santa Cruz' : /central/i.test(v.destino) ? 'Central' : null,
  })).filter(v => v.rotulo);
  const [selecao, setSelecao] = useState<{ parada: string; sentido: string } | null>(null);
  const [reporteAberto, setReporteAberto] = useState(false);
  // Aba da folha expandida: proximos e o principal; infos traz nota,
  // avaliacoes e comentarios da parada.
  const [abaFolha, setAbaFolha] = useState<"proximos" | "infos">("proximos");
  // Chip de linha no topo filtra os proximos; tocar de novo limpa.
  // O filtro guarda a parada para nao vazar para outra folha, e
  // atualizar a lista nao mexe nele.
  const [filtroLinha, setFiltroLinha] = useState<
    (FiltroLinhaFolha & { paradaId: string }) | null
  >(null);
  useEffect(() => {
    setAbaFolha("proximos");
    setFiltroLinha(null);
  }, [parada?.paradaId]);
  const sentido = selecao && selecao.parada === parada?.paradaId && sentidos.some(v => v.sentidoId === selecao.sentido)
    ? selecao.sentido : (opcoesSentido.length ? opcoesSentido : sentidos).at(0)?.sentidoId;
  const [refreshBusy, setRefreshBusy] = useState(false);
  const refreshLock = React.useRef(false);
  const [refreshMessage, setRefreshMessage] = useState('');
  useEffect(() => { setRefreshMessage(''); }, [parada?.paradaId]);
  const atualizar = async () => {
    if (!ferroviaria) { await onAtualizar?.(); return; }
    if (!parada || !sentido || refreshLock.current) {
      diagnosticarRefreshTrem('skipped', { paradaId: parada?.paradaId ?? null, sentidoId: sentido ?? null,
        reason: refreshLock.current ? 'already_pending' : 'missing_context' });
      return;
    }
    refreshLock.current = true;
    setRefreshBusy(true);
    let stage = 'service';
    let serviceMessage: string | null = null;
    try {
      diagnosticarRefreshTrem('selected', { paradaId: parada.paradaId, sentidoId: sentido });
      const { refreshTrens } = await import('@/src/services/trensRefresh');
      const message = await refreshTrens(parada.paradaId, sentido);
      serviceMessage = message;
      diagnosticarRefreshTrem('service-result', { message, returnedFallback: message === 'Falha na atualização. Dados anteriores preservados.',
        reason: message === 'Falha na atualização. Dados anteriores preservados.' ? 'see service result log reason' : 'service message' });
      setRefreshMessage(message);
      diagnosticarRefreshTrem('displayed', { paradaId: parada.paradaId, sentidoId: sentido, message, source: 'service' });
      stage = 'event_list_refresh';
      diagnosticarRefreshTrem('event-list-refresh', { state: onAtualizar ? 'started' : 'skipped', reason: onAtualizar ? null : 'callback_unavailable' });
      await onAtualizar?.();
      if (onAtualizar) diagnosticarRefreshTrem('event-list-refresh', { state: 'completed' });
    } catch (error) {
      const message = 'Falha na atualização. Dados anteriores preservados.';
      diagnosticarRefreshTrem('ui-fallback', { stage, reason: stage === 'event_list_refresh' ? 'event_list_refresh_failed' : 'refresh_service_failed',
        serviceMessage, uiMessage: message, ...erroRefreshTrem(error) });
      setRefreshMessage(message);
      diagnosticarRefreshTrem('displayed', { paradaId: parada.paradaId, sentidoId: sentido, message, source: 'ui-fallback' });
    } finally { refreshLock.current = false; setRefreshBusy(false); }
  };
  // Pull-to-refresh da lista: o spinner nativo fica ate a consulta
  // terminar, sem desmontar a lista nem mexer em scroll, selecao de
  // sentido ou card expandido; o dado novo entra no lugar do antigo.
  const [puxandoRefresh, setPuxandoRefresh] = useState(false);
  const atualizarPuxando = async () => {
    if (puxandoRefresh) return;
    setPuxandoRefresh(true);
    try { await atualizar(); } finally { setPuxandoRefresh(false); }
  };
  // Mesmo estado de rede do restante do app: offline nao e inferido de
  // um erro qualquer de consulta.
  const semConexao = useSyncExternalStore(
    gateway.subscribe, gateway.snapshot, gateway.snapshot,
  ).status === "offline";
  const passengerRows=passengerRadar(terminalVehicles,ferroviaria ? chegadas.filter(c => c.sentidoId === sentido) : chegadas,parada?.paradaId,physicalNow);
  const [physicalExpandedKey,setPhysicalExpandedKey]=useState<string|null>(null);
  const [physicalInfoKey,setPhysicalInfoKey]=useState<string|null>(null);
  const [visibleResults,setVisibleResults]=useState(10);
  useEffect(()=>{setVisibleResults(10);setPhysicalExpandedKey(null);setPhysicalInfoKey(null);},[parada?.paradaId]);
  const [chegadaExpandidaId, setChegadaExpandidaId] = React.useState<string | null>(null);
  const [conteudoMontado, setConteudoMontado] = React.useState(visivel);
  // Detalhes so montam na primeira expansao ou arrasto: abrir recolhida
  // nao paga o custo da lista, e depois de montados o arrasto revela o
  // conteudo de forma progressiva em vez de ele surgir no snap.
  const [detalhesMontados, setDetalhesMontados] = React.useState(expandido);
  useEffect(() => { if (expandido) setDetalhesMontados(true); }, [expandido]);
  const desmontarConteudo = React.useCallback(() => {
    setConteudoMontado(false);
    setDetalhesMontados(false);
    setVisibleResults(10);
  }, []);
  const insets = useSafeAreaInsets();
  const screenH = Dimensions.get("window").height;
  const bottomInset = Math.max(insets.bottom, 8);
  const navSpacer = bottomInset + 88;
  // Alturas estaveis da folha: recolhida e o peek sobre o mapa (mapa
  // continua interativo), expandida mostra detalhes e chegadas.
  // Escolhendo parada para a programacao, a folha recolhida mostra
  // cabecalho e os botoes Usar/Cancelar: a altura cresce o bastante
  // para os dois ficarem inteiros acima da NavBar, com o inset real
  // do aparelho (tres botoes pede bem mais que gesto).
  const alturaEscolhaParada = onConfirmarEscolhaParada
    ? 196 + (navegacaoHomonimas && navegacaoHomonimas.total > 1 ? 76 : 0)
      + alturaTotalNavBar(insets.bottom) + 12
    : 0;
  const COLLAPSED_H = Math.max(
    Math.min(screenH * 0.32, 260),
    Math.min(alturaEscolhaParada, screenH * 0.55),
  );
  const EXPANDED_H = Math.min(screenH * 0.74, 620);
  const alturasFolha = { recolhida: COLLAPSED_H, expandida: EXPANDED_H };
  // A folha tem altura fixa e se move por transform: animar height
  // forcava reflow da lista a cada frame do arrasto. A folga no fundo
  // cobre o rubber-band acima da expandida sem abrir vao embaixo.
  const FOLGA_FUNDO = 56;
  const ALTURA_TOTAL = EXPANDED_H + FOLGA_FUNDO;

  // Altura visivel atual (0 = fechada). Unica fonte da posicao: overlay
  // e detalhes derivam dela, sem animacoes paralelas para sincronizar.
  const altura = useSharedValue(0);
  const alturaInicialGesto = useSharedValue(0);
  // Destino da animacao em curso. Quando o gesto decide o snap, ele ja
  // anima com a velocidade do dedo; o efeito abaixo ve o mesmo alvo e
  // nao reinicia a animacao sem velocidade.
  const alvoAtual = useSharedValue(0);

  useEffect(() => {
    const alvo = !visivel ? 0 : expandido ? EXPANDED_H : COLLAPSED_H;
    if (visivel) setConteudoMontado(true);
    if (alvoAtual.value === alvo) {
      if (!visivel && altura.value === 0) desmontarConteudo();
      return;
    }
    alvoAtual.value = alvo;
    if (reduzirMovimento) {
      altura.value = alvo;
      if (!visivel) desmontarConteudo();
      else if (tutorialActive) invalidateTutorialTargets();
      return;
    }
    altura.value = withSpring(alvo, {
      damping: 32,
      stiffness: 320,
      overshootClamping: alvo === 0,
    }, (finished) => {
      if (!finished) return;
      if (!visivel) runOnJS(desmontarConteudo)();
      else if (tutorialActive) runOnJS(invalidateTutorialTargets)();
    });
  }, [
    visivel,
    reduzirMovimento,
    tutorialActive,
    invalidateTutorialTargets,
    expandido,
    COLLAPSED_H,
    EXPANDED_H,
    altura,
    alvoAtual,
    desmontarConteudo,
  ]);

  // Overlay so existe visualmente entre recolhida e expandida; recolhida
  // ele some e nao recebe toque, entao o mapa volta a pan/zoom.
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      altura.value,
      [COLLAPSED_H, EXPANDED_H],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ALTURA_TOTAL - altura.value }],
  }));

  const detailsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      altura.value,
      [COLLAPSED_H, COLLAPSED_H + 90],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));

  const panGesture = Gesture.Pan()
    .activeOffsetY([-10, 10])
    .onStart(() => {
      cancelAnimation(altura);
      alturaInicialGesto.value = altura.value;
      runOnJS(setDetalhesMontados)(true);
    })
    .onUpdate((e) => {
      altura.value = alturaComRubberBand(
        alturaInicialGesto.value - e.translationY,
        alturasFolha,
      );
    })
    .onEnd((e) => {
      const destino = decidirDestinoFolha(altura.value, e.velocityY, alturasFolha);
      const alvo = alturaDoDestino(destino, alturasFolha);
      alvoAtual.value = alvo;
      // Haptic so quando a folha muda de estado; voltar ao mesmo, nada.
      if (destino !== (expandido ? "expandida" : "recolhida")) {
        runOnJS(hapticEncaixe)();
      }
      if (reduzirMovimento) {
        altura.value = alvo;
      } else {
        // Spring herdando a velocidade do dedo: flick continua o gesto
        // em vez de recomecar do repouso, como no painel de Linhas.
        altura.value = withSpring(alvo, {
          damping: 32,
          stiffness: 320,
          velocity: -e.velocityY,
          overshootClamping: destino === "fechada",
        }, (finished) => {
          if (!finished) return;
          if (destino === "fechada") runOnJS(desmontarConteudo)();
          else if (tutorialActive) runOnJS(invalidateTutorialTargets)();
        });
      }
      if (destino === "fechada") runOnJS(onFechar)();
      else if ((destino === "expandida") !== expandido) runOnJS(onToggleExpandir)();
    });

  // Chips mostram so o codigo: o mesmo codigo vindo de sentidos/padroes
  // diferentes e um chip so, nao texto repetido na folha.
  const linhasUnicas = [...new globalThis.Map(linhas.map(l => [
    l.codigo.trim().toLocaleUpperCase('pt-BR') || l.linhaId, l,
  ])).values()];
  const hasLinhas = linhasUnicas.length > 0;
  const filtroAtivo =
    filtroLinha && filtroLinha.paradaId === parada?.paradaId
      ? filtroLinha
      : null;
  const passengerRowsFiltradas = filtroAtivo
    ? passengerRows.filter((row) =>
        row.kind === "physical"
          ? correspondeFiltroLinha(filtroAtivo, [
              { linhaId: row.vehicle.lineId, codigo: row.vehicle.code },
            ])
          : correspondeFiltroLinha(filtroAtivo, [
              { linhaId: row.arrival.linhaId, codigo: row.arrival.codigo },
            ]),
      )
    : passengerRows;
  const hasChegadas = passengerRowsFiltradas.length > 0;
  const atualizadoLabel = textoFrescorConsulta(
    statusConsulta, atualizadoEm ?? null, physicalNow, semConexao,
  );

  if (!visivel && !conteudoMontado) return null;
  return (
    <>
      <Animated.View
        // Recolhida, o overlay nao recebe toque: o mapa fica vivo atras
        // do peek. Expandida, ele bloqueia e o toque fora fecha.
        pointerEvents={visivel && expandido ? "auto" : "none"}
        style={[
          {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: cores.overlay,
          },
          overlayStyle,
        ]}
      >
        <Pressable style={{ flex: 1 }} onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar detalhes da parada" hitSlop={6} />
      </Animated.View>

      <TutorialTarget component={Animated.View} kind="stopPanel" enabled={visivel}
        pointerEvents={visivel ? "auto" : "none"}
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: cores.fundoPainel,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: cores.borda,
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 10,
            elevation: 12,
            overflow: "hidden",
            height: ALTURA_TOTAL,
            paddingBottom: bottomInset + FOLGA_FUNDO,
          },
          sheetStyle,
        ]}
      >
        <GestureDetector gesture={panGesture}>
          <View>
            <View style={{ alignItems: "center", paddingTop: 10 }}>
              <View
                style={{
                  width: 42,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: cores.borda,
                }}
              />
            </View>

            <View
              style={{
                paddingHorizontal: 16,
                paddingTop: 10,
                paddingBottom: 6,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              <View style={{ display: Dimensions.get("window").width < 360 ? "none" : "flex", width: 42, height: 42, borderRadius: 21, alignItems: "center",
                justifyContent: "center", backgroundColor: misturar(identidadeParada.cor, cores.fundoCard,
                  temaAtual === "escuro" ? 0.20 : 0.12) }}>
                <IconeParada size={21} color={temaAtual === "escuro" ? identidadeParada.cor : identidadeParada.texto} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: "700",
                    color: cores.textoPrimario,
                  }}
                  numberOfLines={2}
                >
                  {parada?.nome ?? "Parada"}
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    color: cores.textoSecundario,
                    marginTop: 2,
                  }}
                >
                  Ponto de embarque
                </Text>
              </View>

              {visivel && parada?.paradaId && <LinhasDaParada key={parada.paradaId} paradaId={parada.paradaId} nome={parada.nome} onFocarLinha={onFocarLinha}/> }
              {onMonitorarRadar && <Pressable onPress={onMonitorarRadar} accessibilityRole="button"
                accessibilityLabel={physicalModal === "trem" ? "Monitorar esta estação" : "Monitorar esta parada"}
                hitSlop={6} style={{ width: 40, height: 40, borderRadius: 20,
                  alignItems: "center", justifyContent: "center", backgroundColor: misturar(cores.iconePrimario, cores.fundoCard,
                    temaAtual === "escuro" ? 0.2 : 0.12) }}>
                <Bell size={17} color={cores.iconePrimario} />
              </Pressable>}
              <BotaoFechar rotulo="Fechar detalhes da parada" onPress={onFechar} tamanho={40} />
            </View>

            {onConfirmarEscolhaParada && <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
              {navegacaoHomonimas && navegacaoHomonimas.total > 1 && (
                <View style={{ flexDirection: "row", alignItems: "center",
                  justifyContent: "space-between" }}>
                  <SetaParada direcao="anterior"
                    ativo={navegacaoHomonimas.indice > 0}
                    onPress={navegacaoHomonimas.onAnterior}
                    rotulo="Parada anterior com o mesmo nome"
                    style={{ borderRadius: 24, backgroundColor: cores.fundoSecundario }} />
                  <View style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 8 }}>
                    <Text accessibilityLiveRegion="polite"
                      style={{ fontSize: 13, fontWeight: "700", color: cores.textoSecundario,
                        textAlign: "center" }}>
                      {navegacaoHomonimas.indice + 1} de {navegacaoHomonimas.total} paradas com este nome
                    </Text>
                    {!!navegacaoHomonimas.descricao && (
                      <Text numberOfLines={2}
                        style={{ fontSize: 12, fontWeight: "600", color: cores.textoPrimario,
                          textAlign: "center" }}>
                        {navegacaoHomonimas.descricao}
                      </Text>
                    )}
                  </View>
                  <SetaParada direcao="proxima"
                    ativo={navegacaoHomonimas.indice < navegacaoHomonimas.total - 1}
                    onPress={navegacaoHomonimas.onProxima}
                    rotulo="Próxima parada com o mesmo nome"
                    style={{ borderRadius: 24, backgroundColor: cores.fundoSecundario }} />
                </View>
              )}
              <Pressable onPress={onConfirmarEscolhaParada} accessibilityRole="button"
                accessibilityLabel="Usar esta parada na programação"
                style={{ minHeight: 52, borderRadius: 16, backgroundColor: "#FFC107",
                  alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
                <Text style={{ color: "#302600", fontSize: 15, fontWeight: "800" }}>
                  Usar esta parada na programação
                </Text>
              </Pressable>
              {onCancelarEscolhaParada && <Pressable onPress={onCancelarEscolhaParada}
                accessibilityRole="button" accessibilityLabel="Cancelar escolha da parada"
                style={{ minHeight: 48, borderRadius: 16, backgroundColor: cores.fundoSecundario,
                  alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: cores.textoPrimario, fontSize: 14, fontWeight: "700" }}>Cancelar</Text>
              </Pressable>}
            </View>}

            {contextoIndisponivel && <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, color: cores.textoPrimario }}>
                Esta parada não está disponível nas linhas, sentidos ou modal selecionados. A parada aberta foi mantida.
              </Text>
              {onRecuperarContexto && <Pressable onPress={onRecuperarContexto} accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={{ fontSize: 12, color: cores.textoPrimario, fontWeight: "600" }}>Voltar à seleção automática</Text>
              </Pressable>}
            </View>}

            <View style={{ paddingTop: 4 }}>
              {hasLinhas ? (
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 16,
                    paddingBottom: 8,
                    gap: 8,
                  }}
                >
                  {linhasUnicas.map((l) => {
                    const selecionado =
                      filtroAtivo?.linhaId === l.linhaId &&
                      filtroAtivo?.codigo === l.codigo;
                    const fundo = selecionado
                      ? "#FFC107"
                      : misturar(l.cor, cores.fundoCard, 0.12);
                    const borda = selecionado
                      ? "#B48200"
                      : misturar(l.cor, cores.fundoCard, 0.35);
                    const identidadeChip = apresentarIdentidadeLinha({ codigo: l.codigo, nome: l.nomeExibicao });
                    return (
                      <PressablePadrao
                        key={l.linhaId}
                        accessibilityRole="button"
                        accessibilityLabel={
                          selecionado
                            ? `Mostrar próximos de todas as linhas`
                            : `Mostrar só próximos da linha ${identidadeChip.titulo}`
                        }
                        accessibilityState={{ selected: selecionado }}
                        onPress={() => {
                          setFiltroLinha(
                            selecionado || !parada
                              ? null
                              : {
                                  paradaId: parada.paradaId,
                                  linhaId: l.linhaId,
                                  codigo: l.codigo,
                                },
                          );
                          setVisibleResults(10);
                          if (!expandido) onToggleExpandir();
                          setAbaFolha("proximos");
                        }}
                        android_ripple={{ color: "rgba(127,127,127,.16)" }}
                        style={{
                          minHeight: 36,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: fundo,
                          borderWidth: selecionado ? 1.5 : 1,
                          borderColor: borda,
                          shadowColor: "#000",
                          shadowOpacity: selecionado ? 0.16 : 0,
                          shadowRadius: 4,
                          shadowOffset: { width: 0, height: 2 },
                          elevation: selecionado ? 3 : 0,
                        }}
                      >
                        {selecionado ? (
                          <Check size={14} color="#302600" />
                        ) : null}
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: selecionado ? "800" : "700",
                            color: selecionado ? "#302600" : l.cor,
                          }}
                        >
                          {identidadeChip.titulo}
                          {identidadeChip.turistica ? " · Turística" : ""}
                        </Text>
                        {selecionado ? <X size={14} color="#302600" /> : null}
                      </PressablePadrao>
                    );
                  })}
            </ScrollView>
              ) : (
                <Text
                  style={{
                    paddingHorizontal: 16,
                    paddingBottom: 8,
                    fontSize: 12,
                    color: cores.textoSecundario,
                  }}
                >
                  Nenhuma linha assinada nesta parada.
                </Text>
              )}
            </View>

            <Pressable
              onPress={onToggleExpandir}
              style={{
                marginHorizontal: 16,
                marginTop: 2,
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: cores.fundoSecundario,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: cores.textoPrimario,
                }}
              >
                {expandido ? "Ocultar detalhes da parada" : "Detalhes da parada"}
              </Text>
              {expandido ? (
                <ChevronDown size={16} color={cores.textoPrimario} />
              ) : (
                <ChevronUp size={16} color={cores.textoPrimario} />
              )}
            </Pressable>
          </View>
        </GestureDetector>

        {detalhesMontados && (
          <Animated.View
            // Montado mas recolhido: invisivel e fora do toque e da
            // acessibilidade ate a folha expandir de fato.
            pointerEvents={visivel && expandido ? "auto" : "none"}
            importantForAccessibility={expandido ? "auto" : "no-hide-descendants"}
            accessibilityElementsHidden={!expandido}
            style={[
              {
                flex: 1,
                paddingTop: 12,
                paddingHorizontal: 16,
              },
              detailsStyle,
            ]}
          >
            <View style={{ marginBottom: 10 }}>
              <Segmentado
                rotuloGrupo="Próximos veículos ou informações da parada"
                opcoes={[
                  { valor: "proximos", rotulo: "Próximos" },
                  { valor: "infos", rotulo: "Infos da parada" },
                ]}
                valor={abaFolha}
                aoEscolher={setAbaFolha}
              />
            </View>
            {abaFolha === "proximos" && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 6,
                gap: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: cores.textoPrimario,
                  flex: 1,
                }}
              >
                {tituloProximosVeiculos(modalTitulo)}
              </Text>
              {onAtualizar && !contextoIndisponivel && (!ferroviaria || physicalModal === 'trem') && (
                <Pressable
                  onPress={atualizar}
                  disabled={carregandoChegadas || refreshBusy || (ferroviaria && !sentido)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: Boolean(carregandoChegadas), busy: Boolean(carregandoChegadas) }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: cores.fundoSecundario,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <RefreshCw size={13} color={cores.textoPrimario} />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: cores.textoPrimario,
                    }}
                  >
                    {erroChegadas ? "Tentar novamente" : "Atualizar"}
                  </Text>
                  </View>
                </Pressable>
              )}
            </View>
            )}
            {abaFolha === "proximos" && filtroAtivo && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: "700",
                    color: cores.textoPrimario,
                  }}
                >
                  Mostrando só a linha {filtroAtivo.codigo}
                </Text>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Limpar filtro de linha"
                  onPress={() => setFiltroLinha(null)}
                  android_ripple={{ color: "rgba(127,127,127,.16)" }}
                  style={{
                    minHeight: 36,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    borderRadius: 999,
                    backgroundColor: cores.fundoSecundario,
                    paddingHorizontal: 12,
                  }}
                >
                  <X size={14} color={cores.textoPrimario} />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: cores.textoPrimario,
                    }}
                  >
                    Limpar
                  </Text>
                </PressablePadrao>
              </View>
            )}

            {abaFolha === "proximos" && ferroviaria && opcoesSentido.length > 1 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 6 }}>
              {opcoesSentido.map(v => <Pressable key={v.sentidoId} accessibilityRole="button"
                accessibilityState={{ selected: sentido === v.sentidoId }}
                onPress={() => { setSelecao({ parada: parada!.paradaId, sentido: v.sentidoId }); setVisibleResults(10); }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: sentido === v.sentidoId ? cores.fundoSecundario : cores.fundoCard }}>
                <Text style={{ color: cores.textoPrimario }}>{v.rotulo}</Text>
              </Pressable>)}
            </View>}
            {abaFolha === "proximos" && ferroviaria && (refreshBusy || refreshMessage) && <Text accessibilityLiveRegion="polite" style={{ color: cores.textoSecundario, fontSize: 12, lineHeight: 16, flexShrink: 1, marginBottom: 8 }}>
              {refreshBusy ? 'Atualizando trens…' : refreshMessage}</Text>}
            {abaFolha === "proximos" && !contextoIndisponivel && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 8 }}>
                {semConexao && <WifiOff size={12} color={cores.perigo} />}
                <Text
                  accessibilityLiveRegion="polite"
                  style={{
                    fontSize: 12,
                    color: semConexao || erroChegadas ? cores.perigo : cores.textoSecundario,
                  }}
                >
                  {atualizadoLabel}
                </Text>
              </View>
            )}

            {abaFolha === "proximos" && nativeProbeEnabled && onStartNativeProbe && (
              <Pressable
                onPress={onStartNativeProbe}
                disabled={!nativeProbeReady || nativeProbeStarting || nativeProbeActive}
                accessibilityRole="button"
                accessibilityLabel="Iniciar sessão de notificação nativa com chegadas reais desta parada"
                accessibilityState={{ disabled: !nativeProbeReady || nativeProbeStarting || nativeProbeActive, busy: nativeProbeStarting }}
                style={{ minHeight: 48, marginBottom: 8, paddingHorizontal: 12, borderRadius: 12,
                  backgroundColor: cores.fundoSecundario, flexDirection: "row", alignItems: "center",
                  justifyContent: "center", opacity: nativeProbeReady && !nativeProbeStarting && !nativeProbeActive ? 1 : 0.55 }}>
                <Bell size={15} color={cores.textoPrimario} />
                <Text style={{ marginStart: 7, fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>
                  {nativeProbeActive ? "Sessão nativa ativa" : nativeProbeStarting ? "Iniciando notificação…" : "Iniciar sessão nativa · dados reais"}
                </Text>
              </Pressable>
            )}

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingBottom: navSpacer }}
              // O pan da folha vive no cabecalho; aqui o gesto e o scroll
              // nativo, entao puxar no topo atualiza sem mover a folha.
              refreshControl={onAtualizar && !contextoIndisponivel && (!ferroviaria || physicalModal === "trem") ? (
                <RefreshControl
                  refreshing={puxandoRefresh || refreshBusy}
                  onRefresh={atualizarPuxando}
                  tintColor={cores.iconePrimario}
                  colors={[cores.iconePrimario]}
                  progressBackgroundColor={cores.fundoCard}
                />
              ) : undefined}
            >
              {abaFolha === "infos" && parada ? (
                <View style={{ gap: 12 }}>
                  <View
                    style={{
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: cores.bordaSuave,
                      backgroundColor: cores.fundoCard,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "800",
                        color: cores.textoPrimario,
                      }}
                    >
                      {parada.nome}
                    </Text>
                    <Text
                      style={{ fontSize: 13, color: cores.textoSecundario, lineHeight: 18 }}
                    >
                      {hasLinhas
                        ? `Linhas nesta parada: ${linhasUnicas.map((l) => l.codigo).join(", ")}.`
                        : "Nenhuma linha assinada nesta parada."}
                    </Text>
                  </View>
                  <AvaliacoesSecao
                    key={`parada-${parada.paradaId}`}
                    tipoAlvo="parada"
                    alvoId={parada.paradaId}
                    rotuloAlvo="esta parada"
                    modal={modalTitulo ?? undefined}
                  />
                </View>
              ) : contextoIndisponivel ? null : hasChegadas ? (
                  passengerRowsFiltradas.slice(0,visibleResults).map((row)=>{
                  if(row.kind==='physical')return renderTerminalPresenceSection([row.vehicle],physicalNow,cores,onTerminalVehicle,{sheet:true,dark:temaAtual==='escuro',lineColors:Object.fromEntries(linhas.map(l=>[l.linhaId,l.cor])),expandedKey:physicalExpandedKey,infoKey:physicalInfoKey,onToggleInfo:key=>setPhysicalInfoKey(current=>current===key?null:key),forecasts:row.relatedArrivals?.flatMap(a=>a.horarioPrevistoLocal?[a.horarioPrevistoLocal]:a.etaSeg!=null?[formatEta(a.etaSeg)]:[]),onToggle:key=>setPhysicalExpandedKey(current=>current===key?null:key)});
                  const c=row.arrival;
                  const statusLabel = formatStatus(c.status);
                  const confiancaLabel = formatConfianca(c.confianca);
                  const horarioLabel =
                    c.etaSeg == null ? 'Sem previsão' : c.horarioPrevistoLocal ?? formatEta(c.etaSeg);
                  // Coluna da direita: horario previsto, tempo restante e
                  // distancia. Sem horario previsto o rotulo principal ja e
                  // o tempo restante, entao ele nao se repete embaixo.
                  const etaLabel = c.etaSeg == null || !c.horarioPrevistoLocal ? ''
                    : c.etaSeg < 60 ? 'agora'
                    : `em ${formatarTempoEspera(c.etaSeg)}`;
                  // Destino pode vir como "Terminal :: Plataforma": a parte
                  // depois do separador ja aparece nos metadados e truncava
                  // o nome util na primeira linha.
                  const destinoLimpo = c.destino?.split('::')[0].trim() || undefined;
                  const normalizar = (valor: string) => valor.trim().replace(/\s+/g, ' ')
                    .toLocaleLowerCase('pt-BR');
                  const metadados = [c.lineName, c.trainCode && `Trem ${c.trainCode}`, c.tipoServico,
                    c.plataforma && `Plataforma ${c.plataforma}`]
                    .filter((parte): parte is string => Boolean(parte))
                    .filter((parte, indice, partes) => {
                      const texto = normalizar(parte);
                      if (texto === normalizar(c.codigo)) return false;
                      if (destinoLimpo && texto.includes(normalizar(destinoLimpo))) return false;
                      return partes.findIndex(outra => normalizar(outra) === texto) === indice;
                    });
                  const isAssinada = c.assinada !== false;
                  const itemOpacity = isAssinada ? 1 : 0.55;
                  const isRealtime = c.qualidade === "Ao vivo";
                  const isEstimated = c.qualidade === "Estimado";
                  const fundoStatus = isRealtime
                    ? misturar("#10B981", cores.fundoCard, temaAtual === "escuro" ? 0.20 : 0.12)
                    : isEstimated
                      ? misturar("#0EA5E9", cores.fundoCard, temaAtual === "escuro" ? 0.20 : 0.10)
                      : cores.fundoCard;
                  const corStatus = isRealtime
                    ? (temaAtual === "escuro" ? "#6EE7B7" : "#07883f")
                    : isEstimated
                      ? (temaAtual === "escuro" ? "#7DD3FC" : "#0369A1")
                      : cores.textoSecundario;
                  const textoPrimario = isAssinada
                    ? cores.textoPrimario
                    : cores.textoSecundario;
                  const indicadorCor = isAssinada
                    ? c.cor
                    : misturar(c.cor, cores.fundoCard, 0.25);
                  const itemExpandido = chegadaExpandidaId === c.id;
                  const barca = (c.modal ?? physicalModal) === "barca"
                    ? apresentarEventoBarca({ eventType: c.eventType, destino: destinoLimpo,
                      nomeLinha: c.lineName, nomeParada: parada?.nome })
                    : null;

                  return renderRadarVehicleCard({cardKey:c.id,cores,accent:c.cor,badgeColor:indicadorCor,dark:temaAtual==='escuro',sheet:true,opacity:itemOpacity,
                    onPress:()=>setChegadaExpandidaId(current=>current===c.id?null:c.id),
                    badge: React.createElement(identidadeModalMapa(c.modal ?? physicalModal).Icon, { size: 19, color: indicadorCor }),
                    title:barca ? barca.titulo : apresentarIdentidadeLinha({ codigo: c.codigo, nome: c.lineName, modal: c.modal ?? physicalModal }).titulo,titleColor:textoPrimario,subtitle:barca ? (c.lineName ?? destinoLimpo) : destinoLimpo,subtitleLines:1,
                    metadata:<View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
                          {barca && (
                            <Text style={{ fontSize: 11, fontWeight: "800", paddingHorizontal: 6,
                              paddingVertical: 1, borderRadius: 999,
                              color: barca.saida ? corStatus : cores.textoSecundario,
                              backgroundColor: barca.saida ? fundoStatus : cores.fundoCard }}>
                              {barca.selo}
                            </Text>
                          )}
                          {!barca && <Text style={{ fontSize: 11, fontWeight: "700", paddingHorizontal: 6,
                            paddingVertical: 1, borderRadius: 999,
                            color: corStatus, backgroundColor: fundoStatus }}>
                            {c.qualidade}
                          </Text>}
                          {statusLabel && (
                            <Text numberOfLines={1} style={{ fontSize: 11, color: cores.perigo, fontWeight: "700" }}>
                              {statusLabel}
                            </Text>
                          )}
                        </View>,
                    trailing:<View style={{ flexDirection: "row", alignItems: "center", gap: 2, marginLeft: 8, flexShrink: 0 }}>
                        <View style={{ alignItems: "flex-end" }}>
                          <Text numberOfLines={1} style={{ fontSize: c.etaSeg == null ? 13 : barca ? (barca.saida ? 18 : 14) : 16, fontWeight: "800", color: barca && !barca.saida ? cores.textoSecundario : textoPrimario }}>
                            {c.etaSeg == null ? 'Sem previsão' : etaLabel || horarioLabel}
                          </Text>
                          {!!etaLabel && !!c.horarioPrevistoLocal && (
                            <Text numberOfLines={1} style={{ fontSize: 11, color: cores.textoSecundario, marginTop: 1 }}>
                              {c.horarioPrevistoLocal}
                            </Text>
                          )}
                        </View>
                        {itemExpandido ? <ChevronUp size={15} color={cores.textoSecundario} />
                          : <ChevronRight size={15} color={cores.textoSecundario} />}
                      </View>,
                    children:itemExpandido && (
                        <View style={{ width: "100%", marginTop: 10, paddingTop: 10,
                          borderTopWidth: 1, borderTopColor: cores.bordaSuave }}>
                          {(metadados.length > 0 || confiancaLabel || (!c.referenciaDisponivel && c.qualidade !== "Programado")) && (
                            <Text style={{ fontSize: 12, color: cores.textoSecundario, marginBottom: 8 }}>
                              {[metadados.join(" · "), confiancaLabel && `Confiança ${confiancaLabel}`,
                                !c.referenciaDisponivel && c.qualidade !== "Programado" && "Sem posição no mapa"]
                                .filter(Boolean).join(" · ")}
                            </Text>
                          )}
                          <View style={{ flexDirection: "row", gap: 6 }}>
                            {[
                              ...(c.distanciaMetros != null ? [{ Icon: MapPin,
                                value: `${Math.round(c.distanciaMetros)} m`, label: "Distância" }] : []),
                              ...(c.etaSeg != null && c.horarioPrevistoLocal ? [{ Icon: Clock3, value: formatEta(c.etaSeg),
                                label: c.eventType === "DEPARTURE" ? "Saída" : "Chegada" }] : []),
                            ].map((metric) => <View key={metric.label} style={{ flex: 1, alignItems: "center",
                              paddingVertical: 8, borderRadius: 10, backgroundColor: cores.fundoCard }}>
                              <metric.Icon size={15} color={cores.textoSecundario} />
                              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", marginTop: 4,
                                color: cores.textoPrimario }}>{metric.value}</Text>
                              <Text style={{ fontSize: 12, color: cores.textoSecundario }}>{metric.label}</Text>
                            </View>)}
                          </View>
                          {onFocarVeiculo && c.referenciaDisponivel && <Pressable
                            onPress={() => onFocarVeiculo(c)} style={{ marginTop: 8, minHeight: 48,
                              borderRadius: 10, flexDirection: "row", gap: 7, alignItems: "center",
                              justifyContent: "center", backgroundColor: fundoStatus }}>
                            <Map size={16} color={corStatus} />
                            <Text style={{ color: corStatus, fontSize: 12, fontWeight: "700" }}>Mostrar no mapa</Text>
                          </Pressable>}
                        </View>
                      )
                  });
                })
              ) : statusConsulta === "sucesso" ? (
                <View style={{ gap: 10, marginTop: 4 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      color: cores.textoSecundario,
                      lineHeight: 18,
                    }}
                  >
                    {filtroAtivo
                      ? `Nenhum próximo da linha ${filtroAtivo.codigo} agora.`
                      : "Nenhum próximo veículo previsto nesta seleção."}
                  </Text>
                  {filtroAtivo && (
                    <PressablePadrao
                      accessibilityRole="button"
                      accessibilityLabel="Mostrar próximos de todas as linhas"
                      onPress={() => setFiltroLinha(null)}
                      android_ripple={{ color: "rgba(127,127,127,.16)" }}
                      style={{
                        minHeight: 44,
                        alignSelf: "flex-start",
                        justifyContent: "center",
                        borderRadius: 999,
                        backgroundColor: cores.fundoSecundario,
                        paddingHorizontal: 16,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "700",
                          color: cores.textoPrimario,
                        }}
                      >
                        Ver todas as linhas
                      </Text>
                    </PressablePadrao>
                  )}
                </View>
              ) : statusConsulta === "carregando" ? (
                <ChegadasSkeleton cores={cores} />
              ) : null}
                  {abaFolha === "proximos" && passengerRowsFiltradas.length>visibleResults&&<Pressable accessibilityRole="button" accessibilityLabel="Mostrar mais veículos" onPress={()=>setVisibleResults(n=>n+20)} style={{minHeight:44,justifyContent:"center",alignItems:"center"}}><Text style={{color:cores.iconePrimario,fontWeight:"700"}}>Mostrar mais</Text></Pressable>}
              {!!parada && (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Algo errado nesta parada? Avisar o NoPonto"
                  onPress={() => setReporteAberto(true)}
                  android_ripple={{ color: "rgba(127,127,127,.14)" }}
                  style={{
                    marginTop: 16,
                    minHeight: 56,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: cores.bordaSuave,
                    backgroundColor: cores.fundoCard,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}
                >
                  <Flag size={18} color={cores.textoSecundario} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "700",
                        color: cores.textoPrimario,
                      }}
                    >
                      Algo errado nesta parada?
                    </Text>
                    <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                      Avise o NoPonto e ajude a corrigir.
                    </Text>
                  </View>
                  <ChevronRight size={17} color={cores.textoSecundario} />
                </PressablePadrao>
              )}
            </ScrollView>
          </Animated.View>
        )}
      </TutorialTarget>
      <FormularioReporte
        visivel={reporteAberto}
        aoFechar={() => setReporteAberto(false)}
        contexto="parada"
        contextoEstruturado={{
          origem: "parada",
          modal: modalTitulo ?? undefined,
          paradaId: parada?.paradaId,
          paradaNome: parada?.nome,
          linhaCodigo: linhas.length === 1 ? linhas[0].codigo : undefined,
          linhaNome: linhas.length === 1 ? linhas[0].nomeExibicao : undefined,
        }}
      />
    </>
  );
};

export default ParadaSheet;
