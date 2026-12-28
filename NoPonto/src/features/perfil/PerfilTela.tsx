import React, { useCallback, useRef, useState } from "react";
import Skeleton from "@/src/components/ui/Skeleton";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { MessageCircle, Settings, Trophy } from "lucide-react-native";
import { alturaTotalNavBar } from "../../constants/navegacao";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";
import { BotaoDemo, useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import { FormularioReporte } from "@/src/components/FormularioReporte";
import { useFavoritos } from "@/src/hooks/useFavoritos";
import TutorialTarget from "../../components/tutorial/TutorialTarget";
import { useTutorial } from "../../components/tutorial/TutorialProvider";
import { FavoritaPerfil } from "./ConteudoPerfil";
import ContaPerfil, { SairContaPerfil } from "./ContaPerfil";
import PerfilPublicoConta from "./PerfilPublicoConta";
import {
  BarraNivel,
  DestaqueConquistas,
  useEstadoConquistas,
} from "@/src/features/conquistas/ResumoConquistas";
import { reconciliarConquistas } from "@/src/features/conquistas/acoesConquistas";
import { sincronizarConquistasConta } from "@/src/features/conquistas/sincronizarConquistas";
import { carregarEstadoConquistas } from "@/src/features/conquistas/estadoConquistas";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import {
  ControlePuxarParaAtualizar,
  usePuxarParaAtualizar,
} from "@/src/components/ui/PuxarParaAtualizar";
import {
  avisarMudancaSessaoConta,
  pedirAberturaConfiguracoesConta,
} from "./sessaoContaEventos";

// Tela Perfil: resumo e edicao do perfil publico/privado, conta,
// linhas favoritas reais e opiniao abrindo o formulario de reporte
// direto aqui, sem passar pelas Configuracoes.

export default function PerfilTela() {
  const { cores, texto, secundario, card } = useVisualDemo();
  const insets = useSafeAreaInsets();
  const [reporteAberto, setReporteAberto] = useState(false);
  const favoritos = useFavoritos();
  const tutorial = useTutorial();
  const conquistas = useEstadoConquistas();
  const scrollRef = useRef<ScrollView>(null);
  // Voltar para o Perfil (ex.: depois de mexer nas Conquistas, com
  // esta tela congelada fora de foco) recarrega conquistas, nivel,
  // destaque e favoritos e reconhece fatos ja verdadeiros (conta
  // logada, favorita, Radar ativo), sem reiniciar o app. O estado
  // das conquistas tambem chega pela loja compartilhada; aqui e a
  // releitura do armazenamento ao focar.
  useFocusEffect(
    useCallback(() => {
      // Abrir o Perfil sincroniza as conquistas com a conta
      // (depois da reconciliacao local, para o fato reconhecido
      // agora ja entrar no mesmo envio; a fila da sincronizacao
      // junta as chamadas repetidas).
      void reconciliarConquistas().then(() =>
        sincronizarConquistasConta(),
      );
      if (favoritos.status === "erro") void favoritos.tentarNovamente();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [favoritos.status]),
  );
  // Puxar para atualizar: rele sessao/perfil publico (pelo aviso
  // que os cards ja escutam), conquistas e favoritos, sem sair
  // da tela nem reiniciar o app.
  const { atualizando, aoPuxar } = usePuxarParaAtualizar(async () => {
    avisarMudancaSessaoConta();
    await Promise.allSettled([
      reconciliarConquistas().then(() => sincronizarConquistasConta()),
      carregarEstadoConquistas(),
      Promise.resolve(favoritos.tentarNovamente()),
    ]);
  });
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
    >
      <ScrollView
        style={{ flex: 1 }}
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <ControlePuxarParaAtualizar
            atualizando={atualizando}
            aoPuxar={aoPuxar}
          />
        }
        contentContainerStyle={{
          padding: 18,
          paddingBottom: alturaTotalNavBar(insets.bottom) + 24,
          gap: 18,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Text
              accessibilityRole="header"
              style={[texto, { fontSize: 26, fontWeight: "800", lineHeight: 32 }]}
            >
              Perfil
            </Text>
            <Text style={secundario}>Sua jornada pelo transporte público.</Text>
          </View>
          {/* Configuracoes da conta em botao circular no topo
              direito, em vez da linha grande no meio da tela. */}
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Configurações da conta"
            accessibilityHint="Nome de exibição, senha e código de segurança"
            onPress={pedirAberturaConfiguracoesConta}
            android_ripple={{
              color: "rgba(127,127,127,.18)",
              borderless: true,
              radius: 24,
            }}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              flexShrink: 0,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: cores.bordaSuave,
              backgroundColor: cores.fundoCard,
            }}
          >
            <Settings size={22} color={cores.textoDestaque} />
          </PressablePadrao>
        </View>
        <PerfilPublicoConta />
        <ContaPerfil local="perfil" />
        <View style={card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Trophy color="#B48200" size={26} />
            <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
              Conquistas
            </Text>
          </View>
          <Text style={secundario}>
            Troféus, XP e nível da sua jornada pela cidade.
          </Text>
          <BarraNivel estado={conquistas} />
          <DestaqueConquistas estado={conquistas} />
          <BotaoDemo onPress={() => router.push("/conquistas")}>
            Ver conquistas
          </BotaoDemo>
          <BotaoDemo secundario onPress={() => router.push("/prateleira")}>
            Ver prateleira de imagens
          </BotaoDemo>
        </View>
        <TutorialTarget
          kind="chapter7"
          enabled={tutorial.step === "profileIntro"}
          style={card}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <EstrelaFavorito marcada />
            <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
              Suas linhas favoritas
            </Text>
          </View>
          <Text style={secundario}>
            Seus favoritos reais, salvos neste aparelho
            {favoritos.linhas.length > 0
              ? ` · ${favoritos.linhas.length} ${favoritos.linhas.length === 1 ? "linha" : "linhas"}`
              : ""}
            .
          </Text>
          {favoritos.status === "carregando" ? (
            <View
              accessibilityLabel="Carregando linhas favoritas"
              style={{ gap: 10, paddingVertical: 6 }}
            >
              {[0, 1].map((i) => (
                <View
                  key={i}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
                >
                  <Skeleton style={{ width: 46, height: 28, borderRadius: 10 }} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton
                      style={{ width: i ? "52%" : "68%", height: 14, borderRadius: 6 }}
                    />
                    <Skeleton style={{ width: "40%", height: 11, borderRadius: 5 }} />
                  </View>
                </View>
              ))}
            </View>
          ) : favoritos.status === "erro" ? (
            <>
              <Text style={secundario}>{favoritos.erro}</Text>
              <BotaoDemo
                secundario
                onPress={() => {
                  if (favoritos.status === "erro") void favoritos.tentarNovamente();
                }}
              >
                Tentar carregar favoritos
              </BotaoDemo>
            </>
          ) : favoritos.linhas.length === 0 ? (
            <Text style={secundario}>
              Você ainda não favoritou nenhuma linha. Toque na estrela de uma
              linha para encontrá-la aqui.
            </Text>
          ) : (
            <View style={{ gap: 10 }}>
              {favoritos.linhas.slice(0, 4).map((l) => (
                <FavoritaPerfil
                  key={l.linhaId}
                  codigo={l.codigo}
                  nome={l.nome}
                  modal={l.modal}
                />
              ))}
            </View>
          )}
          <BotaoDemo secundario onPress={() => router.navigate("/linhas")}>
            Abrir Linhas
            {favoritos.linhas.length > 4
              ? ` · ver todas (${favoritos.linhas.length})`
              : ""}
          </BotaoDemo>
        </TutorialTarget>
        <TutorialTarget
          kind="chapter7"
          enabled={tutorial.step === "profileFeedback"}
          reveal
          clipRef={scrollRef}
          style={[card, { borderColor: "#B48200" }]}
        >
          <MessageCircle color="#B48200" size={26} />
          <Text style={[texto, { fontSize: 21, fontWeight: "800" }]}>
            Sua opinião conta
          </Text>
          <Text style={secundario}>
            Achou um problema, sentiu falta de uma linha ou teve uma ideia
            para o NoPonto? Conte para a gente sem sair daqui.
          </Text>
          <BotaoDemo onPress={() => setReporteAberto(true)}>
            Enviar opinião
          </BotaoDemo>
        </TutorialTarget>
        <SairContaPerfil />
      </ScrollView>
      <FormularioReporte
        visivel={reporteAberto}
        aoFechar={() => setReporteAberto(false)}
        contexto="perfil"
        contextoEstruturado={{ origem: "perfil" }}
        tipoInicial="sugestao"
      />
    </SafeAreaView>
  );
}
