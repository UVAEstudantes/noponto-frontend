import React, { useEffect, useRef } from "react";
import { Animated, type ViewStyle } from "react-native";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

// Bloco unico de skeleton: pulso sutil de opacidade, parado com
// movimento reduzido. Quem usa mantem o formato do conteudo final.
export default function Skeleton({ style, accessibilityLabel }: {
  style?: ViewStyle;
  accessibilityLabel?: string;
}) {
  const { cores } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const opacidade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (movimentoReduzido) {
      opacidade.stopAnimation();
      opacidade.setValue(1);
      return;
    }
    const animacao = Animated.loop(Animated.sequence([
      Animated.timing(opacidade, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      Animated.timing(opacidade, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    animacao.start();
    return () => animacao.stop();
  }, [movimentoReduzido, opacidade]);

  return (
    <Animated.View
      accessibilityLabel={accessibilityLabel}
      style={[{ backgroundColor: cores.fundoSecundario, opacity: opacidade }, style]}
    />
  );
}
