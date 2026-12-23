import { ChevronDown, CircleHelp, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

// Secao recolhivel padrao da tela de linhas: card inteiro tocavel no
// cabecalho, icone em selo, resumo curto a direita e chevron dentro
// de uma pilula. Fechada, ocupa uma linha e diz o essencial; aberta,
// o conteudo entra logo abaixo sem empurrar o titulo para fora.
export default function SecaoRecolhivel({
  titulo,
  subtitulo,
  resumo,
  Icone,
  aberto,
  onAlternar,
  ajudaAberta,
  onAlternarAjuda,
  rotuloAjuda,
  children,
  conteudoSemCard = false,
}: {
  titulo: string;
  subtitulo?: string | null;
  resumo?: string | null;
  Icone: LucideIcon;
  aberto: boolean;
  onAlternar: () => void;
  ajudaAberta?: boolean;
  onAlternarAjuda?: () => void;
  rotuloAjuda?: string;
  children: ReactNode;
  conteudoSemCard?: boolean;
}) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  return (
    <View style={{ marginHorizontal: 20, marginBottom: 14 }}>
      <View
        style={{
          borderRadius: 18,
          borderWidth: 1,
          borderColor: cores.borda,
          backgroundColor: cores.fundoCard,
          overflow: "hidden",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <PressablePadrao
            semEscala
            accessibilityRole="button"
            accessibilityLabel={`${aberto ? "Recolher" : "Expandir"} ${titulo.toLowerCase()}`}
            accessibilityState={{ expanded: aberto }}
            onPress={onAlternar}
            style={({ pressed }) => ({
              flex: 1,
              minWidth: 0,
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 10,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: cores.fundoPrimarioSuave,
                flexShrink: 0,
              }}
            >
              <Icone size={19} color={cores.textoDestaque} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={{ fontSize: 15, fontWeight: "800", color: cores.textoPrimario }}
              >
                {titulo}
              </Text>
              {subtitulo ? (
                <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, color: cores.textoSecundario }}>
                  {subtitulo}
                </Text>
              ) : null}
            </View>
            {resumo ? (
              <Text
                numberOfLines={1}
                style={{ maxWidth: 96, fontSize: 12, fontWeight: "700", color: cores.textoSecundario, textAlign: "right" }}
              >
                {resumo}
              </Text>
            ) : null}
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: aberto ? cores.fundoPrimario : cores.fundoSecundario,
                flexShrink: 0,
              }}
            >
              <ChevronDown
                size={17}
                color={aberto ? cores.textoSobrePrimario : cores.textoSecundario}
                style={{ transform: [{ rotate: aberto ? "180deg" : "0deg" }] }}
              />
            </View>
          </PressablePadrao>
          {onAlternarAjuda ? (
            <PressablePadrao
              semEscala
              accessibilityRole="button"
              accessibilityLabel={rotuloAjuda ?? `Ajuda sobre ${titulo.toLowerCase()}`}
              accessibilityState={{ expanded: Boolean(ajudaAberta) }}
              onPress={onAlternarAjuda}
              hitSlop={8}
              style={{ width: 36, height: 44, marginRight: 6, alignItems: "center", justifyContent: "center" }}
            >
              <CircleHelp size={17} color={ajudaAberta ? cores.textoDestaque : cores.textoSecundario} />
            </PressablePadrao>
          ) : null}
        </View>
        {aberto && !conteudoSemCard ? (
          <Animated.View
            entering={reduzido ? undefined : FadeInDown.duration(180)}
            style={{ borderTopWidth: 1, borderTopColor: cores.bordaSuave }}
          >
            {children}
          </Animated.View>
        ) : null}
      </View>
      {aberto && conteudoSemCard ? (
        <Animated.View entering={reduzido ? undefined : FadeInDown.duration(180)} style={{ marginTop: 10 }}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}
