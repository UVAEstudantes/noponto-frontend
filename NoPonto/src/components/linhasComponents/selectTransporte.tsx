import { useEffect, useRef, useState, useCallback } from "react";
import { useTema } from "@/src/hooks/useTema";
import { View, Text, Animated } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";

interface Props {
  modal: string | null;
  setModal: (modal: string) => void;
}

const TIPO_MODAIS = ["Onibus", "BRT", "Trem", "Metro", "VLT", "Barcas"];
const normalizar = (v?: string | null) =>
  (v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export default function SelectTransporte(props: Props) {
  const { cores } = useTema();
  const animLeft = useRef(new Animated.Value(0)).current;
  const inicializadoRef = useRef(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const sliderWidth = containerWidth > 0 ? Math.max(46, containerWidth / TIPO_MODAIS.length - 8) : 64;

  const getPos = useCallback(
    (index: number, width: number) => {
      const btnWidth = width / TIPO_MODAIS.length;
      return index * btnWidth + (btnWidth - sliderWidth) / 2;
    },
    [sliderWidth],
  );

  useEffect(() => {
    if (containerWidth > 0 && !inicializadoRef.current) {
      const initialIndex = TIPO_MODAIS.findIndex(
        (m) => normalizar(m) === normalizar(props.modal),
      );
      const targetIndex = initialIndex !== -1 ? initialIndex : 0;
      const initialPos = getPos(targetIndex, containerWidth);

      animLeft.setValue(initialPos);
      inicializadoRef.current = true;
    }
  }, [containerWidth, animLeft, getPos, props.modal]);

  useEffect(() => {
    if (containerWidth <= 0 || !inicializadoRef.current) return;
    const index = TIPO_MODAIS.findIndex(
      (m) => normalizar(m) === normalizar(props.modal),
    );
    if (index === -1) return;
    Animated.spring(animLeft, {
      toValue: getPos(index, containerWidth),
      bounciness: 5,
      speed: 12,
      useNativeDriver: true,
    }).start();
  }, [animLeft, containerWidth, getPos, props.modal]);

  function clickModal(modalSelect: string, index: number) {
    props.setModal(modalSelect);
    const toPosition = getPos(index, containerWidth);

    Animated.spring(animLeft, {
      toValue: toPosition,
      bounciness: 5,
      speed: 12,
      useNativeDriver: true,
    }).start();
  }

  return (
    <View
      className="mt-8 flex-row justify-around w-[90%] px-1 bg-customLightGray py-2 rounded-xl self-center"
      style={{ backgroundColor: cores.fundoSecundario }}
      onLayout={(event) => {
        setContainerWidth(event.nativeEvent.layout.width);
      }}
    >
      <Animated.View
        style={{
          position: "absolute",
          top: 7,
          left: 0,
          transform: [{ translateX: animLeft }],
          width: sliderWidth,
          height: "100%",
          backgroundColor: cores.fundoPrimario,
          borderRadius: 10,
        }}
      />

      {TIPO_MODAIS.map((item, index) => (
        <PressablePadrao semRipple semEscala
          key={item}
          onPress={() => clickModal(item, index)}
          className={"flex-1 items-center px-1 py-3 rounded-xl"}
        >
          <Text
            numberOfLines={1}
            style={{
              color:
                normalizar(props.modal) === normalizar(item)
                  ? cores.textoInverso
                  : cores.textoPrimario,
              fontWeight: "600",
            }}
          >
            {item === "Onibus" ? "Ônibus" : item === "Metro" ? "Metrô" : item}
          </Text>
        </PressablePadrao>
      ))}
    </View>
  );
}
