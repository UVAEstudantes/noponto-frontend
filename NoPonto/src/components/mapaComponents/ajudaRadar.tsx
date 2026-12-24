import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CircleHelp } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";

// Botao "?" no mesmo padrao visual das ajudas de chegada/frequencia:
// icone discreto ao lado do titulo, explicacao abre em caixa logo abaixo.
// Texto explicativo longo mora aqui, nao espalhado pela tela.
export function BotaoAjudaRadar({ rotulo, aberta, onAlternar }: {
  rotulo: string; aberta: boolean; onAlternar: () => void;
}) {
  const { cores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ expanded: aberta }}
      onPress={onAlternar}
      hitSlop={10}
      style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
    >
      <CircleHelp size={16} color={aberta ? cores.textoDestaque : cores.textoSecundario} />
    </Pressable>
  );
}

export function CaixaAjudaRadar({ children }: { children: React.ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={{ padding: 12, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
      <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>{children}</Text>
    </View>
  );
}

// Titulo de secao com "?" e valor atual a direita: a tela mostra so
// titulo + valor; a explicacao abre na caixa de ajuda.
export function TituloSecaoRadar({ titulo, valor, ajudaRotulo, ajuda }: {
  titulo: string; valor?: string; ajudaRotulo: string; ajuda: React.ReactNode;
}) {
  const { cores } = useTema();
  const [aberta, setAberta] = useState(false);
  return (
    <View style={{ gap: aberta ? 8 : 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 32 }}>
        <Text style={{ flex: 1, color: cores.textoPrimario, fontWeight: "700", fontSize: 14 }}>{titulo}</Text>
        {valor ? (
          <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: "600" }}>{valor}</Text>
        ) : null}
        <BotaoAjudaRadar rotulo={ajudaRotulo} aberta={aberta} onAlternar={() => setAberta(!aberta)} />
      </View>
      {aberta ? <CaixaAjudaRadar>{ajuda}</CaixaAjudaRadar> : null}
    </View>
  );
}
