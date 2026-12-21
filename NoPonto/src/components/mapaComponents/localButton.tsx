import { LocateFixed } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import React, { memo, useEffect, useRef, useState } from "react";
import { DeviceEventEmitter, StyleSheet, Text, View } from "react-native";
import PressablePadrao from "../ui/PressablePadrao";

const ROTULOS_NIVEL: Record<number, string> = {
  1: "Mais perto",
  2: "Padrão",
  3: "Mais longe",
  4: "Direção",
};

function LocalButton({
  temLocalizacao,
  mapRef,
  onRequestLocation,
  lado = "right",
}: {
  onRequestLocation?: () => Promise<void>;
  temLocalizacao: boolean;
  mapRef: React.RefObject<any>;
  lado?: "left" | "right";
}) {
  const { cores, temaAtual } = useTema();
  const pendingLocation = useRef<Promise<void> | null>(null);
  const [nivelAviso, setNivelAviso] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = DeviceEventEmitter.addListener("noponto:nivel-zoom", (nivel: number) => {
      setNivelAviso(nivel);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setNivelAviso(null), 1600);
    });
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, []);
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
    <View style={styles.wrapper}>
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
      {nivelAviso != null ? (
        <View pointerEvents="none" style={[styles.aviso, lado === "right" ? styles.avisoDireita : styles.avisoEsquerda, { backgroundColor: cores.fundoPainel, borderColor: cores.borda }]}>
          <Text numberOfLines={1} style={[styles.avisoTexto, { color: cores.iconePrimario }]}>{ROTULOS_NIVEL[nivelAviso]}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: 48, height: 48, position: "relative" },
  aviso: {
    position: "absolute",
    top: 11,
    width: 78,
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  avisoDireita: { right: 56 },
  avisoEsquerda: { left: 56 },
  avisoTexto: { fontSize: 11, fontWeight: "600" },
});

// Memoizado: o fix de GPS nao re-renderiza o botao; o tema chega por contexto.
export default memo(LocalButton);
