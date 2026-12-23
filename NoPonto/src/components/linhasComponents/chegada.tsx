import { useTema } from "@/src/hooks/useTema";
import type { ChegadaParadaInfo } from "@/src/components/mapaComponents/paradaSheet";
import type { Parada } from "@/src/types/transporte";
import {
  BusFront,
  CircleHelp,
  HistoryIcon,
  Hourglass,
  Users,
  Map,
} from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import SetaParada from "@/src/components/ui/SetaParada";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";
import { formatarTempoEspera } from "@/src/services/tempoEspera";
import { IconeBarca } from "@/src/components/iconesModais";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

interface Props {
  modal?: string | null;
  parada?: Parada | null;
  chegada?: ChegadaParadaInfo | null;
  proxima?: ChegadaParadaInfo | null;
  intervalo?: string | null;
  intervaloApoio?: string | null;
  movimento?: { titulo: string; apoio: string } | null;
  carregando?: boolean;
  erro?: string | null;
  podeAnterior?: boolean;
  podeProxima?: boolean;
  onParadaAnterior?: () => void;
  onProximaParada?: () => void;
  onFocarParada?: (parada: Parada) => void;
  onFocarChegada?: (chegada: ChegadaParadaInfo) => void;
}

const ehBarca = (chegada?: ChegadaParadaInfo | null) =>
  chegada?.modal === "barca" || chegada?.tipoRota === "barca";

function chegadaLabel(chegada?: ChegadaParadaInfo | null) {
  const espera = formatarTempoEspera(chegada?.etaSeg);
  if (espera == null) return "Sem previsão";
  // Barca longe da proxima saida: o horario da grade diz mais que a
  // espera gigante, entao ele vem primeiro e a espera acompanha.
  if (ehBarca(chegada) && chegada?.horarioPrevistoLocal) {
    return `${chegada.horarioPrevistoLocal} · em ${espera}`;
  }
  return `Aprox. ${espera}`;
}

// Horario e espera em linhas separadas: juntos numa linha so, o valor
// cortava na borda do card ("05:40 · em").
function valorChegada(chegada?: ChegadaParadaInfo | null) {
  const espera = formatarTempoEspera(chegada?.etaSeg);
  if (ehBarca(chegada) && chegada?.horarioPrevistoLocal) {
    return { principal: chegada.horarioPrevistoLocal, apoio: espera ? `em ${espera}` : null };
  }
  return { principal: espera ? `Aprox. ${espera}` : "Sem previsão", apoio: null };
}

