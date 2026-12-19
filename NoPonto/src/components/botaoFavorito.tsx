import React from "react";
import { hapticConfirmacao } from "@/src/utils/haptics";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";

// Botao de favoritar linha: alvo de 44 com a estrela padrao do app.
export default function BotaoFavorito({ favorita, disabled = false, nome, onPress }: {
  favorita: boolean; disabled?: boolean; nome: string; onPress: () => void;
}) {
  return <PressablePadrao semEscala android_ripple={{ color: "rgba(128,128,128,0.16)", borderless: true, radius: 22 }} onPress={(event) => { event.stopPropagation(); hapticConfirmacao(); onPress(); }} onPressIn={(event) => event.stopPropagation()} onPressOut={(event) => event.stopPropagation()}
    onLongPress={(event) => event.stopPropagation()} disabled={disabled} accessibilityRole="button"
    accessibilityLabel={`${favorita ? "Desfavoritar" : "Favoritar"} ${nome}`}
    accessibilityState={{ selected: favorita, disabled }}
    hitSlop={2}
    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }}>
    <EstrelaFavorito marcada={favorita} />
  </PressablePadrao>;
}
