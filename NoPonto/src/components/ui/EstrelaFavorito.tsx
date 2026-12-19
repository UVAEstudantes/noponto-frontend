import React, { useEffect, useRef } from "react";
import { Star } from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTema } from "../../hooks/useTema";
import { useMovimentoReduzido } from "../demo/InterfaceDemo";

interface Props {
  marcada: boolean;
  tamanho?: number;
}

// Estrela unica de favorito/prioridade do app. Marcada e o amarelo da
// marca cheio, sem contorno de outra cor; desmarcada e so o contorno no
// cinza do tema. A troca anima escala com leve giro, curta, sem segurar
// o toque de quem chamou.
export default function EstrelaFavorito({ marcada, tamanho = 22 }: Props) {
  const { cores } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const escala = useSharedValue(1);
  const giro = useSharedValue(0);
  const anterior = useRef(marcada);

  useEffect(() => {
    if (anterior.current === marcada) return;
    anterior.current = marcada;
    if (movimentoReduzido) return;
    escala.value = withSequence(
      withTiming(1.28, { duration: 90 }),
      withTiming(0.92, { duration: 80 }),
      withTiming(1, { duration: 110 }),
    );
    giro.value = withSequence(
      withTiming(marcada ? -14 : 10, { duration: 90 }),
      withTiming(0, { duration: 190 }),
    );
  }, [marcada, escala, giro, movimentoReduzido]);

  const estilo = useAnimatedStyle(() => ({
    transform: [{ scale: escala.value }, { rotate: `${giro.value}deg` }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={estilo}
    >
      <Star
        size={tamanho}
        color={marcada ? cores.fundoPrimario : cores.iconeSecundario}
        fill={marcada ? cores.fundoPrimario : "transparent"}
        strokeWidth={2}
      />
    </Animated.View>
  );
}
