import { ALTURA_NAVBAR, alturaTotalNavBar } from "@/src/constants/navegacao";
import { useTutorial } from "./tutorial/TutorialProvider";
import TutorialTarget from "./tutorial/TutorialTarget";
import { useTema } from "@/src/hooks/useTema";
import { router, usePathname } from "expo-router";
import {
  IconeLinhas,
  IconeMais,
  IconePerfil,
  IconeRotinas,
} from "./iconesModais";
import { MapPinned, type LucideIcon } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";
import NavBarIcon from "./NavBarIcon";
import AvatarUsuario from "./AvatarUsuario";
import { useAvatarConta } from "@/src/features/perfil/useAvatarConta";
import {
  Animated,
  DeviceEventEmitter,
  Easing,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { registrarAcaoConquista } from "@/src/features/conquistas/acoesConquistas";
import { useEstadoConquistas } from "@/src/features/conquistas/ResumoConquistas";
import { progressoNivel, xpDosConquistados } from "@/src/features/conquistas/catalogoConquistas";

type TabRoute = "/perfil" | "/favoritos" | "/" | "/linhas" | "/configuracao";
type TabItem = {
  href: TabRoute;
  label: string;
  Icon: LucideIcon | typeof IconeLinhas;
};
const tabs: TabItem[] = [
  { href: "/perfil", label: "Perfil", Icon: IconePerfil },
  { href: "/favoritos", label: "Rotinas", Icon: IconeRotinas },
  { href: "/", label: "Mapa", Icon: MapPinned },
  { href: "/linhas", label: "Linhas", Icon: IconeLinhas },
  { href: "/configuracao", label: "Mais", Icon: IconeMais },
];
function routeMatches(href: TabRoute, pathname: string) {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}
export function NavBarIndicator({
  width,
  activeIndex,
}: {
  width: number;
  activeIndex: number;
}) {
  const reduced = useMovimentoReduzido();
  const target = ((activeIndex + 0.5) * width) / 5 - 12;
  const x = useRef(new Animated.Value(target)).current;
  const previousWidth = useRef(width);
  useEffect(() => {
    x.stopAnimation();
    if (reduced || previousWidth.current !== width) x.setValue(target);
    else
      Animated.timing(x, {
        toValue: target,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    previousWidth.current = width;
    return () => x.stopAnimation();
  }, [target, width, reduced, x]);
  // Os dois recortes terminam nos ombros da curva; o traço nunca invade o Mapa.
  return (
    <>
      {[
        { left: 0, width: width / 2 - 49 },
        { left: width / 2 + 49, width: width / 2 - 49 },
      ].map((clip) => (
        <View
          key={clip.left}
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 1,
            left: clip.left,
            width: clip.width,
            height: 3,
            overflow: "hidden",
            opacity: activeIndex < 0 ? 0 : 1,
          }}
        >
          <Animated.View
            style={{
              position: "absolute",
              left: -clip.left,
              width: 24,
              height: 3,
              borderRadius: 1.5,
              backgroundColor: "#FFC107",
              transform: [{ translateX: x }],
            }}
          />
        </View>
      ))}
    </>
  );
}

export default function NavBar() {
  const pathname = usePathname();
  // Foto da conta no icone Perfil (estilo Instagram): null sem
  // conta ou sem conexao, e ai fica o icone padrao.
  const avatarConta = useAvatarConta();
  const conquistas = useEstadoConquistas();
  const nivelBorda = progressoNivel(xpDosConquistados(conquistas.conquistados)).atual.nivel;
  const [mapFeedback, setMapFeedback] = useState(0);
  // Conquista oculta do botao do mapa: 25 toques dentro de 30s.
  // Conta so toque no botao central, sem atrapalhar a navegacao;
  // fora da janela a contagem recomeca.
  const toquesMapa = useRef<number[]>([]);
  const contarToqueMapa = () => {
    const agora = Date.now();
    toquesMapa.current = [
      ...toquesMapa.current.filter((em) => agora - em <= 30_000),
      agora,
    ];
    if (toquesMapa.current.length >= 25) {
      toquesMapa.current = [];
      void registrarAcaoConquista({ tipo: "botao-mapa" });
    }
  };
  // Selecao otimista: o indicador responde no toque, sem esperar a rota
  // trocar e a tela destino renderizar.
  const [rotaOtimista, setRotaOtimista] = useState<TabRoute | null>(null);
  // Navegacao dispara no toque (onPressIn); o onPress seguinte do mesmo
  // gesto nao navega de novo. TalkBack, que pode so disparar onPress,
  // continua navegando pelo caminho de reserva.
  const ultimaNavegacao = useRef<{ href: TabRoute; em: number } | null>(null);
  const navegacaoPendente = useRef<{ href: TabRoute; quadros: number[] } | null>(null);
  const cancelarNavegacaoPendente = () => {
    navegacaoPendente.current?.quadros.forEach((quadro) => cancelAnimationFrame(quadro));
    navegacaoPendente.current = null;
  };
  useEffect(() => cancelarNavegacaoPendente, []);
  const navegarPara = (href: TabRoute) => {
    if (routeMatches(href, pathname)) {
      // Voltar para a aba atual cancela uma troca ainda nao aplicada.
      cancelarNavegacaoPendente();
      setRotaOtimista(null);
      return;
    }
    const agora = Date.now();
    if (ultimaNavegacao.current?.href === href
      && agora - ultimaNavegacao.current.em < 1000) return;
    ultimaNavegacao.current = { href, em: agora };
    cancelarNavegacaoPendente();
    setRotaOtimista(href);
    // Feedback e troca de tela em commits separados: navegar no mesmo
    // handler fazia indicador e icone so mudarem depois do render da
    // tela destino. Dois quadros garantem que o toque foi apresentado
    // antes do custo de foco da proxima aba; o ultimo toque vence.
    const pendente: { href: TabRoute; quadros: number[] } = { href, quadros: [] };
    navegacaoPendente.current = pendente;
    pendente.quadros.push(requestAnimationFrame(() => {
      pendente.quadros.push(requestAnimationFrame(() => {
        if (navegacaoPendente.current !== pendente) return;
        navegacaoPendente.current = null;
        router.navigate(href);
      }));
    }));
  };
  useEffect(() => {
    if (rotaOtimista && routeMatches(rotaOtimista, pathname)) setRotaOtimista(null);
  }, [rotaOtimista, pathname]);
  const [tecladoPesquisaVisivel, setTecladoPesquisaVisivel] = useState(false);
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const tutorial = useTutorial();
  const movimentoReduzido = useMovimentoReduzido();
  // Com o teclado de pesquisa aberto a barra desce animada em vez de
  // sumir de repente; sem toque e fora da arvore de acessibilidade.
  const deslocamento = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener("noponto:teclado-pesquisa-visivel", setTecladoPesquisaVisivel);
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    const animacao = Animated.timing(deslocamento, {
      toValue: tecladoPesquisaVisivel ? 1 : 0,
      duration: movimentoReduzido ? 0 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacao.start();
    return () => animacao.stop();
  }, [tecladoPesquisaVisivel, movimentoReduzido, deslocamento]);
  const cx = width / 2;
  const height = alturaTotalNavBar(bottom);
  const extra = 14;
  // Raio de 32dp: círculo de 25dp + folga real de 7dp, sem máscara.
  const d = `M 0 ${extra} L ${cx - 49} ${extra} C ${cx - 39} ${extra}, ${cx - 32} 17, ${cx - 32} 33 A 32 32 0 0 0 ${cx + 32} 33 C ${cx + 32} 17, ${cx + 39} ${extra}, ${cx + 49} ${extra} L ${width} ${extra} L ${width} ${height + extra} L 0 ${height + extra} Z`;
  return (
    <Animated.View
      pointerEvents={tecladoPesquisaVisivel ? "none" : "auto"}
      accessibilityElementsHidden={tecladoPesquisaVisivel}
      importantForAccessibility={tecladoPesquisaVisivel ? "no-hide-descendants" : "auto"}
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height,
        zIndex: 100,
        elevation: 10,
        opacity: deslocamento.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{
          translateY: deslocamento.interpolate({
            inputRange: [0, 1],
            outputRange: [0, height + extra],
          }),
        }],
      }}
    >
      <Svg
        width={width}
        height={height + extra}
        pointerEvents="none"
        style={{ position: "absolute", top: -extra }}
      >
        <Path d={d} fill={cores.fundoNav} stroke={cores.bordaNav} />
      </Svg>
      <View style={{ flexDirection: "row", height: ALTURA_NAVBAR }}>
        {tabs.map((tab) => {
          const active = rotaOtimista ? tab.href === rotaOtimista : routeMatches(tab.href, pathname);
          const central = tab.href === "/";
          return (
            <TutorialTarget
              key={tab.href}
              kind={tab.href === "/linhas" ? "line" : "chapter7"}
              enabled={(tab.href === "/linhas" && tutorial.step === "lineTab") ||
                (tab.href === "/favoritos" && ["scheduledIntro", "scheduledList", "scheduledHow", "routinesIntro", "routinesFeedback"].includes(tutorial.pendingStep ?? tutorial.step ?? "")) ||
                (tab.href === "/perfil" && ["profileIntro", "profileFeedback"].includes(tutorial.pendingStep ?? tutorial.step ?? ""))}
              style={{ width: width / 5 }}
            >
              <Pressable
                onPressIn={() => navegarPara(tab.href)}
                onPress={() => {
                  if (central) { setMapFeedback((value) => value + 1); contarToqueMapa(); }
                  navegarPara(tab.href);
                }}
                accessibilityRole="tab"
                accessibilityLabel={`Ir para ${tab.label}`}
                accessibilityState={{ selected: active }}
                android_ripple={{ color: "#80808025", borderless: true }}
                style={{
                  width: width / 5,
                  minHeight: ALTURA_NAVBAR,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                }}
              >
                {central ? (
                  <View
                    style={{
                      position: "absolute",
                      top: -6,
                      width: 50,
                      height: 50,
                      borderRadius: 25,
                      backgroundColor: "#FFC107",
                      alignItems: "center",
                      justifyContent: "center",
                      elevation: 3,
                      shadowColor: "#B48200",
                      shadowOpacity: 0.2,
                      shadowRadius: 3,
                    }}
                  >
                    <NavBarIcon
                      href={tab.href}
                      Icon={tab.Icon}
                      active={active}
                      feedback={mapFeedback}
                    />
                  </View>
                ) : tab.href === "/perfil" && avatarConta ? (
                  <View
                    pointerEvents="none"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      borderWidth: active ? 2 : 0,
                      borderColor: "#FFC107",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <AvatarUsuario
                      nome={avatarConta.nome}
                      avatarTipo={avatarConta.avatarTipo}
                      avatarCor={avatarConta.avatarCor}
                      avatarOpcao={avatarConta.avatarOpcao}
                      tamanho={22}
                      nivelBorda={nivelBorda}
                    />
                  </View>
                ) : (
                  <NavBarIcon href={tab.href} Icon={tab.Icon} active={active} />
                )}
                {!central && (
                  <Text
                    maxFontSizeMultiplier={1.3}
                    style={{
                      marginTop: 0,
                      color: active
                        ? cores.textoPrimario
                        : cores.textoSecundario,
                      fontSize: 12,
                      fontWeight: active ? "800" : "500",
                    }}
                  >
                    {tab.label}
                  </Text>
                )}
              </Pressable>
            </TutorialTarget>
          );
        })}
      </View>
      <NavBarIndicator
        width={width}
        activeIndex={rotaOtimista
          ? tabs.findIndex((tab) => tab.href === rotaOtimista)
          : tabs.findIndex((tab) => routeMatches(tab.href, pathname))}
      />
    </Animated.View>
  );
}
