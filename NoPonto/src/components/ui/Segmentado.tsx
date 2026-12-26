import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import PressablePadrao from "./PressablePadrao";
import { useMovimentoReduzido } from "../demo/InterfaceDemo";
import { useTema } from "@/src/hooks/useTema";
import { hapticTick } from "@/src/utils/haptics";

// Escolha curta em trilho segmentado, extraída do reporte: o amarelo
// desliza até a opção com mola contida dentro do trilho (nunca sai
// do componente), sem check redundante. É o select padrão das
// configurações, do reporte e das avaliações.

export default function Segmentado<T extends string>({
  opcoes,
  valor,
  aoEscolher,
  rotuloGrupo,
  cores: coresProp,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor?: T;
  aoEscolher: (valor: T) => void;
  rotuloGrupo: string;
  cores?: ReturnType<typeof useTema>["cores"];
}) {
  const tema = useTema();
  const cores = coresProp ?? tema.cores;
  const movimentoReduzido = useMovimentoReduzido();
  const [largura, setLargura] = useState(0);
  const indice = opcoes.findIndex((opcao) => opcao.valor === valor);
  const larguraSegmento = largura > 0 ? (largura - 8) / opcoes.length : 0;
  const posicao = useRef(new Animated.Value(0)).current;
  const posicionado = useRef(false);
  useEffect(() => {
    if (indice < 0 || larguraSegmento === 0) return;
    const alvo = indice * larguraSegmento;
    if (!posicionado.current || movimentoReduzido) {
      posicao.setValue(alvo);
      posicionado.current = true;
      return;
    }
    Animated.spring(posicao, {
      toValue: alvo,
      damping: 20,
      stiffness: 260,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [indice, larguraSegmento, movimentoReduzido, posicao]);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={rotuloGrupo}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      style={[styles.segmentado, { backgroundColor: cores.fundoSecundario }]}
    >
      {indice >= 0 && larguraSegmento > 0 && (
        <Animated.View
          style={[
            styles.segmentadoIndicador,
            {
              width: larguraSegmento,
              backgroundColor: cores.fundoPrimario,
              transform: [{ translateX: posicao }],
            },
          ]}
        />
      )}
      {opcoes.map((opcao) => {
        const selecionado = valor === opcao.valor;
        return (
          <PressablePadrao
            key={opcao.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: selecionado }}
            accessibilityLabel={opcao.rotulo}
            onPress={() => {
              hapticTick();
              aoEscolher(opcao.valor);
            }}
            style={({ pressed }) => [
              styles.segmentadoOpcao,
              { transform: [{ scale: pressed ? 0.96 : 1 }] },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.textoSegmentado,
                {
                  color: selecionado
                    ? cores.textoSobrePrimario
                    : cores.textoSecundario,
                  fontWeight: selecionado ? "800" : "600",
                },
              ]}
            >
              {opcao.rotulo}
            </Text>
          </PressablePadrao>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentado: {
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    position: "relative",
    overflow: "hidden",
  },
  segmentadoIndicador: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 10,
  },
  segmentadoOpcao: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  // lineHeight folgado: sem ele o Android corta o topo do texto
  // (Iniciais/Imagem no seletor de avatar) no tema claro e no escuro.
  textoSegmentado: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    includeFontPadding: false,
  },
});
