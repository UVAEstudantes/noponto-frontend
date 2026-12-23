import React, { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { type LucideIcon } from "lucide-react-native";
import {
  IconeLinhas,
  IconeMais,
  IconePerfil,
  IconeRotinas,
} from "./iconesModais";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "./demo/InterfaceDemo";

type Props = {
  href: string;
  Icon: LucideIcon | typeof IconeLinhas;
  active: boolean;
  feedback?: number;
};

function FilledIcon({ href }: { href: string }) {
  // Estado ativo das abas: mesmo icone da biblioteca, em amarelo.
  if (href === "/perfil") return <IconePerfil size={22} color="#FFC107" />;
  if (href === "/favoritos") return <IconeRotinas size={22} color="#FFC107" />;
  if (href === "/linhas") return <IconeLinhas size={22} color="#FFC107" />;
  return <IconeMais size={22} color="#FFC107" />;
}

export default function NavBarIcon({
  href,
  Icon,
  active,
  feedback = 0,
}: Props) {
  const { cores } = useTema();
  const reduced = useMovimentoReduzido();
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;
  const pinY = useRef(new Animated.Value(0)).current;
  const central = href === "/";

  useEffect(() => {
    progress.stopAnimation();
    if (reduced) progress.setValue(active ? 1 : 0);
    else
      Animated.timing(progress, {
        toValue: active ? 1 : 0,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    return () => progress.stopAnimation();
  }, [active, progress, reduced]);

  useEffect(() => {
    pinY.stopAnimation();
    pinY.setValue(0);
    if (!central || !active || reduced) return;
    const animation = Animated.sequence([
      Animated.timing(pinY, {
        toValue: -3.5,
        duration: 90,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(pinY, {
        toValue: 0,
        duration: 110,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => {
      animation.stop();
      pinY.setValue(0);
    };
  }, [active, central, feedback, pinY, reduced]);

  if (central)
    return (
      <Animated.View
        pointerEvents="none"
        style={{ width: 26, height: 26, transform: [{ translateY: pinY }] }}
      >
        <Icon size={26} strokeWidth={2} color="#302600" />
        <Animated.View style={{ position: "absolute", opacity: progress }}>
          <Svg width={26} height={26} viewBox="0 0 24 24">
            <Path
              d="M18 8c0 3.613-3.869 7.429-5.393 8.795a1 1 0 0 1-1.214 0C9.87 15.429 6 11.613 6 8a6 6 0 0 1 12 0Z"
              fill="#302600"
            />
            <Circle cx={12} cy={8} r={2} fill="#FFC107" />
          </Svg>
        </Animated.View>
      </Animated.View>
    );

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: 22,
        height: 22,
      }}
    >
      <Animated.View
        style={{
          position: "absolute",
          opacity: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0],
          }),
        }}
      >
        <Icon size={22} strokeWidth={2} color={cores.iconeSecundario} />
      </Animated.View>
      <Animated.View style={{ position: "absolute", opacity: progress }}>
        <FilledIcon href={href} />
      </Animated.View>
    </Animated.View>
  );
}
