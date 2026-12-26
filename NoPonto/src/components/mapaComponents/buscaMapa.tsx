import { useTutorial } from "../tutorial/TutorialProvider";
import { transportSearchStep } from "../tutorial/tutorialSteps";
import TutorialTarget from '../tutorial/TutorialTarget';
import { useTema } from "@/src/hooks/useTema";
import { useAnimatedPlaceholder } from "@/src/hooks/useAnimatedPlaceholder";
import type { ModalTransporteDto } from "@/src/types/transporte";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { CORES_RAMAIS_TREM } from "@/src/constants/coresRamalTrem";
import { LINHAS_BARCA_TECLADO, LINHAS_METRO_TECLADO, LINHAS_VLT_TECLADO } from "@/src/constants/linhasMetroVlt";
import { ArrowBigUp, Check, ChevronDown, Delete, Keyboard as KeyboardIcon, Mic, Search, X } from "lucide-react-native";
import CheckSelecao from "@/src/components/ui/CheckSelecao";
import React, { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, AppState, BackHandler, DeviceEventEmitter, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMovimentoReduzido } from "../demo/InterfaceDemo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { carregarModoTecladoPesquisa, type ModoTecladoPesquisa } from "@/src/services/storage";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";

type Cores = ReturnType<typeof useTema>["cores"];
type ModoShift = "off" | "shift" | "caps";

// Tempo máximo entre dois toques no shift para ativar o caps lock.
const INTERVALO_DUPLO_TOQUE_MS = 320;
// Deslocamento usado para esconder o painel do teclado abaixo da tela.
const DESLOCAMENTO_PAINEL = 340;

// O reconhecedor separa prefixo e número ("SV 866"); a busca espera "SV866".
function normalizarTranscricao(texto: string): string {
  return texto.replace(/\b(SV|SN|SP|SR|LECD|LEC)\s*-?\s*(?=\d)/gi, (_m, prefixo: string) => prefixo.toUpperCase());
}

const SEM_CAMADA_INTERNA = {
  backgroundColor: "transparent", borderWidth: 0,
  shadowColor: "transparent", shadowOpacity: 0, shadowRadius: 0, elevation: 0,
} as const;

const LINHAS_LETRAS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["⇧", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
];
const LINHAS_SIMBOLOS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["@", "#", "$", "%", "&", "-", "+", "(", ")", "/"],
  ["*", "\"", "'", ":", ";", "!", "?", "⌫"],
];

interface TextoBuscaStore {
  getSnapshot: () => string;
  subscribe: (listener: () => void) => () => void;
  set: (value: string) => void;
}
function criarTextoBuscaStore(valorInicial: string): TextoBuscaStore {
  let valor = valorInicial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => valor,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    set: (proximo) => { if (valor !== proximo) { valor = proximo; listeners.forEach((listener) => listener()); } },
  };
}

const CampoPesquisa = memo(function CampoPesquisa({ store, inputRef, cores, placeholder, placeholderTextColor, showSoftInputOnFocus, onFocus, onChangeText, selecaoRef, onSubmitEditing }: {
  store: TextoBuscaStore; inputRef: React.RefObject<TextInput | null>; cores: Cores;
  placeholder: string; placeholderTextColor: string; showSoftInputOnFocus: boolean;
  onFocus: () => void; onChangeText: (value: string) => void;
  selecaoRef: React.MutableRefObject<{ start: number; end: number }>; onSubmitEditing?: () => void;
}) {
  const value = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return <TextInput ref={inputRef} accessibilityLabel="Buscar linhas ou destinos"
    style={{ flex: 1, minWidth: 0, height: 44, fontSize: 13, color: cores.textoPrimario,
      ...SEM_CAMADA_INTERNA, borderRadius: 0, outlineWidth: 0,
      paddingVertical: 0, paddingHorizontal: 0 }}
    underlineColorAndroid="transparent" placeholder={placeholder}
    placeholderTextColor={placeholderTextColor} value={value}
    showSoftInputOnFocus={showSoftInputOnFocus} onFocus={onFocus}
    onChangeText={onChangeText}
    onSelectionChange={(event) => { selecaoRef.current = event.nativeEvent.selection; }}
    returnKeyType="search" onSubmitEditing={onSubmitEditing} />;
});

interface TeclaPesquisaProps {
  label: string; accessibilityLabel?: string; onPress: () => void;
  onPressInExtra?: () => void; onPressOutExtra?: () => void;
  cores: Cores; principal?: boolean; compacta?: boolean; accentColor?: string; selected?: boolean; grow?: number;
  suave?: boolean; destacada?: boolean; capsLock?: boolean; somenteIcone?: boolean; empilhado?: boolean;
  textoPequeno?: boolean; altura?: number;
  // Dispara onPress no instante do toque (como teclados de verdade), sem esperar soltar o dedo.
  aoTocar?: boolean;
}

function coresIguais(a: Cores, b: Cores) {
  if (a === b) return true;
  const chaves = Object.keys(a) as (keyof Cores)[];
  if (chaves.length !== Object.keys(b).length) return false;
  return chaves.every((chave) => a[chave] === b[chave]);
}

// Callbacks são ignorados na comparação: todos só usam refs/setters estáveis (acoesRef),
// então nunca ficam "velhos". Assim a tecla só re-renderiza quando algo visual muda.
function propsIguais(anterior: TeclaPesquisaProps, proximo: TeclaPesquisaProps) {
  const a = anterior as unknown as Record<string, unknown>;
  const p = proximo as unknown as Record<string, unknown>;
  const chaves = Object.keys(p);
  if (chaves.length !== Object.keys(a).length) return false;
  for (const chave of chaves) {
    if (typeof p[chave] === "function" && typeof a[chave] === "function") continue;
    if (chave === "cores") {
      if (!coresIguais(a[chave] as Cores, p[chave] as Cores)) return false;
      continue;
    }
    if (a[chave] !== p[chave]) return false;
  }
  return true;
}

