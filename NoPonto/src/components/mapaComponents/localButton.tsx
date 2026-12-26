import { LocateFixed, Navigation, X } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import React, { memo, useEffect, useRef, useState } from "react";
import { DeviceEventEmitter, StyleSheet, Text, View } from "react-native";
import PressablePadrao from "../ui/PressablePadrao";

type NivelPosicao = 1 | 2 | 3;

const OPCOES_NIVEL: { nivel: NivelPosicao; rotulo: string }[] = [
  { nivel: 1, rotulo: "Perto" },
  { nivel: 2, rotulo: "Padrão" },
  { nivel: 3, rotulo: "Longe" },
];

const ROTULOS_NIVEL: Record<NivelPosicao, string> = {
  1: "Mais perto",
  2: "Padrão",
  3: "Mais longe",
};

function LocalButton({
  temLocalizacao,
  mapRef,
  onRequestLocation,
  lado = "right",
}: {
  onRequestLocation?: () => Promise<void>;
  temLocalizacao: boolean;
  mapRef: React.RefObject<any>;
  lado?: "left" | "right";
}) {
  const { cores, temaAtual } = useTema();
  const pendingLocation = useRef<Promise<void> | null>(null);
  const [nivel, setNivel] = useState<NivelPosicao>(2);
  const [navegacao, setNavegacao] = useState(false);
  const [cardAberto, setCardAberto] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = DeviceEventEmitter.addListener(
      "noponto:nivel-zoom",
      (payload: { nivel?: number; navegacao?: boolean } | number) => {
        const nivelNovo = typeof payload === "number" ? payload : payload?.nivel;
        const navegacaoNova = typeof payload === "number" ? false : Boolean(payload?.navegacao);
        if (nivelNovo !== 1 && nivelNovo !== 2 && nivelNovo !== 3) return;
        setNivel(nivelNovo);
        setNavegacao(navegacaoNova);
        // O aviso nomeia a altura; a navegação aparece no ícone.
        setAviso(ROTULOS_NIVEL[nivelNovo]);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setAviso(null), 1600);
      },
    );
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
  function pedirLocalizacao() {
    if (!onRequestLocation || pendingLocation.current) return;
    const pending = Promise.resolve().then(onRequestLocation);
    pendingLocation.current = pending;
    void pending.finally(() => { if (pendingLocation.current === pending) pendingLocation.current = null; }).catch(() => {});
  }
  function locationUser() {
    setCardAberto(false);
    if (temLocalizacao && mapRef.current?.centerOnUser) {
      mapRef.current.centerOnUser();
      return;
    }
    if (onRequestLocation) {
      pedirLocalizacao();
      return;
    }
    if (mapRef.current?.centerOnUser) {
      mapRef.current.centerOnUser();
    }
  }
  // Card do segurar: altura e navegacao sao escolhas separadas. Aplica na
  // hora, sem fechar, para dar para ajustar os dois de uma vez.
  function aplicarModo(nivelNovo: NivelPosicao, navegacaoNova: boolean) {
    setNivel(nivelNovo);
    setNavegacao(navegacaoNova);
    if (mapRef.current?.definirModoPosicao) {
      mapRef.current.definirModoPosicao(nivelNovo, navegacaoNova);
    }
    if (!temLocalizacao) pedirLocalizacao();
  }
  return (
    <View style={styles.wrapper}>
      <PressablePadrao
        key={temaAtual}
        onPress={locationUser}
        onLongPress={() => setCardAberto(true)}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel="Centralizar mapa na sua localização"
        accessibilityHint="Segure para escolher perto, padrão, longe e o modo navegação"
        hitSlop={8}
        style={{
          borderRadius: 999,
          width: 48,
          height: 48,
          backgroundColor: cores.fundoPrimario,
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#000",
          shadowOpacity: 0.15,
          shadowRadius: 6,
          elevation: 4,
        }}
      >
        {navegacao
          ? (
            <View style={styles.iconeNavegacaoCentro}>
              <View style={styles.iconeNavegacaoCaixa}>
                <Navigation color={cores.textoSobrePrimario} size={22} strokeWidth={2} />
              </View>
            </View>
          )
          : <LocateFixed color={cores.textoSobrePrimario} size={22} strokeWidth={2} />}
      </PressablePadrao>
      {aviso != null && !cardAberto ? (
        <View pointerEvents="none" style={[styles.aviso, lado === "right" ? styles.avisoDireita : styles.avisoEsquerda, { backgroundColor: cores.fundoPainel, borderColor: cores.borda }]}>
          <Text numberOfLines={1} style={[styles.avisoTexto, { color: cores.iconePrimario }]}>{aviso}</Text>
        </View>
      ) : null}
      {cardAberto ? (
        <View
          style={[
            styles.card,
            lado === "right" ? styles.cardDireita : styles.cardEsquerda,
            { backgroundColor: cores.fundoPainel, borderColor: cores.borda },
          ]}
        >
          <View style={styles.cardCabecalho}>
            <Text style={[styles.cardTitulo, { color: cores.textoPrimario }]}>Posição no mapa</Text>
            <PressablePadrao
              onPress={() => setCardAberto(false)}
              accessibilityRole="button"
              accessibilityLabel="Fechar opções de posição"
              hitSlop={8}
              style={styles.cardFechar}
            >
              <X color={cores.iconeSecundario} size={17} />
            </PressablePadrao>
          </View>
          <View style={[styles.segmentado, { backgroundColor: cores.fundoSecundario }]}>
            {OPCOES_NIVEL.map((opcao) => {
              const selecionado = nivel === opcao.nivel;
              return (
                <PressablePadrao
                  key={opcao.nivel}
                  onPress={() => aplicarModo(opcao.nivel, navegacao)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selecionado }}
                  accessibilityLabel={`Mapa ${opcao.rotulo.toLocaleLowerCase("pt-BR")}`}
                  style={[
                    styles.segmento,
                    selecionado ? { backgroundColor: cores.fundoPrimario } : null,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.segmentoTexto,
                      { color: selecionado ? cores.textoSobrePrimario : cores.textoSecundario },
                    ]}
                  >
                    {opcao.rotulo}
                  </Text>
                </PressablePadrao>
              );
            })}
          </View>
          <PressablePadrao
            onPress={() => aplicarModo(nivel, !navegacao)}
            accessibilityRole="switch"
            accessibilityState={{ checked: navegacao }}
            accessibilityLabel="Modo navegação"
            accessibilityHint="Gira o mapa para onde você está apontando"
            style={styles.linhaNavegacao}
          >
            <View style={styles.iconeNavegacaoCardCentro}>
              <View style={styles.iconeNavegacaoCardCaixa}>
                <Navigation color={navegacao ? cores.textoPrimario : cores.iconeSecundario} size={20} strokeWidth={2} />
              </View>
            </View>
            <View style={styles.linhaNavegacaoTexto}>
              <Text style={[styles.navegacaoTitulo, { color: cores.textoPrimario }]}>Navegação</Text>
              <Text numberOfLines={1} style={[styles.navegacaoApoio, { color: cores.textoSecundario }]}>
                Mapa gira com você
              </Text>
            </View>
            <View
              style={[
                styles.interruptor,
                { backgroundColor: navegacao ? cores.fundoPrimario : cores.fundoSecundario },
              ]}
            >
              <View
                style={[
                  styles.interruptorBolinha,
                  navegacao ? styles.interruptorBolinhaLigada : null,
                  { backgroundColor: navegacao ? cores.textoSobrePrimario : cores.textoSecundario },
                ]}
              />
            </View>
          </PressablePadrao>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: 48, height: 48, position: "relative" },
  // O Navigation do Lucide nasce apontando para o canto superior
  // direito. A rotacao vai na caixa (View), nao no icone: o style de
  // transform no SVG do Lucide nao era aplicado no Android.
  // Girando -45 graus a seta aponta para cima, mas o desenho nao e
  // simetrico: a ponta fica a 13px do centro e as asas a 5px, entao
  // so girar deixa o icone visivelmente para cima. O deslocamento
  // vertical da caixa externa compensa a forma e centra o desenho
  // inteiro (ponta e asas equidistantes do centro do botao).
  iconeNavegacaoCentro: {
    transform: [{ translateY: 3.9 }],
  },
  iconeNavegacaoCaixa: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-45deg" }],
  },
  iconeNavegacaoCardCentro: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ translateY: 3.5 }],
  },
  iconeNavegacaoCardCaixa: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-45deg" }],
  },
  aviso: {
    position: "absolute",
    top: 11,
    width: 86,
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  avisoDireita: { right: 56 },
  avisoEsquerda: { left: 56 },
  avisoTexto: { fontSize: 11, fontWeight: "600" },
  card: {
    position: "absolute",
    bottom: 0,
    width: 218,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    zIndex: 30,
  },
  cardDireita: { right: 56 },
  cardEsquerda: { left: 56 },
  cardCabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardTitulo: { fontSize: 14, fontWeight: "800" },
  cardFechar: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentado: {
    flexDirection: "row",
    borderRadius: 999,
    padding: 3,
  },
  segmento: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  segmentoTexto: { fontSize: 13, fontWeight: "700" },
  linhaNavegacao: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minHeight: 52,
    paddingTop: 10,
  },
  linhaNavegacaoTexto: { flex: 1, minWidth: 0 },
  navegacaoTitulo: { fontSize: 14, fontWeight: "700" },
  navegacaoApoio: { fontSize: 11, marginTop: 1 },
  interruptor: {
    width: 46,
    height: 27,
    borderRadius: 999,
    padding: 3,
    justifyContent: "center",
  },
  interruptorBolinha: {
    width: 21,
    height: 21,
    borderRadius: 999,
  },
  interruptorBolinhaLigada: { alignSelf: "flex-end" },
});

// Memoizado: o fix de GPS nao re-renderiza o botao; o tema chega por contexto.
export default memo(LocalButton);
