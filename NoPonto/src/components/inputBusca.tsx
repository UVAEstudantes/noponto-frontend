import { useTema } from "@/src/hooks/useTema";
import { X } from "lucide-react-native";
import React from "react";
import { Pressable, TextInput, View } from "react-native";
import { useAnimatedPlaceholder } from "@/src/hooks/useAnimatedPlaceholder";

interface Props {
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  placeholder?: string;
  className?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  accessibilityLabel?: string;
  placeholderSuggestions?: string[];
  embedded?: boolean;
  // [TECLADO] suporte ao teclado virtual
  showSoftInputOnFocus?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onClear?: () => void;
  // Placeholder animado so com a tela/busca em foco.
  placeholderAtivo?: boolean;
  onPressIn?: () => void;
  onSubmitEditing?: () => void;
}

export default function InputBusca(props: Props) {
  const { cores } = useTema();
  const integrated = props.embedded === true;
  const animatedPlaceholder = useAnimatedPlaceholder(props.placeholderSuggestions ?? [],
    props.placeholderAtivo !== false
      && Boolean(props.placeholderSuggestions?.length) && !props.value);

  return (
    <View className={integrated ? undefined : `w-full ${props.className ?? ""}`}
      style={integrated ? { width: "100%", backgroundColor: "transparent" } : undefined}>
      <TextInput
        className={integrated ? undefined : "rounded-3xl shadow-md h-12 w-full px-12 mr-12"}
        style={integrated ? {
          width: "100%",
          height: 48,
          paddingLeft: 48,
          paddingRight: 48,
          paddingVertical: 0,
          margin: 0,
          backgroundColor: "transparent",
          color: cores.textoPrimario,
          borderColor: "transparent",
          borderWidth: 0,
          borderRadius: 0,
          outlineWidth: 0,
          elevation: 0,
        } : {
          backgroundColor: cores.fundoInput,
          color: cores.textoPrimario,
          borderColor: cores.borda,
          borderWidth: 1,
        }}
        underlineColorAndroid="transparent"
        placeholder={animatedPlaceholder || props.placeholder}
        placeholderTextColor={cores.textoSecundario}
        value={props.value}
        onChangeText={props.onChangeText}
        accessibilityLabel={props.accessibilityLabel ?? props.placeholder}
        returnKeyType="search"
        showSoftInputOnFocus={props.showSoftInputOnFocus ?? true}
        onFocus={props.onFocus}
        onBlur={props.onBlur}
        onPressIn={props.onPressIn}
        onSubmitEditing={props.onSubmitEditing}
      />

      {props.icon && (
        <View pointerEvents="none" style={{ position: "absolute", left: 14, top: 0,
          width: 20, height: 48, alignItems: "center", justifyContent: "center" }}>
          <props.icon size={20} color={cores.iconeSecundario} />
        </View>
      )}

      {props.onClear && Boolean(props.value) && (
        <Pressable onPress={props.onClear} accessibilityRole="button"
          accessibilityLabel="Limpar busca"
          android_ripple={{ color: cores.fundoPrimarioSuave, borderless: true }}
          style={{ position: "absolute", right: 0, top: 0, width: 48, height: 48,
            alignItems: "center", justifyContent: "center" }}>
          <X size={18} color={cores.iconeSecundario} />
        </Pressable>
      )}
    </View>
  );
}