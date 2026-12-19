import React from "react";
import type { ViewStyle } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import PressablePadrao from "./PressablePadrao";
import { useTema } from "../../hooks/useTema";

interface Props {
  direcao: "anterior" | "proxima";
  ativo: boolean;
  onPress?: () => void;
  rotulo?: string;
  style?: ViewStyle;
}

// Seta de navegacao entre paradas: esquerda volta, direita avanca.
export default function SetaParada({ direcao, ativo, onPress, rotulo, style }: Props) {
  const { cores } = useTema();
  const anterior = direcao === "anterior";
  const Icone = anterior ? ChevronLeft : ChevronRight;
  return (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo ?? (anterior ? "Parada anterior" : "Próxima parada")}
      accessibilityState={{ disabled: !ativo }}
      disabled={!ativo}
      onPress={onPress}
      hitSlop={{ top: 2, bottom: 2, left: 8, right: 8 }}
      style={{
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: ativo ? 1 : 0.25,
        ...style,
      }}
    >
      <Icone size={20} color={cores.iconeSecundario} />
    </PressablePadrao>
  );
}
