import { MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { StyleProp, View, ViewStyle } from "react-native";

// Icones de interface de trem, Metro e VLT. No Lucide, Train e TramFront
// ficam praticamente identicos em tamanho pequeno. O MaterialCommunityIcons
// ja vem com o @expo/vector-icons do app e diferencia os tres: trem de
// frente com duas janelas, VLT com pantografo e Metro no arco do tunel.
export interface IconeModalProps {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  // Aceito para manter a mesma interface dos icones Lucide usados ao lado.
  strokeWidth?: number;
}

type NomeIcone = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function criarIconeModal(nome: NomeIcone) {
  return function IconeModal({ size = 24, color, style }: IconeModalProps) {
    return (
      <View
        pointerEvents="none"
        style={[
          {
            width: size,
            height: size,
            alignItems: "center",
            justifyContent: "center",
          },
          style,
        ]}
      >
        <MaterialCommunityIcons name={nome} size={size} color={color} />
      </View>
    );
  };
}

export const IconeOnibus = criarIconeModal("bus");
export const IconeBrt = criarIconeModal("bus-side");
export const IconeTrem = criarIconeModal("train");
export const IconeMetro = criarIconeModal("subway");
export const IconeVlt = criarIconeModal("tram");
// Provisorio, na mesma biblioteca dos demais: ferry de frente sobre as ondas.
export const IconeBarca = criarIconeModal("ferry");
export const IconeLinhas = criarIconeModal("bus-multiple");

// Abas da barra inferior na mesma biblioteca e no mesmo peso do bus-multiple.
export const IconePerfil = criarIconeModal("account-circle");
export const IconeRotinas = criarIconeModal("calendar-clock");
export const IconeMais = criarIconeModal("cog");
