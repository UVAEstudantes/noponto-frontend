import { mapTutorialRect } from '../tutorial/tutorialMapContract';
import React, {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, DeviceEventEmitter, Linking, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { WebView } from "react-native-webview";
import { MapaOSMProps, MapaOSMRef } from "./types";
import { buildMapHtml } from "./webview/mapHtml";
import { useUnifiedLocation } from '@/src/services/unifiedLocation';
import { useUserHeadingWatch } from '@/src/hooks/useUserHeadingWatch';
import { createHybridComposer } from '@/src/services/hybridContext';
import {GPS_POLICY} from '@/src/services/gpsPresentationPolicy';
import { MapRealtimeDeltaBuilder, compactarLinhaEstrutural } from "@/src/services/mapRealtimeDelta";
import { useIndicadores } from "@/src/context/ProvedorIndicadores";
import { estilosEfetivos } from "@/src/constants/indicadores";
import { roadPresenceWebViewProbe, traceRoadNativePayload, traceRoadWebViewResult } from '@/src/services/roadPresenceDiagnostics';
import { PREFERENCIAS_MAPA_PADRAO, normalizarPreferenciasMapa, type PreferenciasMapa } from "@/src/constants/estilosMapa";
import { carregarPreferenciasMapa } from "@/src/services/storage";

const EMPTY_RAIL:NonNullable<MapaOSMProps['railVehicles']>=[];
const EMPTY_PHYSICAL:NonNullable<MapaOSMProps['physicalVehicles']>=[];
// Wrapper único para comandos JS injetados no runtime do MapLibre.
function injectWebViewCommand(
  webViewRef: React.RefObject<WebView | null>,
  script: string,
) {
  webViewRef.current?.injectJavaScript(script);
}

const MapaOSM = forwardRef<MapaOSMRef, MapaOSMProps>(
  (
    {
      location,
      tutorialRequest,
      onTutorialEvent,
      linhasParaMostrar: legacyLines,
      darkMode = false,
      showTraffic = false,
      onStopPress,
      onStopCardPress,
      onStopCardClose,
      onPoiPress,
      railVehicles = EMPTY_RAIL,
      physicalVehicles = EMPTY_PHYSICAL,
      posicaoCreditoMapa = "separacao-infos",
      onReady,
      onTerminalVehiclesChange,
    },
    ref,
  ) => {
    const focused = useIsFocused();
    // Personalizacao do mapa (configuracoes): aplica na hora via updateMap.
    const [preferenciasMapa, setPreferenciasMapa] = useState<PreferenciasMapa>(PREFERENCIAS_MAPA_PADRAO);
    useEffect(() => {
      let ativo = true;
      carregarPreferenciasMapa().then((prefs) => { if (ativo) setPreferenciasMapa(prefs); }).catch(() => {});
      const sub = DeviceEventEmitter.addListener("noponto:preferencias-mapa",
        (prefs: unknown) => setPreferenciasMapa(normalizarPreferenciasMapa(prefs)));
      return () => { ativo = false; sub.remove(); };
    }, []);
    const [foreground, setForeground] = useState(AppState.currentState === 'active');
    const mapaAtivo = focused && foreground;
    useEffect(() => { const sub = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => sub.remove(); }, []);
    const unified = useUnifiedLocation((focused && foreground ? legacyLines : []).filter(l => l.modal === 'onibus').map(l => l.nome));
    const hybridComposer = useRef(createHybridComposer());
    const [contextBoundary,setContextBoundary]=useState(0);
    const linhasParaMostrar = useMemo(() => hybridComposer.current(legacyLines, unified.snapshots, Math.max(unified.now,contextBoundary)), [legacyLines, unified.snapshots, unified.now,contextBoundary]);
    const terminalEvidence=useMemo(()=>linhasParaMostrar.flatMap(l=>(l.posicoes??[]).flatMap(p=>p.terminalPresence?[p.terminalPresence]:[])),[linhasParaMostrar]);
    const lastTerminalEvidence=useRef<typeof terminalEvidence|null>(null);
    useEffect(()=>{
      const old=lastTerminalEvidence.current;
      const equal=old&&old.length===terminalEvidence.length&&old.every((v,i)=>{
        const n=terminalEvidence[i];return v.key===n.key&&v.physicalAt===n.physicalAt&&v.state===n.state&&v.knownPattern===n.knownPattern&&v.operationalConfirmed===n.operationalConfirmed&&v.validUntil===n.validUntil&&v.terminalName===n.terminalName&&v.corridors.length===n.corridors.length&&v.corridors.every((c,j)=>c===n.corridors[j]);
      });
      if(equal)return;
      lastTerminalEvidence.current=terminalEvidence;onTerminalVehiclesChange?.(terminalEvidence);
    },[terminalEvidence,onTerminalVehiclesChange]);
    useEffect(()=>()=>onTerminalVehiclesChange?.([]),[onTerminalVehiclesChange]);
    useEffect(()=>{
      const now=Date.now();const times=linhasParaMostrar.flatMap(l=>(l.posicoes??[]).flatMap(p=>[(p.contextValidatedAt??0)+GPS_POLICY.contextMs,(p.speedObservedAt??0)+GPS_POLICY.publicMs+1])).filter(t=>t>now);
      if(!times.length)return;
      const timer=setTimeout(()=>setContextBoundary(Date.now()),Math.min(...times)-now+1);
      return ()=>clearTimeout(timer);
    },[linhasParaMostrar]);
    const webViewRef = useRef<WebView>(null);
    const nativeFrameRef = useRef<View>(null);
    const { preferencias } = useIndicadores();
    const estilosVeiculos = useMemo(() => estilosEfetivos(preferencias), [preferencias]);
    const diagnosticsRef = useRef({ fullUpdates: 0, realtimeUpdates: 0, realtimeSkipped: 0, fullChars: 0, realtimeChars: 0 });
    const realtimeDeltaRef = useRef(new MapRealtimeDeltaBuilder());
    const structureSignature = linhasParaMostrar.map((linha) => linha.structureKey
      ?? `${linha.nome}:${linha.cor}:${linha.modoSentido}:${linha.mostrarParadas}`).join("|");
    const structuralCacheRef = useRef<{ signature: string; linhas: typeof linhasParaMostrar }>({
      signature: "", linhas: [],
    });
    if (structuralCacheRef.current.signature !== structureSignature) {
      if (__DEV__) console.log("[MapaEstrutural]", {
        anterior: structuralCacheRef.current.signature,
        atual: structureSignature,
        linhas: linhasParaMostrar.map((linha) => linha.structureKey ?? linha.nome),
      });
      structuralCacheRef.current = {
        signature: structureSignature,
        linhas: linhasParaMostrar.map(compactarLinhaEstrutural),
      };
    }
    useEffect(() => {
      const diagnostics = diagnosticsRef.current;
      if (__DEV__) console.log("[MapaOSM] mount");
      return () => {
        if (__DEV__) console.log("[MapaOSM] unmount", diagnostics);
      };
    }, []);

    // Âncora imutável por montagem: GPS tardio entra por updateUser, sem recarregar o HTML.
    const coordInicialRef = useRef({
      latitude: location?.coords?.latitude ?? -22.9068,
      longitude: location?.coords?.longitude ?? -43.1729,
    });
    // Tema da montagem: o mapa ja nasce no estilo certo, sem flash claro.
    // Troca de tema depois entra por updateMap (setStyle na WebView).
    const escuroInicialRef = useRef(darkMode);
    const latInicial = coordInicialRef.current.latitude;
    const lngInicial = coordInicialRef.current.longitude;

    useImperativeHandle(ref, () => ({
      centerOnUser: () => {
        injectWebViewCommand(
          webViewRef,
          `if(window.centerOnUser) window.centerOnUser(true);`,
        );
      },
      definirModoPosicao: (nivel, navegacao) => {
        if (nivel !== 1 && nivel !== 2 && nivel !== 3) return;
        injectWebViewCommand(
          webViewRef,
          `if(window.definirModoPosicao) window.definirModoPosicao(${nivel}, ${Boolean(navegacao)});`,
        );
      },
      fitToCoordinates: (coordinates) => {
        injectWebViewCommand(
          webViewRef,
          `if(window.fitToCoordinates) window.fitToCoordinates(${JSON.stringify(coordinates)});`,
        );
      },
      focarVeiculo: (payload) => {
        injectWebViewCommand(
          webViewRef,
          `if(window.focusOnVehicle) window.focusOnVehicle(${JSON.stringify(payload)});`,
        );
      },
      mostrarPoi: (payload) => {
        injectWebViewCommand(
          webViewRef,
          `if(window.mostrarConexaoPoi) window.mostrarConexaoPoi(${JSON.stringify(payload)});`,
        );
      },
      limparPoi: () => {
        injectWebViewCommand(
          webViewRef,
          `if(window.limparConexaoPoi) window.limparConexaoPoi();`,
        );
      },
      mostrarPois: (payload) => {
        injectWebViewCommand(
          webViewRef,
          `if(window.mostrarPoisMapa) window.mostrarPoisMapa(${JSON.stringify(payload)});`,
        );
      },
      limparPois: () => {
        injectWebViewCommand(
          webViewRef,
          `if(window.limparPoisMapa) window.limparPoisMapa();`,
        );
      },
      fecharCardParada: () => {
        injectWebViewCommand(
          webViewRef,
          `if(window.fecharCardParada) window.fecharCardParada();`,
        );
      },
      definirPaddingInferior: (px) => {
        injectWebViewCommand(
          webViewRef,
          `if(window.setPaddingInferiorMapa) window.setPaddingInferiorMapa(${Math.max(0, Math.round(px))});`,
        );
      },
    }));

    // Só enviamos updates após a confirmação "map_ready" vinda da WebView.
    const [mapReady, setMapReady] = React.useState(false);
    const [mapGeneration, setMapGeneration] = React.useState(0);

    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;
      injectWebViewCommand(webViewRef,
        `if(window.updateVehicleDirections) window.updateVehicleDirections(${preferencias.mostrarDirecao !== false});`);
    }, [mapReady, mapGeneration, mapaAtivo, preferencias.mostrarDirecao]);

    const lastIndicatorMessage=useRef('');
    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;
      const serialized=JSON.stringify(estilosVeiculos),key=`${mapGeneration}|${serialized}`;
      if(lastIndicatorMessage.current===key)return;
      lastIndicatorMessage.current=key;
      injectWebViewCommand(webViewRef,
        `if(window.updateIndicatorStyles) window.updateIndicatorStyles(${serialized});`);
    }, [mapReady, mapGeneration, mapaAtivo, estilosVeiculos]);

    // Tema e personalizacao atuais para o update estrutural, sem virar
    // dependencia dele: trocar tema nao pode reenviar geometria e veiculos.
    const temaMapaRef = useRef({ darkMode, preferenciasMapa });
    temaMapaRef.current = { darkMode, preferenciasMapa };

    // Update "pesado": linhas/tráfego. Mantido separado do update de usuário
    // e do comando leve de tema abaixo.
    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;

      const data = {
        userLocation: location?.coords
          ? [location.coords.latitude, location.coords.longitude]
          : null,
        timestamp: location?.timestamp ?? null,
        speed: location?.coords?.speed ?? null,
        heading: location?.coords?.heading ?? null,
        accuracy: location?.coords?.accuracy ?? null,
        // Hydrating geometry/theme must not send a transient empty GPS snapshot.
        // Posicoes chegam pelo delta realtime logo em seguida; repetir
        // aqui duplicava o snapshot completo a cada troca estrutural.
        linhas: structuralCacheRef.current.linhas,
        posicoesViaDelta: true,
        darkMode: temaMapaRef.current.darkMode,
        showTraffic,
        estiloMapa: temaMapaRef.current.preferenciasMapa.estilo,
        rotulosMapa: temaMapaRef.current.preferenciasMapa.rotulos,
        pontosInteresseMapa: temaMapaRef.current.preferenciasMapa.pontosInteresse,
        railVehicles: [],
        movementDiagnostics: false,
        unifiedCodes: unified.snapshots.filter(s => s.enabled).map(s => s.lineCode),
      };
      const serialized = JSON.stringify(data);
      diagnosticsRef.current.fullUpdates++;
      diagnosticsRef.current.fullChars += serialized.length;
      injectWebViewCommand(
        webViewRef,
        `window.updateMap(${serialized});`,
      );

      // Full map updates are heavy; user movement is handled separately.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      mapReady,
      mapGeneration,
      mapaAtivo,
      structureSignature,
      showTraffic,
    ]);

    // Comando leve de tema/personalização: só estilo base e camadas de
    // rótulos/POIs. Antes a troca de tema reenviava o update estrutural
    // inteiro nos dois mapas e a interface esperava atras disso.
    const ultimoTemaMapa = useRef('');
    useEffect(() => {
      // So o mapa visivel troca de estilo: o outro aplica ao focar, sem
      // dois setStyle e recargas de tiles competindo fora de tela.
      if (!mapReady || !focused || !foreground) return;
      const data = {
        darkMode,
        estiloMapa: preferenciasMapa.estilo,
        rotulosMapa: preferenciasMapa.rotulos,
        pontosInteresseMapa: preferenciasMapa.pontosInteresse,
      };
      const chave = `${mapGeneration}|${JSON.stringify(data)}`;
      if (ultimoTemaMapa.current === chave) return;
      ultimoTemaMapa.current = chave;
      injectWebViewCommand(webViewRef,
        `if(window.updateTemaMapa) window.updateTemaMapa(${JSON.stringify(data)});`);
    }, [mapReady, mapGeneration, darkMode, preferenciasMapa, focused, foreground]);

    useEffect(() => {
      traceRoadNativePayload(linhasParaMostrar,mapReady);
      if (!mapReady || !mapaAtivo) return;
      const delta = realtimeDeltaRef.current.build({
        geracao: mapGeneration,
        estrutura: `${structureSignature}|${showTraffic ? 1 : 0}`,
        linhas: linhasParaMostrar,
        railVehicles,
        unifiedCodes: unified.snapshots.filter(s => s.enabled).map(s => s.lineCode),
      });
      if (!delta) {
        diagnosticsRef.current.realtimeSkipped++;
        return;
      }
      const serialized = JSON.stringify(delta);
      diagnosticsRef.current.realtimeUpdates++;
      diagnosticsRef.current.realtimeChars += serialized.length;
      if (__DEV__ && diagnosticsRef.current.realtimeUpdates % 25 === 0) {
        console.log("[MapaOSM] métricas", diagnosticsRef.current);
      }
      injectWebViewCommand(webViewRef,
        `if(window.updateRealtime) window.updateRealtime(${serialized});`);
      const probe=roadPresenceWebViewProbe();
      if(probe)injectWebViewCommand(webViewRef,probe);
    }, [mapReady, mapGeneration, mapaAtivo, structureSignature, showTraffic, linhasParaMostrar, railVehicles, unified.snapshots]);

    const lastPhysicalSignature = useRef('');
    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;
      const serialized = JSON.stringify(physicalVehicles);
      let hash = 2166136261;
      for (let i = 0; i < serialized.length; i++) {
        hash ^= serialized.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      const signature = `${mapGeneration}|${serialized.length}|${hash >>> 0}`;
      if (lastPhysicalSignature.current === signature) return;
      lastPhysicalSignature.current = signature;
      injectWebViewCommand(webViewRef,
        `if(window.updatePhysicalPresence) window.updatePhysicalPresence(${serialized});`);
    }, [mapReady, mapGeneration, mapaAtivo, physicalVehicles]);

    // Update "leve" e frequente: posição do usuário + heading/acurácia.
    // O mesmo fix nao atravessa de novo a cada render da tela.
    const lastUserSignature = useRef('');
    useEffect(() => {
      if (!mapReady || !mapaAtivo || !location?.coords) return;

      const data = {
        userLocation: [location.coords.latitude, location.coords.longitude],
        timestamp: location.timestamp,
        speed: location.coords.speed ?? null,
        heading: location.coords.heading ?? null,
        accuracy: location.coords.accuracy ?? null,
      };
      const signature = `${mapGeneration}|${JSON.stringify(data)}`;
      if (lastUserSignature.current === signature) return;
      lastUserSignature.current = signature;

      injectWebViewCommand(
        webViewRef,
        `if(window.updateUser) window.updateUser(${JSON.stringify(data)});`,
      );
    }, [mapReady, mapGeneration, mapaAtivo, location]);

    // Bussola direto para a WebView, sem estado na tela: alimenta a seta
    // parado/devagar e o modo direcao da camera. So com mapa pronto, tela
    // em foco e app em primeiro plano; background desliga junto do resto.
    useUserHeadingWatch(Boolean(mapReady && mapaAtivo && location?.coords), (heading) => {
      injectWebViewCommand(
        webViewRef,
        `if(window.updateUserHeading) window.updateUserHeading(${heading});`,
      );
    });

    // Primeira posição real após o mapa carregar: usa a mesma animação do botão de centralizar.
    const centeredGeneration = useRef(-1);
    useEffect(() => {
      if (!mapReady || !mapaAtivo || !location?.coords || centeredGeneration.current === mapGeneration) return;
      centeredGeneration.current = mapGeneration;
      injectWebViewCommand(webViewRef, `if(window.centerOnUser) window.centerOnUser();`);
    }, [mapReady, mapGeneration, mapaAtivo, location]);

    const locationRef = useRef(location);
    locationRef.current = location;
    useEffect(() => {
      if (!mapReady) return;
      injectWebViewCommand(webViewRef,
        `if(window.setMapAtivo) window.setMapAtivo(${mapaAtivo});`);
      // Ao voltar, reenvia o fix atual: o indicador retoma sem extrapolar
      // a velocidade de antes da pausa.
      const atual = locationRef.current;
      if (mapaAtivo && atual?.coords) {
        injectWebViewCommand(webViewRef,
          `if(window.updateUser) window.updateUser(${JSON.stringify({
            userLocation: [atual.coords.latitude, atual.coords.longitude],
            timestamp: atual.timestamp,
            speed: atual.coords.speed ?? null,
            heading: atual.coords.heading ?? null,
            accuracy: atual.coords.accuracy ?? null,
          })});`);
      }
    }, [mapReady, mapGeneration, mapaAtivo]);

    const latestTutorialMeasurement = useRef<object | null>(null);
    const activeTutorialRequest = useRef(tutorialRequest);
    activeTutorialRequest.current = tutorialRequest;
    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;
      injectWebViewCommand(webViewRef, `if(window.setTutorialVehicle) window.setTutorialVehicle(${JSON.stringify(tutorialRequest ?? null)});true;`);
    }, [mapReady, mapGeneration, mapaAtivo, tutorialRequest]);
    useEffect(() => () => injectWebViewCommand(webViewRef, 'if(window.setTutorialVehicle) window.setTutorialVehicle(null);true;'), []);

    // Posicao inicial do credito entra no HTML; mudanca depois (troca de
    // lateralidade) move o controle por comando, sem recarregar o mapa.
    const posicaoCreditoInicialRef = useRef(posicaoCreditoMapa);
    useEffect(() => {
      if (!mapReady || !mapaAtivo) return;
      injectWebViewCommand(webViewRef,
        `if(window.setPosicaoCreditoMapa) window.setPosicaoCreditoMapa(${JSON.stringify(posicaoCreditoMapa)});`);
    }, [mapReady, mapGeneration, mapaAtivo, posicaoCreditoMapa]);

    // HTML final memoizado: só recria quando a âncora inicial muda.
    const mapHTML = useMemo(
      () =>
        buildMapHtml({
          latInicial,
          lngInicial,
          escuroInicial: escuroInicialRef.current,
          posicaoCreditoMapa: posicaoCreditoInicialRef.current,
        }),
      [latInicial, lngInicial],
    );

    const source = useMemo(() => ({ html: mapHTML }), [mapHTML]);

    return (
      <View ref={nativeFrameRef} collapsable={false} style={{ flex: 1 }}>
      <WebView
        ref={webViewRef}
        originWhitelist={["*"]}
        source={source}
        // Links do credito OSM/CARTO (exigidos com link pelos termos)
        // abrem no navegador externo; navegar dentro da WebView
        // substituiria o mapa pela pagina do provedor sem volta.
        // So navegacao do frame principal passa aqui, tiles e CDN nao.
        onShouldStartLoadWithRequest={(request) => {
          if (/^https?:\/\//i.test(request.url)) {
            void Linking.openURL(request.url).catch(() => {});
            return false;
          }
          return true;
        }}
        onOpenWindow={(event) => {
          void Linking.openURL(event.nativeEvent.targetUrl).catch(() => {});
        }}
        onLoadStart={() => { latestTutorialMeasurement.current = null; setMapReady(false); if (tutorialRequest) onTutorialEvent?.({ type: 'tutorial_vehicle', requestId: tutorialRequest.requestId, status: 'unavailable' }); }}
        style={{ flex: 1, backgroundColor: darkMode ? "#1a1a1a" : "#f0f0f0" }}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        onLoadEnd={() => {
          // resize explícito evita canvas descalibrado em mounts com layout assíncrono.
          injectWebViewCommand(webViewRef, `if(map) map.resize();`);
        }}
        onMessage={(event) => {
          const raw = event.nativeEvent.data;
          if (raw === "map_retry") {
            // CDN/estilo falhou: recarrega a WebView do zero.
            setMapReady(false);
            webViewRef.current?.reload();
            return;
          }
          if (raw === "map_ready") {
            setMapGeneration((geracao) => geracao + 1);
            setMapReady(true);
            onReady?.();
            return;
          }
          try {
            const payload = JSON.parse(raw);
            if (payload?.type === 'tutorial_vehicle' && activeTutorialRequest.current?.requestId === payload.requestId) {
              const requestId = payload.requestId;
              const measurement = {};
              latestTutorialMeasurement.current = measurement;
              if (activeTutorialRequest.current?.nativeHighlight) {
                onTutorialEvent?.({ ...payload, rect: undefined, viewport: undefined });
                return;
              }
              nativeFrameRef.current?.measureInWindow((x, y, width, height) => {
                if (activeTutorialRequest.current?.requestId !== requestId || latestTutorialMeasurement.current !== measurement) return;
                const rect = mapTutorialRect(payload, requestId, { x, y, width, height });
                onTutorialEvent?.({ ...payload, rect: rect ?? undefined, viewport: undefined });
              });
              return;
            }
            if (payload?.type === "stop_click" && payload.parada) {
              onStopPress?.(payload.parada);
            }
            if (payload?.type === "stop_card_click" && payload.parada) {
              onStopCardPress?.(payload.parada);
            }
            if (payload?.type === "stop_card_close" && payload.paradaId) {
              onStopCardClose?.(String(payload.paradaId));
            }
            if (payload?.type === "poi_click" && payload.poiId) {
              onPoiPress?.(String(payload.poiId));
            }
            if (payload?.type === "user_zoom_level" && (payload.nivel === 1 || payload.nivel === 2 || payload.nivel === 3)) {
              DeviceEventEmitter.emit("noponto:nivel-zoom", {
                nivel: payload.nivel,
                navegacao: Boolean(payload.navegacao),
              });
            }
            if (__DEV__ && payload?.type === "realtime_metrics") {
              console.log("[MapaRealtime]", payload.metrics);
            }
            if (__DEV__ && payload?.type === "movement_metrics") {
              console.log("[MapaMovimento]", payload.metrics);
            }
            if (__DEV__ && payload?.type === 'unified_location_applied') {
              const diagnostic = globalThis as typeof globalThis & { __nopontoUnifiedEvidence?: unknown[] };
              diagnostic.__nopontoUnifiedEvidence = [...(diagnostic.__nopontoUnifiedEvidence ?? []).slice(-19), payload];
            }
            if (__DEV__ && payload?.type === 'road_presence_trace_map') traceRoadWebViewResult(payload);
          } catch {
            // Ignora mensagens não-JSON para manter tolerância com logs/strings soltas.
          }
        }}
      />
      </View>
    );
  },
);

MapaOSM.displayName = "MapaOSM";

export default memo(MapaOSM);