const TeclaPesquisa = memo(function TeclaPesquisa({ label, accessibilityLabel, onPress, onPressInExtra, onPressOutExtra, cores, principal = false, compacta = false, accentColor, selected = false, grow = 1, suave = false, destacada = false, capsLock = false, somenteIcone = false, empilhado = false, textoPequeno = false, altura, aoTocar = false }: TeclaPesquisaProps) {
  const movimentoReduzido = useMovimentoReduzido();
  const escala = useRef(new Animated.Value(1)).current;
  const balão = useRef(new Animated.Value(0)).current;
  const animacaoEscalaRef = useRef<Animated.CompositeAnimation | null>(null);
  const animacaoBalaoRef = useRef<Animated.CompositeAnimation | null>(null);
  const disparouNoToqueRef = useRef(false);
  const especial = label === "⌫" || label === "⇧";
  const comBalao = label.length === 1 && !especial;
  const alturaExterna = altura ?? (compacta ? 42 : 50);
  const animar = (valor: number) => {
    animacaoEscalaRef.current?.stop();
    animacaoEscalaRef.current = Animated.timing(escala, { toValue: valor, duration: movimentoReduzido ? 0 : 65, useNativeDriver: true });
    animacaoEscalaRef.current.start();
  };
  const animarBalao = (valor: number) => {
    animacaoBalaoRef.current?.stop();
    if (valor) balão.setValue(0);
    animacaoBalaoRef.current = Animated.timing(balão, { toValue: movimentoReduzido ? 0 : valor, duration: movimentoReduzido ? 0 : valor ? 35 : 65, useNativeDriver: true });
    animacaoBalaoRef.current.start();
  };
  const ativaCheia = principal || destacada;
  const fundo = ativaCheia ? cores.fundoPrimario : suave ? cores.fundoSecundario : cores.fundoCard;
  const fundoPressionado = suave ? cores.borda : cores.fundoSecundario;
  const corTexto = ativaCheia ? cores.textoSobrePrimario : cores.textoPrimario;
  const corIcone = ativaCheia ? cores.textoSobrePrimario : cores.iconeSecundario;
  // shortcut: reactCompiler ignora style-função no Pressable; estado local garante o feedback.
  const [pressionada, setPressionada] = useState(false);
  return <Animated.View style={{ flex: compacta ? 1 : grow, minWidth: 0, height: alturaExterna, margin: compacta ? 0 : 3, alignItems: "stretch", borderRadius: 9, borderWidth: (selected && accentColor) ? 1.5 : 1, borderColor: ativaCheia ? cores.textoDestaque : selected && accentColor ? accentColor : cores.borda, backgroundColor: fundo, transform: [{ scale: escala }] }}>
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? `Digitar ${label}`} accessibilityState={selected || destacada ? { selected: true } : undefined}
      android_ripple={{ color: cores.fundoPrimarioSuave }}
      onPress={() => {
        // Se a ação já foi disparada no toque, ignora; cobre também ativação por leitor de tela.
        if (disparouNoToqueRef.current) { disparouNoToqueRef.current = false; return; }
        onPress();
      }}
      onPressIn={() => {
        setPressionada(true); animar(0.94); if (comBalao) animarBalao(1); onPressInExtra?.();
        if (aoTocar) { disparouNoToqueRef.current = true; onPress(); }
      }}
      onPressOut={() => {
        setPressionada(false); animar(1); animarBalao(0); onPressOutExtra?.();
        setTimeout(() => { disparouNoToqueRef.current = false; }, 0);
      }}
      style={{ height: alturaExterna - 2, alignSelf: "stretch", paddingHorizontal: compacta ? 4 : 0, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: pressionada ? fundoPressionado : "transparent" }}>
      {label === "⌫"
        ? <Delete size={18} color={corIcone} />
        : label === "⇧"
          ? <View pointerEvents="none" style={{ alignItems: "center", justifyContent: "center", gap: 2 }}>
              <ArrowBigUp size={20} color={destacada ? cores.textoSobrePrimario : corIcone} fill={destacada ? cores.textoSobrePrimario : "none"} />
              {capsLock && <View style={{ width: 12, height: 2.5, borderRadius: 2, backgroundColor: cores.textoSobrePrimario }} />}
            </View>
          : somenteIcone
            ? <Search size={20} color={corIcone} />
            : empilhado
              ? <View pointerEvents="none" style={{ alignItems: "center", justifyContent: "center", gap: 4 }}>
                  <Search size={18} color={corIcone} />
                  <Text allowFontScaling={false} numberOfLines={1} style={{ textAlign: "center", color: corTexto, fontSize: 11, fontWeight: "700" }}>{label}</Text>
                </View>
              : accentColor
                ? <View pointerEvents="none" style={{ width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 5 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: accentColor }} />
                    <Text allowFontScaling={false} numberOfLines={1} style={{ flexShrink: 1, textAlign: "center", color: corTexto, fontSize: compacta ? 13 : 14, fontWeight: "700" }}>{label}</Text>
                    <CheckSelecao selecionado={selected} tamanho={15} mostrarVazio={false} />
                  </View>
                : <Text allowFontScaling={false} style={{ textAlign: "center", color: corTexto, fontSize: textoPequeno ? 12 : compacta ? 13 : 15, fontWeight: "700" }}>{label}</Text>}
    </Pressable>
    {comBalao && <Animated.View pointerEvents="none" style={{ position: "absolute", alignSelf: "center", bottom: "100%", minWidth: 34, height: 38, marginBottom: 3, paddingHorizontal: 8, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPainel, borderWidth: 1, borderColor: cores.borda, elevation: 5, opacity: balão, transform: [{ translateY: balão.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}><Text style={{ color: cores.textoPrimario, fontSize: 18, fontWeight: "600" }}>{label}</Text></Animated.View>}
  </Animated.View>;
}, propsIguais);

function PainelPesquisaVoz({ cores, ouvindo, solicitando, transcricao, erro, resultadoPronto, movimentoReduzido,
  onMicrofone, onCancelar, onConfirmar, onAbrirConfiguracoes }: {
  cores: Cores; ouvindo: boolean; solicitando: boolean;
  transcricao: string; erro: string; resultadoPronto: boolean; movimentoReduzido: boolean;
  onMicrofone: () => void; onCancelar: () => void; onConfirmar: () => void; onAbrirConfiguracoes: () => void;
}) {
  const pulso = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ouvindo || movimentoReduzido) {
      pulso.stopAnimation();
      pulso.setValue(0);
      return;
    }
    const animacao = Animated.loop(Animated.sequence([
      Animated.timing(pulso, { toValue: 1, duration: 900, useNativeDriver: true }),
      Animated.timing(pulso, { toValue: 0, duration: 900, useNativeDriver: true }),
    ]));
    animacao.start();
    return () => animacao.stop();
  }, [ouvindo, movimentoReduzido, pulso]);

  const estado = erro ? "Erro" : solicitando ? "Preparando" : ouvindo ? "Ouvindo" : resultadoPronto ? "Pronto" : "Inativo";
  const estadoCor = erro ? cores.perigo : ouvindo ? "#22C55E" : resultadoPronto ? cores.fundoPrimario : cores.textoSecundario;
  const titulo = erro ? "Não foi possível ouvir" : solicitando ? "Preparando microfone…" : ouvindo ? "Ouvindo…" : resultadoPronto ? "Confira o texto reconhecido" : "Toque no microfone para falar";
  const alturas = [10, 18, 26, 18, 12];
  return <View style={{ paddingTop: 2, paddingBottom: 2 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }}>
      <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: `${cores.fundoPrimario}2E` }}>
        <Mic size={15} color={cores.textoSobrePrimario} />
      </View>
      <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13, fontWeight: "700" }}>Pesquisar por voz</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: cores.fundoApp, borderWidth: 1, borderColor: cores.bordaSuave }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: estadoCor }} />
        <Text style={{ color: cores.textoSecundario, fontSize: 10, fontWeight: "700", letterSpacing: 0.3 }}>{estado.toUpperCase()}</Text>
      </View>
    </View>

    <View style={{ height: 92, alignItems: "center", justifyContent: "center", marginTop: 2 }}>
      <Animated.View pointerEvents="none" style={{ position: "absolute", width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: cores.fundoPrimario, opacity: pulso.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: pulso.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }] }} />
      <Pressable accessibilityRole="button" accessibilityLabel={ouvindo ? "Finalizar reconhecimento de voz" : "Tentar reconhecimento de voz novamente"} accessibilityState={{ selected: ouvindo, busy: solicitando }} disabled={solicitando} onPress={onMicrofone} android_ripple={{ color: cores.fundoPrimarioSuave, borderless: true }}
        style={{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPrimario, opacity: solicitando ? 0.7 : 1 }}>
        <Mic size={25} color={cores.textoSobrePrimario} />
      </Pressable>
    </View>

    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 2 }}>
      <View style={{ height: 30, flexDirection: "row", alignItems: "center", gap: 3 }}>
        <Animated.View style={{ flexDirection: "row", alignItems: "center", gap: 3, transform: [{ scaleY: ouvindo ? pulso.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) : 1 }] }}>
          {alturas.map((altura, i) => <View key={i} style={{ width: 3, height: ouvindo ? altura : 6, borderRadius: 2, backgroundColor: ouvindo ? cores.fundoPrimario : cores.borda }} />)}
        </Animated.View>
      </View>
      <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ maxWidth: "62%", color: erro ? cores.perigo : cores.textoSecundario, fontSize: 12, fontWeight: "600" }}>{titulo}</Text>
    </View>

    <View style={{ marginTop: 8, minHeight: 62, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoApp, justifyContent: "center" }}>
      <Text style={{ color: cores.textoSecundario, fontSize: 9, fontWeight: "700", letterSpacing: 0.6, marginBottom: 3 }}>TEXTO RECONHECIDO</Text>
      <Text numberOfLines={2} style={{ color: transcricao ? cores.textoPrimario : cores.textoSecundario, fontSize: 14, fontWeight: transcricao ? "700" : "400", fontStyle: transcricao ? "normal" : "italic" }}>{transcricao || (ouvindo ? "Aguardando sua fala…" : "Nada reconhecido ainda")}</Text>
    </View>
    {erro.includes("configurações do aplicativo") && <Pressable accessibilityRole="button" accessibilityLabel="Abrir configurações do aplicativo" onPress={onAbrirConfiguracoes} hitSlop={6} style={{ alignSelf: "flex-start", paddingVertical: 5, paddingHorizontal: 2 }}><Text style={{ color: cores.textoDestaque, fontSize: 11, fontWeight: "700" }}>Abrir configurações</Text></Pressable>}

    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancelar pesquisa por voz" onPress={onCancelar} android_ripple={{ color: cores.borda }}
        style={{ flex: 1, height: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: cores.fundoApp, borderWidth: 1, borderColor: cores.borda }}>
        <X size={16} color={cores.iconeSecundario} />
        <Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: "700" }}>Cancelar</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Confirmar texto reconhecido" accessibilityState={{ disabled: !resultadoPronto }} disabled={!resultadoPronto} onPress={onConfirmar} android_ripple={{ color: cores.fundoPrimarioSuave }}
        style={{ flex: 1, height: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: cores.fundoPrimario, opacity: resultadoPronto ? 1 : 0.45 }}>
        <Check size={16} color={cores.textoSobrePrimario} />
        <Text style={{ color: cores.textoSobrePrimario, fontSize: 13, fontWeight: "700" }}>Confirmar</Text>
      </Pressable>
    </View>
  </View>;
}

