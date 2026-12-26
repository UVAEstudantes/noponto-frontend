import React, { useEffect, useRef, useState } from "react";
import {
  Keyboard,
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
import {
  CalendarDays,
  Clock3,
  Repeat2,
  SlidersHorizontal,
} from "lucide-react-native";
import {
  BotaoDemo,
  PainelDemo,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import Interruptor from "@/src/components/ui/Interruptor";
import {
  exemplosRotinas,
  formatarHoraRotina,
  Rotina,
  salvarRotinaLocal,
} from "@/src/services/rotinasDemo";
import TutorialTarget from "../../components/tutorial/TutorialTarget";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTutorial } from "../../components/tutorial/TutorialProvider";
import { assinarAberturaRadarProgramado } from "@/src/services/radarAvisoPrevio";
import {
  diasRotina,
  FormularioRotina,
  SeletorHorario,
} from "./FormularioRotina";
import {
  carregarTelaRadarProgramado,
  telaRadarProgramadoPrecarregada,
  type TelaRadarProgramado,
} from "@/src/services/radarProgramadoTela";
import {
  EsquemaPercurso,
  ExplicacaoRotinas,
  PreviaPercurso,
} from "./PercursoRotina";

type Painel = "formulario" | "horario" | "percurso" | "ajuda" | null;

// O Radar Programado real vive nesta tela, como a pre-rotina funcional.
// O componente e os dados sao pre-carregados depois da abertura; aqui o
// primeiro foco so monta a tela pronta (ou importa na hora, se a
// pre-carga ainda nao terminou). A previa das Rotinas completas fica
// abaixo, separada do que ja funciona.
const radarRemotoHabilitado =
  Platform.OS === "android" &&
  Constants.expoConfig?.extra?.radarRemoteEnabled === true;

export default function RotinasTela() {
  const { cores, texto, secundario, card } = useVisualDemo();
  const [rotinas, setRotinas] = useState(exemplosRotinas);
  const [draft, setDraft] = useState<Rotina | null>(null);
  const tutorial = useTutorial();
  const scrollRef = useRef<ScrollView>(null);
  const [painel, setPainel] = useState<Painel>(null);
  const [previa, setPrevia] = useState<Rotina | null>(null);
  const [tempo, setTempo] = useState<[number, number]>([7, 0]);
  const [erro, setErro] = useState("");
  const [feedback, setFeedback] = useState("");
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

  const abrir = (r?: Rotina) => {
    setErro("");
    setFeedback("");
    setDraft(
      r
        ? { ...r, dias: [...r.dias] }
        : {
            id: Date.now(),
            nome: "",
            origem: "",
            destino: "",
            dias: [0, 1, 2, 3, 4],
            hora: "07:00",
            voz: true,
            ativa: false,
          },
    );
    setPainel("formulario");
  };
  const verPercurso = (r: Rotina) => {
    Keyboard.dismiss();
    setPrevia(r);
    setPainel("percurso");
  };
  const voltar = () => {
    if ((painel === "horario" || painel === "percurso") && draft)
      setPainel("formulario");
    else {
      setPainel(null);
      setDraft(null);
    }
  };
  const salvar = () => {
    if (!draft) return;
    try {
      setRotinas(salvarRotinaLocal(rotinas, draft));
      setDraft(null);
      setPainel(null);
      setErro("");
      setFeedback("Rotina salva nesta prévia local.");
    } catch (e) {
      setErro((e as Error).message);
    }
  };
  const titulos = {
    formulario: "Sua rotina",
    horario: "Escolher horário",
    percurso: previa?.nome ?? "Percurso",
    ajuda: "O que são Rotinas?",
  };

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

  // Previa do futuro, abaixo do Radar real: exemplos locais, sem viagem
  // calculada nem alerta de verdade. Dias da previa contam 0 como
  // segunda e nao se misturam com os do Radar, em que 0 e domingo.
  const previaFuturo = (
    <View style={{ gap: 14 }}>
      <Text style={[texto, { fontSize: 21, fontWeight: "800" }]}>
        O que vem aí nas Rotinas
      </Text>
      <TutorialTarget
        kind="chapter7"
        enabled={tutorial.step === "routinesIntro"}
        reveal
        clipRef={scrollRef}
        style={card}
      >
        <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
          Seu caminho, acompanhado do início ao fim.
        </Text>
        <EsquemaPercurso />
        <BotaoDemo secundario onPress={() => setPainel("ajuda")}>
          Entenda as Rotinas
        </BotaoDemo>
      </TutorialTarget>
      <Text style={[texto, { fontSize: 21, fontWeight: "800" }]}>
        Prévia das Rotinas completas
      </Text>
      <BotaoDemo onPress={() => abrir()}>Criar rotina</BotaoDemo>
      <Text style={secundario}>
        Prévia interativa · exemplos ilustrativos, sem viagens calculadas ou
        alertas reais.
      </Text>
      {!!feedback && (
        <Text accessibilityLiveRegion="polite" style={texto}>
          {feedback}
        </Text>
      )}
      <Text style={[texto, { fontSize: 21, fontWeight: "800" }]}>
        Minhas rotinas (prévia)
      </Text>
      {!rotinas.length && (
        <View style={card}>
          <Repeat2 color="#B48200" size={30} />
          <Text style={[texto, { fontSize: 19, fontWeight: "800" }]}>
            Seu próximo caminho começa aqui
          </Text>
          <Text style={secundario}>
            Organize um trajeto habitual e explore como o NoPonto poderá
            ajudar.
          </Text>
          <BotaoDemo onPress={() => abrir()}>Criar primeira rotina</BotaoDemo>
        </View>
      )}
      {rotinas.map((r, indice) => (
        <TutorialTarget
          key={r.id}
          kind="chapter7"
          enabled={indice === 0 && tutorial.step === "routinesFeedback"}
          reveal
          clipRef={scrollRef}
          style={card}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={[texto, { fontSize: 21, fontWeight: "800" }]}>
                {r.nome}
              </Text>
              <Text
                style={[
                  secundario,
                  { color: r.ativa ? cores.sucesso : secundario.color },
                ]}
              >
                {r.ativa ? "Ativa na prévia" : "Pausada"}
              </Text>
            </View>
            <Interruptor
              compacto
              rotulo={`Ativar ${r.nome} na demonstração`}
              valor={r.ativa}
              onAlternar={(ativa) =>
                setRotinas((list) =>
                  list.map((item) =>
                    item.id === r.id ? { ...item, ativa } : item,
                  ),
                )
              }
            />
            <PressablePadrao
              accessibilityRole="button"
              accessibilityLabel={`Configurar rotina ${r.nome}`}
              onPress={() => abrir(r)}
              android_ripple={{ color: "#80808030", borderless: true }}
              style={{
                width: 48,
                minHeight: 48,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <SlidersHorizontal size={21} color={cores.textoPrimario} />
            </PressablePadrao>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[texto, { flex: 1 }]}>{r.origem}</Text>
            <Text style={{ color: "#159875" }}>● ─── ●</Text>
            <Text
              style={[texto, { flex: 1, textAlign: "right", fontWeight: "600" }]}
            >
              {r.destino}
            </Text>
          </View>
          <View
            style={{
              flexDirection: "row",
              gap: 8,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <CalendarDays size={16} color={secundario.color} />
            <Text style={secundario}>
              {r.dias.join() === "0,1,2,3,4"
                ? "Dias úteis"
                : r.dias.map((d) => diasRotina[d]).join(" · ")}
            </Text>
            <Clock3 size={16} color={secundario.color} />
            <Text style={[texto, { fontWeight: "800" }]}>{r.hora}</Text>
          </View>
          <Text style={secundario}>A pé · ônibus · trem · exemplo</Text>
          <BotaoDemo
            secundario
            label={`Ver percurso ${r.nome}`}
            onPress={() => verPercurso(r)}
          >
            Ver percurso →
          </BotaoDemo>
        </TutorialTarget>
      ))}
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
      {painel && (
        <PainelDemo
          titulo={titulos[painel]}
          onFechar={voltar}
          amplo={painel === "formulario"}
          rodape={
            painel === "formulario" ? (
              <View style={{ gap: 8 }}>
                {!!erro && (
                  <Text accessibilityRole="alert" style={{ color: cores.perigo }}>
                    {erro}
                  </Text>
                )}
                <BotaoDemo onPress={salvar}>Salvar rotina</BotaoDemo>
              </View>
            ) : painel === "horario" ? (
              <View style={{ gap: 8 }}>
                <BotaoDemo
                  onPress={() => {
                    if (draft)
                      setDraft({
                        ...draft,
                        hora: formatarHoraRotina(...tempo),
                      });
                    setPainel("formulario");
                  }}
                >
                  Confirmar horário
                </BotaoDemo>
                <BotaoDemo secundario onPress={voltar}>
                  Cancelar
                </BotaoDemo>
              </View>
            ) : (
              <BotaoDemo secundario onPress={voltar}>
                {draft ? "Voltar à configuração" : "Voltar às Rotinas"}
              </BotaoDemo>
            )
          }
        >
          {painel === "formulario" && draft && (
            <>
              <FormularioRotina
                rotina={draft}
                atualizar={(r) => {
                  setDraft(r);
                  if (erro) setErro("");
                }}
                horario={() => {
                  Keyboard.dismiss();
                  setTempo(
                    draft.hora.split(":").map(Number) as [number, number],
                  );
                  setPainel("horario");
                }}
                previa={() => verPercurso(draft)}
              />
              {rotinas.some((r) => r.id === draft.id) && (
                <BotaoDemo
                  secundario
                  onPress={() => {
                    setRotinas((list) => list.filter((r) => r.id !== draft.id));
                    setDraft(null);
                    setPainel(null);
                    setFeedback("Rotina removida da demonstração.");
                  }}
                >
                  Remover rotina da prévia
                </BotaoDemo>
              )}
            </>
          )}
          {painel === "horario" && (
            <SeletorHorario tempo={tempo} onChange={setTempo} />
          )}
          {painel === "percurso" && previa && (
            <PreviaPercurso key={previa.id} rotina={previa} />
          )}
          {painel === "ajuda" && <ExplicacaoRotinas />}
        </PainelDemo>
      )}
    </SafeAreaView>
  );
}
