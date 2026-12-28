import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ChevronLeft, Images, RefreshCw } from "lucide-react-native";
import { SvgXml } from "react-native-svg";
import { useTema } from "@/src/hooks/useTema";
import { alturaTotalNavBar } from "@/src/constants/navegacao";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { TIPOS_PRATELEIRA, type TipoPrateleira } from "./catalogoPrateleira";
import {
  lerPrateleiraGuardada,
  sincronizarPrateleira,
  type ItemPrateleiraResolvido,
  type ResultadoPrateleira,
} from "./prateleiraAparelho";

// Tela da prateleira: exemplos de tudo que o app baixa do site
// (avatares, banners, molduras e insígnias), com a origem de cada
// cópia. É a conferência visual do caminho site -> catálogo -> cache;
// trocar a arte no site e atualizar aqui mostra a arte nova sem APK.

const SECOES: Record<TipoPrateleira, { titulo: string; descricao: string }> = {
  avatar: { titulo: "Avatares", descricao: "Pin com o modal, fundo transparente." },
  banner: { titulo: "Banners", descricao: "Arte larga do perfil." },
  "moldura-perfil": {
    titulo: "Molduras de perfil",
    descricao: "Centro transparente: o avatar entra atrás, a moldura por cima.",
  },
  "moldura-conquista": {
    titulo: "Molduras de conquista",
    descricao: "Centro transparente para a insígnia.",
  },
  insignia: { titulo: "Insígnias", descricao: "Pin completo da conquista." },
  "fundo-card": {
    titulo: "Fundos do card",
    descricao: "Fundo do card de compartilhar perfil, um por estilo.",
  },
};

function textoOrigem(resultado: ResultadoPrateleira): string {
  const quando = resultado.atualizadoEm
    ? ` · atualizado às ${new Date(resultado.atualizadoEm).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : "";
  const falhas = resultado.falhas
    ? ` · ${resultado.falhas} ${resultado.falhas === 1 ? "item não baixou" : "itens não baixaram"}`
    : "";
  if (resultado.origem === "rede") {
    return `Baixado do site e guardado neste aparelho${quando}${falhas}.`;
  }
  const erro = resultado.erro ? ` Motivo: ${resultado.erro}.` : "";
  if (resultado.origem === "cache") {
    return `Sem sincronizar agora: mostrando a cópia guardada neste aparelho${quando}.${erro}`;
  }
  return `Sem sincronizar agora: mostrando a reserva que já vem no app.${erro}`;
}

function Arte({ resolvido, largura }: { resolvido: ItemPrateleiraResolvido; largura: number }) {
  const { item } = resolvido;
  const altura = Math.round((largura * item.altura) / item.largura);
  const moldura = item.tipo.startsWith("moldura");
  return (
    <View
      style={{
        width: largura,
        height: altura,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {moldura && (
        <View
          style={{
            position: "absolute",
            width: largura * 0.58,
            height: largura * 0.58,
            borderRadius: largura * 0.29,
            backgroundColor: "#8A99A3",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 15 }}>NP</Text>
        </View>
      )}
      {resolvido.svg ? (
        <SvgXml xml={resolvido.svg} width={largura} height={altura} />
      ) : resolvido.uri ? (
        <Image
          source={{ uri: resolvido.uri }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
          style={{ width: largura, height: altura }}
        />
      ) : null}
    </View>
  );
}

export default function PrateleiraTela() {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [resultado, setResultado] = useState<ResultadoPrateleira | null>(null);
  const [sincronizando, setSincronizando] = useState(false);

  const sincronizar = useCallback(async () => {
    setSincronizando(true);
    try {
      setResultado(await sincronizarPrateleira());
    } finally {
      setSincronizando(false);
    }
  }, []);

  useEffect(() => {
    // Primeiro a cópia guardada/reserva (tela cheia na hora), depois a
    // sincronização troca pelo que estiver no site.
    let vivo = true;
    void lerPrateleiraGuardada().then((guardada) => {
      if (vivo) setResultado((atual) => atual ?? guardada);
    });
    void sincronizar();
    return () => {
      vivo = false;
    };
  }, [sincronizar]);

  const secoes = useMemo(
    () =>
      TIPOS_PRATELEIRA.map((tipo) => ({
        tipo,
        itens: (resultado?.itens ?? []).filter((r) => r.item.tipo === tipo),
      })).filter((secao) => secao.itens.length > 0),
    [resultado],
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundoApp }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: 12,
          paddingBottom: alturaTotalNavBar(insets.bottom) + 28,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => router.back()}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: cores.bordaSuave,
              backgroundColor: cores.fundoCard,
            }}
          >
            <ChevronLeft size={22} color={cores.textoPrimario} />
          </Pressable>
          <Images size={26} color={cores.textoDestaque} />
          <Text style={{ color: cores.textoPrimario, fontSize: 22, fontWeight: "800" }}>
            Prateleira de imagens
          </Text>
        </View>
        <Text style={{ color: cores.textoSecundario, fontSize: 14, lineHeight: 20 }}>
          Avatares, banners, molduras e insígnias baixados do site do NoPonto e
          guardados neste aparelho. Arte trocada no site aparece aqui sem
          atualizar o app.
        </Text>
        <View
          style={{
            borderRadius: 18,
            borderWidth: 1,
            borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoCard,
            padding: 14,
            gap: 10,
          }}
        >
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: cores.textoSecundario, fontSize: 13, lineHeight: 18 }}
          >
            {resultado
              ? textoOrigem(resultado)
              : "Carregando a cópia guardada…"}
          </Text>
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Atualizar imagens do site"
            disabled={sincronizando}
            onPress={() => void sincronizar()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              borderRadius: 14,
              paddingVertical: 12,
              backgroundColor: cores.fundoSecundario,
              opacity: sincronizando ? 0.6 : 1,
            }}
          >
            {sincronizando ? (
              <ActivityIndicator size="small" color={cores.textoDestaque} />
            ) : (
              <RefreshCw size={17} color={cores.textoDestaque} />
            )}
            <Text style={{ color: cores.textoPrimario, fontWeight: "700" }}>
              {sincronizando ? "Sincronizando…" : "Atualizar do site"}
            </Text>
          </PressablePadrao>
        </View>

        {secoes.map(({ tipo, itens }) => (
          <View key={tipo} style={{ gap: 10 }}>
            <View>
              <Text
                accessibilityRole="header"
                style={{ color: cores.textoPrimario, fontSize: 18, fontWeight: "800" }}
              >
                {SECOES[tipo].titulo}
              </Text>
              <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>
                {SECOES[tipo].descricao}
              </Text>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {itens.map((resolvido) => {
                const banner = tipo === "banner" || tipo === "fundo-card";
                return (
                  <View
                    key={resolvido.item.codigo}
                    style={{
                      flexBasis: banner ? "100%" : "30%",
                      flexGrow: banner ? 0 : 1,
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: cores.bordaSuave,
                      backgroundColor: cores.fundoCard,
                      padding: 12,
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Arte resolvido={resolvido} largura={banner ? 300 : 92} />
                    <Text
                      numberOfLines={2}
                      style={{
                        color: cores.textoPrimario,
                        fontSize: 13,
                        fontWeight: "700",
                        textAlign: "center",
                      }}
                    >
                      {resolvido.item.nome}
                    </Text>
                    <Text
                      style={{
                        color: cores.textoSecundario,
                        fontSize: 11,
                        textAlign: "center",
                      }}
                    >
                      nível {resolvido.item.nivel} · {resolvido.item.colecao} · v
                      {resolvido.item.versao}
                      {resolvido.origem === "reserva" ? " · reserva" : ""}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
