import React from "react";
import { Text, View } from "react-native";
import { Check, CircleHelp, type LucideIcon } from "lucide-react-native";
import PressablePadrao from "./PressablePadrao";
import { useTema } from "@/src/hooks/useTema";
import { hapticTick } from "@/src/utils/haptics";

// Grade de opcoes em tiles com icone, desenho da tela de reporte:
// selecionado acende no amarelo da marca com selo de check, os
// demais ficam quietos. Reporte e denuncia usam a mesma grade.

export type OpcaoGrade = {
  valor: string;
  rotulo: string;
  Icone?: LucideIcon;
};

export default function GradeOpcoes({
  opcoes,
  valor,
  aoEscolher,
  rotuloGrupo,
}: {
  opcoes: readonly OpcaoGrade[];
  valor?: string | null;
  aoEscolher: (valor: string) => void;
  rotuloGrupo: string;
}) {
  const { cores } = useTema();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={rotuloGrupo}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
    >
      {opcoes.map((opcao) => {
        const selecionado = valor === opcao.valor;
        const Icone = opcao.Icone ?? CircleHelp;
        return (
          <View key={opcao.valor} style={{ flexBasis: "47%", flexGrow: 1 }}>
            <PressablePadrao
              accessibilityRole="radio"
              accessibilityState={{ selected: selecionado }}
              accessibilityLabel={opcao.rotulo}
              onPress={() => {
                hapticTick();
                aoEscolher(opcao.valor);
              }}
              android_ripple={{ color: "rgba(127,127,127,.14)" }}
              style={{
                minHeight: 62,
                borderWidth: 1,
                borderRadius: 16,
                paddingHorizontal: 11,
                paddingVertical: 10,
                flexDirection: "row",
                gap: 9,
                alignItems: "center",
                backgroundColor: selecionado
                  ? cores.fundoPrimario
                  : cores.fundoSecundario,
                borderColor: selecionado ? cores.fundoPrimario : cores.borda,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  backgroundColor: selecionado
                    ? "rgba(0,0,0,0.10)"
                    : cores.fundoCard,
                }}
              >
                <Icone
                  size={17}
                  color={
                    selecionado ? cores.textoSobrePrimario : cores.textoDestaque
                  }
                  strokeWidth={2}
                />
              </View>
              <Text
                numberOfLines={2}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: 12.5,
                  lineHeight: 16,
                  fontWeight: "700",
                  color: selecionado
                    ? cores.textoSobrePrimario
                    : cores.textoPrimario,
                }}
              >
                {opcao.rotulo}
              </Text>
              {selecionado ? (
                <View
                  style={{
                    position: "absolute",
                    top: 7,
                    right: 7,
                    width: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: "rgba(0,0,0,0.55)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Check size={11} color={cores.fundoPrimario} strokeWidth={3.5} />
                </View>
              ) : null}
            </PressablePadrao>
          </View>
        );
      })}
    </View>
  );
}
