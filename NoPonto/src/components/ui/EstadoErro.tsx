import React from "react";
import { Text, View, type ViewStyle } from "react-native";
import { RefreshCw, TriangleAlert } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import PressablePadrao from "./PressablePadrao";

interface Props {
  titulo: string;
  descricao?: string;
  aoTentarNovamente?: () => void;
  rotuloAcao?: string;
  // Versao enxuta para caber dentro de card ou rodape de folha.
  compacto?: boolean;
  style?: ViewStyle;
}

// Estado de erro padrao de folhas e listas: icone, titulo curto,
// explicacao breve e botao de tentar de novo de verdade.
export default function EstadoErro({
  titulo,
  descricao,
  aoTentarNovamente,
  rotuloAcao = "Tentar novamente",
  compacto = false,
  style,
}: Props) {
  const { cores } = useTema();
  const botao = aoTentarNovamente ? (
    <PressablePadrao
      semEscala
      onPress={aoTentarNovamente}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcao}
      style={{
        minHeight: 48,
        paddingHorizontal: 18,
        borderRadius: 999,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        backgroundColor: cores.fundoPrimario,
      }}
    >
      <RefreshCw size={16} color={cores.textoSobrePrimario} />
      <Text style={{ color: cores.textoSobrePrimario, fontSize: 13, fontWeight: "800" }}>
        {rotuloAcao}
      </Text>
    </PressablePadrao>
  ) : null;

  if (compacto) {
    return (
      <View accessibilityRole="alert" style={[{ gap: 10 }, style]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: cores.fundoSecundario,
            }}
          >
            <TriangleAlert size={18} color={cores.perigo} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ color: cores.textoPrimario, fontSize: 14, fontWeight: "800" }}>
              {titulo}
            </Text>
            {!!descricao && (
              <Text style={{ color: cores.textoSecundario, fontSize: 12, lineHeight: 17 }}>
                {descricao}
              </Text>
            )}
          </View>
        </View>
        {botao}
      </View>
    );
  }

  return (
    <View
      accessibilityRole="alert"
      style={[
        { alignItems: "center", paddingHorizontal: 20, paddingVertical: 24, gap: 8 },
        style,
      ]}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: cores.fundoSecundario,
          marginBottom: 2,
        }}
      >
        <TriangleAlert size={24} color={cores.perigo} />
      </View>
      <Text
        style={{
          color: cores.textoPrimario,
          fontSize: 15,
          fontWeight: "800",
          textAlign: "center",
        }}
      >
        {titulo}
      </Text>
      {!!descricao && (
        <Text
          style={{
            color: cores.textoSecundario,
            fontSize: 13,
            lineHeight: 19,
            textAlign: "center",
          }}
        >
          {descricao}
        </Text>
      )}
      {botao && <View style={{ marginTop: 6 }}>{botao}</View>}
    </View>
  );
}
