import Confirmacao from "../Confirmacao";
import TutorialTarget from "../tutorial/TutorialTarget";
import TutorialOverlay from "../tutorial/TutorialOverlay";
import { useTutorial } from "../tutorial/TutorialProvider";
import { lineModalStep } from "../tutorial/tutorialSteps";
import BotaoFavorito from "@/src/components/botaoFavorito";
import SelectModalLinhas from "@/src/components/linhasComponents/selectModalLinhas";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";
import BotaoFechar from "@/src/components/ui/BotaoFechar";
import Interruptor from "@/src/components/ui/Interruptor";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import EstadoFavoritos from "@/src/components/estadoFavoritos";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import { useFavoritos } from "@/src/hooks/useFavoritos";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  MapPin,
  MapPinOff,
  MoreVertical,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react-native";
import { hapticTick } from "@/src/utils/haptics";
import { useTema } from "@/src/hooks/useTema";
import { LinhaSelecionadaInfo } from "@/src/hooks/useMobilidadeRio";
import { ModoSentido } from "@/src/types/transporte";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import React from "react";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  runOnJS,
} from "react-native-reanimated";
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import {
  IconeBarca,
  IconeBrt,
  IconeMetro,
  IconeOnibus,
  IconeTrem,
  IconeVlt,
} from "@/src/components/iconesModais";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alturaTotalNavBar } from "../../constants/navegacao";

const MAX_LINHAS_VIEW = 10;

interface Props {
  linhasSelecionadas: LinhaSelecionadaInfo[];
  todasLinhasSelecionadas?: LinhaSelecionadaInfo[];
  visualizacaoFavoritos?: boolean;
  favoritasConfiguradas?: LinhaSelecionadaInfo[];
  favoritasVisiveisIds?: ReadonlySet<string>;
  aoEscolherVisibilidadeFavorita?: (id: string) => void;
  aoAdicionarFavorita?: (id: string) => void;
  aoRemoverLinha: (linhaId: string) => void;
  aoToggleAtiva: (linhaId: string) => void;
  aoToggleSentido: (linhaId: string) => void;
  aoSelecionarSentido?: (linhaId: string, modo: ModoSentido) => void;
  aoToggleParadas: (linhaId: string) => void;
  aoAtualizarCor: (linhaId: string, cor: string) => void;
  sentidosPorLinha?: Record<string, { ida?: string; volta?: string }>;
  aberto: boolean;
  aoToggleAberto: () => void;
  modalAtivo?: string | null;
  mostrarBotaoToggle?: boolean;
  opcoesModal?: { id: string; nome: string }[];
  modalSelecionadoId?: string | null;
  aoSelecionarModal?: (modalId: string) => void;
  aoAdicionarLinha?: () => void;
  // Foco de verdade: a tela entra no modo foco da linha (banner com
  // sair/trocar) sem desligar as outras da lista.
  aoFocarLinha?: (linha: LinhaSelecionadaInfo) => void;
  aoRecolher?: () => void;
  limiteLinhasAtingido?: boolean;
}

// ─── Utilitários de cor ────────────────────────────────────────────────────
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

function hslToRgb(h: number, s: number, l: number) {
  const sN = s / 100;
  const lN = l / 100;
  const c = (1 - Math.abs(2 * lN - 1)) * sN;
  const hh = h / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh >= 0 && hh < 1) {
    r = c;
    g = x;
  } else if (hh >= 1 && hh < 2) {
    r = x;
    g = c;
  } else if (hh >= 2 && hh < 3) {
    g = c;
    b = x;
  } else if (hh >= 3 && hh < 4) {
    g = x;
    b = c;
  } else if (hh >= 4 && hh < 5) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const m = lN - c / 2;
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

