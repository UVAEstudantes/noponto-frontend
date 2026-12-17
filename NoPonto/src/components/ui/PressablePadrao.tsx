import React, { forwardRef, useState } from "react";
import { Pressable, type PressableProps, type View } from "react-native";

export interface PressablePadraoProps extends PressableProps {
  // NativeWind: repassado ao Pressable como nos demais componentes.
  className?: string;
  // Para alvos em que o ripple atrapalha, ex. fundo transparente sobre mapa.
  semRipple?: boolean;
  // Para linhas e cards largos, em que escalar abriria vao nas bordas.
  semEscala?: boolean;
}

// Pressable padrao do app: todo alvo tocavel responde ao toque com ripple
// no Android e queda sutil de opacidade/escala enquanto pressionado.
// Quem ja define android_ripple ou style proprio mantem o que definiu;
// o padrao so entra onde nao havia feedback nenhum.
//
// O estado pressionado fica aqui e o style entregue ao Pressable e sempre
// objeto/array, nunca funcao: com style em funcao o NativeWind nao mescla
// o className e o alvo perde altura, flex e alinhamento (opcoes soltas
// nas configuracoes).
const PressablePadrao = forwardRef<View, PressablePadraoProps>(
  function PressablePadrao(
    {
      style,
      android_ripple,
      disabled,
      semRipple = false,
      semEscala = false,
      onPressIn,
      onPressOut,
      ...resto
    },
    ref,
  ) {
    const [pressionado, setPressionado] = useState(false);
    const base =
      typeof style === "function"
        ? style({ pressed: pressionado, hovered: false, focused: false })
        : style;
    const estiloFinal =
      pressionado && !disabled
        ? [
            base,
            { opacity: 0.82 },
            semEscala ? null : { transform: [{ scale: 0.985 }] },
          ]
        : base;
    return (
      <Pressable
        ref={ref}
        {...resto}
        disabled={disabled}
        android_ripple={
          semRipple || disabled
            ? undefined
            : android_ripple ?? { color: "rgba(128,128,128,0.16)" }
        }
        style={estiloFinal}
        onPressIn={(evento) => {
          setPressionado(true);
          onPressIn?.(evento);
        }}
        onPressOut={(evento) => {
          setPressionado(false);
          onPressOut?.(evento);
        }}
      />
    );
  },
);

export default PressablePadrao;
