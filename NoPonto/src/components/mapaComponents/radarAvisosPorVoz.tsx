import TutorialTarget from "../tutorial/TutorialTarget";
import TutorialOverlay from "../tutorial/TutorialOverlay";
import { useTutorial } from "../tutorial/TutorialProvider";
import * as Speech from "expo-speech";
import { ChevronDown, Headphones, Minus, Play, Plus, Square, Volume2, VolumeX } from "lucide-react-native";
import { TituloSecaoRadar } from "./ajudaRadar";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Modal, Pressable, ScrollView, StatusBar, Text, View } from "react-native";
import Interruptor from '../ui/Interruptor';
import { useTema } from "@/src/hooks/useTema";
import {
  carregarPreferenciasVozRadar,
  autorizarRotaBluetoothVozRadar,
  consultarRotaSaidaVozRadar,
  consultarVozSilenciadaRadar,
  definirVozSilenciadaRadar,
  formatarCodigoLinhaParaFala,
  normalizarPreferenciasVozRadar,
  preferenciasVozRadarEmMemoria,
  precisaConfirmarBluetoothRadar,
  PREFERENCIAS_VOZ_RADAR_PADRAO,
  resolverVozRadar,
  salvarPreferenciasVozRadar,
  type PreferenciasVozRadar,
  type PoliticaVeiculosRadar,
  type FrequenciaAvisosRadar,
  type RotaSaidaVozRadar,
  type TipoAnuncioRadar,
  type VozRadar,
} from "@/src/services/preferenciasVozRadar";

const OPCOES_VOZ: { id: VozRadar; nome: string; detalhe: string }[] = [
  { id: "lia", nome: "Lia", detalhe: "Suave e natural" },
  { id: "caio", nome: "Caio", detalhe: "Clara e direta" },
  { id: "device", nome: "Aparelho", detalhe: "Voz do sistema" },
];
const OPCOES_ANUNCIO: { id: TipoAnuncioRadar; nome: string; detalhe: string }[] = [
  { id: "brief", nome: "Breve", detalhe: "Recomendado · Linha + tempo" },
  { id: "standard", nome: "Padrão", detalhe: "Linha + tempo" },
  { id: "detailed", nome: "Detalhado", detalhe: "Rota completa" },
];
const OPCOES_VEICULOS: { id: PoliticaVeiculosRadar; nome: string; detalhe: string }[] = [
  { id: "nearest", nome: "Mais próximo", detalhe: "Apenas a próxima chegada" },
  { id: "nextAndFavorites", nome: "Próximo + favoritas", detalhe: "A próxima e a favorita mais próxima" },
  { id: "allRelevant", nome: "Todos relevantes", detalhe: "Até duas chegadas, com rotação justa" },
];
const OPCOES_FREQUENCIA: { id: FrequenciaAvisosRadar; nome: string; detalhe: string }[] = [
  { id: "essential", nome: "Essencial", detalhe: "Só mudanças importantes" },
  { id: "balanced", nome: "Equilibrado", detalhe: "Lembrete atual a cada 2 min" },
  { id: "eachUpdate", nome: "A cada atualização", detalhe: "Mais frequente · cerca de 30 s" },
];
const PRESETS_ANTECEDENCIA = [2, 5, 10, 15] as const;

function fraseExemplo(tipo: TipoAnuncioRadar) {
  if (tipo === "brief") return "Linha 838 em três minutos.";
  if (tipo === "detailed") return "Atenção. A linha 838 está prevista para chegar à parada em três minutos. Prepare-se para o embarque.";
  return "A linha 838 está prevista para chegar à parada em três minutos.";
}

