import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { Check } from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTema } from "../../hooks/useTema";
import { useMovimentoReduzido } from "../demo/InterfaceDemo";

interface Props {
  selecionado: boolean;
  tamanho?: number;
  // Em chips e linhas compactas o circulo vazio pesa; sem ele o espaco
  // continua reservado e so o check aparece ao marcar.
  mostrarVazio?: boolean;
}

// Check unico de selecao do app: circulo amarelo da marca com o check
// branco no meio, igual nos dois temas. Desmarcado e o circulo vazio na
// borda do tema. Marcar anima a entrada com um pulso curto.
export default function CheckSelecao({
  selecionado,
  tamanho = 24,
  mostrarVazio = true,
}: Props) {
  const { cores } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const escala = useSharedValue(1);
  const anterior = useRef(selecionado);

  useEffect(() => {
    if (anterior.current === selecionado) return;
    anterior.current = selecionado;
    if (!selecionado || movimentoReduzido) return;
    escala.value = withSequence(
      withTiming(0.6, { duration: 0 }),
      withTiming(1.18, { duration: 110 }),
      withTiming(1, { duration: 110 }),
    );
  }, [selecionado, escala, movimentoReduzido]);

  const estilo = useAnimatedStyle(() => ({
    transform: [{ scale: escala.value }],
  }));

  if (!selecionado && !mostrarVazio) {
    return <View style={{ width: tamanho, height: tamanho, flexShrink: 0 }} />;
  }
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: tamanho,
          height: tamanho,
          flexShrink: 0,
          borderRadius: tamanho / 2,
          borderWidth: selecionado ? 0 : 2,
          borderColor: cores.borda,
          backgroundColor: selecionado ? cores.fundoPrimario : "transparent",
          alignItems: "center",
          justifyContent: "center",
        },
        estilo,
      ]}
    >
      {selecionado && (
        <Check
          size={Math.round(tamanho * 0.62)}
          color="#FFFFFF"
          strokeWidth={3.2}
        />
      )}
    </Animated.View>
  );
}
