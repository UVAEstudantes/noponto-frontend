import { ArrowLeftRight, ArrowRightLeft, ChevronDown, ChevronUp } from "lucide-react-native";
import CheckSelecao from "@/src/components/ui/CheckSelecao";
import { useTema } from "@/src/hooks/useTema";
import React from "react";
import { Pressable, ScrollView, View, Text } from "react-native";
import PressablePadrao from "@/src/components/ui/PressablePadrao";

interface Props {
  placeholder?: string;
  className?: string;
  options?: (string | { label: string; value: string })[];
  value?: string | null;
  onChange?: (value: string) => void;
}

// Select de percurso: botao com estado expandido, lista rolavel e marca
// na opcao selecionada, para leitor de tela e para quem enxerga.
export default function InputBusca(props: Props) {
  const { cores } = useTema();
  const [open, setOpen] = React.useState(false);

  const IconComponent = open ? ArrowLeftRight : ArrowRightLeft;
  const Chevron = open ? ChevronUp : ChevronDown;
  const opcoes = props.options ?? [];
  const selectedOption = opcoes.find((option) =>
    (typeof option === "string" ? option : option.value) === props.value,
  );
  const selectedLabel = typeof selectedOption === "string"
    ? selectedOption
    : selectedOption?.label;
  const rotuloAtual = props.value ? (selectedLabel ?? props.value) : props.placeholder;
  const semOpcoes = opcoes.length === 0;

  return (
    <View className={`w-full ${props.className ?? ""}`}>
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel={rotuloAtual ? `Percurso: ${rotuloAtual}` : "Selecionar percurso"}
        accessibilityHint={semOpcoes ? undefined : open ? "Toque para fechar a lista de percursos" : "Toque para abrir a lista de percursos"}
        accessibilityState={{ expanded: open, disabled: semOpcoes }}
        disabled={semOpcoes}
        // Fundo e layout so no style do tema: className com cor fixa
        // (bg-white) vencia no tema escuro e apagava o texto.
        style={{
          height: 48,
          width: "100%",
          borderRadius: 24,
          paddingHorizontal: 14,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: cores.fundoInput,
          borderColor: open ? cores.textoDestaque : cores.borda,
          borderWidth: 1,
          opacity: semOpcoes ? 0.65 : 1,
        }}
        onPress={() => setOpen(!open)}
      >
        <IconComponent size={20} color={cores.iconeSecundario} />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            minWidth: 0,
            color: props.value ? cores.textoPrimario : cores.textoSecundario,
            fontWeight: props.value ? "600" : "400",
          }}
        >
          {rotuloAtual}
        </Text>
        <Chevron size={20} color={cores.iconeSecundario} />
      </PressablePadrao>

      {open && !semOpcoes && (
        <View
          style={{
            marginTop: 8,
            borderRadius: 16,
            backgroundColor: cores.fundoCard,
            borderColor: cores.borda,
            borderWidth: 1,
            overflow: "hidden",
          }}
        >
          <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {opcoes.map((option) => {
              const value = typeof option === "string" ? option : option.value;
              const label = typeof option === "string" ? option : option.label;
              const selecionado = value === props.value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: selecionado }}
                  onPress={() => {
                    props.onChange?.(value);
                    setOpen(false);
                  }}
                  style={{
                    minHeight: 48,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    borderBottomColor: cores.bordaSuave,
                    borderBottomWidth: 1,
                    // Selecionado legivel nos dois temas: fundo secundario
                    // com texto primario e marca em destaque (o ambar
                    // translucido derrubava o contraste no tema escuro).
                    backgroundColor: selecionado ? cores.fundoSecundario : "transparent",
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      minWidth: 0,
                      color: cores.textoPrimario,
                      fontWeight: selecionado ? "700" : "400",
                    }}
                  >
                    {label}
                  </Text>
                  <CheckSelecao selecionado={selecionado} tamanho={20} mostrarVazio={false} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
