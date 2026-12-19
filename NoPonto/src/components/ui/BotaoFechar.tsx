import React from "react";
import { X } from "lucide-react-native";
import PressablePadrao from "./PressablePadrao";
import { useTema } from "../../hooks/useTema";

interface Props {
  rotulo: string;
  onPress: () => void;
  // Diametro do circulo desenhado; a area de toque e sempre maior.
  tamanho?: number;
}

// Botao de fechar unico: circulo no fundo secundario do tema com o X no
// cinza secundario, mesmo desenho em folha, modal e aviso.
export default function BotaoFechar({ rotulo, onPress, tamanho = 36 }: Props) {
  const { cores } = useTema();
  return (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      hitSlop={8}
      android_ripple={{
        color: "rgba(128,128,128,0.18)",
        borderless: true,
        radius: tamanho / 2 + 4,
      }}
      style={{
        width: tamanho,
        height: tamanho,
        flexShrink: 0,
        borderRadius: tamanho / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: cores.fundoSecundario,
      }}
    >
      <X size={Math.round(tamanho * 0.5)} color={cores.textoSecundario} strokeWidth={2} />
    </PressablePadrao>
  );
}
