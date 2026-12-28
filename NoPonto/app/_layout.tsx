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
import { Tabs, usePathname } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import * as SplashScreen from "expo-splash-screen";
import * as NavigationBar from "expo-navigation-bar";
import StartupOverlay, {
  StartupPendingOverlay,
} from "@/src/components/startup/StartupOverlay";
import { StartupContext } from "@/src/components/startup/StartupContext";
import { Platform, View } from "react-native";
import Constants from "expo-constants";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";
import "../global.css";
import { instalarCapturaErrosDiagnostico } from "@/src/services/diagnosticoApp";
import { registrarCanalECategoriaAvisoPrevio } from "@/src/services/avisoPrevioCanalCategoria";
import { garantirEnrollmentsPush } from "@/src/services/pushEnrollment";
import { iniciarSincronizacaoFavoritos } from "@/src/services/favoritosAparelho";
import { iniciarPrateleiraAutomatica } from "@/src/features/prateleira/prateleiraAparelho";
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
    iniciarPrateleiraAutomatica();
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
              detachInactiveScreens={false}
              tabBar={() => null}
              backBehavior="history"
              screenOptions={{
                headerShown: false,
                animation: "none",
                sceneStyle: { backgroundColor: cores.fundoApp },
              }}
            >
              {/* Sem fade: a tela destino aparece no toque, sem cross-fade
                  segurando as duas cenas. Correcao 1.8.5: nada de aquecer
                  as abas em segundo plano (lazy virando false depois da
                  abertura) nem congelar fora de foco (freezeOnBlur). Na
                  1.8.4/OTA, Perfil, Rotinas, Linhas e Configuracoes
                  montadas assim atras do mapa chegavam vazias no
                  aparelho e nunca pintavam, enquanto o Mapa abria.
                  Agora cada aba monta no primeiro foco, na frente da
                  pessoa, e continua montada depois (estado e rolagem
                  preservados); o custo e so a primeira visita de cada
                  aba pagar a propria montagem. detachInactiveScreens
                  desligado: no Android, destacar a cena inativa fazia
                  Perfil, Rotinas, Linhas e Mais voltarem vazias ao
                  tocar, enquanto o Mapa seguia normal. */}
              <Tabs.Screen name="index" />
              <Tabs.Screen name="perfil" />
              <Tabs.Screen name="favoritos" />
              <Tabs.Screen name="linhas" />
              <Tabs.Screen name="configuracao" />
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
      {!opening && !carregandoTema && <CelebracaoConquistasHost />}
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
