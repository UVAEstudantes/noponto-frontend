import { useTema } from "@/src/hooks/useTema";
import React from "react";
import { Text, View } from "react-native";

// Selo das barcas da Costa Verde, no azul do modal Barcas nos dois
// temas. Acompanha o nome limpo da linha (sem "(Turistica)").
export default function SeloTuristica() {
  const { temaAtual } = useTema();
  const escuro = temaAtual === "escuro";
  return (
    <View
      accessibilityLabel="Linha turística"
      style={{
        flexShrink: 0,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: escuro ? "#082F49" : "#E0F2FE",
      }}
    >
      <Text
        numberOfLines={1}
        style={{
          color: escuro ? "#7DD3FC" : "#075985",
          fontSize: 11,
          fontWeight: "800",
        }}
      >
        Turística
      </Text>
    </View>
  );
}
