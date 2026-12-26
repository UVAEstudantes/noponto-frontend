import React from "react";
import { LayoutAnimation, Platform, Pressable, ScrollView, Text, UIManager } from "react-native";
import { useTema } from "@/src/hooks/useTema";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

// Seletor de modal compartilhado pela lista de linhas do mapa e
// pela tela Linhas e Horarios: faixa linear rolavel, selecionado
// expande com o nome e entra na tela sozinho, os demais ficam so
// com o icone. Favorito e acao de quem chama, fora daqui.
export default function SelectModalLinhas({ opcoes, selecionadoId, onSelecionar }: {
  opcoes: { id: string; nome: string }[]; selecionadoId?: string | null; onSelecionar: (id: string) => void;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const rolagemRef = React.useRef<ScrollView>(null);
  const posicoesRef = React.useRef<Record<string, number>>({});
  const idx = opcoes.findIndex(item => item.id === selecionadoId);
  React.useEffect(() => {
    if (Platform.OS === "android") UIManager.setLayoutAnimationEnabledExperimental?.(true);
  }, []);
  const selecionar = (id: string) => {
    if (!reduzido && id !== selecionadoId) {
      LayoutAnimation.configureNext({
        duration: 260,
        create: { type: "easeOut", property: "opacity" },
        update: { type: "spring", springDamping: 0.82 },
        delete: { type: "easeOut", property: "opacity" },
      });
    }
    onSelecionar(id);
  };
  React.useEffect(() => {
    if (idx < 0) return;
    const x = posicoesRef.current[opcoes[idx].id];
    if (x != null) rolagemRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: !reduzido });
  }, [idx, opcoes, reduzido]);
  return (
    <ScrollView
      ref={rolagemRef}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: 8, marginVertical: 8, borderRadius: 15, backgroundColor: cores.fundoSecundario }}
      contentContainerStyle={{ padding: 4, gap: 4, flexDirection: "row" }}
    >
      {opcoes.map((item) => {
        const selected = item.id === selecionadoId;
        const { Icon } = identidadeModalMapa(item.id);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={item.nome}
            accessibilityState={{ selected }}
            onPress={() => selecionar(item.id)}
            onLayout={(event) => { posicoesRef.current[item.id] = event.nativeEvent.layout.x; }}
            android_ripple={{ color: "rgba(0,0,0,.12)" }}
            style={{
              minWidth: selected ? 104 : 52,
              minHeight: 48,
              paddingHorizontal: selected ? 14 : 8,
              flexDirection: "row",
              gap: 7,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 11,
              backgroundColor: selected ? "#FFC107" : "transparent",
            }}
          >
            <Icon size={21} color={selected ? "#302600" : cores.textoSecundario} />
            {selected && (
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: "#302600" }}>
                {item.nome}
              </Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
