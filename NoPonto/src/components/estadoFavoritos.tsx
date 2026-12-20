import React from "react";
import { Text, View } from "react-native";
import { useTema } from "@/src/hooks/useTema";
import EstadoErro from "@/src/components/ui/EstadoErro";

export default function EstadoFavoritos({ status, erro, erroGravacao, tentarNovamente }: {
  status: "carregando" | "pronto" | "erro"; erro: string | null; erroGravacao: string | null;
  tentarNovamente: () => Promise<void>;
}) {
  const { cores } = useTema();
  if (status === "carregando") {
    return <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: cores.textoSecundario, fontSize: 12 }}>
        Carregando favoritos…
      </Text>
    </View>;
  }
  const mensagem = erro ?? erroGravacao;
  if (!mensagem) return null;
  return <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
    <EstadoErro compacto titulo="Favoritos indisponíveis" descricao={mensagem}
      aoTentarNovamente={() => { void tentarNovamente(); }} />
  </View>;
}