export default function Chegada({
  modal,
  parada,
  chegada,
  proxima,
  intervalo,
  intervaloApoio,
  movimento,
  carregando,
  erro,
  podeAnterior,
  podeProxima,
  onParadaAnterior,
  onProximaParada,
  onFocarParada,
  onFocarChegada,
}: Props) {
  const { cores, temaAtual } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const headerAccent =
    temaAtual === "escuro" ? cores.textoDestaque : cores.iconePrimario;
  const podeFocar = Boolean(
    chegada?.referenciaDisponivel && onFocarChegada,
  );
  const podeFocarProxima = Boolean(
    proxima?.referenciaDisponivel && onFocarChegada,
  );
  const proximaEspera = formatarTempoEspera(proxima?.etaSeg);
  const proximaLabel = proxima?.horarioPrevistoLocal
    ? ehBarca(proxima) && proximaEspera
      ? `${proxima.horarioPrevistoLocal} · em ${proximaEspera}`
      : proxima.horarioPrevistoLocal
    : proximaEspera
      ? `Aprox. ${proximaEspera}`
      : null;

  const [ajudaProxima, setAjudaProxima] = useState(false);
  const [ajudaIntervalo, setAjudaIntervalo] = useState(false);
  const [ajudaMovimento, setAjudaMovimento] = useState(false);
  const [ajudaGrade, setAjudaGrade] = useState(false);
  const arraste = useSharedValue(0);
  const gestureParada = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onUpdate((evento) => {
      // Resistencia progressiva: acompanha o dedo e freia nas bordas,
      // sem bater num limite seco.
      arraste.value = 72 * Math.tanh(evento.translationX / 72);
    })
    .onEnd((evento) => {
      // Como passar uma pagina: arrastar da direita para a esquerda
      // avanca para a proxima parada; da esquerda para a direita volta.
      const avancar = evento.translationX < -50 && podeProxima && onProximaParada;
      const voltar = evento.translationX > 50 && podeAnterior && onParadaAnterior;
      arraste.value = withTiming(0, {
        duration: movimentoReduzido ? 0 : 160,
        easing: Easing.out(Easing.quad),
      });
      if (avancar) runOnJS(onProximaParada!)();
      else if (voltar) runOnJS(onParadaAnterior!)();
    });
  const estiloArraste = useAnimatedStyle(() => ({
    transform: [{ translateX: arraste.value }],
  }));

  const seta = (direcao: "anterior" | "proxima") => (
    <SetaParada
      direcao={direcao}
      ativo={Boolean(direcao === "anterior" ? podeAnterior : podeProxima)}
      onPress={direcao === "anterior" ? onParadaAnterior : onProximaParada}
      style={{ width: 32, height: 44 }}
    />
  );

  return (
    <View
      className="m-5 mt-0 rounded-2xl shadow-md overflow-hidden"
      style={{
        backgroundColor: cores.fundoCard,
        borderColor: cores.borda,
        borderWidth: 1,
      }}
    >
      {/* parada observada */}
      <View
        style={{
          backgroundColor: cores.fundoNav,
          borderBottomColor: cores.borda,
          borderBottomWidth: 1,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 6,
            paddingTop: 8,
          }}
        >
          {seta("anterior")}
          <GestureDetector gesture={gestureParada}>
            <Animated.View style={[{ flex: 1 }, estiloArraste]}>
              <PressablePadrao
                semEscala
                accessibilityRole="button"
                accessibilityLabel={
                  parada
                    ? `Parada observada ${parada.nome}. Toque para ver no mapa`
                    : "Sem paradas neste sentido"
                }
                disabled={!parada || !onFocarParada}
                onPress={() => parada && onFocarParada?.(parada)}
              >
                <Animated.View
                  style={{ alignItems: "center", paddingVertical: 4 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    {(() => { const IconeModal = identidadeModalMapa(modal).Icon; return <IconeModal size={16} color={cores.iconeSecundario} />; })()}
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: cores.textoPrimario,
                        maxWidth: 220,
                      }}
                    >
                      {parada?.nome ?? "Sem paradas neste sentido"}
                    </Text>
                    {parada?.codigo && !/[:_]/.test(parada.codigo) && !/^(BARCA|METRO|VLT|TREM|BRT)-/i.test(parada.codigo) && (
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: cores.fundoCard,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: cores.textoSecundario,
                          }}
                        >
                          {parada.codigo}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={{
                      marginTop: 2,
                      fontSize: 12,
                      color: cores.textoSecundario,
                    }}
                  >
                    {parada
                      ? "Toque para ver no mapa · arraste para trocar"
                      : "Troque o sentido para ver as paradas"}
                  </Text>
                </Animated.View>
              </PressablePadrao>
            </Animated.View>
          </GestureDetector>
          {seta("proxima")}
        </View>
      </View>

      {/* chegada estimada */}
      <View
        className="p-4 flex-row items-center"
        style={{ borderBottomColor: cores.bordaSuave, borderBottomWidth: 1, gap: 12 }}
      >
        <HistoryIcon color={cores.iconeSecundario} size={20} />
        <View style={{ flexBasis: 142, flexShrink: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text
              className="font-semibold"
              style={{ color: cores.textoPrimario, flexShrink: 1 }}
            >
              {ehBarca(chegada) ? "Próxima saída" : "Chegada Estimada"}
            </Text>
            {ehBarca(chegada) && (
              <PressablePadrao
                semEscala
                accessibilityRole="button"
                accessibilityLabel="Sobre o horário programado"
                accessibilityState={{ expanded: ajudaGrade }}
                onPress={() => setAjudaGrade(!ajudaGrade)}
                hitSlop={10}
                style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
              >
                <CircleHelp size={16} color={ajudaGrade ? cores.textoDestaque : cores.textoSecundario} />
              </PressablePadrao>
            )}
          </View>
          {ehBarca(chegada) && (
            <Text style={{ fontSize: 12, color: cores.textoSecundario }}>horário programado</Text>
          )}
        </View>
        {chegada ? (
          <PressablePadrao
            onPress={() => onFocarChegada?.(chegada)}
            disabled={!podeFocar}
            accessibilityRole={podeFocar ? "button" : undefined}
            accessibilityLabel={
              podeFocar
                ? `Chegada estimada ${chegadaLabel(chegada)}. Mostrar veículo no mapa`
                : undefined
            }
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 48,
              flexShrink: 0,
            }}
          >
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: headerAccent, fontSize: 20, fontWeight: "800" }}>
                {valorChegada(chegada).principal}
              </Text>
              {valorChegada(chegada).apoio && (
                <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "600", textAlign: "right" }}>
                  {valorChegada(chegada).apoio}
                </Text>
              )}
            </View>
            {podeFocar && <Map size={14} color={headerAccent} />}
          </PressablePadrao>
        ) : (
          <Text style={{ color: headerAccent, fontSize: 16, fontWeight: "700", flexShrink: 0 }}>
            {carregando ? "Consultando…" : "Sem previsão"}
          </Text>
        )}
      </View>

      {ehBarca(chegada) && ajudaGrade && (
        <Animated.View style={{ marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
          <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>
            Horário da grade da operadora, sem posição em tempo real. Pode mudar em mau tempo ou grade especial.
          </Text>
        </Animated.View>
      )}

      {/* próxima viagem */}
      <View style={{ borderBottomColor: cores.bordaSuave, borderBottomWidth: 1 }}>
        <View className="p-4 flex-row items-center" style={{ gap: 12 }}>
          {ehBarca(chegada) || ehBarca(proxima) ? <IconeBarca color={cores.iconeSecundario} size={20} /> : <BusFront color={cores.iconeSecundario} size={20} />}
          <View style={{ flexBasis: 142, flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className="font-semibold" style={{ color: cores.textoPrimario, flexShrink: 0 }}>
              Próxima Viagem
            </Text>
            <PressablePadrao
              semEscala
              accessibilityRole="button"
              accessibilityLabel="O que é a próxima viagem"
              accessibilityState={{ expanded: ajudaProxima }}
              onPress={() => setAjudaProxima(!ajudaProxima)}
              hitSlop={10}
              style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
            >
              <CircleHelp size={16} color={ajudaProxima ? cores.textoDestaque : cores.textoSecundario} />
            </PressablePadrao>
          </View>
          <PressablePadrao
            semEscala
            accessibilityRole={podeFocarProxima ? "button" : undefined}
            accessibilityLabel={podeFocarProxima ? `Próxima viagem ${proximaLabel ?? "sem informação"}. Mostrar veículo no mapa` : undefined}
            disabled={!podeFocarProxima}
            onPress={() => proxima && onFocarChegada?.(proxima)}
            style={{ flexDirection: "row", alignItems: "center", minHeight: 44, flexShrink: 0 }}
          >
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 17, fontWeight: "700" }}>
                {proxima ? valorChegada(proxima).principal : "Sem informação"}
              </Text>
              {proxima && valorChegada(proxima).apoio && (
                <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "600", textAlign: "right" }}>
                  {valorChegada(proxima).apoio}
                </Text>
              )}
            </View>
            {podeFocarProxima && <Map size={14} color={cores.iconeSecundario} style={{ marginLeft: 6 }} />}
          </PressablePadrao>
        </View>
        {ajudaProxima && (
          <Animated.View style={{ marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
            <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>
              É o veículo seguinte ao da chegada estimada. Se você perder o primeiro, esta é a previsão do próximo que vem para esta parada.
            </Text>
          </Animated.View>
        )}
      </View>

      {/* intervalo da hora atual: medida do sentido quando ainda
          nao ha medida so da parada, e o apoio diz o escopo. */}
      <View style={{ borderBottomColor: cores.bordaSuave, borderBottomWidth: movimento ? 1 : 0 }}>
        <View className="p-4 flex-row items-center" style={{ gap: 12 }}>
          <Hourglass color={cores.iconeSecundario} size={20} />
          <View style={{ flexBasis: 142, flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className="font-semibold" style={{ color: cores.textoPrimario, flexShrink: 0 }}>
              Intervalo
            </Text>
            <PressablePadrao semEscala accessibilityRole="button" accessibilityLabel="Como o intervalo é medido" accessibilityState={{ expanded: ajudaIntervalo }} onPress={() => setAjudaIntervalo(!ajudaIntervalo)} hitSlop={10} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
              <CircleHelp size={16} color={ajudaIntervalo ? cores.textoDestaque : cores.textoSecundario} />
            </PressablePadrao>
          </View>
          <View style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: cores.textoPrimario, fontSize: 16, fontWeight: "700", textAlign: "right" }}>
              {intervalo ?? "Sem informação"}
            </Text>
            {(intervaloApoio || (intervalo && ehBarca(chegada))) && (
              <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "600", textAlign: "right" }}>
                {intervaloApoio ?? "pela grade"}
              </Text>
            )}
          </View>
        </View>
        {ajudaIntervalo && (
          <Animated.View style={{ marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
            <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>
              De quanto em quanto tempo o veículo costuma passar neste horário, medido das viagens reais neste sentido. Ainda não é medida só desta parada; a faixa usual mostra onde a maioria dos intervalos caiu.
            </Text>
          </Animated.View>
        )}
      </View>

      {/* movimento tipico da hora: frase de relance e percentual
          contra a media do dia, detalhe no ?. */}
      {movimento && (
        <View>
          <View className="p-4 flex-row items-center" style={{ gap: 12 }}>
            <Users color={cores.iconeSecundario} size={20} />
            <View style={{ flexBasis: 142, flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className="font-semibold" style={{ color: cores.textoPrimario, flexShrink: 0 }}>
                Movimento
              </Text>
              <PressablePadrao semEscala accessibilityRole="button" accessibilityLabel="Como o movimento é medido" accessibilityState={{ expanded: ajudaMovimento }} onPress={() => setAjudaMovimento(!ajudaMovimento)} hitSlop={10} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
                <CircleHelp size={16} color={ajudaMovimento ? cores.textoDestaque : cores.textoSecundario} />
              </PressablePadrao>
            </View>
            <View style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: cores.textoPrimario, fontSize: 16, fontWeight: "700", textAlign: "right" }}>
                {movimento.titulo}
              </Text>
              <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "600", textAlign: "right" }}>
                {movimento.apoio}
              </Text>
            </View>
          </View>
          {ajudaMovimento && (
            <Animated.View style={{ marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
              <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>
                Compara os embarques típicos do Jaé neste horário com a média das horas com embarques do mesmo tipo de dia, nesta linha. Serve para saber se é horário de pico; não é ocupação do veículo nem tempo real.
              </Text>
            </Animated.View>
          )}
        </View>
      )}

      {erro && (
        <Text
          style={{
            paddingHorizontal: 16,
            paddingBottom: 12,
            fontSize: 12,
            color: cores.textoSecundario,
          }}
        >
          {erro}
        </Text>
      )}
    </View>
  );
}
