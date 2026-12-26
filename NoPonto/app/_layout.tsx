import { GatewayMonitor } from '../src/components/GatewayStatus';
import { AvisosApp } from '../src/components/AvisosApp';
import { AtualizacaoOtaHost } from '../src/components/AtualizacaoOta';
import { AvisoPrevioRadar } from '../src/components/AvisoPrevioRadar';
import { RadarProgramadoGlobal } from '../src/components/RadarProgramadoGlobal';
import { ReportesPendentes } from '../src/components/ReportesPendentes';
import { FronteiraErro } from '../src/components/FronteiraErro';
import { ToastAcaoHost } from '../src/components/ui/ToastAcao';
import { CelebracaoConquistasHost } from '../src/features/conquistas/ResumoConquistas';
import { TutorialProvider, useTutorial } from '@/src/components/tutorial/TutorialProvider';
import TutorialOverlay from '@/src/components/tutorial/TutorialOverlay';
import NavBar from "@/src/components/NavBar";
import { ProvedorTema } from "@/src/context/ProvedorTema";
import { ProvedorIndicadores } from "@/src/context/ProvedorIndicadores";
import { useTema } from "@/src/hooks/useTema";
import { StatusBar } from "expo-status-bar";
import { router, Tabs, usePathname } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import * as SplashScreen from "expo-splash-screen";
import * as NavigationBar from "expo-navigation-bar";
import StartupOverlay, {
  StartupPendingOverlay,
} from "@/src/components/startup/StartupOverlay";
import { StartupContext } from "@/src/components/startup/StartupContext";
import { InteractionManager, Platform, View } from "react-native";
import Constants from "expo-constants";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";
import "../global.css";
import { instalarCapturaErrosDiagnostico } from "@/src/services/diagnosticoApp";
import { registrarCanalECategoriaAvisoPrevio } from "@/src/services/avisoPrevioCanalCategoria";
import { garantirEnrollmentsPush } from "@/src/services/pushEnrollment";
import { iniciarSincronizacaoFavoritos } from "@/src/services/favoritosAparelho";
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
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    // So o nome da tela, nunca parametro ou busca.
    const tela = funcionalidadeDaRota(rotaAtual);
    if (tela && tela !== anterior.current) {
      anterior.current = tela;
      registrarEventoDiagnostico(`tela ${tela}`, 'navegacao');
    }
  }, [rotaAtual]);
  return null;
};