function hslToHex(h: number, s: number, l: number) {
  const { r, g, b } = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

// ─── Geometria do color wheel ──────────────────────────────────────────────
function polarToCartesian(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function ringSegmentPath(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  startAngle: number,
  endAngle: number,
) {
  const startOuter = polarToCartesian(cx, cy, rOuter, endAngle);
  const endOuter = polarToCartesian(cx, cy, rOuter, startAngle);
  const startInner = polarToCartesian(cx, cy, rInner, startAngle);
  const endInner = polarToCartesian(cx, cy, rInner, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return [
    "M",
    startOuter.x,
    startOuter.y,
    "A",
    rOuter,
    rOuter,
    0,
    largeArc,
    0,
    endOuter.x,
    endOuter.y,
    "L",
    startInner.x,
    startInner.y,
    "A",
    rInner,
    rInner,
    0,
    largeArc,
    1,
    endInner.x,
    endInner.y,
    "Z",
  ].join(" ");
}

// ─── Ciclo de sentidos ─────────────────────────────────────────────────────
export const PROXIMO_SENTIDO: Record<ModoSentido, ModoSentido> = {
  ambos: "ida",
  ida: "volta",
  volta: "ambos",
};

// ─── IconeModal ────────────────────────────────────────────────────────────
function IconeModal({ modal, cor }: { modal: string; cor: string }) {
  switch (modal.toLowerCase()) {
    case "trem":
      return <IconeTrem color={cor} size={18} />;
    case "metro":
      return <IconeMetro color={cor} size={18} />;
    case "vlt":
      return <IconeVlt color={cor} size={18} />;
    case "barca":
      return <IconeBarca color={cor} size={18} />;
    case "brt":
      return <IconeBrt color={cor} size={18} />;
    default:
      return <IconeOnibus color={cor} size={18} />;
  }
}

// ─── LinhaCard ────────────────────────────────────────────────────────────
interface LinhaCardProps {
  modoRemocao: boolean;
  linha: LinhaSelecionadaInfo;
  aoRemover: () => void;
  aoToggleAtiva: () => void;
  aoAbrirConfig: () => void;
  aoAbrirOpcoes: () => void;
  aoFocar: () => void;
  isLast: boolean;
  favorita: boolean;
  favoritosProntos: boolean;
  aoToggleFavorita: () => void;
}

function LinhaCard({
  modoRemocao,
  linha,
  aoRemover,
  aoToggleAtiva,
  aoAbrirConfig,
  aoAbrirOpcoes,
  aoFocar,
  isLast,
  favorita, favoritosProntos, aoToggleFavorita,
}: LinhaCardProps) {
  const { cores } = useTema();
  const tutorial = useTutorial();

  const iconeBg = misturar(linha.cor, cores.fundoSecundario, 0.25);

  const identidade = apresentarIdentidadeLinha({ codigo: linha.linhaCodigo,
    nome: linha.modal === "onibus" || linha.modal === "brt"
      ? linha.subtitulo || linha.nomeExibicao : linha.nomeExibicao,
    modal: linha.modal });
  const codigo = identidade.titulo;
  const descricao = identidade.subtitulo;

  // Animação de scale ao pressionar
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  function handlePressIn() {
    scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
  }

  function handlePressOut() {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  }

  // Segurar abre as opcoes rapidas, igual aos tres pontinhos.
  function handleLongPress() { hapticTick(); aoAbrirOpcoes(); }

  // Toque na linha abre a personalizacao completa (visibilidade,
  // sentido, paradas e cor), como o tutorial ensina. Acesso rapido
  // sem abrir nada: estrela (favoritar) e mira (focar) na propria
  // linha; os tres pontinhos (ou segurar) abrem o mini card com
  // favoritar, personalizar e remover.

  return (
    <Animated.View>
      <Animated.View style={animStyle}>
          {/* ── Card normal ── */}
          <Pressable
            onPress={modoRemocao ? undefined : aoAbrirConfig}
            onLongPress={modoRemocao ? undefined : handleLongPress}
            onPressIn={modoRemocao ? undefined : handlePressIn}
            onPressOut={modoRemocao ? undefined : handlePressOut}
            android_ripple={{ color: "rgba(255,255,255,0.06)" }}
            style={[styles.card, { opacity: linha.ativa ? 1 : 0.45 }]}
          >
            {/* Ícone — esquerda, sem borda */}
            <View style={[styles.iconeWrapper, { backgroundColor: iconeBg }]}>
              <IconeModal modal={linha.modal} cor={linha.cor} />
            </View>

            {/* Textos — centro */}
            <View style={styles.textos}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                <Text
                  style={[styles.codigo, { color: cores.textoPrimario, flexShrink: 1 }]}
                  numberOfLines={1}
                >
                  {codigo}
                </Text>
                {identidade.turistica && <SeloTuristica />}
              </View>
              {!!descricao && (
                <TextoDeslizante
                  texto={descricao}
                  style={[styles.descricao, { color: cores.textoSecundario }]}
                />
              )}
            </View>

            <TutorialTarget kind="line" enabled={tutorial.step === "lineFavorite" && tutorial.lineId === linha.linhaId}>
            <BotaoFavorito favorita={favorita} disabled={!favoritosProntos} nome={codigo} onPress={aoToggleFavorita} />
            </TutorialTarget>
            {/* Focar (acesso rapido): mira na cor da linha, sem abrir
                card nenhum. Some no modo remocao, onde o toque da
                linha esta desligado e so a lixeira importa. */}
            {!modoRemocao && <PressablePadrao
              accessibilityRole="button" accessibilityLabel={`Focar linha ${codigo} no mapa`}
              accessibilityHint="Mostra só esta linha no mapa"
              onPress={(event) => { event.stopPropagation(); hapticTick(); aoFocar(); }}
              onPressIn={(event) => event.stopPropagation()}
              onPressOut={(event) => event.stopPropagation()}
              onLongPress={(event) => event.stopPropagation()}
              style={({ pressed }) => ({ width: 40, height: 44, flexShrink: 0, marginLeft: 2,
                alignItems: "center", justifyContent: "center", borderRadius: 12,
                borderWidth: 1,
                borderColor: misturar(linha.cor, cores.fundoPainel, pressed ? 0.65 : 0.4),
                backgroundColor: misturar(linha.cor, cores.fundoPainel, pressed ? 0.3 : 0.14),
                transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <Crosshair color={linha.cor} size={20} strokeWidth={2.2} />
            </PressablePadrao>}
            {/* Tres pontinhos: opcoes rapidas sem abrir a personalizacao.
                No modo remocao, a lixeira ocupa o mesmo espaco. */}
            {modoRemocao ? <PressablePadrao
              accessibilityRole="button" accessibilityLabel={`Remover linha ${codigo}`}
              onPress={(event) => { event.stopPropagation(); aoRemover(); }}
              style={({ pressed }) => ({ width: 40, height: 40, flexShrink: 0,
                alignItems: "center", justifyContent: "center", borderRadius: 10,
                backgroundColor: pressed ? cores.fundoSecundario : "transparent" })}>
              <Trash2 size={18} color={cores.perigo} />
            </PressablePadrao> : <PressablePadrao
              accessibilityRole="button" accessibilityLabel={`Opções rápidas da linha ${codigo}`}
              onPress={(event) => { event.stopPropagation(); hapticTick(); aoAbrirOpcoes(); }}
              onPressIn={(event) => event.stopPropagation()}
              onPressOut={(event) => event.stopPropagation()}
              style={({ pressed }) => ({ width: 40, height: 44, flexShrink: 0, marginLeft: 2,
                alignItems: "center", justifyContent: "center", borderRadius: 12,
                backgroundColor: pressed ? cores.fundoSecundario : "transparent",
                transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <MoreVertical color={cores.textoSecundario} size={20} strokeWidth={2} />
            </PressablePadrao>}
          </Pressable>
      </Animated.View>

      {/* Divisor */}
      {!isLast && (
        <View style={styles.divisorWrapper}>
          <View
            style={[styles.divisor, { backgroundColor: cores.bordaSuave }]}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  iconeWrapper: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  textos: {
    flex: 1,
    justifyContent: "center",
  },
  codigo: {
    fontWeight: "700",
    fontSize: 15,
    letterSpacing: 0.1,
  },
  descricao: {
    fontSize: 12,
    marginTop: 2,
  },
  divisorWrapper: {
    alignItems: "center",
  },
  divisor: {
    width: "80%",
    height: 1.5,
  },
});

// ─── ColorWheel ───────────────────────────────────────────────────────────
function ColorWheel({
  cor,
  onChange,
}: {
  cor: string;
  onChange: (cor: string) => void;
}) {
  const { cores } = useTema();
  const size = 190;
  const center = size / 2;
  const outer = 84;
  const inner = 52;
  const segments = 360;

  const parts = React.useMemo(() => {
    const list: { key: string; color: string; path: string }[] = [];
    for (let i = 0; i < segments; i += 1) {
      const start = (i / segments) * 360;
      const end = ((i + 1) / segments) * 360;
      const color = hslToHex((i / segments) * 360, 90, 52);
      list.push({
        key: `${i}-${color}`,
        color,
        path: ringSegmentPath(center, center, outer, inner, start, end),
      });
    }
    return list;
  }, [center, inner, outer, segments]);

  return (
    <View style={{ alignItems: "center" }}>
      <Svg width={size} height={size}>
        {parts.map((p) => (
          <Path
            key={p.key}
            d={p.path}
            fill={p.color}
            onPress={() => onChange(p.color)}
          />
        ))}
        <Circle
          cx={center}
          cy={center}
          r={inner - 10}
          fill={cor}
          stroke="#FFFFFF"
          strokeWidth={2}
        />
      </Svg>
      <Text
        style={{
          marginTop: 6,
          fontSize: 11,
          fontWeight: "700",
          color: cores.textoSecundario,
        }}
      >
        {cor.toUpperCase()}
      </Text>
    </View>
  );
}

// ─── LinhasContainer ──────────────────────────────────────────────────────
function LinhasContainer({
  linhasSelecionadas,
  todasLinhasSelecionadas = linhasSelecionadas,
  visualizacaoFavoritos = false,
  favoritasConfiguradas = [],
  favoritasVisiveisIds = new Set<string>(),
  aoEscolherVisibilidadeFavorita,
  aoAdicionarFavorita,
  aoRemoverLinha,
  aoToggleAtiva,
  aoToggleSentido,
  aoSelecionarSentido,
  aoToggleParadas,
  aoAtualizarCor,
  aberto,
  aoToggleAberto,
  modalAtivo,
  mostrarBotaoToggle = true,
  opcoesModal = [],
  modalSelecionadoId,
  aoSelecionarModal,
  aoAdicionarLinha,
  aoFocarLinha,
  aoRecolher,
  limiteLinhasAtingido = false,
}: Props) {
  const { cores, temaAtual } = useTema();
  const insets = useSafeAreaInsets();
  const favoritos = useFavoritos();
  const [remocao, setRemocao] = React.useState<{ linhaId: string; linhaCodigo: string; favorita: boolean } | null>(null);
  const confirmarRemocao = (linha: LinhaSelecionadaInfo) => {
    const titulo = apresentarIdentidadeLinha({ codigo: linha.linhaCodigo,
      nome: linha.subtitulo || linha.nomeExibicao, modal: linha.modal }).titulo;
    setRemocao(atual => atual ?? { linhaId: linha.linhaId, linhaCodigo: titulo,
      favorita: visualizacaoFavoritos });
  };

  const tutorial = useTutorial();
  const tutorialEditing = tutorial.chapter === 4 && lineModalStep(tutorial.step);
  const listRef = React.useRef<ScrollView>(null);
  const configRef = React.useRef<ScrollView>(null);
  const rowOffsets = React.useRef<Record<string, number>>({});


  const modalBase = cores.fundoPainel;
  const highlightAlpha = temaAtual === "escuro" ? 0.28 : 0.22;

  const [linhaConfigId, setLinhaConfigId] = React.useState<string | null>(null);
  const [linhaOpcoesId, setLinhaOpcoesId] = React.useState<string | null>(null);
  const [corAberta, setCorAberta] = React.useState(false);
  const [modoRemocao, setModoRemocao] = React.useState(false);
  React.useEffect(() => {
    if (!aberto) setModoRemocao(false);
  }, [aberto]);
  React.useEffect(() => setCorAberta(false), [linhaConfigId]);

  const screenHeight = Dimensions.get("window").height;
  const SHEET_HEIGHT = Math.round(screenHeight * 0.52);
  const BASE_BOTTOM = 250;
  const GAP_BTN_SHEET = 5;

  const invalidateTutorialTargets = tutorial.invalidateTargets;
  const tutorialActive = Boolean(tutorial.step);
  const progress = useSharedValue(aberto ? 1 : 0);
  const [painelVisivel, setPainelVisivel] = React.useState(aberto);
  const aoRecolherRef = React.useRef(aoRecolher);
  aoRecolherRef.current = aoRecolher;
  const avisarRecolhimento = React.useCallback(() => {
    setPainelVisivel(false);
    aoRecolherRef.current?.();
  }, []);
  React.useEffect(() => {
    if (aberto) setPainelVisivel(true);
    progress.value = withTiming(aberto ? 1 : 0, { duration: tutorial.chapter === 4 && tutorial.reducedMotion ? 0 : 260 }, (finished) => {
      if (finished) { if (tutorialActive) runOnJS(invalidateTutorialTargets)(); if (!aberto) runOnJS(avisarRecolhimento)(); }
    });
  }, [aberto, progress, avisarRecolhimento, tutorial.chapter, tutorial.reducedMotion, invalidateTutorialTargets, tutorialActive]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * (SHEET_HEIGHT + 180) }],
    opacity: 0.85 + progress.value * 0.15,
  }));

  const toggleStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          -progress.value * (SHEET_HEIGHT - BASE_BOTTOM + GAP_BTN_SHEET),
      },
    ],
  }));

  const linhaConfig = React.useMemo(
    () =>
      linhaConfigId
        ? ((visualizacaoFavoritos ? favoritasConfiguradas : linhasSelecionadas).find((l) => l.linhaId === linhaConfigId) ?? null)
        : null,
    [linhaConfigId, linhasSelecionadas, visualizacaoFavoritos, favoritasConfiguradas],
  );

  const botaoFecharConfig = (
    <BotaoFechar rotulo="Fechar personalização da linha" tamanho={32} onPress={() => { setLinhaConfigId(null); tutorial.setLineModalOpen(false); }} />
  );
  const tutorialOwned = React.useRef(false);
  React.useEffect(() => {
    if (tutorialEditing && aberto) setLinhaConfigId(tutorial.lineId);
    else if (tutorialOwned.current || tutorial.chapter === 4) { setLinhaConfigId(null); tutorial.setLineModalOpen(false); setCorAberta(false); }
    tutorialOwned.current = tutorial.chapter === 4;
  }, [tutorial.step, tutorial.lineId, aberto, tutorialEditing]);
  React.useEffect(() => {
    if (tutorial.chapter !== 4 || !linhaConfig) tutorial.setLineModalOpen(false);
    return () => tutorial.setLineModalOpen(false);
  }, [tutorial.chapter, Boolean(linhaConfig), tutorial.setLineModalOpen]);
  React.useEffect(() => {
    if (!tutorialEditing && tutorial.chapter === 4 && tutorial.lineId) listRef.current?.scrollTo({y: rowOffsets.current[tutorial.lineId] ?? 0, animated: !tutorial.reducedMotion});
  }, [tutorial.step, tutorial.lineId, tutorialEditing, tutorial.reducedMotion]);

  React.useEffect(() => {
    if (linhaConfigId && !linhaConfig) { setLinhaConfigId(null); tutorial.setLineModalOpen(false); }
  }, [linhaConfigId, linhaConfig]);

  const linhaOpcoes = React.useMemo(
    () => linhaOpcoesId
      ? ((visualizacaoFavoritos ? favoritasConfiguradas : linhasSelecionadas)
        .find((l) => l.linhaId === linhaOpcoesId) ?? null)
      : null,
    [linhaOpcoesId, linhasSelecionadas, visualizacaoFavoritos, favoritasConfiguradas],
  );
  React.useEffect(() => {
    if (linhaOpcoesId && !linhaOpcoes) setLinhaOpcoesId(null);
  }, [linhaOpcoesId, linhaOpcoes]);
  // Focar: entra no modo foco da tela (so esta linha no mapa, banner
  // com sair/trocar) sem desligar as outras da lista; sair do foco
  // devolve o mapa como estava. Sem o callback, cai no comportamento
  // antigo de desligar as demais.
  const focarLinha = (linha: LinhaSelecionadaInfo) => {
    if (aoFocarLinha) aoFocarLinha(linha);
    else {
      todasLinhasSelecionadas.forEach((outra) => {
        if (outra.linhaId !== linha.linhaId && outra.ativa) aoToggleAtiva(outra.linhaId);
      });
      if (!linha.ativa) aoToggleAtiva(linha.linhaId);
    }
    // Toast neutro (padrao do app): confirma o foco mesmo com a
    // lista fechando e o banner do modo foco aparecendo embaixo.
    const titulo = apresentarIdentidadeLinha({ codigo: linha.linhaCodigo,
      nome: linha.subtitulo || linha.nomeExibicao, modal: linha.modal }).titulo;
    mostrarToast({ tipo: "neutro", titulo: `Focando na linha ${titulo}`,
      descricao: "Só ela fica visível no mapa. Saia do foco para ver as outras." });
  };
  const alternarFavorita = (linha: LinhaSelecionadaInfo) => {
    if (favoritos.linhas.some((item) => item.linhaId === linha.linhaId))
      favoritos.removerComDesfazer(linha.linhaId);
    else
      favoritos.alternar({ linhaId: linha.linhaId, codigo: linha.linhaCodigo,
        nome: linha.subtitulo || linha.nomeExibicao, modal: linha.modal });
  };

  return (
    <>
      {/* ── Botão toggle flutuante ─────────────────────────────────────── */}
      {mostrarBotaoToggle && (
        <Animated.View
          style={[
            {
              position: "absolute",
              right: 35,
              bottom: BASE_BOTTOM,
              zIndex: 34,
            },
            toggleStyle,
          ]}
        >
          <Pressable onPress={aoToggleAberto} hitSlop={10}>
            <View
              style={{
                borderRadius: 999,
                width: 48,
                height: 48,
                backgroundColor: cores.fundoPainel,
                borderWidth: 1,
                borderColor: cores.borda,
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#000",
                shadowOpacity: 0.15,
                shadowRadius: 6,
                elevation: 4,
              }}
            >
              {aberto ? (
                <ChevronDown
                  color={cores.iconePrimario}
                  size={20}
                  strokeWidth={2.5}
                />
              ) : modalAtivo === "trem" ? (
                <IconeTrem color={cores.iconePrimario} size={21} />
              ) : modalAtivo === "vlt" ? (
                <IconeVlt color={cores.iconePrimario} size={21} />
              ) : modalAtivo === "metro" ? (
                <IconeMetro color={cores.iconePrimario} size={21} />
              ) : modalAtivo === "barca" ? (
                <IconeBarca color={cores.iconePrimario} size={21} />
              ) : modalAtivo === "onibus" ? (
                <IconeOnibus color={cores.iconePrimario} size={21} />
              ) : (
                <IconeBrt color={cores.iconePrimario} size={21} />
              )}
            </View>
          </Pressable>
        </Animated.View>
      )}

      {/* ── Sheet principal ────────────────────────────────────────────── */}
      {(aberto || painelVisivel) && <Animated.View
        pointerEvents={aberto ? "auto" : "none"}
        style={[
          sheetStyle,
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            display: painelVisivel || aberto ? "flex" : "none",
            height: SHEET_HEIGHT,
            backgroundColor: cores.fundoPainel,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            borderWidth: 1,
            borderColor: cores.borda,
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 12,
            elevation: 10,
            zIndex: 33,
            overflow: "hidden",
          },
        ]}
      >
        {/* Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderBottomColor: cores.bordaSuave,
          }}
        >
          <Text
            style={{
              fontWeight: "700",
              fontSize: 15,
              color: cores.textoPrimario,
            }}
          >
            Linhas no Mapa
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderRadius: 20,
                backgroundColor: cores.fundoSecundario,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: cores.textoSecundario,
                }}
              >
                {visualizacaoFavoritos ? `${favoritos.linhas.length} favoritas` : `${linhasSelecionadas.length}/${MAX_LINHAS_VIEW}`}
              </Text>
            </View>
            <BotaoFechar rotulo="Fechar lista de linhas" tamanho={32} onPress={aoToggleAberto} />
          </View>
        </View>

        {/* Seletor de modal compartilhado com a tela Linhas; favorito fica fora dele. */}
        {opcoesModal.length > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1, minWidth: 0 }}>
          <SelectModalLinhas
            opcoes={opcoesModal}
            selecionadoId={visualizacaoFavoritos ? null : modalSelecionadoId}
            onSelecionar={(id) => { setModoRemocao(false); setLinhaConfigId(null); tutorial.setLineModalOpen(false); aoSelecionarModal?.(id); }}
          />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Filtrar favoritas"
            accessibilityState={{ selected: visualizacaoFavoritos }}
            onPress={() => { setModoRemocao(false); setLinhaConfigId(null); tutorial.setLineModalOpen(false); aoSelecionarModal?.(visualizacaoFavoritos ? (opcoesModal.find(m => m.id === modalAtivo)?.id ?? opcoesModal[0]?.id ?? "onibus") : "favoritos"); }}
            style={{ width: 48, height: 48, marginRight: 16, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: visualizacaoFavoritos ? "rgba(255,193,7,.16)" : cores.fundoSecundario }}>
            <EstrelaFavorito marcada={visualizacaoFavoritos} tamanho={21} />
          </Pressable>
          </View>
        )}

        {/* Ações fixas: fora da rolagem, entre o seletor e os cards. */}
        {!visualizacaoFavoritos && <View style={{ marginHorizontal: 16, paddingTop: 2, paddingBottom: 10 }}>
          <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 10 }}>
            {aoAdicionarLinha && <Pressable onPress={aoAdicionarLinha} accessibilityRole="button"
              accessibilityLabel={limiteLinhasAtingido ? "Limite de linhas atingido" : "Adicionar linha"}
              style={{ flex: 1, height: 42, flexDirection: "row",
                alignItems: "center", justifyContent: "center", gap: 6,
                paddingHorizontal: 12, borderRadius: 12, borderWidth: 1,
                borderColor: cores.borda,
                backgroundColor: cores.fundoPainel }}>
              <Plus size={17} color={cores.iconePrimario} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: cores.textoPrimario }}>Adicionar linha</Text>
            </Pressable>}
            <Pressable onPress={() => setModoRemocao((ativo) => !ativo)}
              disabled={!modoRemocao && linhasSelecionadas.length === 0}
              accessibilityRole="button" accessibilityLabel={modoRemocao ? "Concluir remoção de linhas" : "Ativar remoção de linhas"}
              accessibilityState={{ disabled: !modoRemocao && linhasSelecionadas.length === 0 }}
              style={{ width: 68, flexShrink: 0, height: 42,
                alignItems: "center", justifyContent: "center",
                opacity: !modoRemocao && linhasSelecionadas.length === 0 ? 0.5 : 1 }}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: cores.textoSecundario }}>
                {modoRemocao ? "Concluir" : "Limpar"}
              </Text>
            </Pressable>
          </View>
          {limiteLinhasAtingido && <Text style={{ marginTop: 6, fontSize: 11,
            color: cores.textoSecundario }}>Limite de 10 linhas neste modal. Remova uma para adicionar outra.</Text>}
        </View>}

        {/* Lista */}
        <ScrollView ref={listRef} keyboardShouldPersistTaps="handled"
          key={visualizacaoFavoritos ? "favoritos" : "modal"}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingTop: 4,
            paddingBottom: alturaTotalNavBar(insets.bottom) + 18,
          }}
          showsVerticalScrollIndicator={false}
        >
          <EstadoFavoritos {...favoritos} />
          {visualizacaoFavoritos ? <>
            {favoritos.status === "pronto" && favoritos.linhas.length === 0 &&
              <View style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 28, gap: 8 }}>
                <EstrelaFavorito marcada={false} tamanho={28} />
                <Text style={{ color: cores.textoPrimario, fontSize: 14, fontWeight: "600" }}>Suas linhas favoritas ficam aqui</Text>
                <Text style={{ color: cores.textoSecundario, fontSize: 12, textAlign: "center" }}>Toque na estrela de uma linha em Linhas e Horários para encontrá-la facilmente.</Text>
              </View>}
            {favoritasConfiguradas.filter((linha) => linha.ativa).length > 10 && <Text
              accessibilityLiveRegion="polite" style={{ marginHorizontal: 16, marginBottom: 10, fontSize: 12, color: cores.textoPrimario }}>
              Escolha até 10 linhas para mostrar simultaneamente. {favoritasVisiveisIds.size}/10 visíveis.
            </Text>}
            {favoritos.linhas.map((favorita, index) => {
              const config = favoritasConfiguradas.find((linha) => linha.linhaId === favorita.linhaId);
              if (!config) return null;
              // Mesma linha simples das outras secoes: tile, nome,
              // subtitulo, estrela e chevron. Tocar abre a configuracao
              // da linha, onde ficam visibilidade, paradas, sentido,
              // cor, adicionar a lista e desfavoritar.
              return <TutorialTarget key={favorita.linhaId} kind="line" clipRef={listRef} dimmed={tutorial.chapter === 4 && tutorial.lineId !== favorita.linhaId}
                enabled={tutorial.step === "lineControls" && tutorial.lineId === favorita.linhaId}
                onLayout={event => { rowOffsets.current[favorita.linhaId] = event.nativeEvent.layout.y; }}>
                <LinhaCard
                  modoRemocao={false}
                  linha={config}
                  favorita
                  favoritosProntos={favoritos.status === "pronto"}
                  aoToggleFavorita={() => favoritos.removerComDesfazer(favorita.linhaId)}
                  isLast={index === favoritos.linhas.length - 1}
                  aoRemover={() => confirmarRemocao(config)}
                  aoToggleAtiva={() => aoToggleAtiva(favorita.linhaId)}
                  aoAbrirConfig={() => { setLinhaConfigId(favorita.linhaId); if (tutorial.step === "lineControls" && tutorial.lineId === favorita.linhaId) tutorial.advance("next"); }}
                  aoAbrirOpcoes={() => setLinhaOpcoesId(favorita.linhaId)}
                  aoFocar={() => focarLinha(config)}
                />
              </TutorialTarget>;
            })}
          </> : <>
          {linhasSelecionadas.length === 0 ? (
            <View style={{ alignItems: "center", paddingVertical: 40 }}>
              <Text
                style={{
                  color: cores.textoSecundario,
                  fontSize: 13,
                  textAlign: "center",
                  lineHeight: 20,
                }}
              >
                Nenhuma linha selecionada{"\n"}Busque uma linha no campo acima
              </Text>
            </View>
          ) : (
            linhasSelecionadas.map((linha, index) => (
              <TutorialTarget key={linha.linhaId} kind="line" clipRef={listRef} dimmed={tutorial.chapter === 4 && tutorial.lineId !== linha.linhaId}
                enabled={tutorial.step === "lineControls" && tutorial.lineId === linha.linhaId}
                onLayout={event => { rowOffsets.current[linha.linhaId] = event.nativeEvent.layout.y; if (tutorial.chapter === 4 && tutorial.lineId === linha.linhaId) listRef.current?.scrollTo({y: event.nativeEvent.layout.y, animated: !tutorial.reducedMotion}); }}>
              <LinhaCard
                modoRemocao={modoRemocao && aberto}
                linha={linha}
                favorita={favoritos.linhas.some((item) => item.linhaId === linha.linhaId)}
                favoritosProntos={favoritos.status === "pronto"}
                aoToggleFavorita={() => alternarFavorita(linha)}
                isLast={index === linhasSelecionadas.length - 1}
                aoRemover={() => confirmarRemocao(linha)}
                aoToggleAtiva={() => aoToggleAtiva(linha.linhaId)}
                aoAbrirConfig={() => { setLinhaConfigId(linha.linhaId); if (tutorial.step === "lineControls" && tutorial.lineId === linha.linhaId) tutorial.advance("next"); }}
                aoAbrirOpcoes={() => setLinhaOpcoesId(linha.linhaId)}
                aoFocar={() => focarLinha(linha)}
              />
              </TutorialTarget>
            ))
          )}
          </>}
        </ScrollView>
      </Animated.View>}

      {/* ── Opcoes rapidas da linha (tres pontinhos ou segurar) ─────── */}
      <Modal transparent visible={Boolean(linhaOpcoes)} animationType="slide"
        onRequestClose={() => setLinhaOpcoesId(null)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" }}>
          <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            accessibilityLabel="Fechar opções rápidas"
            onPress={() => setLinhaOpcoesId(null)} />
          {linhaOpcoes && (() => {
            const identidade = apresentarIdentidadeLinha({ codigo: linhaOpcoes.linhaCodigo,
              nome: linhaOpcoes.modal === "onibus" || linhaOpcoes.modal === "brt"
                ? linhaOpcoes.subtitulo || linhaOpcoes.nomeExibicao : linhaOpcoes.nomeExibicao,
              modal: linhaOpcoes.modal });
            const favorita = favoritos.linhas.some((item) => item.linhaId === linhaOpcoes.linhaId);
            const fechar = () => setLinhaOpcoesId(null);
            // Mini card dos tres pontinhos (padrao das Rotinas:
            // linhas de icone + rotulo, destrutiva separada no fim):
            // focar e favoritar lado a lado (estrela padrao do app),
            // "Personalizar linha" abre o card grande de edicao e
            // "Remover linha" pede confirmacao. Na visualizacao de
            // favoritas nao ha linha de remover: desfavoritar ja e a
            // remocao, com toast de desfazer.
            const entrar = (ordem: number) => tutorial.reducedMotion
              ? undefined : FadeInDown.delay(ordem * 55).duration(240);
            const botaoRapido = {
              minHeight: 88, borderRadius: 18, padding: 14, gap: 8,
              justifyContent: "center" as const,
            };
            return (
              <View accessibilityViewIsModal style={{
                backgroundColor: cores.fundoPainel, borderTopLeftRadius: 24,
                borderTopRightRadius: 24, borderWidth: 1, borderColor: cores.borda,
                borderBottomWidth: 0, paddingHorizontal: 16, paddingTop: 10,
                paddingBottom: Math.max(20, insets.bottom + 12),
              }}>
                <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: cores.borda,
                  alignSelf: "center", marginBottom: 14 }} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <View style={[styles.iconeWrapper, { marginRight: 0,
                    backgroundColor: misturar(linhaOpcoes.cor, cores.fundoSecundario, 0.25) }]}>
                    <IconeModal modal={linhaOpcoes.modal} cor={linhaOpcoes.cor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "800", color: cores.textoPrimario }}>
                      {identidade.titulo}
                    </Text>
                    {!!identidade.subtitulo && (
                      <TextoDeslizante
                        texto={identidade.subtitulo}
                        style={{ fontSize: 12, marginTop: 1, lineHeight: 16, color: cores.textoSecundario }}
                      />
                    )}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6,
                      alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3,
                      backgroundColor: cores.fundoSecundario }}>
                      <View style={{ width: 7, height: 7, borderRadius: 4,
                        backgroundColor: linhaOpcoes.ativa ? linhaOpcoes.cor : cores.iconeSecundario }} />
                      <Text style={{ fontSize: 11, fontWeight: "700", color: cores.textoSecundario }}>
                        {linhaOpcoes.ativa ? "Visível no mapa" : "Oculta no mapa"}
                      </Text>
                    </View>
                  </View>
                  <BotaoFechar rotulo="Fechar opções rápidas" tamanho={32} onPress={fechar} />
                </View>
                <View style={{ gap: 10, marginTop: 6 }}>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Animated.View entering={entrar(0)} style={{ flex: 1 }}>
                      <PressablePadrao semEscala accessibilityRole="button"
                        accessibilityLabel="Focar no mapa"
                        onPress={() => { hapticTick(); focarLinha(linhaOpcoes); fechar(); }}
                        style={({ pressed }) => ({
                          ...botaoRapido,
                          backgroundColor: misturar(linhaOpcoes.cor, cores.fundoPainel, highlightAlpha),
                          borderWidth: 1, borderColor: linhaOpcoes.cor,
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        })}>
                        <Crosshair size={22} color={linhaOpcoes.cor} />
                        <View>
                          <Text style={{ fontSize: 14, fontWeight: "800", color: cores.textoPrimario }}>
                            Focar no mapa
                          </Text>
                          <Text style={{ fontSize: 11, marginTop: 2, lineHeight: 14, color: cores.textoSecundario }}>
                            Só esta linha visível
                          </Text>
                        </View>
                      </PressablePadrao>
                    </Animated.View>
                    <Animated.View entering={entrar(1)} style={{ flex: 1 }}>
                      <PressablePadrao semEscala accessibilityRole="button"
                        accessibilityLabel={favorita ? "Desfavoritar linha" : "Favoritar linha"}
                        accessibilityState={{ selected: favorita, disabled: favoritos.status !== "pronto" }}
                        disabled={favoritos.status !== "pronto"}
                        onPress={() => { hapticTick(); alternarFavorita(linhaOpcoes); fechar(); }}
                        style={({ pressed }) => ({
                          ...botaoRapido,
                          opacity: favoritos.status !== "pronto" ? 0.5 : 1,
                          backgroundColor: favorita
                            ? "rgba(255,193,7,.16)" : cores.fundoSecundario,
                          borderWidth: 1,
                          borderColor: favorita ? cores.fundoPrimario : cores.bordaSuave,
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        })}>
                        <EstrelaFavorito marcada={favorita} tamanho={22} />
                        <View>
                          <Text style={{ fontSize: 14, fontWeight: "800", color: cores.textoPrimario }}>
                            {favorita ? "Desfavoritar" : "Favoritar"}
                          </Text>
                          <Text style={{ fontSize: 11, marginTop: 2, lineHeight: 14, color: cores.textoSecundario }}>
                            {favorita ? "Está nas suas favoritas" : "Guardar nas favoritas"}
                          </Text>
                        </View>
                      </PressablePadrao>
                    </Animated.View>
                  </View>
                  <Animated.View entering={entrar(2)}>
                    <PressablePadrao semEscala accessibilityRole="button"
                      accessibilityLabel="Personalizar linha"
                      accessibilityHint="Abre visibilidade, sentido, paradas e cor da linha"
                      onPress={() => { hapticTick(); fechar(); setLinhaConfigId(linhaOpcoes.linhaId); }}
                      style={({ pressed }) => ({
                        flexDirection: "row", alignItems: "center", gap: 12,
                        minHeight: 62, paddingHorizontal: 14, borderRadius: 18,
                        borderWidth: 1, borderColor: cores.bordaSuave,
                        backgroundColor: pressed ? cores.fundoSecundario : cores.fundoPainel,
                        transform: [{ scale: pressed ? 0.99 : 1 }],
                      })}>
                      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center",
                        justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
                        <SlidersHorizontal size={19} color={cores.iconePrimario} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: cores.textoPrimario }}>
                          Personalizar linha
                        </Text>
                        <Text style={{ fontSize: 12, marginTop: 1, color: cores.textoSecundario }}>
                          {linhaOpcoes.ativa ? "Ocultar" : "Mostrar"}, sentido, paradas e cor
                        </Text>
                      </View>
                      <ChevronRight size={17} color={cores.iconeSecundario} />
                    </PressablePadrao>
                  </Animated.View>
                  {!visualizacaoFavoritos && (
                  <Animated.View entering={entrar(3)}>
                    <PressablePadrao semEscala accessibilityRole="button"
                      accessibilityLabel="Remover linha"
                      accessibilityHint="Pede confirmação antes de tirar a linha da lista"
                      onPress={() => { hapticTick(); fechar(); confirmarRemocao(linhaOpcoes); }}
                      style={({ pressed }) => ({
                        flexDirection: "row", alignItems: "center", gap: 12,
                        minHeight: 62, paddingHorizontal: 14, borderRadius: 18,
                        borderWidth: 1, borderColor: cores.bordaSuave,
                        backgroundColor: pressed ? "rgba(239,68,68,.14)" : cores.fundoPainel,
                        transform: [{ scale: pressed ? 0.99 : 1 }],
                      })}>
                      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center",
                        justifyContent: "center", backgroundColor: "rgba(239,68,68,.10)" }}>
                        <Trash2 size={19} color={cores.perigo} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: cores.perigo }}>
                          Remover linha
                        </Text>
                        <Text style={{ fontSize: 12, marginTop: 1, color: cores.textoSecundario }}>
                          Tira a linha da lista deste modal
                        </Text>
                      </View>
                    </PressablePadrao>
                  </Animated.View>
                  )}
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>

      {/* ── Modal de configuração individual ──────────────────────────── */}
      <Modal
        transparent
        visible={Boolean(linhaConfig)}
        animationType={tutorial.chapter === 4 ? "none" : "fade"}
        onShow={() => { if (tutorial.chapter === 4) tutorial.setLineModalOpen(true); }}
        onRequestClose={() => { setLinhaConfigId(null); tutorial.setLineModalOpen(false); }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.4)",
            justifyContent: tutorialEditing ? "flex-start" : "center",
            padding: 20,
          }}
        >
          <Pressable
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
            onPress={() => { setLinhaConfigId(null); tutorial.setLineModalOpen(false); }}
          />

          {tutorialEditing && <View style={{ alignItems: "flex-end", marginBottom: 8 }}>{botaoFecharConfig}</View>}
          {tutorialEditing && <TutorialOverlay inLineModal docked />}
          {linhaConfig && (
            <ScrollView ref={configRef}
              style={{
                borderRadius: 20,
                maxHeight: tutorialEditing ? undefined : corAberta ? "90%" : undefined,
                flexGrow: tutorialEditing ? 1 : 0,
                flexShrink: 1,
                backgroundColor: cores.fundoPainel,
                borderWidth: 1,
                borderColor: cores.borda,
              }}
              contentContainerStyle={{ padding: 16, paddingBottom: 20 }}
              showsVerticalScrollIndicator={corAberta}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: cores.borda,
                alignSelf: "center", marginBottom: 12 }} />
              {/* Header do modal */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center",
                  justifyContent: "center", marginRight: 10,
                  backgroundColor: misturar(linhaConfig.cor, cores.fundoPainel, 0.18) }}>
                  <IconeModal modal={linhaConfig.modal} cor={linhaConfig.cor} />
                </View>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        flexShrink: 1,
                        fontSize: 15,
                        fontWeight: "700",
                        color: cores.textoPrimario,
                      }}
                    >
                      {apresentarIdentidadeLinha({ codigo: linhaConfig.linhaCodigo,
                        nome: linhaConfig.subtitulo || linhaConfig.nomeExibicao,
                        modal: linhaConfig.modal }).titulo}
                    </Text>
                    {apresentarIdentidadeLinha({ codigo: linhaConfig.linhaCodigo,
                      nome: linhaConfig.subtitulo || linhaConfig.nomeExibicao,
                      modal: linhaConfig.modal }).turistica && <SeloTuristica />}
                  </View>
                  <Text
                    style={{
                      fontSize: 12,
                      color: cores.textoSecundario,
                      marginTop: 2,
                    }}
                  >
                    {apresentarIdentidadeLinha({ codigo: linhaConfig.linhaCodigo, nome: linhaConfig.subtitulo || linhaConfig.nomeExibicao, modal: linhaConfig.modal }).subtitulo || "Linha selecionada"}
                  </Text>
                </View>
                {!tutorialEditing && botaoFecharConfig}
              </View>

              {/* Opções */}
              <View style={{ marginTop: 14, gap: 8 }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {[
                    { title: "Visibilidade", subtitle: linhaConfig.ativa ? "Ocultar do mapa" : "Mostrar no mapa", active: linhaConfig.ativa,
                      icon: linhaConfig.ativa ? Eye : EyeOff, action: () => aoToggleAtiva(linhaConfig.linhaId) },
                    { title: "Paradas", subtitle: "Mostrar paradas da linha", active: linhaConfig.mostrarParadas,
                      icon: linhaConfig.mostrarParadas ? MapPin : MapPinOff,
                      action: () => aoToggleParadas(linhaConfig.linhaId) },
                  ].map((tile) => <TutorialTarget key={tile.title} kind="line" clipRef={configRef} reveal
                    dimmed={tutorialEditing && !(tutorial.step === "lineVisibility" && tile.title === "Visibilidade")}
                    enabled={tutorial.step === "lineVisibility" && tile.title === "Visibilidade"} style={{flex: 1}}>
                    <Pressable onPress={tile.action} style={{ flex: 1,
                    minHeight: 96, padding: 12, borderRadius: 14, alignItems: "center", justifyContent: "center",
                    backgroundColor: tile.active ? misturar(linhaConfig.cor, modalBase, highlightAlpha) : cores.fundoSecundario,
                    borderWidth: 1, borderColor: tile.active ? linhaConfig.cor : cores.bordaSuave }}>
                    <tile.icon size={23} color={tile.active ? linhaConfig.cor : cores.textoSecundario} />
                    <Text style={{ marginTop: 7, fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>{tile.title}</Text>
                    <Text style={{ marginTop: 2, fontSize: 9, textAlign: "center", color: cores.textoSecundario }}>{tile.subtitle}</Text>
                  </Pressable></TutorialTarget>)}
                </View>

                <TutorialTarget kind="line" clipRef={configRef} reveal dimmed={tutorialEditing && tutorial.step !== "lineDirection"} enabled={tutorial.step === "lineDirection"}
                  style={{ marginTop: 4 }}>
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 8 }}>
                    <ArrowLeftRight size={18} color={linhaConfig.cor} />
                    <View><Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>Sentido</Text>
                      <Text style={{ fontSize: 9, color: cores.textoSecundario }}>Selecionar o sentido da linha</Text></View>
                  </View>
                  <View style={{ flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
                    {(["volta", "ambos", "ida"] as ModoSentido[]).map((modo) => {
                      const active = linhaConfig.modoSentido === modo;
                      const label = modo === "ambos" ? "Ambos"
                        : modo === "volta" ? "Sentido Volta" : "Sentido Ida";
                      return <Pressable key={modo} onPress={() => aoSelecionarSentido
                        ? aoSelecionarSentido(linhaConfig.linhaId, modo) : aoToggleSentido(linhaConfig.linhaId)}
                        accessibilityRole="button" accessibilityLabel={`Selecionar ${label}`}
                        style={{ flex: 1, minHeight: 52, paddingHorizontal: 4, borderRadius: 10,
                          alignItems: "center", justifyContent: "center", backgroundColor: active
                            ? misturar(linhaConfig.cor, modalBase, highlightAlpha) : "transparent",
                          borderWidth: active ? 1 : 0, borderColor: linhaConfig.cor }}>
                        {modo === "ambos" ? <ArrowLeftRight size={16} color={active ? linhaConfig.cor : cores.textoSecundario} />
                          : modo === "volta" ? <ArrowLeft size={16} color={active ? linhaConfig.cor : cores.textoSecundario} />
                            : <ArrowRight size={16} color={active ? linhaConfig.cor : cores.textoSecundario} />}
                        <Text numberOfLines={1} style={{ marginTop: 3, fontSize: 9, fontWeight: active ? "700" : "500",
                          color: active ? linhaConfig.cor : cores.textoPrimario }}>{label}</Text>
                      </Pressable>;
                    })}
                  </View>
                </TutorialTarget>

              </View>

              {/* ColorWheel */}
              <TutorialTarget kind="line" clipRef={configRef} reveal dimmed={tutorialEditing && tutorial.step !== "lineColor"} enabled={tutorial.step === "lineColor"} style={{ marginTop: 10, borderRadius: 12, backgroundColor: cores.fundoSecundario,
                borderWidth: 1, borderColor: cores.bordaSuave, overflow: "hidden" }}>
                <Pressable onPress={() => setCorAberta((value) => !value)} style={{ padding: 12,
                  flexDirection: "row", alignItems: "center", gap: 9 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: linhaConfig.cor }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>Cor da linha</Text>
                    <Text style={{ fontSize: 10, color: cores.textoSecundario }}>{linhaConfig.cor.toUpperCase()}</Text>
                  </View>
                  {corAberta ? <ChevronUp size={16} color={cores.textoSecundario} />
                    : <ChevronDown size={16} color={cores.textoSecundario} />}
                </Pressable>
                {corAberta && <View style={{ padding: 12, borderTopWidth: 1, borderTopColor: cores.bordaSuave }}>
                  <ColorWheel cor={linhaConfig.cor}
                    onChange={(cor) => aoAtualizarCor(linhaConfig.linhaId, cor)} />
                  <Text style={{ marginTop: 12, marginBottom: 8, fontSize: 10, fontWeight: "700",
                    color: cores.textoSecundario }}>Cores sugeridas</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
                    {["#10B981", "#2563EB", "#EF4444", "#F59E0B", "#F97316", "#7C3AED", "#0891B2", "#475569"]
                      .map((cor) => <Pressable key={cor} onPress={() => aoAtualizarCor(linhaConfig.linhaId, cor)}
                        accessibilityRole="radio" accessibilityState={{ selected: linhaConfig.cor.toUpperCase() === cor }}
                        accessibilityLabel={`Usar cor ${cor}`} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
                        <View style={{ width: 25, height: 25, borderRadius: 13, backgroundColor: cor,
                          borderWidth: linhaConfig.cor.toUpperCase() === cor ? 3 : 1,
                          borderColor: linhaConfig.cor.toUpperCase() === cor ? cores.textoPrimario : cores.borda }} />
                      </Pressable>)}
                  </View>
                </View>}
              </TutorialTarget>
              {visualizacaoFavoritos && favoritasConfiguradas.filter((linha) => linha.ativa).length > 10 && (
                <View style={{ marginTop: 10, minHeight: 56, borderRadius: 12, paddingHorizontal: 12,
                  flexDirection: "row", alignItems: "center", gap: 10,
                  backgroundColor: cores.fundoSecundario }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>
                      Mostrar nesta visualização
                    </Text>
                    <Text style={{ fontSize: 11, color: cores.textoSecundario }}>
                      Até 10 favoritas aparecem no mapa ao mesmo tempo.
                    </Text>
                  </View>
                  <Interruptor compacto
                    valor={favoritasVisiveisIds.has(linhaConfig.linhaId)}
                    rotulo="Mostrar nesta visualização"
                    desabilitado={!linhaConfig.ativa}
                    onAlternar={() => aoEscolherVisibilidadeFavorita?.(linhaConfig.linhaId)} />
                </View>
              )}
              {visualizacaoFavoritos
                && !todasLinhasSelecionadas.some((linha) => linha.linhaId === linhaConfig.linhaId) && (
                <PressablePadrao semEscala
                  onPress={() => aoAdicionarFavorita?.(linhaConfig.linhaId)}
                  accessibilityRole="button"
                  accessibilityLabel="Adicionar linha à lista normal"
                  style={{ marginTop: 10, minHeight: 48, borderRadius: 12, flexDirection: "row", gap: 7,
                    alignItems: "center", justifyContent: "center",
                    backgroundColor: cores.fundoPrimario }}>
                  <Plus size={17} color={cores.textoSobrePrimario} />
                  <Text style={{ fontSize: 13, fontWeight: "800", color: cores.textoSobrePrimario }}>
                    Adicionar à lista
                  </Text>
                </PressablePadrao>
              )}
              <TutorialTarget kind="line" clipRef={configRef} reveal dimmed={tutorialEditing && tutorial.step !== "lineRemove"} enabled={tutorial.step === "lineRemove"}>
              <Pressable onPress={() => {
                confirmarRemocao(linhaConfig);
              }}
                style={{ marginTop: 10, minHeight: 46, borderRadius: 12, flexDirection: "row", gap: 8,
                  alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,68,68,.10)" }}>
                <Trash2 color={cores.perigo} size={17} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: cores.perigo }}>{visualizacaoFavoritos ? "Desfavoritar linha" : "Remover linha"}</Text>
              </Pressable>
              </TutorialTarget>
            </ScrollView>
          )}
        </View>
      </Modal>
      <Confirmacao visivel={!!remocao}
        titulo={remocao?.favorita ? "Remover das favoritas?" : "Remover linha?"}
        variante="destrutiva" confirmarTexto="Remover"
        descricao={remocao?.favorita
          ? `A linha ${remocao.linhaCodigo} sairá das suas favoritas. Você poderá desfazer logo depois.`
          : `A linha ${remocao?.linhaCodigo ?? ""} será removida da sua lista. Você poderá adicioná-la novamente depois.`}
        onCancelar={() => setRemocao(null)} onConfirmar={() => {
          if (!remocao) return;
          // Favorita: removerComDesfazer ja mostra toast neutro com
          // Desfazer. Linha da lista: toast neutro aqui (sem desfazer,
          // a lista nao expoe restaurar para este container).
          if (remocao.favorita) favoritos.removerComDesfazer(remocao.linhaId);
          else {
            aoRemoverLinha(remocao.linhaId);
            mostrarToast({ tipo: "neutro", titulo: `Linha removida: ${remocao.linhaCodigo}`,
              descricao: "Você pode adicioná-la novamente pela busca." });
          }
          setLinhaConfigId(null); setLinhaOpcoesId(null); tutorial.setLineModalOpen(false); setRemocao(null);
        }}/>
    </>
  );
}

export default React.memo(LinhasContainer);
