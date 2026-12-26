import React, { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { Star } from "lucide-react-native";
import PressablePadrao from "./PressablePadrao";
import { useMovimentoReduzido } from "../demo/InterfaceDemo";
import { useTema } from "@/src/hooks/useTema";
import { hapticTick } from "@/src/utils/haptics";

// Estrelas de nota do app, extraídas do reporte: cheia é amarelo
// puro, vazia é só o contorno. Ao escolher, as que acendem pulam em
// cascata. Sem o clima da nota do reporte, que fica só lá; aqui é só
// a estrela, reutilizável em avaliações e onde mais houver nota.

function Estrela({
  cheia,
  ordem,
  tamanho,
  corCheia,
  corVazia,
}: {
  cheia: boolean;
  ordem: number;
  tamanho: number;
  corCheia: string;
  corVazia: string;
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const escala = useRef(new Animated.Value(1)).current;
  const anterior = useRef(cheia);
  useEffect(() => {
    if (anterior.current === cheia) return;
    anterior.current = cheia;
    if (movimentoReduzido || !cheia) return;
    escala.setValue(0.6);
    Animated.spring(escala, {
      toValue: 1,
      damping: 9,
      stiffness: 260,
      delay: ordem * 55,
      useNativeDriver: true,
    }).start();
  }, [cheia, ordem, movimentoReduzido, escala]);
  return (
    <Animated.View style={{ transform: [{ scale: escala }] }}>
      <Star
        size={tamanho}
        color={cheia ? corCheia : corVazia}
        fill={cheia ? corCheia : "transparent"}
        strokeWidth={2}
      />
    </Animated.View>
  );
}

export default function EstrelasNota({
  nota,
  tamanho = 30,
  onEscolher,
  corCheia,
  corVazia,
}: {
  nota: number;
  tamanho?: number;
  onEscolher?: (nota: number) => void;
  corCheia?: string;
  corVazia?: string;
}) {
  const { cores } = useTema();
  const cheia = corCheia ?? cores.fundoPrimario;
  const vazia = corVazia ?? cores.iconeSecundario;
  const alvo = Math.max(44, tamanho + 14);
  return (
    <View
      style={{ flexDirection: "row", gap: onEscolher ? 2 : 1 }}
      accessibilityRole={onEscolher ? undefined : "text"}
      accessibilityLabel={onEscolher ? undefined : `Nota ${nota} de 5`}
    >
      {[1, 2, 3, 4, 5].map((valor) => {
        const estrela = (
          <Estrela
            cheia={valor <= nota}
            ordem={valor - 1}
            tamanho={tamanho}
            corCheia={cheia}
            corVazia={vazia}
          />
        );
        if (!onEscolher) return <View key={valor}>{estrela}</View>;
        return (
          <PressablePadrao
            key={valor}
            accessibilityRole="radio"
            accessibilityLabel={`Nota ${valor} de 5`}
            accessibilityState={{ selected: nota === valor }}
            onPress={() => {
              hapticTick();
              onEscolher(valor);
            }}
            android_ripple={{ color: "rgba(127,127,127,.16)", borderless: true }}
            style={{
              width: alvo,
              height: alvo,
              borderRadius: alvo / 2,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {estrela}
          </PressablePadrao>
        );
      })}
    </View>
  );
}
