import React, { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { registrarErroDiagnostico } from "../services/diagnostico";
import { useTema } from "../hooks/useTema";

// Fronteira de erro por aba (ErrorBoundary do expo-router): se uma
// tela principal quebrar ao montar, ela mostra saida com tentar de
// novo em vez de ficar vazia, e o erro vai para o diagnostico do
// reporte. As outras abas e o Mapa continuam de pe.
export function FronteiraErroTela({
  error,
  retry,
}: {
  error: Error;
  retry: () => Promise<void>;
}) {
  const { cores } = useTema();
  useEffect(() => {
    registrarErroDiagnostico(error, "erro de tela (aba)");
  }, [error]);
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        gap: 14,
        backgroundColor: cores.fundoApp,
      }}
    >
      <Text style={{
          fontSize: 17,
          fontWeight: "700",
          textAlign: "center",
          color: cores.textoPrimario,
        }}>
        Esta tela não carregou
      </Text>
      <Text
        style={{
          fontSize: 14,
          lineHeight: 20,
          textAlign: "center",
          color: cores.textoSecundario,
        }}
      >
        Toque em tentar de novo. Se continuar, feche e abra o app; seus
        dados continuam salvos neste aparelho.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={{
          minHeight: 50,
          paddingHorizontal: 26,
          borderRadius: 14,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FFC107",
        }}
      >
        <Text style={{ fontSize: 15, fontWeight: "700", color: "#1E1E1E" }}>
          Tentar de novo
        </Text>
      </Pressable>
    </View>
  );
}
