import { useEffect, useRef } from "react";
import { useTema } from "@/src/hooks/useTema";
import { ScrollView, Text } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

interface Props {
  modal: string | null;
  setModal: (modal: string) => void;
}

const TIPO_MODAIS = ["Onibus", "BRT", "Trem", "Metro", "VLT", "Barcas"];
const ROTULOS: Record<string, string> = { Onibus: "Ônibus", Metro: "Metrô" };
const normalizar = (v?: string | null) =>
  (v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// Faixa linear rolavel: com 6 modais, dividir a largura da tela
// apertava os nomes. Cada modal tem seu tamanho e a faixa rola,
// com o selecionado entrando na tela sozinho.
export default function SelectTransporte(props: Props) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const rolagemRef = useRef<ScrollView>(null);
  const posicoesRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const selecionado = TIPO_MODAIS.find(
      (item) => normalizar(item) === normalizar(props.modal),
    );
    if (!selecionado) return;
    const x = posicoesRef.current[selecionado];
    if (x != null) {
      rolagemRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: !reduzido });
    }
  }, [props.modal, reduzido]);

  return (
    <ScrollView
      ref={rolagemRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{
        marginTop: 32,
        width: "90%",
        alignSelf: "center",
        borderRadius: 14,
        backgroundColor: cores.fundoSecundario,
      }}
      contentContainerStyle={{ padding: 6, gap: 6, flexDirection: "row" }}
    >
      {TIPO_MODAIS.map((item) => {
        const selecionado = normalizar(props.modal) === normalizar(item);
        return (
          <PressablePadrao
            semRipple
            semEscala
            key={item}
            accessibilityRole="button"
            accessibilityLabel={ROTULOS[item] ?? item}
            accessibilityState={{ selected: selecionado }}
            onPress={() => props.setModal(item)}
            onLayout={(event) => {
              posicoesRef.current[item] = event.nativeEvent.layout.x;
            }}
            style={{
              minHeight: 48,
              paddingHorizontal: 18,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 11,
              backgroundColor: selecionado ? cores.fundoPrimario : "transparent",
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
                fontWeight: "600",
                fontSize: 15,
              }}
            >
              {ROTULOS[item] ?? item}
            </Text>
          </PressablePadrao>
        );
      })}
    </ScrollView>
  );
}
