import React from "react";
import { View } from "react-native";
import PressablePadrao from "./PressablePadrao";
import { useTema } from "../../hooks/useTema";
import { hapticConfirmacao } from "../../utils/haptics";

interface Props {
  valor: boolean;
  rotulo: string;
  dica?: string;
  desabilitado?: boolean;
  // Linhas compactas usam o mesmo desenho em escala menor.
  compacto?: boolean;
  // So o desenho, para linhas em que a linha inteira ja e o interruptor
  // acessivel e tocavel. Sem toque nem acessibilidade proprios.
  somenteVisual?: boolean;
  // Acoes que ainda dependem de confirmacao nao vibram antes dela.
  semHaptic?: boolean;
  onAlternar?: (valor: boolean) => void;
}

// Interruptor desenhado, sem Switch nativo: o Switch do Android captura
// o toque na propria view e ignora pointerEvents="none" direto nele,
// entao dentro de um Pressable o toque no corpo do interruptor morria
// sem chegar ao onPress, so as bordas da area clicavam. Aqui trilho e
// bolinha sao Views comuns sem toque proprio e a area inteira, maior
// que o desenho, e um Pressable so. A troca e instantanea, junto do
// retorno otimista de quem usa.
export default function Interruptor({ valor, rotulo, dica, desabilitado = false,
  compacto = false, somenteVisual = false, semHaptic = false, onAlternar }: Props) {
  const { cores } = useTema();
  const desenho = (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: compacto ? 48 : 54,
        height: compacto ? 28 : 32,
        borderRadius: compacto ? 14 : 16,
        borderWidth: 1,
        borderColor: valor ? "#FFC107" : cores.bordaSuave,
        backgroundColor: valor ? "#FFC107" : cores.fundoSecundario,
        justifyContent: "center",
        opacity: somenteVisual && desabilitado ? 0.45 : 1,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          width: compacto ? 22 : 26,
          height: compacto ? 22 : 26,
          borderRadius: compacto ? 11 : 13,
          marginLeft: valor ? (compacto ? 22 : 24) : 2,
          backgroundColor: cores.fundoPainel,
          elevation: 2,
          shadowColor: "#000000",
          shadowOpacity: 0.18,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
        }}
      />
    </View>
  );
  if (somenteVisual) return desenho;
  return (
    <PressablePadrao
      accessibilityRole="switch"
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      accessibilityState={{ checked: valor, disabled: desabilitado }}
      semEscala
      // Deslizar o dedo um pouco, como quem arrasta um interruptor, nao
      // pode cancelar o toque; a retencao larga segura o gesto.
      hitSlop={8}
      pressRetentionOffset={40}
      android_ripple={desabilitado ? undefined
        : { color: "rgba(128,128,128,0.18)", borderless: true, radius: 28 }}
      onPress={() => {
        if (desabilitado) return;
        if (!semHaptic) hapticConfirmacao();
        onAlternar?.(!valor);
      }}
      style={{
        width: compacto ? 56 : 64,
        height: compacto ? 44 : 52,
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        opacity: desabilitado ? 0.45 : 1,
      }}
    >
      {desenho}
    </PressablePadrao>
  );
}
