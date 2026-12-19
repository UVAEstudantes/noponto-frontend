import React from "react";
import { View } from "react-native";
import PressablePadrao from "./PressablePadrao";
import { useTema } from "../../hooks/useTema";
import { hapticConfirmacao } from "../../utils/haptics";

interface Props {
  valor: boolean;
  rotulo: string;
  desabilitado?: boolean;
  onAlternar: (valor: boolean) => void;
}

// Interruptor desenhado, sem Switch nativo: o Switch do Android captura
// o toque na propria view e ignora pointerEvents="none" direto nele,
// entao dentro de um Pressable o toque no corpo do interruptor morria
// sem chegar ao onPress, so as bordas da area clicavam. Aqui trilho e
// bolinha sao Views comuns sem toque proprio e a area inteira, maior
// que o desenho, e um Pressable so. A troca e instantanea, junto do
// retorno otimista de quem usa.
export default function Interruptor({ valor, rotulo, desabilitado = false, onAlternar }: Props) {
  const { cores } = useTema();
  return (
    <PressablePadrao
      accessibilityRole="switch"
      accessibilityLabel={rotulo}
      accessibilityState={{ checked: valor, disabled: desabilitado }}
      semEscala
      // Deslizar o dedo um pouco, como quem arrasta um interruptor, nao
      // pode cancelar o toque; a retencao larga segura o gesto.
      hitSlop={8}
      pressRetentionOffset={40}
      android_ripple={{ color: "rgba(128,128,128,0.18)", borderless: true, radius: 28 }}
      onPress={() => {
        if (desabilitado) return;
        hapticConfirmacao();
        onAlternar(!valor);
      }}
      style={{
        width: 64,
        height: 52,
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        opacity: desabilitado ? 0.45 : 1,
      }}
    >
      <View
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 54,
          height: 32,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: valor ? "#FFC107" : cores.bordaSuave,
          backgroundColor: valor ? "#FFC107" : cores.fundoSecundario,
          justifyContent: "center",
        }}
      >
        <View
          pointerEvents="none"
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            marginLeft: valor ? 24 : 2,
            backgroundColor: cores.fundoPainel,
            elevation: 2,
            shadowColor: "#000000",
            shadowOpacity: 0.18,
            shadowRadius: 2,
            shadowOffset: { width: 0, height: 1 },
          }}
        />
      </View>
    </PressablePadrao>
  );
}
