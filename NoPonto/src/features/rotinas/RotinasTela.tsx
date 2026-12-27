import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { alturaTotalNavBar } from "../../constants/navegacao";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import Skeleton from "@/src/components/ui/Skeleton";
import {
  ControlePuxarParaAtualizar,
  usePuxarParaAtualizar,
} from "@/src/components/ui/PuxarParaAtualizar";
import { useTutorial } from "../../components/tutorial/TutorialProvider";
import { assinarAberturaRadarProgramado } from "@/src/services/radarAvisoPrevio";
import {
  carregarTelaRadarProgramado,
  telaRadarProgramadoPrecarregada,
  type TelaRadarProgramado,
} from "@/src/services/radarProgramadoTela";

// O Radar Programado real vive nesta tela, como a pre-rotina funcional.
// O componente e os dados sao pre-carregados depois da abertura; aqui o
// primeiro foco so monta a tela pronta (ou importa na hora, se a
// pre-carga ainda nao terminou). Abaixo fica so o estado honesto
// das Rotinas completas, ainda em construcao.
const radarRemotoHabilitado =
  Platform.OS === "android" &&
  Constants.expoConfig?.extra?.radarRemoteEnabled === true;

export default function RotinasTela() {
  const { cores, texto, secundario, card } = useVisualDemo();
  const tutorial = useTutorial();
  const scrollRef = useRef<ScrollView>(null);
  const [TelaRadar, setTelaRadar] = useState<TelaRadarProgramado | null>(null);
  const [carregarRadar, setCarregarRadar] = useState(false);
  const focado = useIsFocused();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (focado) setCarregarRadar(true);
  }, [focado]);
  // Pedido de abertura vindo de fora (toast, push, Radar de Espera,
  // tutorial): carrega o Radar e cai nesta aba. O pedido continua
  // pendente ate a tela do Radar montar e consumir o contexto.
  useEffect(
    () =>
      assinarAberturaRadarProgramado(() => {
        setCarregarRadar(true);
        router.navigate("/favoritos");
      }),
    [],
  );
  useEffect(() => {
    if (
      tutorial.step === "scheduledIntro" ||
      tutorial.step === "scheduledList" ||
      tutorial.step === "scheduledHow"
    )
      setCarregarRadar(true);
  }, [tutorial.step]);
  useEffect(() => {
    if (!carregarRadar || !radarRemotoHabilitado || TelaRadar) return;
    let ativo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const carregar = () => {
      void carregarTelaRadarProgramado()
        .then((componente) => {
          if (ativo) setTelaRadar(() => componente);
        })
        .catch(() => {
          // Sem travar no skeleton: tenta de novo enquanto a aba
          // estiver em uso e tambem no proximo foco.
          if (ativo && focado) timer = setTimeout(carregar, 5000);
        });
    };
    carregar();
    return () => {
      ativo = false;
      if (timer) clearTimeout(timer);
    };
  }, [carregarRadar, focado, TelaRadar]);
  // Componente aquecido na abertura entra ja no render do primeiro
  // foco, sem um quadro de skeleton esperando a promessa resolver.
  const TelaRadarPronta = TelaRadar ?? telaRadarProgramadoPrecarregada();

  // Puxar para atualizar enquanto o Radar ainda nao montou (ou
  // fora do Android): tenta carregar a tela de novo. Com o Radar
  // montado, quem atualiza e a lista dele.
  const { atualizando, aoPuxar } = usePuxarParaAtualizar(async () => {
    setCarregarRadar(true);
    if (!radarRemotoHabilitado || TelaRadar) return;
    const componente = await carregarTelaRadarProgramado().catch(
      () => null,
    );
    if (componente) setTelaRadar(() => componente);
  });

  const cabecalho = (
    <View style={{ gap: 6 }}>
      <Text
        accessibilityRole="header"
        style={[texto, { fontSize: 30, fontWeight: "800" }]}
      >
        Rotinas
      </Text>
      <Text style={secundario}>
        Seus caminhos de sempre, com ajuda em cada etapa.
      </Text>
    </View>
  );

  // Rotinas completas ainda nao existem: abaixo do Radar real fica
  // so o estado honesto, sem exemplos ilustrativos nem percurso
  // inventado. Quando o motor de rotas existir, entra aqui.
  const previaFuturo = (
    <View style={card}>
      <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
        Rotinas completas em construção
      </Text>
      <Text style={secundario}>
        Por enquanto, o que funciona aqui é o Radar Programado, que
        avisa na sua parada no horário programado. A rotina com o
        caminho inteiro, etapa por etapa, ainda está sendo construída
        e aparece aqui quando estiver pronta de verdade.
      </Text>
    </View>
  );

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
    >
      {TelaRadarPronta ? (
        <TelaRadarPronta
          ativo={focado}
          cabecalho={cabecalho}
          rodape={previaFuturo}
          rolagemRef={scrollRef}
        />
      ) : (
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <ControlePuxarParaAtualizar
              atualizando={atualizando}
              aoPuxar={aoPuxar}
            />
          }
          contentContainerStyle={{
            padding: 20,
            paddingBottom: alturaTotalNavBar(insets.bottom) + 24,
            gap: 16,
          }}
        >
          {cabecalho}
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={[texto, { fontSize: 23, fontWeight: "800" }]}
            >
              Radar Programado
            </Text>
            <Text style={secundario}>
              {radarRemotoHabilitado
                ? "Alertas automáticos na sua parada"
                : "Disponível na versão Android do NoPonto."}
            </Text>
            {radarRemotoHabilitado && (
              <View accessibilityLabel="Carregando Radar Programado" style={{ gap: 16 }}>
                <Skeleton style={{ height: 18, width: "55%", borderRadius: 7 }} />
                {[0, 1].map((i) => (
                  <View key={i} style={[card, { gap: 10 }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Skeleton style={{ flex: 1, height: 18, borderRadius: 7, maxWidth: "58%" }} />
                      <Skeleton style={{ width: 64, height: 23, borderRadius: 20 }} />
                      <Skeleton style={{ width: 28, height: 28, borderRadius: 10 }} />
                    </View>
                    <Skeleton style={{ width: 74, height: 30, borderRadius: 8 }} />
                    <Skeleton style={{ width: "70%", height: 12, borderRadius: 5 }} />
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {[58, 72, 48].map((w) => (
                        <Skeleton key={w} style={{ width: w, height: 24, borderRadius: 8 }} />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
          {previaFuturo}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
