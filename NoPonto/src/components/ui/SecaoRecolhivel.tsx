import { ChevronDown, ChevronUp, CircleHelp, type LucideIcon } from "lucide-react-native";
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
                style={{ fontSize: 15, fontWeight: "800", color: cores.textoPrimario }}
              >
                {titulo}
              </Text>
              {subtitulo && !aberto ? (
                <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, color: cores.textoSecundario }}>
                  {subtitulo}
                </Text>
              ) : null}
            </View>
            {resumo && !aberto ? (
              <Text
                numberOfLines={1}
                style={{ maxWidth: 96, fontSize: 12, fontWeight: "700", color: cores.textoSecundario, textAlign: "right" }}
              >
                {resumo}
              </Text>
            ) : null}
            <View
              style={{
                minWidth: 34,
                height: 34,
                paddingHorizontal: aberto ? 10 : 0,
                borderRadius: 999,
                flexDirection: "row",
                gap: 2,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: aberto ? cores.fundoPrimario : cores.fundoSecundario,
                flexShrink: 0,
              }}
            >
              {aberto ? (
                <>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: cores.textoSobrePrimario }}>Recolher</Text>
                  <ChevronUp size={16} color={cores.textoSobrePrimario} strokeWidth={2.6} />
                </>
              ) : (
                <ChevronDown size={17} color={cores.textoSecundario} strokeWidth={2.6} />
              )}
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
