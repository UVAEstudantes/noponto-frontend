import { GatewayMonitor } from '../src/components/GatewayStatus';
import { AvisosApp } from '../src/components/AvisosApp';
import { AvisoPrevioRadar } from '../src/components/AvisoPrevioRadar';
import { RadarProgramadoGlobal } from '../src/components/RadarProgramadoGlobal';
import { ReportesPendentes } from '../src/components/ReportesPendentes';
import { ToastAcaoHost } from '../src/components/ui/ToastAcao';
import { TutorialProvider, useTutorial } from '@/src/components/tutorial/TutorialProvider';
import TutorialOverlay from '@/src/components/tutorial/TutorialOverlay';
import NavBar from "@/src/components/NavBar";
import { ProvedorTema } from "@/src/context/ProvedorTema";
import { ProvedorIndicadores } from "@/src/context/ProvedorIndicadores";
import { useTema } from "@/src/hooks/useTema";
import { StatusBar } from "expo-status-bar";
import { router, Tabs, usePathname } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import * as SplashScreen from "expo-splash-screen";
import * as NavigationBar from "expo-navigation-bar";
import StartupOverlay, {
  StartupPendingOverlay,
} from "@/src/components/startup/StartupOverlay";
import { StartupContext } from "@/src/components/startup/StartupContext";
import { InteractionManager, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";
import "../global.css";
import { instalarCapturaErrosDiagnostico } from "@/src/services/diagnosticoApp";
import { registrarCanalECategoriaAvisoPrevio } from "@/src/services/avisoPrevioCanalCategoria";
import { garantirEnrollmentsPush } from "@/src/services/pushEnrollment";
import { funcionalidadeDaRota, registrarEventoDiagnostico } from "@/src/services/diagnostico";

void SplashScreen.preventAutoHideAsync().catch(() => {});
// Keep the session flag through route remounts and Fast Refresh; no persistence.
const startupSession = globalThis as typeof globalThis & {
  noPontoStartupStarted?: boolean;
};

// Folha isolada: so ela re-renderiza na troca de rota para o diagnostico,
// sem arrastar Tabs, NavBar e hosts globais junto.
const RegistraRotaDiagnostico = () => {
  const rotaAtual = usePathname();
  return null;
};

const ConteudoLayout = () => {
  const tutorial = useTutorial();
  const insets = useSafeAreaInsets();
  const {
    temaAtual,
    cores,
    carregandoTema,
    animacaoAbertura,
    carregandoAbertura,
  } = useTema();
  const [opening, setOpening] = useState(!startupSession.noPontoStartupStarted);
  const [mapReady, setMapReady] = useState(false);
  const reportMapReady = useCallback(() => setMapReady(true), []);
  const completeOpening = useCallback(() => {
    setOpening(false);
  }, []);
  useEffect(() => { instalarCapturaErrosDiagnostico(); }, []);
  // Canal e botoes do aviso previo registrados sempre na abertura, sem
  // depender do Radar remoto estar habilitado.
  useEffect(() => { void registrarCanalECategoriaAvisoPrevio(); }, []);
  useEffect(() => {
    startupSession.noPontoStartupStarted = true;
    // Reconcilia a sessao manual e, em seguida, registra o token nos
    // enrollments de avisos e do Radar se a permissao ja existe, sem
    // depender de ativar radar ou programar. Sem permissao, nada e pedido
    // na abertura; o pedido acontece no ponto de uso. Nada bloqueia abrir.
    void (async () => {
      if (Platform.OS === 'android' && Constants.expoConfig?.extra?.radarRemoteEnabled === true) {
        const m = await import('../src/services/radarRemotoAndroid').catch(() => null);
        await m?.radarRemotoAndroid.reconciliar().catch(() => {});
      }
      await garantirEnrollmentsPush({ solicitarPermissao: false });
    })().catch(() => {});
  }, []);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    // Segue o tema do app, nao o do sistema: app escuro com sistema claro
    // deixava os botoes escuros sobre a barra escura.
    NavigationBar.setStyle(temaAtual === "escuro" ? "dark" : "light");
  }, [temaAtual]);

  useEffect(() => { tutorial.setReady(!opening && !carregandoTema); }, [opening, carregandoTema, tutorial.setReady]);
  // Linhas e a aba pesada: pre-carrega a casca depois da abertura e fora de
  // interacao, para o toque nao pagar a primeira montagem. O mapa e a
  // localizacao dela so montam no primeiro foco (ver app/linhas.tsx).
  useEffect(() => {
    if (opening || carregandoTema) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tarefa = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => router.prefetch("/linhas"), 900);
    });
    return () => { tarefa.cancel(); if (timer) clearTimeout(timer); };
  }, [opening, carregandoTema]);

  return (
    <View
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
      onLayout={() => {
        if (!opening) void SplashScreen.hideAsync().catch(() => {});
      }}
    >
      <StatusBar
        hidden={opening}
        style={temaAtual === "escuro" ? "light" : "dark"}
      />
      <StartupContext.Provider value={reportMapReady}>
        {!carregandoTema && (
          <>
            <Tabs
              tabBar={() => null}
              backBehavior="history"
              screenOptions={{
                headerShown: false,
                animation: "none",
                sceneStyle: { backgroundColor: cores.fundoApp },
              }}
            >
              {/* Sem fade: a tela destino aparece no toque, sem cross-fade
                  segurando as duas cenas. Perfil, Rotinas e Configuracoes
                  sao leves e montam ja na abertura (lazy:false) atras da
                  tela inicial, congeladas fora de foco; a primeira visita
                  nao monta nada. Mapa e Linhas nao congelam: a arvore
                  congelada nao processa o blur e quebraria a pausa dos
                  loops do mapa e o gating de foco da localizacao
                  unificada. Neles quem pausa e o setMapAtivo do MapaOSM. */}
              <Tabs.Screen name="index" />
              <Tabs.Screen name="perfil" options={{ freezeOnBlur: true, lazy: false }} />
              <Tabs.Screen name="favoritos" options={{ freezeOnBlur: true, lazy: false }} />
              <Tabs.Screen name="linhas" options={{ lazy: false }} />
              <Tabs.Screen name="configuracao" options={{ freezeOnBlur: true, lazy: false }} />
            </Tabs>

            <NavBar />
          </>
        )}
      </StartupContext.Provider>
      {/* Edge-to-edge: sem esta faixa, os icones da barra de status ficam
          sobre o tile variavel do mapa e somem em trecho claro. */}
      {insets.top > 0 && (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0,
          height: insets.top, backgroundColor: cores.fundoApp, opacity: 0.88, zIndex: 30 }} />
      )}
      <RegistraRotaDiagnostico />
      <TutorialOverlay />
      <GatewayMonitor ready={!opening && !carregandoTema} />
      <AvisosApp ready={!opening && !carregandoTema} />
      <AvisoPrevioRadar ready={!opening && !carregandoTema} />
      <RadarProgramadoGlobal ready={!opening && !carregandoTema} mapaPronto={mapReady} />
      <ReportesPendentes ready={!opening && !carregandoTema} />
      <ToastAcaoHost />
      {opening &&
        (carregandoAbertura ? (
          <StartupPendingOverlay />
        ) : (
          <StartupOverlay
            animated={animacaoAbertura}
            appReady={mapReady}
            onComplete={completeOpening}
          />
        ))}
    </View>
  );
};

const _layout = () => {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ProvedorTema>
        <ProvedorIndicadores>
          <PaperProvider>
            <TutorialProvider><ConteudoLayout /></TutorialProvider>
          </PaperProvider>
        </ProvedorIndicadores>
      </ProvedorTema>
    </GestureHandlerRootView>
  );
};

export default _layout;