export default function RadarAvisosPorVoz({ tutorialScrollRef }: { tutorialScrollRef?: React.RefObject<ScrollView | null> } = {}) {
  const tutorial = useTutorial();
  const tutorialVoice = tutorial.chapter === 5 && Boolean(tutorial.step?.startsWith("voice"));
  const previewOwned = useRef(false);
  const previousConfirmation = useRef(false);
  const tutorialWasActive = useRef(false);
  const { cores, temaAtual } = useTema();
  // Com preferencias ja conhecidas nesta sessao, o painel entra na hora
  // com os controles ativos; sem elas, espera a leitura local uma vez.
  const [preferencias, setPreferencias] = useState<PreferenciasVozRadar>(
    () => preferenciasVozRadarEmMemoria() ?? PREFERENCIAS_VOZ_RADAR_PADRAO,
  );
  const [preferenciasCarregadas, setPreferenciasCarregadas] = useState(
    () => preferenciasVozRadarEmMemoria() !== null,
  );
  const interagiuRef = useRef(false);
  const [expandida, setExpandida] = useState(false);
  const [vozes, setVozes] = useState<Speech.Voice[]>([]);
  const [vozesCarregadas, setVozesCarregadas] = useState(false);
  const [falando, setFalando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [estadoSalvamento, setEstadoSalvamento] = useState("");
  const [confirmarAltoFalante, setConfirmarAltoFalante] = useState(false);
  const [vozSilenciada, setVozSilenciada] = useState(false);
  const [rotaSaidaVoz, setRotaSaidaVoz] = useState<RotaSaidaVozRadar | null>(null);
  const [autorizandoRotaBluetooth, setAutorizandoRotaBluetooth] = useState(false);
  const [erroRotaBluetooth, setErroRotaBluetooth] = useState("");
  const montado = useRef(false);
  const falaAtual = useRef(0);
  const filaSalvamento = useRef(Promise.resolve());

  const resolucao = resolverVozRadar(vozes, preferencias.voiceId);
  const vozLabel = OPCOES_VOZ.find((option) => option.id === preferencias.voiceId)?.nome ?? "Voz";
  const tipoLabel = OPCOES_ANUNCIO.find((option) => option.id === preferencias.announcementStyle)?.nome ?? "Padrão";
  // Status curto na tela; a explicacao completa vai para o "?" da secao.
  const textoResolucao = preferencias.voiceId === "device"
    ? "Voz do aparelho"
    : resolucao.origem === "familia" && resolucao.voice
      ? `Pronta neste aparelho${vozLocal(resolucao.voice) ? " · offline" : ""}`
      : resolucao.origem === "fallback-pt-br" && resolucao.voice
        ? "Outra voz em português"
        : "Voz padrão do aparelho";
  const ajudaResolucao = preferencias.voiceId === "device"
    ? "Usa a voz padrão do aparelho, em português brasileiro quando disponível."
    : resolucao.origem === "familia" && resolucao.voice
      ? `${vozLabel} está disponível neste aparelho${vozLocal(resolucao.voice) ? " e funciona sem consumo de dados" : ""}.`
      : resolucao.origem === "fallback-pt-br" && resolucao.voice
        ? `${vozLabel} não está disponível neste aparelho; será usada outra voz em português.`
        : "Não há voz em português brasileiro instalada; será usada a voz padrão do aparelho.";

  const nomeRota = rotaSaidaVoz?.deviceName?.trim();
  const rotaBluetooth = rotaSaidaVoz?.routeType.includes("bluetooth") ?? false;
  const rotaUsb = rotaSaidaVoz?.routeType.includes("usb") ?? false;
  const rotaComFone = !!rotaSaidaVoz && (rotaSaidaVoz.automaticHeadphone || rotaSaidaVoz.authorized || rotaSaidaVoz.requiresConfirmation);
  const tipoRota = rotaBluetooth ? "Bluetooth" : rotaUsb ? "USB" : "Com fio";
  const estadoRota = !rotaComFone ? "Sem saída de fones" : precisaConfirmarBluetoothRadar(rotaSaidaVoz)
    ? "Precisa confirmar" : "Pronto";
  const resumo = preferencias.enabled
    ? [vozLabel, tipoLabel, `${preferencias.advanceMinutes} min`, preferencias.headphonesOnly
      ? rotaComFone && !precisaConfirmarBluetoothRadar(rotaSaidaVoz) ? "Fone conectado" : "Somente com fones"
      : "Alto-falante", vozSilenciada ? "Silenciada" : null].filter(Boolean).join(" · ")
    : "Desativado";

  useEffect(() => {
    montado.current = true;
    const atualizarSilencio = () => {
      void consultarVozSilenciadaRadar().then((muted) => {
        if (montado.current) setVozSilenciada(muted);
      });
    };
    atualizarSilencio();
    void carregarPreferenciasVozRadar()
      .then((saved) => {
        if (!montado.current) return;
        const normalized = normalizarPreferenciasVozRadar(saved);
        // Quem ja mexeu num controle com o valor em memoria nao tem a
        // escolha revertida pela leitura que terminou depois.
        if (!interagiuRef.current) setPreferencias(normalized);
        setPreferenciasCarregadas(true);
        if (tutorial.chapter !== 5) filaSalvamento.current = filaSalvamento.current
          .catch(() => {})
          .then(() => salvarPreferenciasVozRadar(normalized))
          .then((nativeSaved) => {
            if (montado.current && !nativeSaved) setEstadoSalvamento("Preferências salvas no app; espelhamento nativo indisponível neste APK.");
          })
          .catch(() => {
            if (montado.current) setEstadoSalvamento("Não foi possível salvar as preferências.");
          });
      })
      .catch(() => {
        if (!montado.current) return;
        if (!interagiuRef.current) setPreferencias({ ...PREFERENCIAS_VOZ_RADAR_PADRAO });
        setPreferenciasCarregadas(true);
        setEstadoSalvamento("Não foi possível ler as preferências salvas.");
      });
    void Speech.getAvailableVoicesAsync()
      .then((available) => {
        if (montado.current) setVozes(available);
      })
      .catch(() => {
        if (montado.current) setErro("Não foi possível consultar as vozes instaladas. A prévia usará a voz padrão.");
      })
      .finally(() => {
        if (montado.current) setVozesCarregadas(true);
      });
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        falaAtual.current += 1;
        setFalando(false);
        if (previewOwned.current) { previewOwned.current = false; void Speech.stop().catch(() => {}); }
      } else {
        atualizarSilencio();
      }
    });
    return () => {
      appState.remove();
      montado.current = false;
      falaAtual.current += 1;
      if (previewOwned.current) { previewOwned.current = false; void Speech.stop().catch(() => {}); }
    };
  }, []);

  useEffect(() => {
    if (!expandida || !preferenciasCarregadas || !preferencias.headphonesOnly) {
      setRotaSaidaVoz(null);
      setErroRotaBluetooth("");
      return;
    }
    let active = true;
    const refreshRoute = () => {
      void consultarRotaSaidaVozRadar().then((route) => {
        if (active) setRotaSaidaVoz(route);
      });
    };
    refreshRoute();
    const timer = setInterval(refreshRoute, 2000);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshRoute();
    });
    return () => {
      active = false;
      clearInterval(timer);
      appState.remove();
    };
  }, [expandida, preferenciasCarregadas, preferencias.headphonesOnly]);

  const salvar = (patch: Partial<PreferenciasVozRadar>) => {
    interagiuRef.current = true;
    const next = normalizarPreferenciasVozRadar({ ...preferencias, ...patch });
    setPreferencias(next);
    setEstadoSalvamento("Salvando…");
    filaSalvamento.current = filaSalvamento.current
      .catch(() => {})
      .then(() => salvarPreferenciasVozRadar(next))
      .then((nativeSaved) => {
        if (montado.current) setEstadoSalvamento(nativeSaved
          ? "Preferências salvas neste aparelho."
          : "Preferências salvas no app; atualize o APK para sincronizar o armazenamento nativo.");
      })
      .catch(() => {
        if (montado.current) setEstadoSalvamento("Não foi possível salvar as preferências.");
      });
  };

  useEffect(() => {
    if (tutorialVoice) setExpandida(true);
    if (tutorialWasActive.current && !tutorial.step) {
      falaAtual.current += 1;
      if (previewOwned.current) {
        previewOwned.current = false;
        setFalando(false);
        void Speech.stop().catch(() => {});
      }
    }
    tutorialWasActive.current = Boolean(tutorial.step);
  }, [tutorialVoice, tutorial.step]);
  useEffect(() => {
    if (tutorial.chapter === 5 && (confirmarAltoFalante || previousConfirmation.current)) tutorial.setRadarHost(confirmarAltoFalante ? "confirmation" : "radar");
    previousConfirmation.current = confirmarAltoFalante;
  }, [confirmarAltoFalante]);

  useEffect(() => {
    if (tutorial.step) setConfirmarAltoFalante(false);
  }, [tutorial.step]);

  const ouvir = async () => {
    const request = ++falaAtual.current;
    setErro(null);
    setFalando(false);
    try {
      if (preferencias.headphonesOnly) {
        const route = await consultarRotaSaidaVozRadar();
        if (request !== falaAtual.current) return;
        setRotaSaidaVoz(route);
        if (!route || (!route.automaticHeadphone && !route.authorized) || precisaConfirmarBluetoothRadar(route)) {
          setErro("Conecte ou confirme seus fones para ouvir o exemplo.");
          return;
        }
      }
      previewOwned.current = true;
      await Speech.stop();
      if (request !== falaAtual.current) return;
      const voice = resolucao.voice;
      Speech.speak(formatarCodigoLinhaParaFala(fraseExemplo(preferencias.announcementStyle)), {
        ...(voice ? { voice: voice.identifier, language: voice.language } : preferencias.voiceId === "device" ? { language: "pt-BR" } : {}),
        rate: 1,
        pitch: 1,
        onStart: () => { if (request === falaAtual.current) setFalando(true); },
        onDone: () => { if (request === falaAtual.current) { previewOwned.current = false; setFalando(false); } },
        onStopped: () => { if (request === falaAtual.current) { previewOwned.current = false; setFalando(false); } },
        onError: () => {
          if (request === falaAtual.current) {
            previewOwned.current = false;
            setFalando(false);
            setErro("O motor de voz não conseguiu reproduzir o exemplo.");
          }
        },
      });
    } catch {
      if (request === falaAtual.current) {
        setFalando(false);
        setErro("O motor de voz não conseguiu reproduzir o exemplo.");
      }
    }
  };

  const parar = async () => {
    previewOwned.current = false;
    falaAtual.current += 1;
    setFalando(false);
    try {
      await Speech.stop();
    } catch {
      setErro("Não foi possível parar a prévia.");
    }
  };

  const reativarVoz = async () => {
    const saved = await definirVozSilenciadaRadar(false);
    if (!montado.current) return;
    if (saved) {
      setVozSilenciada(false);
      setEstadoSalvamento("Voz reativada para os próximos avisos.");
    } else {
      setEstadoSalvamento("Não foi possível reativar a voz neste APK.");
    }
  };

  const autorizarSaidaBluetoothAtual = async () => {
    setAutorizandoRotaBluetooth(true);
    setErroRotaBluetooth("");
    try {
      const authorized = await autorizarRotaBluetoothVozRadar();
      const route = await consultarRotaSaidaVozRadar();
      if (!montado.current) return;
      setRotaSaidaVoz(route);
      if (!authorized) setErroRotaBluetooth("A saída mudou ou não é um A2DP compatível. Confirme novamente com a rota desejada conectada.");
    } finally {
      if (montado.current) setAutorizandoRotaBluetooth(false);
    }
  };

  const atualizarSilencioDaVoz = () => {
    void consultarVozSilenciadaRadar().then((muted) => {
      if (montado.current) setVozSilenciada(muted);
    });
  };

  const chip = (selected: boolean, label: string, onPress: () => void, key: string) => (
    <Pressable key={key}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !preferenciasCarregadas }}
      disabled={!preferenciasCarregadas}
      onPress={onPress}
      style={{ flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center",
        borderWidth: 1, borderColor: selected ? cores.fundoPrimario : cores.bordaSuave,
        borderRadius: 12, paddingHorizontal: 4,
        backgroundColor: selected ? cores.fundoPrimario : cores.fundoCard,
        opacity: preferenciasCarregadas ? 1 : 0.5 }}>
      <Text numberOfLines={2} style={{ color: selected ? cores.textoSobrePrimario : cores.textoPrimario,
        fontSize: 12, fontWeight: "700", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );

  const linhaInterruptor = (titulo: string, valor: boolean, onAlternar: (v: boolean) => void,
    extra?: { semHaptic?: boolean }) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
      <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 14, fontWeight: "600" }}>{titulo}</Text>
      <Interruptor compacto semHaptic={extra?.semHaptic} valor={valor}
        desabilitado={!preferenciasCarregadas} onAlternar={onAlternar} rotulo={titulo} />
    </View>
  );

  return (
    <View style={{ padding: 16, borderRadius: 20, backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.borda, gap: 12 }}>
      <TutorialTarget kind="radar" enabled={tutorial.step === "voiceIntro" || tutorial.step === "voiceMute"} dimmed={tutorial.chapter === 5 && !["voiceIntro", "voiceMute", "voiceEnable"].includes(tutorial.step ?? "")} reveal clipRef={tutorialScrollRef} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expandida ? "Recolher avisos por voz" : "Expandir avisos por voz"}
          accessibilityHint="Mostra ou oculta as opções de voz do Radar"
          onPress={() => setExpandida(!expandida)}
          style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,193,7,0.2)" }}>
            <Volume2 size={19} color="#FFC107" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: cores.textoPrimario, fontWeight: "700" }}>Avisos por voz</Text>
            <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontSize: 12, marginTop: 2 }}>{resumo}</Text>
          </View>
          <ChevronDown size={17} color={cores.iconeSecundario} style={{ transform: [{ rotate: expandida ? "180deg" : "0deg" }] }} />
        </Pressable>
        <TutorialTarget kind="radar" enabled={tutorial.step === "voiceEnable"} reveal clipRef={tutorialScrollRef} style={{ alignItems: "center" }}>
          <Interruptor
            compacto
            valor={preferencias.enabled}
            desabilitado={!preferenciasCarregadas}
            onAlternar={(enabled) => {
              salvar({ enabled });
              if (enabled) {
                setExpandida(true);
                setVozSilenciada(false);
                void definirVozSilenciadaRadar(false).then((saved) => {
                  if (montado.current && !saved) atualizarSilencioDaVoz();
                });
              }
            }}
            rotulo="Ativar narração"
          />
        </TutorialTarget>
      </TutorialTarget>

      {expandida ? (
        <View style={{ gap: 4 }}>
          {preferencias.enabled && vozSilenciada ? (
            <View style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8,
              paddingHorizontal: 11, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
              <VolumeX size={17} color={cores.iconePrimario} />
              <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13 }}>Voz silenciada</Text>
              <Pressable accessibilityRole="button" onPress={() => void reativarVoz()}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 6 }}>
                <Text style={{ color: cores.iconePrimario, fontSize: 13, fontWeight: "700" }}>Ativar voz</Text>
              </Pressable>
            </View>
          ) : null}

          <TutorialTarget kind="radar" enabled={tutorial.step === "voiceChoice"} dimmed={tutorial.chapter === 5 && tutorial.step !== "voiceChoice"} reveal clipRef={tutorialScrollRef} style={{ gap: 8 }}>
            <TituloSecaoRadar titulo="Voz" valor={vozLabel} ajudaRotulo="Sobre as vozes"
              ajuda={`${OPCOES_VOZ.map((o) => `${o.nome}: ${o.detalhe.toLowerCase()}.`).join(" ")} ${ajudaResolucao}`} />
            <View style={{ flexDirection: "row", gap: 6 }}>
              {OPCOES_VOZ.map((voice) => chip(preferencias.voiceId === voice.id, voice.nome,
                () => salvar({ voiceId: voice.id }), `voice-${voice.id}`))}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: resolucao.voice ? cores.sucesso : cores.iconeSecundario }} />
              <Text style={{ flex: 1, color: cores.textoSecundario, fontSize: 12 }}>{textoResolucao} · Português (BR)</Text>
            </View>
          </TutorialTarget>

          <TutorialTarget kind="radar" enabled={tutorial.step === "voiceOptions"} dimmed={tutorial.chapter === 5 && tutorial.step !== "voiceOptions"} reveal clipRef={tutorialScrollRef} style={{ gap: 8, marginTop: 10 }}>
            <TituloSecaoRadar titulo="Antecedência" valor={`${preferencias.advanceMinutes} min`}
              ajudaRotulo="Sobre a antecedência"
              ajuda="Com quanto tempo de antecedência a voz começa a avisar, dentro da janela do Radar. O aviso extra toca quando faltar menos de 1 minuto para a chegada." />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between",
              borderRadius: 14, padding: 6, backgroundColor: cores.fundoSecundario }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Diminuir antecedência" disabled={preferencias.advanceMinutes <= 1}
                onPress={() => salvar({ advanceMinutes: Math.max(1, preferencias.advanceMinutes - 1) })}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22,
                  backgroundColor: cores.fundoCard, opacity: preferencias.advanceMinutes <= 1 ? 0.4 : 1 }}>
                <Minus size={17} color={cores.textoPrimario} />
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 16 }}>
                {preferencias.advanceMinutes} {preferencias.advanceMinutes === 1 ? "minuto" : "minutos"}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Aumentar antecedência" disabled={preferencias.advanceMinutes >= 15}
                onPress={() => salvar({ advanceMinutes: Math.min(15, preferencias.advanceMinutes + 1) })}
                style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22,
                  backgroundColor: cores.fundoCard, opacity: preferencias.advanceMinutes >= 15 ? 0.4 : 1 }}>
                <Plus size={17} color={cores.textoPrimario} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {PRESETS_ANTECEDENCIA.map((minute) => chip(preferencias.advanceMinutes === minute,
                `${minute} min`, () => salvar({ advanceMinutes: minute }), `advance-${minute}`))}
            </View>
            {linhaInterruptor("Avisar chegando (< 1 min)", preferencias.announceArriving,
              (announceArriving) => salvar({ announceArriving }))}
          </TutorialTarget>

          <View style={{ gap: 8, marginTop: 10 }}>
            <TituloSecaoRadar titulo="Quais veículos" ajudaRotulo="Sobre quais veículos anunciar"
              ajuda={OPCOES_VEICULOS.map((o) => `${o.nome}: ${o.detalhe.toLowerCase()}.`).join(" ")} />
            <View style={{ flexDirection: "row", gap: 6 }}>
              {OPCOES_VEICULOS.map((option) => chip(preferencias.vehicleSelection === option.id,
                option.id === "nextAndFavorites" ? "Próximo + fav." : option.nome,
                () => salvar({ vehicleSelection: option.id }), `vehicles-${option.id}`))}
            </View>
          </View>

          <View style={{ gap: 8, marginTop: 10 }}>
            <TituloSecaoRadar titulo="Frequência" ajudaRotulo="Sobre a frequência dos avisos"
              ajuda={OPCOES_FREQUENCIA.map((o) => `${o.nome}: ${o.detalhe.toLowerCase()}.`).join(" ")} />
            <View style={{ flexDirection: "row", gap: 6 }}>
              {OPCOES_FREQUENCIA.map((option) => chip(preferencias.announcementFrequency === option.id,
                option.nome, () => salvar({ announcementFrequency: option.id }), `frequency-${option.id}`))}
            </View>
          </View>

          <View style={{ gap: 8, marginTop: 10 }}>
            <TituloSecaoRadar titulo="Tipo de anúncio" valor={tipoLabel} ajudaRotulo="Sobre o tipo de anúncio"
              ajuda={`${OPCOES_ANUNCIO.map((o) => `${o.nome}: ${o.detalhe.toLowerCase()}.`).join(" ")} Exemplo com a voz ${vozLabel}: “${formatarCodigoLinhaParaFala(fraseExemplo(preferencias.announcementStyle))}”`} />
            <View style={{ flexDirection: "row", gap: 6 }}>
              {OPCOES_ANUNCIO.map((option) => chip(preferencias.announcementStyle === option.id,
                option.nome, () => salvar({ announcementStyle: option.id }), `style-${option.id}`))}
            </View>
            {linhaInterruptor("Som antes de falar", preferencias.soundBeforeSpeech,
              (soundBeforeSpeech) => salvar({ soundBeforeSpeech }))}
          </View>

          <TutorialTarget kind="radar" enabled={tutorial.step === "voiceHeadphones"} dimmed={tutorial.chapter === 5 && tutorial.step !== "voiceHeadphones"} reveal clipRef={tutorialScrollRef} style={{ gap: 8, marginTop: 10 }}>
            <TituloSecaoRadar titulo="Saída de áudio" ajudaRotulo="Sobre a saída de áudio"
              ajuda="Com “somente com fones”, os avisos e o exemplo só tocam em uma saída de fones reconhecida ou confirmada por você. Sem isso, podem tocar no alto-falante do aparelho." />
            {linhaInterruptor("Somente com fones", preferencias.headphonesOnly, (headphonesOnly) => {
              if (headphonesOnly) {
                salvar({ headphonesOnly: true });
                return;
              }
              setConfirmarAltoFalante(true);
            }, { semHaptic: preferencias.headphonesOnly })}
            {preferencias.headphonesOnly ? (
              <View style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 9,
                paddingHorizontal: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
                <Headphones size={18} color={rotaComFone && !precisaConfirmarBluetoothRadar(rotaSaidaVoz) ? cores.iconePrimario : cores.iconeSecundario} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: "600" }}>
                    {rotaComFone ? nomeRota || (rotaBluetooth ? "Saída Bluetooth" : rotaUsb ? "Saída USB" : "Fone com fio") : "Nenhum fone conectado"}
                  </Text>
                  <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
                    {rotaComFone ? `${tipoRota} · ${estadoRota}` : estadoRota}
                  </Text>
                </View>
                {precisaConfirmarBluetoothRadar(rotaSaidaVoz) ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Confirmar meus fones"
                    disabled={autorizandoRotaBluetooth}
                    onPress={() => void autorizarSaidaBluetoothAtual()}
                    style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 6, opacity: autorizandoRotaBluetooth ? 0.6 : 1 }}>
                    <Text style={{ color: cores.iconePrimario, fontSize: 12, fontWeight: "700" }}>
                      {autorizandoRotaBluetooth ? "Confirmando…" : "Confirmar fones"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {preferencias.headphonesOnly && precisaConfirmarBluetoothRadar(rotaSaidaVoz) ? (
              <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
                Confirme só se for fone, não caixa de som.
              </Text>
            ) : null}
            {preferencias.headphonesOnly && erroRotaBluetooth ? (
              <Text style={{ color: cores.perigo, fontSize: 12 }}>{erroRotaBluetooth}</Text>
            ) : null}
          </TutorialTarget>

          <TutorialTarget kind="radar" enabled={tutorial.step === "voicePreview"} dimmed={tutorial.chapter === 5 && tutorial.step !== "voicePreview"} reveal clipRef={tutorialScrollRef} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Ouvir exemplo de voz"
              disabled={!preferenciasCarregadas || !vozesCarregadas}
              onPress={() => void ouvir()}
              style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center",
                gap: 7, paddingHorizontal: 14, borderRadius: 14, backgroundColor: cores.fundoPrimario,
                opacity: preferenciasCarregadas && vozesCarregadas ? 1 : 0.5 }}>
              <Play size={16} color={cores.textoSobrePrimario} />
              <Text style={{ color: cores.textoSobrePrimario, fontWeight: "700" }}>Ouvir exemplo · {vozLabel}</Text>
            </Pressable>
            {falando ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Parar exemplo" onPress={() => void parar()}
                style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12 }}>
                <Square size={15} color={cores.textoPrimario} />
                <Text style={{ color: cores.textoPrimario }}>Parar</Text>
              </Pressable>
            ) : null}
          </TutorialTarget>

          {erro ? <Text style={{ color: cores.perigo, fontSize: 12, marginTop: 8 }}>{erro}</Text> : null}
          {estadoSalvamento && /Não|indisponível|atualize/.test(estadoSalvamento) ? (
            <Text accessibilityLiveRegion="polite" style={{ color: cores.textoSecundario, fontSize: 12, marginTop: 8 }}>
              {estadoSalvamento}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Modal
        visible={confirmarAltoFalante}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setConfirmarAltoFalante(false)}>
        <StatusBar barStyle={temaAtual === "escuro" ? "light-content" : "dark-content"} />
        <View style={{ flex: 1, justifyContent: tutorial.chapter === 5 ? "flex-start" : "center", padding: 24, backgroundColor: "rgba(0,0,0,0.72)" }}>
          <Pressable
            onPress={() => setConfirmarAltoFalante(false)}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            accessibilityLabel="Fechar confirmação" />
          {tutorial.chapter === 5 && <TutorialOverlay host="confirmation" docked />}
          <TutorialTarget kind="radar" enabled={tutorial.chapter === 5 && tutorial.radarHost === "confirmation"} style={{ flexShrink: 1, width: "100%", maxWidth: 420, alignSelf: "center",
            borderRadius: 24, backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.borda }}>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 22, gap: 14 }}>
            <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center",
              backgroundColor: "rgba(255,193,7,0.16)" }}>
              <Volume2 size={23} color="#FFC107" />
            </View>
            <View style={{ gap: 7 }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 19, fontWeight: "800" }}>Usar o alto-falante?</Text>
              <Text style={{ color: cores.textoSecundario, fontSize: 14, lineHeight: 21 }}>
                Os avisos podem incomodar outras pessoas em ônibus, trens e estações. Sempre que possível, prefira utilizar fones de ouvido.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmarAltoFalante(false)}
              style={{ minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center",
                paddingHorizontal: 14, backgroundColor: "#FFC107" }}>
              <Text style={{ color: "#191919", fontWeight: "800", textAlign: "center" }}>Manter somente com fones</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setConfirmarAltoFalante(false);
                salvar({ headphonesOnly: false });
              }}
              style={{ minHeight: 46, borderRadius: 14, alignItems: "center", justifyContent: "center",
                paddingHorizontal: 14, borderWidth: 1, borderColor: cores.borda }}>
              <Text style={{ color: cores.textoPrimario, fontWeight: "700", textAlign: "center" }}>Permitir alto-falante</Text>
            </Pressable>
            </ScrollView>
          </TutorialTarget>
        </View>
      </Modal>
    </View>
  );
}

function vozLocal(voice: Speech.Voice) {
  const metadata = voice as Speech.Voice & { localService?: boolean; networkConnectionRequired?: boolean };
  if (typeof metadata.localService === "boolean") return metadata.localService;
  if (typeof metadata.networkConnectionRequired === "boolean") return !metadata.networkConnectionRequired;
  return /(?:^|[-_.])local(?:$|[-_.])/.test((voice.identifier + " " + voice.name).toLowerCase());
}
