import { LocateFixed } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import React, { memo, useRef } from "react";
import PressablePadrao from "../ui/PressablePadrao";

function LocalButton({
  temLocalizacao,
  mapRef,
  onRequestLocation,
}: {
  onRequestLocation?: () => Promise<void>;
  temLocalizacao: boolean;
  mapRef: React.RefObject<any>;
}) {
  const { cores, temaAtual } = useTema();
  const pendingLocation = useRef<Promise<void> | null>(null);
  function locationUser() {
    if (temLocalizacao && mapRef.current?.centerOnUser) {
      mapRef.current.centerOnUser();
      return;
    }
    if (onRequestLocation) {
      if (!pendingLocation.current) {
        const pending = Promise.resolve().then(onRequestLocation);
        pendingLocation.current = pending;
        void pending.finally(() => { if (pendingLocation.current === pending) pendingLocation.current = null; }).catch(() => {});
      }
      return;
    }
    if (mapRef.current?.centerOnUser) {
      mapRef.current.centerOnUser();
    }
  }
  return (
    <PressablePadrao
      key={temaAtual}
      onPress={locationUser}
      accessibilityRole="button"
      accessibilityLabel="Centralizar mapa na sua localização"
      hitSlop={8}
      style={{
        borderRadius: 999,
        width: 48,
        height: 48,
        backgroundColor: cores.fundoPrimario,
        alignItems: "center",
        justifyContent: "center",
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 4,
      }}
    >
      <LocateFixed color={cores.textoInverso} size={24} />
    </PressablePadrao>
  );
}

// Memoizado: o fix de GPS nao re-renderiza o botao; o tema chega por contexto.
export default memo(LocalButton);
