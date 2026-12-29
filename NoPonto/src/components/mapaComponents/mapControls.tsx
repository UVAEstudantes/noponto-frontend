import { useTema } from "@/src/hooks/useTema";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { PreferenciaLateralidade } from "@/src/services/storage";
import React, { memo, useEffect } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import PressablePadrao from "../ui/PressablePadrao";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LocalButton from "./localButton";
import RotaButton from "./rotaButton";

interface MapControlsProps {
  lateralidade: PreferenciaLateralidade;
  modalAtivo?: string | null;
  temLocalizacao: boolean;
  onRequestLocation?: () => Promise<void>;
  mapRef: React.RefObject<any>;
  onOpenLines: () => void;
  disabled?: boolean;
  radarBottom?: number | null;
  modoRotas?: boolean;
  onToggleRotas?: () => void;
}

function MapControls({ lateralidade, modalAtivo, temLocalizacao, mapRef,
  onOpenLines, onRequestLocation, disabled = false, radarBottom, modoRotas = false, onToggleRotas }: MapControlsProps) {
  const { cores, temaAtual } = useTema();
  const insets = useSafeAreaInsets();
  const lado = lateralidade === "canhoto" ? "left" : "right";
  const { Icon: IconeLinhas } = identidadeModalMapa(modalAtivo);

  const normalBottom = Math.max(insets.bottom + 70, 88);
  const bottom = useSharedValue(normalBottom);
  useEffect(() => {
    bottom.value = withTiming(radarBottom ?? normalBottom, { duration: 260 });
  }, [radarBottom, normalBottom, bottom]);
  const positionStyle = useAnimatedStyle(() => ({ bottom: bottom.value }));

  return (
    <Animated.View pointerEvents={disabled ? "none" : "box-none"}
      style={[{ position: "absolute", [lado]: Math.max(16, insets[lado] + 12),
        gap: 10,
        alignItems: lado === "right" ? "flex-end" : "flex-start",
        zIndex: 20, opacity: disabled ? 0 : 1 }, positionStyle]}>
      {onToggleRotas && <RotaButton ativo={modoRotas} onPress={onToggleRotas} />}
      <LocalButton temLocalizacao={temLocalizacao} mapRef={mapRef} onRequestLocation={onRequestLocation} lado={lado} />
      {!modoRotas && <PressablePadrao key={temaAtual} onPress={onOpenLines} accessibilityRole="button"
        accessibilityLabel="Ver linhas no mapa" hitSlop={8}
        style={{ width: 48, height: 48, borderRadius: 999,
          alignItems: "center", justifyContent: "center",
          backgroundColor: cores.fundoPainel, borderWidth: 1, borderColor: cores.borda,
          shadowColor: cores.sombra, shadowOpacity: 0.15, shadowRadius: 6, elevation: 4 }}>
        <IconeLinhas color={cores.iconePrimario} size={22} />
      </PressablePadrao>}
    </Animated.View>
  );
}

// Memoizado com props estaveis; cores do tema chegam por contexto na hora.
export default memo(MapControls);