const ConteudoLayout = () => {
  const tutorial = useTutorial();
  const {
    temaAtual,
    cores,
    carregandoTema,
    animacaoAbertura,
    carregandoAbertura,
  } = useTema();
  const [opening, setOpening] = useState(!startupSession.noPontoStartupStarted);
  // Abas fora do mapa so montam depois da abertura: montar Linhas,
  // Rotinas, Perfil e Configuracoes atras do video disputava CPU/GPU
  // com a decodificacao e o video engasgava. Depois que a abertura
  // sai, elas aquecem fora de interacao e a primeira visita continua
  // sem montar nada; toque antes disso monta na hora (lazy normal).
  const [abasAquecidas, setAbasAquecidas] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const reportMapReady = useCallback(() => setMapReady(true), []);
  const completeOpening = useCallback(() => {
    setOpening(false);
  }, []);
  useEffect(() => { instalarCapturaErrosDiagnostico(); }, []);
  // Canal e botoes do aviso previo registrados sempre na abertura, sem
  // depender do Radar remoto estar habilitado.
  useEffect(() => { void registrarCanalECategoriaAvisoPrevio(); }, []);
  useEffect(() => { startupSession.noPontoStartupStarted = true; }, []);
  // Reconcilia a sessao manual e, em seguida, registra o token nos
  // enrollments de avisos e do Radar se a permissao ja existe, sem
  // depender de ativar radar ou programar. Sem permissao, nada e pedido
  // na abertura; o pedido acontece no ponto de uso. Roda uma vez, so
  // depois que a abertura sai: durante o video esse trabalho de rede e
  // nativo competia com a decodificacao. O canal de notificacao acima
  // continua registrado de imediato, para aviso que chegue no meio da
  // abertura ja vir com os botoes.
  const enrollmentsFeitos = useRef(false);
  useEffect(() => {
    if (opening || enrollmentsFeitos.current) return;
    enrollmentsFeitos.current = true;
    void (async () => {
      if (Platform.OS === 'android' && Constants.expoConfig?.extra?.radarRemoteEnabled === true) {
        const m = await import('../src/services/radarRemotoAndroid').catch(() => null);
        await m?.radarRemotoAndroid.reconciliar().catch(() => {});
      }
      await garantirEnrollmentsPush({ solicitarPermissao: false });
      // Favoritos da conta: retoma a sincronização e a fila offline.
      await iniciarSincronizacaoFavoritos().catch(() => {});
    })().catch(() => {});
  }, [opening]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    // Segue o tema do app, nao o do sistema: app escuro com sistema claro
    // deixava os botoes escuros sobre a barra escura.
    NavigationBar.setStyle(temaAtual === "escuro" ? "dark" : "light");
  }, [temaAtual]);

  useEffect(() => { tutorial.setReady(!opening && !carregandoTema); }, [opening, carregandoTema, tutorial.setReady]);
  // Depois da abertura e fora de interacao, aquece as outras abas e
  // pre-carrega a casca de Linhas, para o toque nao pagar a primeira
  // montagem. O mapa e a localizacao de Linhas so montam no primeiro
  // foco (ver app/linhas.tsx).
  useEffect(() => {
    if (opening || carregandoTema || abasAquecidas) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tarefa = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        setAbasAquecidas(true);
        router.prefetch("/linhas");
      }, 900);
    });
    return () => { tarefa.cancel(); if (timer) clearTimeout(timer); };
  }, [opening, carregandoTema, abasAquecidas]);

  return (
    <View
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
      onLayout={() => {
        if (!opening) void SplashScreen.hideAsync().catch(() => {});
      }}
    >
      <StatusBar
        hidden={opening}
        translucent
        backgroundColor="transparent"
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
                  segurando as duas cenas. As outras abas aquecem depois
                  da abertura (lazy vira false em abasAquecidas), nunca
                  atras do video; congeladas fora de foco, a primeira
                  visita nao monta nada. Mapa e Linhas nao congelam: a
                  arvore congelada nao processa o blur e quebraria a
                  pausa dos loops do mapa e o gating de foco da
                  localizacao unificada. Neles quem pausa e o
                  setMapAtivo do MapaOSM. */}
              <Tabs.Screen name="index" />
              <Tabs.Screen name="perfil" options={{ freezeOnBlur: true, lazy: !abasAquecidas }} />
              <Tabs.Screen name="favoritos" options={{ freezeOnBlur: true, lazy: !abasAquecidas }} />
              <Tabs.Screen name="linhas" options={{ lazy: !abasAquecidas }} />
              <Tabs.Screen name="configuracao" options={{ freezeOnBlur: true, lazy: !abasAquecidas }} />
            </Tabs>

            <NavBar />
          </>
        )}
      </StartupContext.Provider>
      <RegistraRotaDiagnostico />
      <TutorialOverlay />
      <GatewayMonitor ready={!opening && !carregandoTema} />
      <AvisosApp ready={!opening && !carregandoTema} />
      <AtualizacaoOtaHost ready={!opening && !carregandoTema} />
      <AvisoPrevioRadar ready={!opening && !carregandoTema} />
      <RadarProgramadoGlobal ready={!opening && !carregandoTema} mapaPronto={mapReady} />
      <ReportesPendentes ready={!opening && !carregandoTema} />
      <ToastAcaoHost />
      <CelebracaoConquistasHost />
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
            <TutorialProvider><FronteiraErro><ConteudoLayout /></FronteiraErro></TutorialProvider>
          </PaperProvider>
        </ProvedorIndicadores>
      </ProvedorTema>
    </GestureHandlerRootView>
  );
};

export default _layout;