interface AcoesTeclado {
  inserir: (texto: string) => void;
  digitar: (rotulo: string) => void;
  limpar: () => void;
  dispararBusca: (texto?: string) => void;
  confirmarPesquisa: () => void;
  iniciarBackspace: () => void;
  pararBackspace: () => void;
  alternarShift: () => void;
  teclaInferior: (tecla: string) => void;
}

interface BuscaMapaProps {
  value: string;
  onChangeText: (value: string) => void;
  onClose: () => void;
  onFocus: () => void;
  active: boolean;
  focusRequest?: number;
  modais: ModalTransporteDto[];
  modalSelecionadoId: string;
  onSelecionarModal: (id: string) => void;
  onMenuAbertoChange?: (aberto: boolean) => void;
  placeholder?: string;
  placeholderSuggestions?: string[];
  onConfirm?: () => void;
}

// Memoizado: os ticks de GPS/snapshot/relogio da tela raiz nao podem
// re-renderizar a busca (teclado, voz, placeholder) com props iguais.
export default memo(function BuscaMapa({ value, onChangeText, onClose, onFocus, active, focusRequest = 0,
  modais, modalSelecionadoId, onSelecionarModal, onMenuAbertoChange,
  placeholder = "Buscar linha, parada ou destino", placeholderSuggestions = [],
  onConfirm,
}: BuscaMapaProps) {
  const tutorial = useTutorial();
  const wasTransport = useRef(false);
  const { cores, temaAtual } = useTema();
  const escuro = temaAtual === "escuro";
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [modoTeclado, setModoTeclado] = useState<ModoTecladoPesquisa>("noponto");
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const [layoutGeral, setLayoutGeral] = useState(false);
  const [layoutSimbolos, setLayoutSimbolos] = useState(false);
  const [shiftModo, setShiftModo] = useState<ModoShift>("shift");
  const shiftRef = useRef<ModoShift>("shift");
  const ultimoToqueShiftRef = useRef(0);
  const textoStoreRef = useRef<TextoBuscaStore | null>(null);
  if (!textoStoreRef.current) textoStoreRef.current = criarTextoBuscaStore(value);
  const textoStore = textoStoreRef.current;
  const textoRef = useRef(value);
  const selecaoRef = useRef({ start: value.length, end: value.length });
  const callbackTextoRef = useRef(onChangeText);
  callbackTextoRef.current = onChangeText;
  const esperaBackspaceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeticaoBackspaceRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [painelMontado, setPainelMontado] = useState(false);
  const [painelVozAberto, setPainelVozAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [solicitandoVoz, setSolicitandoVoz] = useState(false);
  const [transcricaoVoz, setTranscricaoVoz] = useState("");
  const [resultadoVozPronto, setResultadoVozPronto] = useState(false);
  const [erroVoz, setErroVoz] = useState("");
  const vozEmAndamentoRef = useRef(false);
  const tentativaPermissaoMicrofoneRef = useRef(false);
  const textoAnteriorVozRef = useRef(value);
  const [movimentoReduzido, setMovimentoReduzido] = useState(false);
  const deslocamentoPainel = useRef(new Animated.Value(0)).current;
  const acoesRef = useRef<AcoesTeclado>({} as AcoesTeclado);
  const [temTexto, setTemTexto] = useState(value.length > 0);
  const animatedPlaceholder = useAnimatedPlaceholder(placeholderSuggestions,
    active && value.length === 0);
  const selecionado = identidadeModalMapa(modalSelecionadoId);
  const IconSelecionado = selecionado.Icon;
  const nomeSelecionado = modais.find((modal) => modal.id === modalSelecionadoId)?.nome ?? "Ônibus";
  const corSeletor = escuro ? selecionado.cor : selecionado.texto;
  // OutsetBoxShadowDrawable recorta o interior. A sombra por elevation pode
  // aparecer através de superfícies translúcidas no Android.
  const sombraExternaAndroid = Platform.OS === "android" && Number(Platform.Version) >= 28;

  useSpeechRecognitionEvent("start", () => { vozEmAndamentoRef.current = true; setOuvindo(true); setSolicitandoVoz(false); setErroVoz(""); });
  useSpeechRecognitionEvent("end", () => { vozEmAndamentoRef.current = false; setOuvindo(false); setSolicitandoVoz(false); });
  useSpeechRecognitionEvent("result", (event) => {
    const texto = event.results[0]?.transcript ? normalizarTranscricao(event.results[0].transcript.trim()) : "";
    if (!texto) return;
    setTranscricaoVoz(texto);
    if (event.isFinal) {
      setResultadoVozPronto(true);
      substituirTexto(texto);
    }
  });
  useSpeechRecognitionEvent("error", (event) => {
    vozEmAndamentoRef.current = false;
    setOuvindo(false);
    setSolicitandoVoz(false);
    setResultadoVozPronto(false);
    if (event.error === "aborted") return;
    const mensagens: Record<string, string> = {
      "not-allowed": "A permissão do microfone foi negada. Habilite-a nas configurações do aplicativo.",
      "service-not-allowed": "O serviço de reconhecimento de voz está desativado ou indisponível neste aparelho.",
      "language-not-supported": "O idioma português não está disponível no serviço de reconhecimento.",
      "no-speech": "Nenhuma fala foi detectada. Tente novamente.",
      "audio-capture": "Não foi possível acessar o microfone.",
      network: "Falha de conexão durante o reconhecimento de voz.",
    };
    const mensagem = mensagens[event.error] ?? "Ocorreu um erro durante o reconhecimento de voz. Tente novamente.";
    setErroVoz(mensagem);
  });

  // Publica na hora a cada tecla: o filtro local (recentes, favoritos e
  // resultados ja na tela) reage ao digitar; quem espera e so a rede, que
  // ja tem o proprio atraso na tela pai.
  const publicarTexto = useCallback((texto: string) => {
    textoRef.current = texto;
    textoStore.set(texto);
    setTemTexto(texto.length > 0);
    callbackTextoRef.current(texto);
  }, [textoStore]);

  // Ao abrir o teclado, o shift começa ativo se o campo estiver vazio (primeira letra maiúscula).
  const resetarShift = useCallback(() => {
    const modo: ModoShift = textoRef.current.length === 0 ? "shift" : "off";
    shiftRef.current = modo;
    setShiftModo(modo);
  }, []);
  const definirShift = (modo: ModoShift) => {
    if (shiftRef.current === modo) return;
    shiftRef.current = modo;
    setShiftModo(modo);
  };

  useEffect(() => {
    if (textoStore.getSnapshot() === value) return;
    textoRef.current = value;
    setTemTexto(value.length > 0);
    selecaoRef.current = { start: value.length, end: value.length };
    textoStore.set(value);
  }, [textoStore, value]);

  useEffect(() => {
    if ((wasTransport.current && tutorial.chapter !== 6) || tutorial.step === "transportMap" || tutorial.step === "journeyDone") setMenuAberto(false);
    wasTransport.current = Boolean(tutorial.step) && tutorial.chapter === 6;
  }, [tutorial.step, tutorial.chapter]);
  useEffect(() => {
    onMenuAbertoChange?.(menuAberto);
  }, [menuAberto, onMenuAbertoChange]);

  useEffect(() => {
    let ativo = true;
    carregarModoTecladoPesquisa().then((modo) => { if (ativo) setModoTeclado(modo); });
    const subscription = DeviceEventEmitter.addListener("noponto:modo-teclado-pesquisa", (modo: ModoTecladoPesquisa) => {
      setModoTeclado(modo);
      setTecladoAberto(modo === "noponto" && active);
    });
    return () => { ativo = false; subscription.remove(); };
  }, [active]);
  useEffect(() => {
    if (active) {
      setMenuAberto(false);
      inputRef.current?.focus();
      setTecladoAberto(modoTeclado === "noponto");
      resetarShift();
    }
    else {
      inputRef.current?.blur();
      setTecladoAberto(false);
      setMenuAberto(false);
      setPainelVozAberto(false);
      vozEmAndamentoRef.current = false;
      setSolicitandoVoz(false);
      setOuvindo(false);
      ExpoSpeechRecognitionModule.abort();
    }
  }, [active, focusRequest, modoTeclado, resetarShift]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") {
        if (modoTeclado === "noponto") inputRef.current?.blur();
        vozEmAndamentoRef.current = false;
        ExpoSpeechRecognitionModule.abort();
        setOuvindo(false);
        setSolicitandoVoz(false);
        if (esperaBackspaceRef.current) clearTimeout(esperaBackspaceRef.current);
        if (repeticaoBackspaceRef.current) clearInterval(repeticaoBackspaceRef.current);
        esperaBackspaceRef.current = null;
        repeticaoBackspaceRef.current = null;
      }
      if (estado === "active" && modoTeclado === "noponto") {
        // Rebuild the custom panel from its preserved state without refocusing the native input.
        inputRef.current?.blur();
      }
    });
    return () => {
      subscription.remove();
      if (esperaBackspaceRef.current) clearTimeout(esperaBackspaceRef.current);
      if (repeticaoBackspaceRef.current) clearInterval(repeticaoBackspaceRef.current);
    };
  }, [modoTeclado]);
  useEffect(() => {
    let vigente = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduzido) => { if (vigente) setMovimentoReduzido(reduzido); });
    const assinatura = AccessibilityInfo.addEventListener("reduceMotionChanged", setMovimentoReduzido);
    return () => { vigente = false; assinatura.remove(); };
  }, []);
  useEffect(() => {
    const aberto = active && modoTeclado === "noponto" && tecladoAberto;
    if (aberto) {
      setPainelMontado(true);
      deslocamentoPainel.setValue(movimentoReduzido ? 0 : DESLOCAMENTO_PAINEL);
      const quadro = requestAnimationFrame(() => Animated.timing(deslocamentoPainel, {
        toValue: 0, duration: movimentoReduzido ? 0 : 180, useNativeDriver: true,
      }).start());
      return () => cancelAnimationFrame(quadro);
    }
    if (!painelMontado) return;
    if (movimentoReduzido) { setPainelMontado(false); return; }
    const animacao = Animated.timing(deslocamentoPainel, { toValue: DESLOCAMENTO_PAINEL, duration: 150, useNativeDriver: true });
    animacao.start(({ finished }) => { if (finished) setPainelMontado(false); });
    return () => animacao.stop();
  }, [active, modoTeclado, tecladoAberto, movimentoReduzido, painelMontado, deslocamentoPainel]);
  useEffect(() => {
    DeviceEventEmitter.emit("noponto:teclado-pesquisa-visivel", painelMontado);
    if (!painelMontado) {
      DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", { origem: "busca-mapa", altura: 0 });
    }
    return () => {
      if (painelMontado) {
        DeviceEventEmitter.emit("noponto:teclado-pesquisa-visivel", false);
        DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", { origem: "busca-mapa", altura: 0 });
      }
    };
  }, [painelMontado]);
  // Painel montado so para animar o fechamento nao ocupa mais a base: o
  // card do tutorial volta para a posicao padrao sem esperar desmontar.
  const painelAberto = active && modoTeclado === "noponto" && tecladoAberto;
  useEffect(() => {
    if (!painelAberto) {
      DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", { origem: "busca-mapa", altura: 0 });
    }
  }, [painelAberto]);
  useEffect(() => {
    if (!active || modoTeclado !== "noponto") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      // Voltar encerra a busca inteira (teclado e lista), nao so o teclado:
      // recolher so o painel deixava recentes/favoritos flutuando no mapa.
      setTecladoAberto(false);
      setMenuAberto(false);
      inputRef.current?.blur();
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [active, modoTeclado, onClose]);

  const inserir = (texto: string) => {
    const atual = textoRef.current;
    const { start, end } = selecaoRef.current;
    const inicio = Math.min(start, end);
    const fim = Math.max(start, end);
    const proxima = atual.slice(0, inicio) + texto + atual.slice(fim);
    publicarTexto(proxima);
    selecaoRef.current = { start: inicio + texto.length, end: inicio + texto.length };
  };
  const substituirTexto = (proximo: string) => {
    selecaoRef.current = { start: proximo.length, end: proximo.length };
    publicarTexto(proximo);
  };
  const apagar = () => {
    const atual = textoRef.current;
    const { start, end } = selecaoRef.current;
    const inicio = Math.min(start, end);
    const fim = Math.max(start, end);
    const proxima = inicio === fim ? atual.slice(0, Math.max(0, inicio - 1)) + atual.slice(fim) : atual.slice(0, inicio) + atual.slice(fim);
    const cursor = inicio === fim ? Math.max(0, inicio - 1) : inicio;
    publicarTexto(proxima);
    selecaoRef.current = { start: cursor, end: cursor };
    // Campo vazio de novo: volta a capitalizar a primeira letra.
    if (proxima.length === 0 && shiftRef.current === "off") definirShift("shift");
  };
  const pararBackspace = () => {
    if (esperaBackspaceRef.current) clearTimeout(esperaBackspaceRef.current);
    if (repeticaoBackspaceRef.current) clearInterval(repeticaoBackspaceRef.current);
    esperaBackspaceRef.current = null;
    repeticaoBackspaceRef.current = null;
  };
  const encerrarBusca = () => {
    pararBackspace();
    vozEmAndamentoRef.current = false;
    setSolicitandoVoz(false);
    setOuvindo(false);
    setPainelVozAberto(false);
    ExpoSpeechRecognitionModule.abort();
    inputRef.current?.blur();
    setTecladoAberto(false);
    onClose();
  };
  const iniciarBackspace = () => {
    pararBackspace();
    apagar();
    esperaBackspaceRef.current = setTimeout(() => {
      esperaBackspaceRef.current = null;
      repeticaoBackspaceRef.current = setInterval(apagar, 80);
    }, 350);
  };
  const limpar = () => {
    substituirTexto("");
    resetarShift();
  };
  const dispararBusca = (texto = textoRef.current) => {
    publicarTexto(texto);
    if (onConfirm) onConfirm();
    else setTecladoAberto(false);
  };
  const confirmarPesquisa = () => dispararBusca();
  // Digita um caractere respeitando shift (só a próxima letra) e caps lock (todas as letras).
  const digitar = (rotulo: string) => {
    const ehLetra = /^[A-Z]$/.test(rotulo);
    const texto = ehLetra && shiftRef.current === "off" ? rotulo.toLowerCase() : rotulo;
    inserir(texto);
    if (ehLetra && shiftRef.current === "shift") definirShift("off");
  };
  // Um toque liga/desliga o shift; dois toques rápidos ligam o caps lock.
  const alternarShift = () => {
    const agora = Date.now();
    const duplo = agora - ultimoToqueShiftRef.current < INTERVALO_DUPLO_TOQUE_MS;
    ultimoToqueShiftRef.current = agora;
    if (duplo) definirShift("caps");
    else definirShift(shiftRef.current === "off" ? "shift" : "off");
  };
  const teclaInferior = (tecla: string) => {
    if (tecla === "?123") setLayoutSimbolos(true);
    else if (tecla === "ABC") setLayoutSimbolos(false);
    else if (tecla === "Espaço") inserir(" ");
    else if (tecla === "Buscar") confirmarPesquisa();
    else digitar(tecla);
  };
  // Os callbacks das teclas passam sempre por aqui, então as teclas (memoizadas)
  // não precisam re-renderizar a cada letra digitada.
  acoesRef.current = { inserir, digitar, limpar, dispararBusca, confirmarPesquisa, iniciarBackspace, pararBackspace, alternarShift, teclaInferior };

  const iniciarVoz = async () => {
    if (vozEmAndamentoRef.current) return;
    textoAnteriorVozRef.current = textoRef.current;
    setPainelVozAberto(true);
    vozEmAndamentoRef.current = true;
    setSolicitandoVoz(true);
    setErroVoz("");
    setTranscricaoVoz("");
    setResultadoVozPronto(false);
    try {
      let permissao = Platform.OS === "android"
        ? await ExpoSpeechRecognitionModule.getMicrophonePermissionsAsync()
        : await ExpoSpeechRecognitionModule.getPermissionsAsync();
      if (!vozEmAndamentoRef.current) return;
      // The previously installed development APK lacked RECORD_AUDIO. Make one
      // native request after this update even if Expo's cached response says it
      // cannot ask again; the request result then distinguishes denial from grant.
      const precisaSolicitar = !permissao.granted && (
        permissao.status === "undetermined" || permissao.canAskAgain || !tentativaPermissaoMicrofoneRef.current
      );
      if (!permissao.granted && precisaSolicitar) {
        tentativaPermissaoMicrofoneRef.current = true;
        permissao = Platform.OS === "android"
          ? await ExpoSpeechRecognitionModule.requestMicrophonePermissionsAsync()
          : await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!vozEmAndamentoRef.current) return;
      }
      if (!permissao.granted) {
        vozEmAndamentoRef.current = false;
        setSolicitandoVoz(false);
        setErroVoz(permissao.canAskAgain
          ? "A permissão do microfone foi negada. Permita o acesso para pesquisar por voz."
          : "A permissão do microfone foi bloqueada. Habilite-a nas configurações do aplicativo.");
        return;
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        vozEmAndamentoRef.current = false;
        setSolicitandoVoz(false);
        setErroVoz("O reconhecimento de voz não está disponível neste aparelho.");
        return;
      }
      inputRef.current?.blur();
      ExpoSpeechRecognitionModule.start({ lang: "pt-BR", interimResults: true, continuous: false });
    } catch {
      vozEmAndamentoRef.current = false;
      setSolicitandoVoz(false);
      setOuvindo(false);
      setErroVoz("Não foi possível iniciar o reconhecimento. Verifique a permissão e o serviço de voz.");
    }
  };
  const cancelarVoz = () => {
    ExpoSpeechRecognitionModule.abort();
    vozEmAndamentoRef.current = false;
    setSolicitandoVoz(false);
    setOuvindo(false);
  };
  const cancelarPainelVoz = () => {
    cancelarVoz();
    setPainelVozAberto(false);
    setErroVoz("");
    setTranscricaoVoz("");
    setResultadoVozPronto(false);
    substituirTexto(textoAnteriorVozRef.current);
    setTecladoAberto(true);
  };
  const pararReconhecimentoVoz = () => {
    if (vozEmAndamentoRef.current) ExpoSpeechRecognitionModule.stop();
  };
  const confirmarResultadoVoz = () => {
    if (!resultadoVozPronto) return;
    dispararBusca(textoRef.current);
    setPainelVozAberto(false);
    setTecladoAberto(false);
    setErroVoz("");
    setTranscricaoVoz("");
    setResultadoVozPronto(false);
    onConfirm?.();
  };
  // Linhas de teclas do layout alfabético / símbolos (⇧ = shift, ⌫ = apagar).
  const botoes = (rotulos: string[]) => rotulos.map((rotulo, index) => {
    const ehLetra = !layoutSimbolos && /^[A-Z]$/.test(rotulo);
    const texto = ehLetra && shiftModo === "off" ? rotulo.toLowerCase() : rotulo;
    const ehShift = rotulo === "⇧";
    const ehApagar = rotulo === "⌫";
    return <TeclaPesquisa key={`${rotulo}-${index}`} label={texto} cores={cores}
      grow={ehShift || ehApagar ? 1.5 : 1} suave={ehShift || ehApagar}
      destacada={ehShift && shiftModo !== "off"} capsLock={ehShift && shiftModo === "caps"}
      aoTocar={!ehApagar}
      accessibilityLabel={ehApagar ? "Apagar último caractere" : ehShift ? (shiftModo === "caps" ? "Caps lock ativo" : shiftModo === "shift" ? "Maiúscula ativa" : "Ativar maiúscula") : `Digitar ${texto}`}
      onPressInExtra={ehApagar ? () => acoesRef.current.iniciarBackspace() : undefined}
      onPressOutExtra={ehApagar ? () => acoesRef.current.pararBackspace() : undefined}
      onPress={() => ehApagar ? undefined : ehShift ? acoesRef.current.alternarShift() : acoesRef.current.digitar(rotulo)} />;
  });
  const linhaInferiorAlfabetica = [layoutSimbolos ? "ABC" : "?123", ",", "Espaço", ".", "Buscar"];
  const prefixos = ["SV", "SN", "SP", "SR", "LECD"];

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 30 }]}>
      {menuAberto && <Pressable accessibilityLabel="Fechar menu de modais"
        accessibilityRole="button" onPress={() => setMenuAberto(false)}
        style={StyleSheet.absoluteFillObject} />}
      <TutorialTarget style={{ position: "absolute", top: insets.top + 12, left: 12, right: 12,
        height: 44, flexDirection: "row", alignItems: "center", paddingLeft: 12,
        paddingRight: 6, gap: 8, borderRadius: 15, borderWidth: 1,
        borderColor: cores.bordaSuave, backgroundColor: cores.fundoInput,
        shadowColor: "#000", shadowOffset: { width: 0, height: 3 },
        shadowOpacity: escuro ? 0.24 : 0.07, shadowRadius: 8, elevation: 4,
        ...(sombraExternaAndroid ? { elevation: 0, shadowOpacity: 0,
          boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 16,
            color: `rgba(0,0,0,${escuro ? 0.24 : 0.07})` }] } : {}) }}>
        <Search size={18} color={selecionado.cor} />
        <CampoPesquisa store={textoStore} inputRef={inputRef} cores={cores}
          placeholder={animatedPlaceholder || placeholder} placeholderTextColor={cores.textoSecundario}
          showSoftInputOnFocus={modoTeclado === "sistema"}
          onFocus={() => { setMenuAberto(false); onFocus(); setTecladoAberto(modoTeclado === "noponto"); resetarShift(); }}
          onChangeText={(text) => { selecaoRef.current = { start: text.length, end: text.length }; publicarTexto(text); }}
          selecaoRef={selecaoRef} onSubmitEditing={confirmarPesquisa} />
        {active && <Pressable
          onPress={() => { setMenuAberto(false); if (temTexto) limpar(); else encerrarBusca(); }}
          accessibilityRole="button"
          accessibilityLabel={temTexto ? "Limpar busca" : "Fechar busca"}
          android_ripple={{ color: cores.fundoPrimarioSuave, borderless: true }}
          style={{ width: 48, height: 44, marginRight: -6, alignItems: "center", justifyContent: "center" }}>
          <X size={18} color={cores.iconeSecundario} />
        </Pressable>}
        <TutorialTarget kind="filter" enabled={transportSearchStep(tutorial.step) && !menuAberto}>
        <Pressable onPress={() => setMenuAberto((aberto) => !aberto)}
          accessibilityRole="button" accessibilityLabel={`Filtrar por modal: ${nomeSelecionado}`}
          accessibilityState={{ expanded: menuAberto }}
          style={{ width: 104, height: 44, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 104, height: 30, borderRadius: 11,
            borderWidth: 1, borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoSecundario,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: selecionado.cor }} />
            <IconSelecionado size={14} color={corSeletor} />
            <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontSize: 12, fontWeight: "700" }}>{nomeSelecionado}</Text>
            <ChevronDown size={13} color={cores.textoSecundario} style={{ transform: [{ rotate: menuAberto ? "180deg" : "0deg" }] }} />
          </View>
        </Pressable>
        </TutorialTarget>
      </TutorialTarget>
      {menuAberto && <TutorialTarget kind="filter" enabled={transportSearchStep(tutorial.step)} style={{ position: "absolute", top: insets.top + 64,
        right: 12, width: 176, padding: 7, borderRadius: 16, borderWidth: 1,
        borderColor: cores.bordaSuave,
        backgroundColor: cores.fundoPainel,
        shadowColor: "#000", shadowOffset: { width: 0, height: 5 },
        shadowOpacity: escuro ? 0.3 : 0.1, shadowRadius: 12, elevation: 70, zIndex: 70,
        ...(sombraExternaAndroid ? { elevation: 0, shadowOpacity: 0,
          boxShadow: [{ offsetX: 0, offsetY: 5, blurRadius: 24,
            color: `rgba(0,0,0,${escuro ? 0.3 : 0.1})` }] } : {}) }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between",
          paddingHorizontal: 7, paddingTop: 3, paddingBottom: 7 }}>
          <Text style={{ fontSize: 9, fontWeight: "700", letterSpacing: 0.5, color: cores.textoSecundario }}>MODAIS</Text>
          <Text style={{ fontSize: 8, fontWeight: "700", color: cores.textoSecundario }}>FILTRAR</Text>
        </View>
        {modais.map((modal) => {
          const { Icon, cor, texto } = identidadeModalMapa(modal.id);
          const ativo = modal.id === modalSelecionadoId;
          return <Pressable key={modal.id} accessibilityRole="button"
            accessibilityLabel={modal.nome} accessibilityState={{ selected: ativo }}
            onPress={() => { onSelecionarModal(modal.id); setMenuAberto(false); }}
            style={{ ...SEM_CAMADA_INTERNA, height: 48, paddingHorizontal: 8, borderRadius: 12,
              marginBottom: 2, flexDirection: "row", alignItems: "center", gap: 8,
              borderWidth: 1, borderColor: ativo ? cores.borda : "transparent",
              backgroundColor: ativo ? cores.fundoSecundario : "transparent" }}>
            <View style={{ width: 3, height: 24, borderRadius: 2,
              backgroundColor: ativo ? cor : "transparent" }} />
            <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: "center",
              justifyContent: "center", backgroundColor: ativo ? cores.fundoCard : cores.fundoSecundario }}>
              <Icon size={16} color={escuro ? cor : texto} />
            </View>
            <Text style={{ ...SEM_CAMADA_INTERNA, flex: 1, fontSize: 13,
              fontWeight: ativo ? "800" : "600", color: cores.textoPrimario }}>{modal.nome}</Text>
            <CheckSelecao selecionado={ativo} tamanho={20} mostrarVazio={false} />
          </Pressable>;
        })}
      </TutorialTarget>}
      {painelMontado && <Animated.View pointerEvents={painelAberto ? "auto" : "none"} onLayout={(event) => {
        // Altura ocupada a partir da base da tela (painel mais inset), para
        // o card do tutorial ficar acima do teclado virtual.
        if (painelAberto) {
          DeviceEventEmitter.emit("noponto:teclado-pesquisa-altura", {
            origem: "busca-mapa",
            altura: event.nativeEvent.layout.height + insets.bottom,
          });
        }
      }} style={[{ position: "absolute", left: 0, right: 0, bottom: insets.bottom, minHeight: painelVozAberto ? 320 : 260, paddingHorizontal: painelVozAberto ? 10 : 7, paddingTop: painelVozAberto ? 10 : 6, paddingBottom: 6, backgroundColor: cores.fundoPainel, borderTopWidth: 1, borderColor: cores.borda, borderTopLeftRadius: painelVozAberto ? 18 : 0, borderTopRightRadius: painelVozAberto ? 18 : 0, zIndex: 35, elevation: 35 }, { transform: [{ translateY: deslocamentoPainel }] }]}>
        {painelVozAberto ? <PainelPesquisaVoz cores={cores} ouvindo={ouvindo} solicitando={solicitandoVoz} transcricao={transcricaoVoz} erro={erroVoz} resultadoPronto={resultadoVozPronto} movimentoReduzido={movimentoReduzido}
          onMicrofone={ouvindo ? pararReconhecimentoVoz : iniciarVoz} onCancelar={cancelarPainelVoz} onConfirmar={confirmarResultadoVoz}
          onAbrirConfiguracoes={() => { void Linking.openSettings().catch(() => setErroVoz("Abra as configurações do Android e habilite a permissão do microfone para o NoPonto.")); }} /> : <>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={ouvindo ? "Cancelar pesquisa por voz" : solicitandoVoz ? "Solicitando permissão do microfone" : "Pesquisar por voz"} accessibilityState={{ selected: ouvindo, busy: solicitandoVoz }} disabled={solicitandoVoz} hitSlop={{ top: 6, bottom: 6, left: 5, right: 5 }} onPress={ouvindo ? cancelarVoz : iniciarVoz} android_ripple={{ color: cores.fundoPrimarioSuave }} style={{ height: 36, width: 38, alignItems: "center", justifyContent: "center", borderRadius: 10, borderWidth: 1, borderColor: ouvindo ? cores.perigo : cores.borda, backgroundColor: ouvindo ? `${cores.perigo}22` : cores.fundoCard, opacity: solicitandoVoz ? 0.65 : 1 }}><Mic size={18} color={ouvindo ? cores.perigo : cores.iconeSecundario} /></Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={layoutGeral ? "Alternar para teclado numérico" : "Alternar para teclado alfabético"} accessibilityState={{ selected: layoutGeral }} android_ripple={{ color: cores.fundoPrimarioSuave }} onPress={() => setLayoutGeral((v) => !v)} style={{ minWidth: 48, height: 36, paddingHorizontal: 9, borderRadius: 10, borderWidth: 1, borderColor: layoutGeral ? cores.textoDestaque : cores.borda, backgroundColor: layoutGeral ? cores.fundoPrimarioSuave : cores.fundoCard, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}><KeyboardIcon size={16} color={cores.iconeSecundario} /><Text style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 12 }}>{layoutGeral ? "123" : "ABC"}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar busca e recolher teclado" onPress={encerrarBusca} hitSlop={6} android_ripple={{ color: cores.fundoPrimarioSuave }} style={{ height: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}><ChevronDown size={16} color={cores.iconeSecundario} /><Text style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 12 }}>Fechar</Text></Pressable>
          </View>
        </View>
        {(ouvindo || transcricaoVoz || erroVoz) && <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 5, paddingBottom: 5, gap: 8 }}><Text accessibilityLiveRegion="polite" style={{ flex: 1, color: erroVoz ? cores.perigo : cores.textoSecundario, fontSize: 12 }}>{erroVoz || (ouvindo ? `Ouvindo… ${transcricaoVoz}` : `Reconhecido: ${transcricaoVoz}`)}</Text>{erroVoz.includes("configurações do aplicativo") && <Pressable accessibilityRole="button" accessibilityLabel="Abrir configurações do aplicativo" onPress={() => { void Linking.openSettings().catch(() => setErroVoz("Abra as configurações do Android e habilite a permissão do microfone para o NoPonto.")); }} hitSlop={6}><Text style={{ color: cores.textoDestaque, fontSize: 12, fontWeight: "700" }}>Configurações</Text></Pressable>}</View>}
        {(modalSelecionadoId === "onibus" || modalSelecionadoId === "todos") && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ width: "100%", flexDirection: "row", gap: 5, alignItems: "center" }}>{prefixos.map((prefixo) => <TeclaPesquisa key={prefixo} label={prefixo} compacta cores={cores} accessibilityLabel={`Inserir prefixo ${prefixo}`} onPress={() => acoesRef.current.inserir(prefixo)} />)}</ScrollView>}
        {(modalSelecionadoId === "metro" || modalSelecionadoId === "vlt" || modalSelecionadoId === "barca") && !layoutGeral ? <View>{(modalSelecionadoId === "metro" ? LINHAS_METRO_TECLADO : modalSelecionadoId === "barca" ? LINHAS_BARCA_TECLADO : LINHAS_VLT_TECLADO).map((row, i) => <View key={i} style={{ flexDirection: "row" }}>{row.map((linha) => <TeclaPesquisa key={linha.busca} label={linha.rotulo} cores={cores} accentColor={linha.cor} selected={textoRef.current === linha.busca} accessibilityLabel={`Pesquisar ${linha.rotulo}`} onPress={() => acoesRef.current.dispararBusca(linha.busca)} />)}</View>)}</View> : modalSelecionadoId === "trem" && !layoutGeral ? <View>{[[["Santa Cruz", "santa_cruz"], ["Japeri", "japeri"]], [["Deodoro", "deodoro"], ["Belford Roxo", "belford_roxo"]], [["Saracuruna", "saracuruna"], ["Vila Inhomirim", "vila_inhomirim"]], [["Guapimirim", "guapimirim"], ["Paracambi", "paracambi"]]].map((row, i) => <View key={i} style={{ flexDirection: "row" }}>{row.map(([ramal, chave]) => <TeclaPesquisa key={ramal} label={ramal} cores={cores} accentColor={CORES_RAMAIS_TREM[chave]} selected={textoRef.current === ramal} accessibilityLabel={`Pesquisar ramal ${ramal}`} onPress={() => acoesRef.current.dispararBusca(ramal)} />)}</View>)}</View> : layoutGeral ? <>
          {(layoutSimbolos ? LINHAS_SIMBOLOS : LINHAS_LETRAS).map((row, i) => <View key={i} style={{ flexDirection: "row" }}>
            {!layoutSimbolos && i === 1 && <View style={{ flex: 0.5 }} />}
            {botoes(row)}
            {!layoutSimbolos && i === 1 && <View style={{ flex: 0.5 }} />}
          </View>)}
          <View style={{ flexDirection: "row" }}>{linhaInferiorAlfabetica.map((key) => <TeclaPesquisa key={key} label={key === "Espaço" ? "espaço" : key} cores={cores}
            grow={key === "Espaço" ? 4 : key === "," || key === "." ? 1 : 1.5}
            principal={key === "Buscar"} somenteIcone={key === "Buscar"} suave={key === "?123" || key === "ABC"}
            aoTocar={key !== "Buscar"}
            accessibilityLabel={key === "?123" ? "Números e símbolos" : key === "ABC" ? "Voltar às letras" : key === "Espaço" ? "Inserir espaço" : key === "Buscar" ? "Confirmar pesquisa" : `Digitar ${key}`}
            onPress={() => acoesRef.current.teclaInferior(key)} />)}</View>
        </> : <View style={{ flexDirection: "row", alignItems: "stretch" }}>
          <View style={{ flex: 3 }}>
            {[["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]].map((row, i) => <View key={i} style={{ flexDirection: "row" }}>{row.map((key) => <TeclaPesquisa key={key} label={key} cores={cores} aoTocar onPress={() => acoesRef.current.digitar(key)} />)}</View>)}
            <View style={{ flexDirection: "row" }}><TeclaPesquisa label="0" cores={cores} grow={1} aoTocar onPress={() => acoesRef.current.digitar("0")} /></View>
          </View>
          <View style={{ flex: 1 }}>
            <TeclaPesquisa label="⌫" cores={cores} grow={0} suave accessibilityLabel="Apagar último caractere" onPressInExtra={() => acoesRef.current.iniciarBackspace()} onPressOutExtra={() => acoesRef.current.pararBackspace()} onPress={() => undefined} />
            <TeclaPesquisa label="Limpar" cores={cores} grow={0} suave textoPequeno accessibilityLabel="Limpar pesquisa" onPress={() => acoesRef.current.limpar()} />
            <TeclaPesquisa label="Buscar" cores={cores} grow={0} principal empilhado altura={106} accessibilityLabel="Confirmar pesquisa" onPress={() => acoesRef.current.confirmarPesquisa()} />
          </View>
        </View>}
        </>}
      </Animated.View>}
    </View>
  );
});
