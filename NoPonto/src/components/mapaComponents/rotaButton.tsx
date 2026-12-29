import { Route } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import React from "react";
import PressablePadrao from "../ui/PressablePadrao";

// Entrada do modo rotas, na pilha de controles do mapa (onde ficava o
// reporte, que subiu menor para perto da busca).
export default function RotaButton({ ativo = false, onPress }: { ativo?: boolean; onPress: () => void }) {
  const { cores } = useTema();
  return (
    <PressablePadrao onPress={onPress} accessibilityRole="button"
      accessibilityLabel={ativo ? "Fechar modo rotas" : "Como chegar: criar rota"}
      accessibilityState={{ selected: ativo }} hitSlop={8}
      style={{ borderRadius: 999, width: 48, height: 48, alignItems: "center", justifyContent: "center",
        backgroundColor: ativo ? cores.fundoPrimario : cores.fundoPainel, borderWidth: 1,
        borderColor: cores.borda, shadowColor: cores.sombra, shadowOpacity: 0.15,
        shadowRadius: 6, elevation: 4 }}>
      <Route color={ativo ? cores.textoSobrePrimario : cores.iconePrimario} size={24} />
    </PressablePadrao>
  );
}
