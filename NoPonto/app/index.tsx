import { useUserLocationWatch } from '@/src/hooks/useUserLocationWatch';
import { router } from "expo-router";
import {
  assinarEscolhaParadaProgramacao,
  cancelarEscolhaParadaProgramacao,
  classificarParadasEscolha,
  confirmarEscolhaParadaProgramacao,
  descricaoParadaEscolha,
  paradasComMesmoNome,
  type PedidoEscolhaParada,
} from "@/src/services/escolhaParadaProgramacao";
import TutorialTarget from '@/src/components/tutorial/TutorialTarget';
import { radarBlocked, linePanelStep, transportSearchStep } from '@/src/components/tutorial/tutorialSteps';
import { useTutorial } from '@/src/components/tutorial/TutorialProvider';
import { paradaDetalhadaRadar, eventosValidosRadar } from '@/src/services/radarParada';
import { useFavoritos } from "@/src/hooks/useFavoritos";
import { configurarFavoritas, linhasEfetivas, favoritasVisiveis, ehFerroviaria,
  LIMITE_FAVORITAS_VISIVEIS, type ViewModeMapa, type SearchCategoryMapa } from "@/src/services/linhasEfetivas";
import LinhasContainer, {
  PROXIMO_SENTIDO,
} from "@/src/components/mapaComponents/linhasContainer";
import ParadaSheet, {
  LinhaParadaInfo,
} from "@/src/components/mapaComponents/paradaSheet";
import MapaOSM from "@/src/components/mapOSM/mapOSM";
import { StartupContext } from "@/src/components/startup/StartupContext";
import { MapaOSMRef } from "@/src/components/mapOSM/types";
import type { TutorialMapEvent } from "@/src/components/tutorial/tutorialMapContract";
import SearchSections from "@/src/components/searchSections";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import BotaoFechar from "@/src/components/ui/BotaoFechar";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import type { LinhaFocoParada } from "@/src/components/mapaComponents/linhasDaParada";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { alturaTotalNavBar } from "@/src/constants/navegacao";
import BuscaMapa from "@/src/components/mapaComponents/buscaMapa";
import MapControls from "@/src/components/mapaComponents/mapControls";
import RotasPainel, { type PernaDesenho } from "@/src/components/mapaComponents/rotasPainel";
import { proximidadeAoEmbarque } from "@/src/services/rotasAgrupamento";
import { selecionarVeiculosProximos } from "@/src/services/percursoCore";
import { buscarLugares, type LugarBusca } from "@/src/services/rotasApi";
import {
  assinarAberturaRotas, consumirPedidoRotas, type PedidoRotasMapa,
} from "@/src/services/rotinas";
import { BotaoReporteFlutuante } from "@/src/components/BotaoReporteFlutuante";
import type { LinhaParaMostrar } from "@/src/components/mapOSM/types";
import RadarParada from "@/src/components/mapaComponents/radarParada";
import {terminalVehicleFocus,type TerminalPresence} from '@/src/services/terminalTracking';
import {geometryForMap,stopsForMap} from '@/src/services/hybridGps';
import { useRadarParada } from "@/src/hooks/useRadarParada";
import {useTerminalRadarCatalog,useTerminalRadarPresence} from '@/src/hooks/useTerminalRadar';
import {mergeTerminalEvidence,mergeTerminalRadarLines} from '@/src/services/terminalRadarContext';
import { usePhysicalPresence } from "@/src/services/physicalPresence";
import { chegadasDoRadar } from "@/src/services/apresentacaoRadar";
import { adaptarPreviaRadarNativa } from "@/src/services/notificacaoRadarNativa";
import { useRadarEspera } from "@/src/hooks/useRadarEspera";
import { useIsFocused } from "@react-navigation/native";
import Constants from "expo-constants";
import {
  LinhaSelecionadaInfo,
  useMobilidadeRio,
} from "@/src/hooks/useMobilidadeRio";
import { useTema } from "@/src/hooks/useTema";
import { useRailRealtime } from "@/src/hooks/useRailRealtime";
import { buscarModais, buscarOpcoesPorNome, buscarParadasProximas, buscarSugestoesBusca } from "@/src/services/mobilidadeRio";
import { buscarParadasProgramacao } from "@/src/services/radarProgramacoesSelecao";
import {
  localizarVeiculoDoEvento,
  type EventoParadaDto,
} from "@/src/services/eventosParada";
import {
  carregarLinhasSalvas,
  carregarModalSelecionado,
  salvarLinhas,
  salvarModalSelecionado,
  carregarModoTecladoPesquisa,
} from "@/src/services/storage";
import {
  ModalApiTransporte,
  ModoSentido,
  ModalTransporteDto,
  OpcaoBusca,
  Parada,
} from "@/src/types/transporte";
import {
  categoriaLinhaV2,
  categoriaModalV2,
  CategoriaTransporteV2,
  rotuloSentidoPublico,
} from "@/src/types/estruturaV2";
import { filtrarVeiculosFerroviariosVisiveis } from "@/src/services/veiculosMapa";
import { apresentarIdentidadeLinha, deveFecharBuscaAoOcultarTeclado } from "@/src/services/searchPresentation";
import { MAX_LINHAS_POR_MODAL, limiteDoModalAtingido } from "@/src/services/limiteLinhas";
import SeloTuristica from "@/src/components/seloTuristica";
import { carregarHistoricoBusca, registrarSelecaoBusca,
  type SearchHistoryItem } from "@/src/services/searchHistory";
import { cacheBuscaCompartilhado, chaveCacheBusca, montarContextoBusca,
  type ParadaProxima } from "@/src/services/searchContext";
import { gerarCorAleatoria } from "@/src/utils/cores";
import { CORES_RAMAIS_TREM } from "@/src/constants/coresRamalTrem";
import { assinaturaEstruturalParadas } from "@/src/services/mapStructure";
import {
  getLastKnownPositionAsync,
  getCurrentPositionAsync,
  LocationObject,
  requestForegroundPermissionsAsync,
  getForegroundPermissionsAsync,
} from "expo-location";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, AppState, Keyboard, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const Home = () => {
  const tutorial = useTutorial();
  const reportStartupReady = React.useContext(StartupContext);
  const telaAtiva = useIsFocused();
  const { temaAtual, preferenciaLateralidade, cores } =
    useTema();
  const insets = useSafeAreaInsets();
  const [alturaAreaMapa, setAlturaAreaMapa] = useState<number | null>(null);
  const [radarControlsBottom, setRadarControlsBottom] = useState<number | null>(null);
  const atualizarPosicaoControlesRadar = useCallback((bottom: number | null) => {
    setRadarControlsBottom((anterior) => anterior === bottom ? anterior : bottom);
  }, []);
  const [normalModal, setNormalModal] =
    useState<CategoriaTransporteV2>("onibus");
  const [linhasSelecionadas, setLinhasSelecionadas] = useState<
    LinhaSelecionadaInfo[]
  >([]);
  const [linhasHidratadas, setLinhasHidratadas] = useState(false);
  const favoritos = useFavoritos();
  const [viewMode, setViewMode] = useState<ViewModeMapa>("normal");
  const [searchCategory, setSearchCategory] = useState<SearchCategoryMapa>("onibus");
  const [temporarias, setTemporarias] = useState<Record<string, LinhaSelecionadaInfo>>({});
  const [escolhaFavoritas, setEscolhaFavoritas] = useState<string[] | null>(null);
  const favoritasConfiguradas = useMemo(() => configurarFavoritas(favoritos.linhas, linhasSelecionadas, temporarias),
    [favoritos.linhas, linhasSelecionadas, temporarias]);
  const [linhaFoco, setLinhaFoco] = useState<LinhaSelecionadaInfo | null>(null);
  const focoRequestRef = useRef(0);
  const linhasBaseEfetivas = useMemo(() => linhasEfetivas(viewMode, normalModal,
    linhasSelecionadas, favoritasConfiguradas, escolhaFavoritas),
    [viewMode, normalModal, linhasSelecionadas, favoritasConfiguradas, escolhaFavoritas]);
  const linhasSelecionadasFiltradas = useMemo(
    () => linhaFoco ? [linhaFoco] : linhasBaseEfetivas,
    [linhaFoco, linhasBaseEfetivas]);
  const [modoRotas, setModoRotas] = useState(false);
  // Local escolhido na busca do mapa, antes de ativar Rotas: pino e
  // card no mapa; tracar rota leva esse destino para o painel.
  const [localMapa, setLocalMapa] = useState<LugarBusca | null>(null);
  const [destinoInicialRotas, setDestinoInicialRotas] = useState<LugarBusca | null>(null);
  // Pedido das Rotinas para abrir o modo rotas: criar limpo ou
  // startar preenchido e buscando. A chave do painel muda a cada
  // pedido para ele remontar com as pontas novas.
  const [pedidoRotas, setPedidoRotas] = useState<PedidoRotasMapa | null>(null);
  const [locaisBuscados, setLocaisBuscados] = useState<LugarBusca[]>([]);
  const [desenhoRota, setDesenhoRota] = useState<{ linhas: LinhaParaMostrar[];
    pernas: PernaDesenho[];
    apenasProximos: boolean }>({ linhas: [], pernas: [], apenasProximos: true });
  const assinaturaDesenhoRotaRef = useRef("");
  const rodoviariasVisiveis = useMemo(() => linhasSelecionadasFiltradas.filter((linha) => linha.ativa && !ehFerroviaria(linha)),
    [linhasSelecionadasFiltradas]);
  // Linhas da rota entram na assinatura realtime mesmo sem estarem
  // selecionadas no mapa: sem isso o veiculo da rota nunca chegava.
  const linhasRealtimeMapa = useMemo(() => {
    const base = rodoviariasVisiveis.map((l) => ({ linhaId: l.linhaId, linhaCodigo: l.linhaCodigo, modal: l.modal }));
    if (!modoRotas) return base;
    const vistas = new Set(base.map((l) => `${l.modal}:${l.linhaCodigo}`));
    for (const perna of desenhoRota.pernas) {
      if (!["onibus", "brt", "vlt", "barca"].includes(perna.modal)) continue;
      const chave = `${perna.modal}:${perna.codigo}`;
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      base.push({ linhaId: `rota:${chave}`, linhaCodigo: perna.codigo, modal: perna.modal as any });
    }
    return base;
  }, [rodoviariasVisiveis, modoRotas, desenhoRota.pernas]);
  const {
    itinerariosPorId,
    estruturasRealtimePorVersao,
    garantirItinerario,
    estadosItinerarios,
    tentarNovamenteItinerarios,
    removerItinerario,
    getVeiculosPorCodigo,
    veiculos,
  } = useMobilidadeRio({ enabled: telaAtiva, linhasRealtime: linhasRealtimeMapa });
  const physicalVehicles = usePhysicalPresence(telaAtiva);
  const [terminalPresence,setTerminalPresence]=useState<TerminalPresence[]>([]);
  const physicalVehiclesVisible = useMemo(() => {
    // Keep validated positive evidence available to the map's timestamp arbitrator.
    // Operational objects and arrival/ETA collections remain unchanged.
    return physicalVehicles.filter(v => {
      const order=v.originalVehicleId.trim().toUpperCase();
      const operational=veiculos.find(op => op.runtime==='rodoviario' && op.tipoRota===v.modal
        && op.codigoVeiculoOuTrem?.trim().toUpperCase()===(v.modal==='brt'&&!order.startsWith('BRT-')?'BRT-'+order:order));
      return !operational || (operational.linhaId===v.lineId
        && Date.parse(v.physicalAt)>Date.parse(operational.atualizadoEm||''));
    });
  }, [physicalVehicles, veiculos]);
  const physicalVehiclesMapa = useMemo(() => !linhaFoco ? physicalVehiclesVisible
    : physicalVehiclesVisible.filter((veiculo) => veiculo.modal === linhaFoco.modal
      && (veiculo.lineId === linhaFoco.linhaId
        || veiculo.serviceCode === linhaFoco.linhaCodigo)),
  [linhaFoco, physicalVehiclesVisible]);

  // ─── Modal ativo do mapa ──────────────────────────────────────────────────
  const [modais, setModais] = useState<ModalTransporteDto[]>([]);


  const modalAlteradoPeloUsuario = useRef(false);
  const categoriaAlteradaPeloUsuario = useRef(false);
  const [modalHidratado, setModalHidratado] = useState(false);
  useEffect(() => {
    let ativo = true;
    setModais([
      { id: "onibus", nome: "Ônibus" },
      { id: "brt", nome: "BRT" },
      { id: "trem", nome: "Trem" },
    ]);
    carregarModalSelecionado().then((salvo) => {
      if (!ativo) return;
      if (!modalAlteradoPeloUsuario.current && (salvo === "onibus" || salvo === "brt" || salvo === "trem" || salvo === "metro" || salvo === "vlt" || salvo === "barca"))
        setNormalModal(salvo);
      if (!categoriaAlteradaPeloUsuario.current && (salvo === "onibus" || salvo === "brt" || salvo === "trem" || salvo === "metro" || salvo === "vlt" || salvo === "barca"))
        setSearchCategory(salvo);
      setModalHidratado(true);
    });
    return () => { ativo = false; };
  }, []);
  useEffect(() => {
    let ativo = true;
    buscarModais().then((catalogo) => {
      if (!ativo) return;
      for (const extra of [{ id: "vlt", nome: "VLT" }, { id: "metro", nome: "Metrô" }, { id: "barca", nome: "Barcas" }] as const)
        if (catalogo.some((modal) => categoriaLinhaV2({ modal: modal.nome, tipoRota: "" }) === extra.id))
          setModais((prev) => prev.some((modal) => modal.id === extra.id) ? prev : [...prev, extra]);
    }).catch((erro) => console.warn("Catálogo de modais temporariamente indisponível", erro));
    return () => { ativo = false; };
  }, []);
  useEffect(() => {
    for (const extra of [{ id: "vlt", nome: "VLT" }, { id: "metro", nome: "Metrô" }, { id: "barca", nome: "Barcas" }] as const)
      if (normalModal === extra.id || favoritasConfiguradas.some((linha) => linha.modal === extra.id))
        setModais((prev) => prev.some((modal) => modal.id === extra.id) ? prev : [...prev, extra]);
  }, [normalModal, favoritasConfiguradas]);

  useEffect(() => {
    if (modalHidratado) void salvarModalSelecionado(normalModal);
  }, [modalHidratado, normalModal]);

  // ─── Localização ──────────────────────────────────────────────────────────

  const mapRef = useRef<MapaOSMRef>(null);
  const [location, setLocation] = useState<LocationObject | null>(null);
  const [initialMapReady, setInitialMapReady] = useState(false);
  const initialLocationApplied = useRef(false);
  useEffect(() => {
    if (!initialMapReady || !tutorial.initialLocation || initialLocationApplied.current) return;
    initialLocationApplied.current = true;
    setLocation(tutorial.initialLocation);

  }, [initialMapReady, tutorial.initialLocation]);
  useEffect(() => {
    if (tutorial.initialLocationPending) return;
    let live = true;
    void (async () => {
      if (!(await getForegroundPermissionsAsync()).granted) return;
      const anterior = await getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 100 }).catch(() => null);
      if (live && anterior) setLocation(anterior);
      const atual = await getCurrentPositionAsync();
      if (live) setLocation(atual);
    })().catch(() => {});
    return () => { live = false; };
  }, [tutorial.initialLocationPending]);
  const [paradaSelecionada, setParadaSelecionada] = useState<Parada | null>(
    null,
  );
  // Card com o nome da parada no mapa. Ele e separado da folha de
  // proximos veiculos: fechar a folha mantem o card, e o card so sai
  // tocando no mapa ou em outra coisa, como um veiculo.
  const [paradaCard, setParadaCard] = useState<Parada | null>(null);
  const [paradaExpandida, setParadaExpandida] = useState(false);
  // Modo de escolha da parada do Radar Programado: banner no mapa e
  // confirmacao na folha da parada; cancelar nao muda nada.
  const [pedidoEscolhaParada, setPedidoEscolhaParada] =
    useState<PedidoEscolhaParada | null>(null);
  // Paradas com o mesmo nome vindas da busca: as setas da folha
  // percorrem a lista sem fechar a escolha nem perder o rascunho.
  const [homonimasEscolha, setHomonimasEscolha] =
    useState<{ paradas: ParadaProxima[]; indice: number } | null>(null);
  useEffect(() => assinarEscolhaParadaProgramacao(setPedidoEscolhaParada), []);
  const encerrarEscolhaParada = useCallback((parada: Parada | null) => {
    const retorno = pedidoEscolhaParada?.rotaRetorno;
    setParadaSelecionada(null);
    setParadaExpandida(false);
    setHomonimasEscolha(null);
    if (parada) confirmarEscolhaParadaProgramacao(parada);
    else cancelarEscolhaParadaProgramacao();
    if (retorno && retorno !== "/") router.navigate(retorno as never);
  }, [pedidoEscolhaParada]);
  const [radarOpenRequest, setRadarOpenRequest] = useState(0);
  const radarOpenRequestSequence = useRef(0);
  const confirmarAberturaRadar = useCallback((request: number) => {
    setRadarOpenRequest((current) => current === request ? 0 : current);
  }, []);
  const nativeProbeEnabled = Platform.OS === "android"
    && Constants.expoConfig?.extra?.nativeNotificationProbe === true
    && Constants.expoConfig?.android?.package === "com.guilhermedesales.nononto.nativeprobe";
  const [nativeProbeSession, setNativeProbeSession] = useState<{ id: string; paradaId: string } | null>(null);
  const nativeProbeSessionRef = useRef<{ id: string; paradaId: string } | null>(null);
  const nativeProbeStartingRef = useRef(false);
  const [nativeProbeStarting, setNativeProbeStarting] = useState(false);
  const nativeProbePayloadRef = useRef<string | null>(null);
  const nativeProbeRevisionRef = useRef(0);
  const nativeProbeReceivedAtRef = useRef<number | null>(null);

  const solicitarLocalizacao = useCallback(async () => {
    if (tutorial.initialLocationPending) return;
    try {
      const { granted } = await requestForegroundPermissionsAsync();
      if (!granted) { mostrarToast({ tipo: 'neutro', titulo: 'Localização desativada', descricao: 'Autorize a localização nas configurações do aparelho para centralizar o mapa.' }); return; }
      const loc = await getCurrentPositionAsync();
      setLocation(loc);
      mapRef.current?.fitToCoordinates([loc.coords]);
    } catch { mostrarToast({ tipo: 'erro', titulo: 'Localização indisponível', descricao: 'Não foi possível obter sua posição. Tente novamente.' }); }
  }, [tutorial.initialLocationPending]);

  const normalizarNome = useCallback((valor: string) => {
    return valor
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }, []);

  const corRamalTrem = useCallback(
    (nomeExibicao: string) => {
      const n = normalizarNome(nomeExibicao).replace(/\s+/g, "_");
      for (const [ramal, cor] of Object.entries(CORES_RAMAIS_TREM)) {
        if (n.includes(ramal)) return cor;
      }
      return null;
    },
    [normalizarNome],
  );

  useUserLocationWatch(telaAtiva && Boolean(location), setLocation);

  // ─── Busca ────────────────────────────────────────────────────────────────

  const [opcoesBusca, setOpcoesBusca] = useState<OpcaoBusca[]>([]);
  const [busca, setBusca] = useState("");
  const [pedidoBuscaImediata, setPedidoBuscaImediata] = useState(0);
  const buscaImediataRef = useRef(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [menuModalBuscaAberto, setMenuModalBuscaAberto] = useState(false);
  const [containerAberto, setContainerAberto] = useState(false);
  const adicionarLinhaPendenteRef = useRef(false);
  const [pedidoFocoBusca, setPedidoFocoBusca] = useState(0);
  const selecionandoBuscaRef = useRef(false);
  const [sugestoesBusca, setSugestoesBusca] = useState<string[]>([]);
  const [historicoBusca, setHistoricoBusca] = useState<SearchHistoryItem[]>([]);
  const [carregandoBusca, setCarregandoBusca] = useState(false);
  const [erroBusca, setErroBusca] = useState(false);
  const [paradasProximas, setParadasProximas] = useState<ParadaProxima[]>([]);
  const [paradasBuscadas, setParadasBuscadas] = useState<ParadaProxima[]>([]);
  const [carregandoParadasBuscadas, setCarregandoParadasBuscadas] = useState(false);
  const [erroParadasBuscadas, setErroParadasBuscadas] = useState(false);
  const confirmarBusca = useCallback(() => {
    buscaImediataRef.current = true;
    setPedidoBuscaImediata((pedido) => pedido + 1);
  }, []);

  const fecharBusca = useCallback(() => {
    setBusca("");
    setOpcoesBusca([]);
    setCarregandoBusca(false);
    setErroBusca(false);
    setBuscaAberta(false);
    Keyboard.dismiss();
  }, []);
  const alternarModoRotas = useCallback(() => {
    setModoRotas((atual) => {
      if (!atual) { setPedidoRotas(null); fecharBusca(); setContainerAberto(false); setParadaSelecionada(null); setLinhaFoco(null);
        mapRef.current?.limparPois(); mapRef.current?.limparPoi(); mapRef.current?.fecharCardParada();
        if (location?.coords) mapRef.current?.fitToCoordinates([
          { latitude: location.coords.latitude + 0.09, longitude: location.coords.longitude + 0.09 },
          { latitude: location.coords.latitude - 0.09, longitude: location.coords.longitude - 0.09 }]);
      } else { setDestinoInicialRotas(null); setPedidoRotas(null); assinaturaDesenhoRotaRef.current = "";
        setDesenhoRota({ linhas: [], pernas: [], apenasProximos: true });
        mapRef.current?.definirPaddingInferior(0); }
      return !atual;
    });
  }, [fecharBusca, location]);
  const escolherLocalMapa = useCallback((local: LugarBusca) => {
    selecionandoBuscaRef.current = true;
    fecharBusca();
    setLocalMapa(local);
    setParadaSelecionada(null); setParadaCard(null);
    mapRef.current?.fecharCardParada();
    setTimeout(() => mapRef.current?.focarVeiculo({
      latitude: local.latitude, longitude: local.longitude, zoom: 16,
    }), 250);
    selecionandoBuscaRef.current = false;
  }, [fecharBusca]);
  const tracarRotaParaLocal = useCallback(() => {
    if (!localMapa) return;
    setPedidoRotas(null);
    setDestinoInicialRotas(localMapa);
    setLocalMapa(null);
    fecharBusca(); setContainerAberto(false); setParadaSelecionada(null); setLinhaFoco(null);
    mapRef.current?.limparPois(); mapRef.current?.limparPoi(); mapRef.current?.fecharCardParada();
    setModoRotas(true);
  }, [localMapa, fecharBusca]);
  // Rotinas pedem o modo rotas por fora do mapa: consumir na hora
  // para remontar a aba nao reabrir pedido antigo.
  useEffect(() => assinarAberturaRotas((pedido) => {
    if (!pedido) return;
    consumirPedidoRotas();
    setPedidoRotas(pedido);
    setDestinoInicialRotas(null);
    setLocalMapa(null);
    fecharBusca(); setContainerAberto(false); setParadaSelecionada(null); setLinhaFoco(null);
    mapRef.current?.limparPois(); mapRef.current?.limparPoi(); mapRef.current?.fecharCardParada();
    setModoRotas(true);
  }), [fecharBusca]);
  const buscarOutroLocal = useCallback(() => {
    setLocalMapa(null);
    setPedidoFocoBusca((pedido) => pedido + 1);
  }, []);
  // Callbacks estaveis para o memo da BuscaMapa nao ser anulado a cada
  // tick de GPS/snapshot/relogio que re-renderiza esta tela.
  const interagirTutorial = tutorial.interact;
  const aoDigitarBusca = useCallback((value: string) => {
    setBusca(value);
    interagirTutorial();
  }, [interagirTutorial]);
  const aoFocarBusca = useCallback(() => {
    setBuscaAberta(true);
    interagirTutorial();
  }, [interagirTutorial]);

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidHide", () => {
      void carregarModoTecladoPesquisa().then((modo) => {
        if (modo !== "sistema") return;
        requestAnimationFrame(() => {
          if (tutorial.step !== 'search' && !transportSearchStep(tutorial.step) && deveFecharBuscaAoOcultarTeclado(selecionandoBuscaRef.current)) fecharBusca();
        });
      });
    });
    return () => subscription.remove();
  }, [fecharBusca, tutorial.step]);

  useEffect(() => {
    let active = true;
    setOpcoesBusca([]);
    buscarSugestoesBusca(searchCategory).then((values) => {
      if (active) setSugestoesBusca(values);
    });
    return () => { active = false; };
  }, [searchCategory]);
  useEffect(() => { carregarHistoricoBusca().then(setHistoricoBusca); }, [buscaAberta]);
  // Contexto local sincrono: recentes e favoritos aparecem ao focar e a cada
  // tecla, antes da rede responder; resultados nao repetem as secoes locais.
  const contextoBusca = useMemo(() => montarContextoBusca({
    historico: historicoBusca, favoritos: favoritos.linhas,
    categoria: searchCategory, query: busca, resultados: opcoesBusca,
  }), [historicoBusca, favoritos.linhas, searchCategory, busca, opcoesBusca]);
  const mostrarParadasProximas = buscaAberta && !busca.trim() ? paradasProximas : [];
  const totalContextoBusca = contextoBusca.recentes.length
    + contextoBusca.favoritos.length + contextoBusca.resultados.length
    + mostrarParadasProximas.length + paradasBuscadas.length + locaisBuscados.length;

  // Paradas perto do usuario so no contexto inicial (busca vazia e aberta).
  const paradasProximasChaveRef = useRef("");
  useEffect(() => {
    if (!buscaAberta || busca.trim() || !location?.coords) return;
    const { latitude, longitude } = location.coords;
    const chave = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
    if (paradasProximasChaveRef.current === chave) return;
    paradasProximasChaveRef.current = chave;
    const controller = new AbortController();
    buscarParadasProximas(latitude, longitude, 800, controller.signal)
      .then((paradas) => { if (!controller.signal.aborted) setParadasProximas(paradas); })
      .catch(() => { paradasProximasChaveRef.current = ""; });
    return () => controller.abort();
  }, [buscaAberta, busca, location]);

  // No modo de escolha a busca tambem procura parada pelo nome: a busca
  // comum so conhece linhas, e quem esta escolhendo procura a parada.
  useEffect(() => {
    if (!pedidoEscolhaParada || !busca.trim()) {
      setParadasBuscadas([]);
      setCarregandoParadasBuscadas(false);
      setErroParadasBuscadas(false);
      return;
    }
    setCarregandoParadasBuscadas(true);
    setErroParadasBuscadas(false);
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const pagina = await buscarParadasProgramacao(busca, 1, controller.signal);
        if (controller.signal.aborted) return;
        setParadasBuscadas((pagina.itens ?? []).map((parada) => ({
          paradaId: parada.id,
          nome: parada.nome,
          latitude: parada.latitude,
          longitude: parada.longitude,
          modais: [...new Set((parada.modais ?? [])
            .map((modal) => categoriaModalV2(modal.nome))
            .filter((modal): modal is NonNullable<typeof modal> => Boolean(modal)))],
          linhas: (parada.linhas ?? []).map((linha) => ({
            linhaId: linha.id, codigo: linha.codigo,
          })),
        })));
      } catch {
        if (!controller.signal.aborted) setErroParadasBuscadas(true);
      } finally {
        if (!controller.signal.aborted) setCarregandoParadasBuscadas(false);
      }
    }, 300);
    return () => { controller.abort(); clearTimeout(id); };
  }, [pedidoEscolhaParada, busca, pedidoBuscaImediata]);

  // Locais na busca do mapa: mesma busca de lugares das Rotas, para
  // achar o destino antes de ativar o modo Rotas.
  useEffect(() => {
    if (pedidoEscolhaParada || busca.trim().length < 2) { setLocaisBuscados([]); return; }
    let ativo = true;
    const id = setTimeout(() => {
      buscarLugares(busca.trim()).then((locais) => { if (ativo) setLocaisBuscados(locais.slice(0, 6)); })
        .catch(() => { if (ativo) setLocaisBuscados([]); });
    }, 350);
    return () => { ativo = false; clearTimeout(id); };
  }, [busca, pedidoEscolhaParada]);

  // Linhas que o usuario observa: selecionadas ativas e favoritas
  // ativas. Parada com alguma delas vem primeiro nos resultados e na
  // navegacao entre homonimas, com selo proprio.
  const paradasBuscadasClassificadas = useMemo(() => {
    const observadas = new Set(
      [...linhasSelecionadas, ...favoritasConfiguradas]
        .filter((linha) => linha.ativa)
        .map((linha) => linha.linhaId),
    );
    return classificarParadasEscolha(paradasBuscadas, observadas);
  }, [paradasBuscadas, linhasSelecionadas, favoritasConfiguradas]);

  useEffect(() => {
    const atrasoBusca = buscaImediataRef.current ? 0 : 300;
    buscaImediataRef.current = false;
    if (!busca.trim()) {
      setOpcoesBusca([]);
      setCarregandoBusca(false);
      setErroBusca(false);
      return;
    }
    // Buscando desde a tecla, nao so quando a rede sai: sem isso o aviso
    // de "nenhum resultado" aparecia durante o atraso e a linha chegava
    // 1-2s depois (ex.: tocar em SN/SV no teclado virtual).
    setCarregandoBusca(true);
    setErroBusca(false);
    // Termo repetido: lista do cache na hora, rede confirma por tras.
    const chaveCache = chaveCacheBusca(searchCategory, busca);
    const emCache = cacheBuscaCompartilhado.get(chaveCache);
    if (emCache) setOpcoesBusca(emCache);
    let active = true;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      if (active) { setCarregandoBusca(true); setErroBusca(false); }
      try {
        const opcoes = await buscarOpcoesPorNome(
          busca,
          1,
          20,
          searchCategory ?? undefined,
          controller.signal,
        );
        if (active) {
          cacheBuscaCompartilhado.set(chaveCache, opcoes);
          setOpcoesBusca(opcoes);
        }
      } catch (err) {
        // Erro de rede nao limpa o que ja esta na tela.
        if (active && !controller.signal.aborted) setErroBusca(true);
      } finally { if (active) setCarregandoBusca(false); }
    }, atrasoBusca);
    return () => { active = false; controller.abort(); clearTimeout(id); };
  }, [busca, searchCategory, pedidoBuscaImediata]);

  // ─── Linhas selecionadas ──────────────────────────────────────────────────

  const terminalRadarEnabled=telaAtiva&&(linhaFoco ? linhaFoco.modal==='onibus'
    : viewMode==='favoritos'||normalModal==='onibus');
  const terminalCatalog=useTerminalRadarCatalog(terminalRadarEnabled&&!!location);
  const radarLines=useMemo(()=>mergeTerminalRadarLines(linhasSelecionadasFiltradas,terminalCatalog),[linhasSelecionadasFiltradas,terminalCatalog]);
  const radarItineraries=useMemo(()=>({...itinerariosPorId,...terminalCatalog.itineraries}),[itinerariosPorId,terminalCatalog]);
  const radarConsultado = useRadarParada({ linhas: radarLines, modal: linhaFoco?.modal ?? (viewMode === "favoritos" ? "todos" : normalModal),
    paradaVisualizada: paradaSelecionada,
    itinerarios: radarItineraries, realtime: estruturasRealtimePorVersao,
    local: location?.coords ?? null,
    enabled: telaAtiva && !buscaAberta && !containerAberto });

  useEffect(() => {
    let ativo = true;
    carregarLinhasSalvas().then((salvas) => {
      if (!ativo) return;
      if (Array.isArray(salvas) && salvas.length > 0)
        setLinhasSelecionadas(salvas);
      setLinhasHidratadas(true);
    });
    return () => {
      ativo = false;
    };
  }, []);

  const obterParadasLinha = useCallback(
    (linha: LinhaSelecionadaInfo) => {
      const itinerario = itinerariosPorId[linha.linhaId];
      if (!itinerario) return [] as Parada[];
      const sentidos = [...new Set(itinerario.padroesV2?.map((p) => p.sentidoId) ?? [])];
      const sentidoId = linha.modoSentido === "ida" ? sentidos[0]
        : linha.modoSentido === "volta" ? sentidos[1] : undefined;
      if (linha.modoSentido !== "ambos" && !sentidoId) return [] as Parada[];
      const padroes = sentidoId
        ? itinerario.padroesV2?.filter((p) => p.sentidoId === sentidoId) ?? []
        : itinerario.padroesV2 ?? [];
      return padroes.flatMap((p) => p.paradas);
    },
    [itinerariosPorId],
  );

  useEffect(() => {
    if (linhasHidratadas) salvarLinhas(linhasSelecionadas);
  }, [linhasHidratadas, linhasSelecionadas]);

  useEffect(() => {
    linhasSelecionadasFiltradas.filter((l) => l.ativa).forEach((l) => {
      garantirItinerario(l.linhaId, l.linhaCodigo, l.modal, l.mostrarParadas);
    });
  }, [linhasSelecionadasFiltradas, garantirItinerario]);

  const selecionarOpcao = useCallback(
    async (opcao: OpcaoBusca) => {
      const { linha, nomeExibicao } = opcao;
      if (!linha?.id) { selecionandoBuscaRef.current = false; return; }
      const linhaCodigo = linha.codigo || linha.nome;
      const modal = categoriaLinhaV2({
        tipoRota: linha.tipoRota ?? "",
        modal: linha.modal ?? "",
      }) as ModalApiTransporte;
      if (!linhasSelecionadas.some(l => l.linhaId === linha.id) && limiteDoModalAtingido(linhasSelecionadas, modal)) {
        selecionandoBuscaRef.current = false;
        fecharBusca();
        mostrarToast({ tipo: 'neutro', titulo: 'Limite de linhas', descricao: `Você já tem ${MAX_LINHAS_POR_MODAL} linhas neste modal. Remova uma para selecionar outra.` }); return;
      }
      focoRequestRef.current += 1;
      setLinhaFoco(null);
      mapRef.current?.fecharCardParada();
      setParadaCard(null);
      tutorial.setLineId(linha.id);
      // A linha escolhida precisa estar na visao do mapa, mesmo vindo de
      // Todos ou Favoritos; sem isso a camera voava para uma rota filtrada.
      setViewMode('normal'); setNormalModal(modal);
      registrarSelecaoBusca(linha, modal).then(setHistoricoBusca);

      setLinhasSelecionadas((prev) => {
        if (
          prev.some((l) => l.linhaId === linha.id) ||
          limiteDoModalAtingido(prev, modal)
        ) {
          return prev;
        }
        const cor =
          modal === "trem"
            ? (corRamalTrem(nomeExibicao) ??
              gerarCorAleatoria(prev.map((l) => l.cor)))
            : gerarCorAleatoria(prev.map((l) => l.cor));
        return [
          ...prev,
          {
            linhaId: linha.id,
            linhaCodigo,
            nomeExibicao,
            subtitulo: opcao.displaySubtitle,
            modal,
            cor,
            ativa: true,
            modoSentido: "ambos",
            mostrarParadas: true,
          },
        ];
      });

      // The line is accepted now; network latency must not hold the tutorial open.
      fecharBusca();
      tutorial.setRouteAvailable(false);
      tutorial.advance('selected');
      try {
        const itinerario = await garantirItinerario(
          linha.id,
          linhaCodigo,
          modal,
          false,
        );
        if (
          itinerario &&
          (itinerario.segmentos[0]?.length ?? 0) > 1 &&
          mapRef.current?.fitToCoordinates
        ) {
          tutorial.setRouteAvailable(true);
          const coordenadas = itinerario.segmentos[0].map(
            ([latitude, longitude]) => ({
              latitude,
              longitude,
            }),
          );
          setTimeout(() => mapRef.current?.fitToCoordinates(coordenadas), 350);
        }
      } catch (err) {
        console.error("Erro ao buscar itinerário após seleção:", err);
      } finally {
        selecionandoBuscaRef.current = false;

      }
    },
    [fecharBusca, garantirItinerario, corRamalTrem, linhasSelecionadas, tutorial.advance, tutorial.step, tutorial.setRouteAvailable, tutorial.setLineId],
  );

  const removerLinha = useCallback(
    (linhaId: string) => {
      const linha = linhasSelecionadas.find((l) => l.linhaId === linhaId);
      if (linha && !favoritos.linhas.some((item) => item.linhaId === linhaId)) removerItinerario(linhaId, linha.linhaCodigo);
      setLinhasSelecionadas((prev) =>
        prev.filter((l) => l.linhaId !== linhaId),
      );
      if (linha) mostrarToast({ tipo: "neutro",
        titulo: `${apresentarIdentidadeLinha({ codigo: linha.linhaCodigo, nome: linha.subtitulo || linha.nomeExibicao, modal: linha.modal }).titulo} removida da lista` });
    },
    [linhasSelecionadas, removerItinerario, favoritos.linhas],
  );

  const atualizarConfiguracao = useCallback((id: string, alterar: (linha: LinhaSelecionadaInfo) => LinhaSelecionadaInfo) => {
    if (linhasSelecionadas.some((linha) => linha.linhaId === id)) {
      setLinhasSelecionadas((prev) => prev.map((linha) => linha.linhaId === id ? alterar(linha) : linha));
    } else {
      const base = favoritasConfiguradas.find((linha) => linha.linhaId === id);
      if (base) setTemporarias((prev) => ({ ...prev, [id]: alterar(prev[id] ?? base) }));
    }
  }, [linhasSelecionadas, favoritasConfiguradas]);
  const toggleAtiva = useCallback((id: string) => atualizarConfiguracao(id, (linha) => ({ ...linha, ativa: !linha.ativa })), [atualizarConfiguracao]);
  const toggleSentido = useCallback((id: string) => atualizarConfiguracao(id, (linha) => ({ ...linha, modoSentido: PROXIMO_SENTIDO[linha.modoSentido] })), [atualizarConfiguracao]);
  const selecionarSentido = useCallback((id: string, modoSentido: ModoSentido) => atualizarConfiguracao(id, (linha) => ({ ...linha, modoSentido })), [atualizarConfiguracao]);
  const toggleParadas = useCallback((id: string) => atualizarConfiguracao(id, (linha) => ({ ...linha, mostrarParadas: !linha.mostrarParadas })), [atualizarConfiguracao]);
  const atualizarCorLinha = useCallback((id: string, cor: string) => atualizarConfiguracao(id, (linha) => ({ ...linha, cor })), [atualizarConfiguracao]);
  const favoritasNoMapa = useMemo(() => favoritasVisiveis(favoritasConfiguradas, escolhaFavoritas),
    [favoritasConfiguradas, escolhaFavoritas]);
  // Referencias estaveis: Set/array novos a cada render anulavam o memo
  // do painel de linhas e da busca, que re-renderizavam a cada fix de GPS.
  const favoritasVisiveisIds = useMemo(
    () => new Set(favoritasNoMapa.map((linha) => linha.linhaId)),
    [favoritasNoMapa]);
  const modaisBusca = useMemo(() => [{ id: "todos", nome: "Todos" }, ...modais], [modais]);
  const escolherVisibilidadeFavorita = useCallback((id: string) => {
    const ids = favoritasNoMapa.map((linha) => linha.linhaId);
    if (ids.includes(id)) setEscolhaFavoritas(ids.filter((item) => item !== id));
    else if (ids.length < LIMITE_FAVORITAS_VISIVEIS) setEscolhaFavoritas([...ids, id]);
    else mostrarToast({ tipo: "neutro", titulo: "Limite de favoritas visíveis", descricao: "Oculte uma linha para mostrar outra. Seus favoritos serão preservados." });
  }, [favoritasNoMapa]);
  const adicionarFavoritaSelecionadas = useCallback((id: string) => {
    const linha = favoritasConfiguradas.find((item) => item.linhaId === id);
    if (!linha || linhasSelecionadas.some((item) => item.linhaId === id)) return;
    if (limiteDoModalAtingido(linhasSelecionadas, linha.modal)) {
      mostrarToast({ tipo: "neutro", titulo: "Limite de linhas", descricao: `Você já tem ${MAX_LINHAS_POR_MODAL} linhas neste modal. Remova uma para adicionar outra.` }); return;
    }
    setLinhasSelecionadas((prev) => prev.some((item) => item.linhaId === id) || limiteDoModalAtingido(prev, linha.modal)
      ? prev : [...prev, { ...linha }]);
  }, [favoritasConfiguradas, linhasSelecionadas]);
  const toggleContainer = useCallback(() => {
    adicionarLinhaPendenteRef.current = false;
    setContainerAberto((p) => !p);
  }, []);
  const selecionarModalPainel = useCallback((id: string) => {
    focoRequestRef.current += 1;
    setLinhaFoco(null);
    if (id === "favoritos") {
      if (viewMode === "favoritos") return;
      categoriaAlteradaPeloUsuario.current = true;
      setViewMode("favoritos"); setSearchCategory("todos"); return;
    }
    if (id === "onibus" || id === "brt" || id === "trem" || id === "metro" || id === "vlt" || id === "barca") {
      modalAlteradoPeloUsuario.current = true;
      setViewMode("normal"); setNormalModal(id);
      // Sair de Favoritos restaura o mapa sem reescrever a categoria escolhida na busca.
      if (viewMode === "normal") { categoriaAlteradaPeloUsuario.current = true; setSearchCategory(id); }
    }
  }, [viewMode]);
  const selecionarCategoriaBusca = useCallback((id: string) => {
    if (id !== "todos" && id !== "onibus" && id !== "brt" && id !== "trem" && id !== "metro" && id !== "vlt" && id !== "barca") return;
    focoRequestRef.current += 1;
    setLinhaFoco(null);
    categoriaAlteradaPeloUsuario.current = true;
    setSearchCategory(id);
    tutorial.filterSelected(id);
    if (viewMode === "normal" && id !== "todos") {
      modalAlteradoPeloUsuario.current = true; setNormalModal(id);
    }
  }, [viewMode, tutorial.filterSelected]);

  const adicionarLinha = useCallback(() => {
    if (limiteDoModalAtingido(linhasSelecionadas, normalModal)) {
      mostrarToast({ tipo: "neutro", titulo: "Limite de linhas", descricao: `Você pode selecionar até ${MAX_LINHAS_POR_MODAL} linhas por modal. Remova uma deste modal para adicionar outra.` });
      return;
    }
    // A busca conserva sua categoria independente da visualização.
    adicionarLinhaPendenteRef.current = true;
    setBuscaAberta(false);
    setContainerAberto(false);
  }, [linhasSelecionadas, normalModal]);

  const aoRecolherLinhas = useCallback(() => {
    if (!adicionarLinhaPendenteRef.current) return;
    adicionarLinhaPendenteRef.current = false;
    setPedidoFocoBusca((pedido) => pedido + 1);
    setBuscaAberta(true);
  }, []);

  // ─── Paradas ──────────────────────────────────────────────────────────────

  const modalRadar = linhaFoco?.modal ?? (viewMode === "favoritos" ? "todos" : normalModal);
  const contextoDetalhe = paradaSelecionada ? radarConsultado.parada : null;
  const paradaSelecionadaId = paradaSelecionada?.paradaId;
  const contextoDetalheId = contextoDetalhe?.parada.paradaId;
  const consultaDetalhe = radarConsultado;
  const scopedTerminalPresence=useTerminalRadarPresence(terminalCatalog,contextoDetalhe??radarConsultado.parada,
    terminalRadarEnabled&&!buscaAberta&&!containerAberto&&(!radarConsultado.foraContexto||!!contextoDetalhe)
      &&(contextoDetalhe?consultaDetalhe.foreground:radarConsultado.foreground),contextoDetalhe?consultaDetalhe.eventos:radarConsultado.eventos);
  const radarTerminalPresence=useMemo(()=>mergeTerminalEvidence(terminalPresence,scopedTerminalPresence),[terminalPresence,scopedTerminalPresence]);
  const acompanhamento = useRadarEspera({
    paradaAberta: paradaSelecionada ?? (radarConsultado.manual ? radarConsultado.parada?.parada : null),
    // Visualizar detalhes não transfere o alvo; selecionar no próprio Radar, sim.
    selecaoDeliberada: !paradaSelecionada && radarConsultado.manual,
    veiculosObservados: __DEV__ ? veiculos.flatMap(v => v.linhaId && v.codigoVeiculoOuTrem
      ? [{ linhaId: v.linhaId, veiculoId: v.codigoVeiculoOuTrem }] : []) : undefined,
    parada: paradaSelecionada ? contextoDetalhe : radarConsultado.foraContexto ? null : radarConsultado.parada,
    consulta: paradaSelecionada ? consultaDetalhe : radarConsultado,
    modal: modalRadar, linhas: linhasSelecionadasFiltradas,
    itinerarios: { ...terminalCatalog.itineraries, ...itinerariosPorId },
    realtime: estruturasRealtimePorVersao, presencasFisicas: radarTerminalPresence,
    suprimirNotificacaoLocal: nativeProbeEnabled && nativeProbeSession != null,
  });
  const nativeProbePresentation = useMemo(() => {
    const previa = acompanhamento.previa;
    if (!nativeProbeEnabled || !paradaSelecionadaId || !contextoDetalheId || !consultaDetalhe.foreground
      || !consultaDetalhe.temResposta || ["pausado", "indisponivel"].includes(consultaDetalhe.statusConsulta)
      || !previa || previa.contexto.paradaId !== paradaSelecionadaId
      || contextoDetalheId !== paradaSelecionadaId) return null;
    return adaptarPreviaRadarNativa(previa, acompanhamento.preferencias.prioritarias);
  }, [nativeProbeEnabled, paradaSelecionadaId, contextoDetalheId,
    consultaDetalhe.foreground, consultaDetalhe.temResposta, consultaDetalhe.statusConsulta,
    acompanhamento.previa, acompanhamento.preferencias.prioritarias]);
  const nativeProbePayload = nativeProbePresentation ? JSON.stringify(nativeProbePresentation) : null;
  const iniciarNativeProbe = useCallback(async () => {
    const stopId = paradaSelecionada?.paradaId;
    if (!telaAtiva || AppState.currentState !== "active" || !nativeProbePresentation || !nativeProbePayload || !stopId || nativeProbeStartingRef.current) return;
    nativeProbeStartingRef.current = true;
    setNativeProbeStarting(true);
    const session = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, paradaId: stopId };
    try {
      const { iniciarNotificacaoRadarNativa } = await import("@/src/services/notificacaoNativaTeste");
      if (!await iniciarNotificacaoRadarNativa(session.id, nativeProbePresentation)) {
        mostrarToast({ tipo: "neutro", titulo: "Notificação indisponível", descricao: "Autorize notificações e tente novamente." });
        return;
      }
      if (!telaAtiva || AppState.currentState !== "active") {
        const { encerrarNotificacaoRadarNativa } = await import("@/src/services/notificacaoNativaTeste");
        await encerrarNotificacaoRadarNativa(session.id);
        return;
      }
      nativeProbeSessionRef.current = session;
      nativeProbePayloadRef.current = nativeProbePayload;
      nativeProbeRevisionRef.current = 0;
      nativeProbeReceivedAtRef.current = consultaDetalhe.recebidoEm;
      setNativeProbeSession(session);
    } catch (error) {
      console.error(`[RadarNativeProbe:${session.id}] falha ao iniciar sessão real`, error);
      mostrarToast({ titulo: "Falha no teste", descricao: "Não foi possível iniciar a notificação com dados do Radar." });
    } finally {
      nativeProbeStartingRef.current = false;
      setNativeProbeStarting(false);
    }
  }, [nativeProbePresentation, nativeProbePayload, paradaSelecionada?.paradaId, consultaDetalhe.recebidoEm, telaAtiva]);

  const liberarNativeProbe = useCallback((sessionId: string) => {
    if (nativeProbeSessionRef.current?.id !== sessionId) return;
    nativeProbeSessionRef.current = null;
    nativeProbePayloadRef.current = null;
    nativeProbeReceivedAtRef.current = null;
    setNativeProbeSession(null);
  }, []);
  const encerrarNativeProbe = useCallback(async (sessionId?: string) => {
    const session = nativeProbeSessionRef.current;
    if (!session || (sessionId != null && session.id !== sessionId)) return;
    liberarNativeProbe(session.id);
    try {
      const { encerrarNotificacaoRadarNativa } = await import("@/src/services/notificacaoNativaTeste");
      await encerrarNotificacaoRadarNativa(session.id);
    } catch (error) {
      console.error(`[RadarNativeProbe:${session.id}] falha ao encerrar sessão`, error);
    }
  }, [liberarNativeProbe]);
  const sincronizarNativeProbe = useCallback(async () => {
    const session = nativeProbeSessionRef.current;
    if (!session) return;
    try {
      const { notificacaoRadarNativaAtiva } = await import("@/src/services/notificacaoNativaTeste");
      const ativa = await notificacaoRadarNativaAtiva(session.id);
      if (!ativa) liberarNativeProbe(session.id);
    } catch (error) {
      console.error(`[RadarNativeProbe:${session.id}] falha ao consultar sessão`, error);
    }
  }, [liberarNativeProbe]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void sincronizarNativeProbe();
      else void encerrarNativeProbe();
    });
    return () => subscription.remove();
  }, [encerrarNativeProbe, sincronizarNativeProbe]);
  useEffect(() => {
    if (telaAtiva) void sincronizarNativeProbe();
    else void encerrarNativeProbe();
  }, [telaAtiva, encerrarNativeProbe, sincronizarNativeProbe]);

  useEffect(() => {
    const session = nativeProbeSession;
    if (!session || !telaAtiva || !consultaDetalhe.foreground) return;
    const encerrar = () => {
      void encerrarNativeProbe(session.id);
    };
    if (!paradaSelecionadaId || paradaSelecionadaId !== session.paradaId || !nativeProbePayload) {
      encerrar();
      return;
    }
    if (nativeProbePayload === nativeProbePayloadRef.current
      && consultaDetalhe.recebidoEm === nativeProbeReceivedAtRef.current) return;
    let vigente = true;
    const revision = ++nativeProbeRevisionRef.current;
    void import("@/src/services/notificacaoNativaTeste").then(({ atualizarNotificacaoRadarNativa }) =>
      atualizarNotificacaoRadarNativa(session.id, revision, JSON.parse(nativeProbePayload))).then((atualizada) => {
        if (!vigente || nativeProbeSessionRef.current?.id !== session.id) return;
        if (atualizada) {
          nativeProbePayloadRef.current = nativeProbePayload;
          nativeProbeReceivedAtRef.current = consultaDetalhe.recebidoEm;
        }
        else {
          liberarNativeProbe(session.id);
        }
      }).catch((error: unknown) => {
        if (!vigente) return;
        console.error(`[RadarNativeProbe:${session.id}] falha ao atualizar notificação`, error);
        encerrar();
      });
    return () => { vigente = false; };
  }, [nativeProbeSession, nativeProbePayload, consultaDetalhe.recebidoEm, telaAtiva,
    encerrarNativeProbe, liberarNativeProbe,
    consultaDetalhe.foreground, paradaSelecionadaId]);
  const radar = { ...radarConsultado, previaNotificacao: acompanhamento.previa };
  const linhasNaParada = useMemo<LinhaParadaInfo[]>(() => {
    const idsLinhasDetalhe = new Set(contextoDetalhe?.vinculos.map((item) => item.linhaId) ?? []);
    return radarLines.filter((item) => item.ativa
      && idsLinhasDetalhe.has(item.linhaId)).map((item) => ({
        linhaId: item.linhaId, codigo: item.linhaCodigo, nomeExibicao: item.nomeExibicao,
        cor: item.cor, ativa: item.ativa,
      }));
  }, [radarLines, contextoDetalhe]);

  const sentidosPorLinha = useMemo(() => {
    const mapa: Record<string, { ida?: string; volta?: string }> = {};
    Object.keys(itinerariosPorId).forEach((linhaId) => {
      const itinerario = itinerariosPorId[linhaId];
      if (!itinerario?.itinerarioSentidoMap) return;
      const nomes = [...new Map(
        (itinerario?.padroesV2 ?? []).map((p) => [p.sentidoId, p.sentidoNome]),
      ).values()];
      const ida = nomes[0];
      const volta = nomes[1];
      if (ida || volta) mapa[linhaId] = { ida, volta };
    });
    return mapa;
  }, [itinerariosPorId]);

  // ─── Dados para o mapa ────────────────────────────────────────────────────

  const tutorialPanelWasOpen = useRef(false);
  useEffect(() => {
    if ((tutorial.step !== "search" && !transportSearchStep(tutorial.step)) || !telaAtiva) return;
    setBuscaAberta(true);
    setPedidoFocoBusca((pedido) => pedido + 1);
  }, [tutorial.step, telaAtiva]);
  useEffect(() => {
    if (tutorial.step || pedidoEscolhaParada) {
      focoRequestRef.current += 1;
      setLinhaFoco(null);
    }
  }, [tutorial.step, pedidoEscolhaParada]);
  useEffect(() => {
    const open = linePanelStep(tutorial.step) && Boolean(tutorial.lineContext);
    if (tutorial.step || tutorialPanelWasOpen.current) {
      setContainerAberto(open); if (tutorial.step !== "stopDetails" && tutorial.chapter !== 5 && tutorial.step !== "linesDone") setParadaSelecionada(null);
      if (tutorial.step !== 'search' && tutorial.chapter !== 6) fecharBusca();
    }
    tutorialPanelWasOpen.current = open;
  }, [tutorial.step, tutorial.lineContext?.lineId, fecharBusca]);
  useEffect(() => {
    tutorial.setSearching(telaAtiva && buscaAberta);
    return () => tutorial.setSearching(false);
  }, [telaAtiva, buscaAberta, tutorial.setSearching]);
  useEffect(() => {
    if (tutorial.step === "transportMap" || tutorial.step === "journeyDone") fecharBusca();
  }, [tutorial.step, fecharBusca]);
  const exemploConsumido = useRef(0);
  useEffect(() => {
    if (!tutorial.exampleRequest || exemploConsumido.current === tutorial.exampleRequest) return;
    exemploConsumido.current = tutorial.exampleRequest;
    selecionarCategoriaBusca('onibus'); setBusca(tutorial.exampleLine?.codigo ?? '838'); setBuscaAberta(true);
  }, [tutorial.exampleRequest, tutorial.exampleLine?.codigo, selecionarCategoriaBusca]);

  const modalSelecionadoNome = normalModal;

  const ferroviariasVisiveis = useMemo(() => linhasSelecionadasFiltradas.filter((linha) => linha.ativa && ehFerroviaria(linha)),
    [linhasSelecionadasFiltradas]);
  const railLinhaIds = useMemo(() => ferroviariasVisiveis.map((linha) => linha.linhaId), [ferroviariasVisiveis]);
  const railLinhaId = useMemo(() => {
    const ativas = ferroviariasVisiveis;
    return ativas.length === 1 ? ativas[0].linhaId : undefined;
  }, [ferroviariasVisiveis]);
  const railDemoPadroes = useMemo(
    () =>
      ferroviariasVisiveis.flatMap((linha) => {
        const itinerario = itinerariosPorId[linha.linhaId];
        return (itinerario?.padroesV2 ?? []).map((p) => p.padraoVersaoId);
      }),
    [ferroviariasVisiveis, itinerariosPorId],
  );
  const railVehicles = useRailRealtime({
    enabled: telaAtiva && ferroviariasVisiveis.length > 0,
    linhaIds: railLinhaIds,
    permitirDemo: viewMode === "normal",
    linhaId: railLinhaId,
    demoPadraoVersaoIds: railDemoPadroes,
  });

  const dadosParaMapa = useMemo(
    () =>
      linhasSelecionadasFiltradas
        .filter((l) => l.ativa)
        .map((l) => {
          const itinerario = itinerariosPorId[l.linhaId];
          const segmentos = itinerario?.segmentos ?? [];

          const sentidoIds = [...new Set(itinerario?.padroesV2?.map((p) => p.sentidoId) ?? [])];
          const sentidoIdFiltro = l.modoSentido === "ida" ? sentidoIds[0]
            : l.modoSentido === "volta" ? sentidoIds[1] : undefined;
          const sentidoDisponivel = l.modoSentido === "ambos" || Boolean(sentidoIdFiltro);
          const padroesVisiveis = !sentidoDisponivel ? [] : sentidoIdFiltro
            ? itinerario?.padroesV2?.filter((p) => p.sentidoId === sentidoIdFiltro) ?? []
            : itinerario?.padroesV2 ?? [];
          const padroesVersoesVisiveis = new Set(
            padroesVisiveis.map((padrao) => padrao.padraoVersaoId),
          );

          Object.values(estruturasRealtimePorVersao)
            .filter((estrutura) => sentidoDisponivel && estrutura.linhaId === l.linhaId
              && (!sentidoIdFiltro || estrutura.sentidoId === sentidoIdFiltro))
            .forEach((estrutura) => padroesVersoesVisiveis.add(estrutura.padraoVersaoId));
          const veiculos = getVeiculosPorCodigo(
            l.linhaCodigo,
            padroesVersoesVisiveis,
            l.linhaId,
          ).filter((v) => v.presencaEstado && !v.padraoVersaoId
            ? (!v.linhaId || v.linhaId===l.linhaId) && (!sentidoIdFiltro || !v.sentidoId || v.sentidoId===sentidoIdFiltro)
            : v.linhaId === l.linhaId && (!sentidoIdFiltro || v.sentidoId === sentidoIdFiltro));
          // Escolhendo parada, os marcadores aparecem mesmo se a linha
          // estava com paradas ocultas; a configuracao salva nao muda.
          const mostrarParadas = l.mostrarParadas || Boolean(pedidoEscolhaParada);
          const paradas = mostrarParadas ? obterParadasLinha(l) : [];

          const geometriasVisiveis = padroesVisiveis.filter((padrao, index, todos) =>
            todos.findIndex((item) => item.padraoVersaoId === padrao.padraoVersaoId) === index).map((padrao) => ({
            padraoVersaoId: padrao.padraoVersaoId,
            sentidoId: padrao.sentidoId,
            sentidoNome: padrao.sentidoNome,
            coordenadas: segmentos[padrao.segmentoIndice],
          }));
          Object.values(estruturasRealtimePorVersao)
            .filter((estrutura) => sentidoDisponivel && estrutura.linhaId === l.linhaId)
            .filter((estrutura) => !sentidoIdFiltro || estrutura.sentidoId === sentidoIdFiltro)
            .forEach((estrutura) => {
              if (geometriasVisiveis.some((item) =>
                item.padraoVersaoId === estrutura.padraoVersaoId)) return;
              geometriasVisiveis.push({
                padraoVersaoId: estrutura.padraoVersaoId,
                sentidoId: estrutura.sentidoId,
                sentidoNome: rotuloSentidoPublico(estrutura),
                coordenadas: geometryForMap(estrutura.geometria.coordenadas),
              });
            });
          const itinerarioSegmentoMap = Object.fromEntries(
            geometriasVisiveis.map((item, index) => [item.padraoVersaoId, index]),
          );
          const itinerarioSentidoMap = Object.fromEntries(
            geometriasVisiveis.map((item) => [item.padraoVersaoId, item.sentidoNome]),
          );

          return {
            structureKey: [l.linhaId, l.cor, l.modoSentido, mostrarParadas,
              assinaturaEstruturalParadas(mostrarParadas, paradas),
              ...geometriasVisiveis.map((item) => item.padraoVersaoId)].join(":"),
            nome: l.nomeExibicao,
            linhaId: l.linhaId,
            descricao: l.subtitulo,
            turistica: apresentarIdentidadeLinha({ codigo: l.linhaCodigo,
              nome: l.subtitulo || l.nomeExibicao, modal: l.modal }).turistica,
            cor: l.cor,
            modal: l.modal,
            segmentos: geometriasVisiveis.map((item) => item.coordenadas),
            coordenadas: geometriasVisiveis[0]?.coordenadas ?? [],
            paradas,
            mostrarParadas,
            modoSentido: l.modoSentido,
            itinerarioSegmentoMap,
            terminaisOficiais:itinerario?.terminaisOficiais,
            paradasPorPadrao: Object.fromEntries([
              ...padroesVisiveis.map(p => [p.padraoVersaoId, p.paradas]),
              ...Object.values(estruturasRealtimePorVersao).filter(e=>e.linhaId===l.linhaId&&geometriasVisiveis.some(g=>g.padraoVersaoId===e.padraoVersaoId)).map(e=>[e.padraoVersaoId,stopsForMap(e.ocorrencias)]),
            ]),
            itinerarioSentidoMap:
              Object.keys(itinerarioSentidoMap).length > 0
                ? itinerarioSentidoMap
                : undefined,
            posicoes: veiculos.map((v) => ({
              id: v.id,
              idVisual: v.idVisual,
              presencaEstado:v.presencaEstado,
              presencaRotulo:v.presencaRotulo,
              presencaIdadeSegundos:v.presencaIdadeSegundos,
              gpsAtrasado:v.gpsAtrasado,
              runtime: v.runtime,
              ordem: v.id,
              latitude: v.latitude,
              longitude: v.longitude,
              direcao: v.direcao,
              velocidade: v.velocidade,
              velocidadeMedia: v.velocidadeMedia ?? null,
              sentidoNome:
                v.padraoVersaoId && itinerarioSentidoMap[v.padraoVersaoId]
                  ? itinerarioSentidoMap[v.padraoVersaoId]
                  : undefined,
              timestamp: v.timestamp,
              proximaParadaNome: v.proximaParadaNome ?? null,
              distanciaProximaParadaMetros:
                v.distanciaProximaParadaMetros ?? null,
              status: v.status ?? 0,
              posicaoNaRota: v.posicaoNaRota ?? null,
              comprimentoRotaMetros: v.comprimentoRotaMetros ?? null,
              linhaId: v.linhaId,
              sentidoId: v.sentidoId,
              padraoOperacionalId: v.padraoOperacionalId,
              padraoVersaoId: v.padraoVersaoId,
              proximaOcorrenciaParadaPadraoId:
                v.proximaOcorrenciaParadaPadraoId,
              tipoRota: l.modal,
              atualizadoEm: v.atualizadoEm,
              fontePosicao: v.fontePosicao,
              qualidadePosicao: v.qualidadePosicao,
            })),
          };
        }),
    [
      linhasSelecionadasFiltradas,
      itinerariosPorId,
      estruturasRealtimePorVersao,
      getVeiculosPorCodigo,
      obterParadasLinha,
      pedidoEscolhaParada,
    ],
  );

  const linhasRotaComVeiculos = useMemo(() => desenhoRota.linhas.map((linha) => {
    // Pinos de origem/destino e caminhadas nao tem perna: a ligacao
    // e pelo indice da perna na chave do tracado, nao pela posicao.
    const indicePerna = linha.structureKey?.match(/^rota:(\d+):/)?.[1];
    const perna = indicePerna == null ? undefined
      : desenhoRota.pernas.find((p) => !p.pernaVariavel && p.indicePerna === Number(indicePerna));
    if (!perna) return linha;
    // Veiculos vem do realtime assinado para a linha da rota, nao so
    // das linhas selecionadas; trem/metro nao tem posicao rodoviaria.
    // So entra quem esta no sentido da perna: sentido oposto no mapa
    // da rota so confunde. A prova vem do padrao do veiculo quando
    // conhecido; sem ele, do rumo do GPS contra o tracado da perna.
    const normalizar = (texto?: string | null) => (texto ?? "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/\bterminal\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const sentidoPerna = normalizar(perna.sentidoNome);
    const sentidoDoPadrao = new Map<string, string>();
    Object.values(estruturasRealtimePorVersao).forEach((estrutura) => {
      sentidoDoPadrao.set(estrutura.padraoVersaoId, normalizar(rotuloSentidoPublico(estrutura)));
    });
    Object.values(itinerariosPorId).forEach((itinerario) => {
      (itinerario?.padroesV2 ?? []).forEach((padrao) =>
        sentidoDoPadrao.set(padrao.padraoVersaoId, normalizar(padrao.sentidoNome)));
    });
    // Tracado de referencia do sentido: trecho antes do embarque
    // + trecho principal. Sem o antes, quem ainda vem de tras
    // caia fora do filtro de sentido por estar longe do principal.
    const geoPrincipal = (linha.coordenadas?.length ? linha.coordenadas : linha.segmentos?.[0]) ?? [];
    const geoAntes = linha.segmentosSuaves?.[0] ?? [];
    const geo = [...geoAntes, ...geoPrincipal];
    // Projecao no tracado em metros locais: distancia ao tracado,
    // rumo do trecho, posicao ao longo dele e quanto passou do
    // desembarque (fim do trecho principal).
    const projetarNoTracado = (lat: number, lng: number) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || geo.length < 2) return null;
      const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
      let acumulado = 0;
      let melhor: { dist: number; rumoTrecho: number; alemDoFim: number; posicao: number } | null = null;
      for (let i = 0; i < geo.length - 1; i++) {
        const ax = (geo[i][1] - lng) * kx, ay = (geo[i][0] - lat) * ky;
        const bx = (geo[i + 1][1] - lng) * kx, by = (geo[i + 1][0] - lat) * ky;
        const dx = bx - ax, dy = by - ay, comp2 = dx * dx + dy * dy;
        if (!comp2) continue;
        const comp = Math.sqrt(comp2);
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / comp2));
        const dist = Math.hypot(ax + dx * t, ay + dy * t);
        const rumoTrecho = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
        const alemDoFim = i === geo.length - 2 && t === 1
          ? Math.hypot(bx, by) : 0;
        if (!melhor || dist < melhor.dist)
          melhor = { dist, rumoTrecho, alemDoFim, posicao: acumulado + comp * t };
        acumulado += comp;
      }
      return melhor;
    };
    const noSentidoDaPerna = (v: ReturnType<typeof getVeiculosPorCodigo>[number]) => {
      const lat = Number(v.latitude), lng = Number(v.longitude), rumo = Number(v.direcao);
      const proj = projetarNoTracado(lat, lng);
      // Ja passou do desembarque: fora, mesmo com padrao conhecido.
      if (proj && proj.alemDoFim > 350) return false;
      const sentidoVeiculo = v.padraoVersaoId ? sentidoDoPadrao.get(v.padraoVersaoId) : undefined;
      if (sentidoPerna && sentidoVeiculo) {
        return sentidoVeiculo === sentidoPerna
          || sentidoVeiculo.includes(sentidoPerna) || sentidoPerna.includes(sentidoVeiculo);
      }
      if (!proj || proj.dist > 450) return false;
      if (!Number.isFinite(rumo)) {
        // Sem rumo nem padrao, so a proxima parada dentro da perna
        // (depois do embarque) confirma o sentido.
        const proxima = normalizar(v.proximaParadaNome);
        return Boolean(proxima) && (linha.paradas ?? []).slice(1)
          .some((parada) => normalizar(parada.nome) === proxima);
      }
      const diferenca = Math.abs(((rumo - proj.rumoTrecho + 540) % 360) - 180);
      return diferenca <= 75;
    };
    let veiculos = (["onibus", "brt", "vlt", "barca"].includes(perna.modal)
      ? getVeiculosPorCodigo(perna.codigo) : []).filter(noSentidoDaPerna);
    const embarque = linha.paradas?.[0];
    if (desenhoRota.apenasProximos && embarque) {
      // Foco em quem vem: ordena pelo que falta ao longo do
      // tracado (antes + principal) ate o embarque. Quem ainda
      // nao passou vem primeiro; quem ja passou, depois, do mais
      // perto do embarque para o mais longe. Mostra 3 vindo, ate
      // 5 quando mais estao perto do embarque, e so 2 passados.
      const posEmbarque = projetarNoTracado(embarque.latitude, embarque.longitude)?.posicao ?? 0;
      const ordenados = veiculos.map((v) => {
        const proj = projetarNoTracado(Number(v.latitude), Number(v.longitude));
        return { v, falta: proj ? posEmbarque - proj.posicao : Number.POSITIVE_INFINITY,
          reta: Math.hypot(Number(v.latitude) - embarque.latitude,
            Number(v.longitude) - embarque.longitude) };
      }).sort((a, b) => {
        const grupoA = a.falta >= -150 ? 0 : 1, grupoB = b.falta >= -150 ? 0 : 1;
        if (grupoA !== grupoB) return grupoA - grupoB;
        const ordem = grupoA === 0 ? a.falta - b.falta : b.falta - a.falta;
        return ordem || a.reta - b.reta;
      });
      veiculos = selecionarVeiculosProximos(ordenados).map((item) => item.v);
    }
    const posicoes = veiculos.map((v) => ({
      id: v.id, idVisual: v.idVisual, presencaEstado: v.presencaEstado,
      presencaRotulo: v.presencaRotulo, presencaIdadeSegundos: v.presencaIdadeSegundos,
      gpsAtrasado: v.gpsAtrasado, runtime: v.runtime, ordem: v.id,
      latitude: v.latitude, longitude: v.longitude, direcao: v.direcao,
      velocidade: v.velocidade, velocidadeMedia: v.velocidadeMedia ?? null,
      sentidoNome: perna.sentidoNome ?? undefined, timestamp: v.timestamp,
      proximaParadaNome: v.proximaParadaNome ?? null,
      distanciaProximaParadaMetros: v.distanciaProximaParadaMetros ?? null,
      status: v.status ?? 0, posicaoNaRota: v.posicaoNaRota ?? null,
      comprimentoRotaMetros: v.comprimentoRotaMetros ?? null,
      linhaId: v.linhaId, sentidoId: v.sentidoId,
      padraoOperacionalId: v.padraoOperacionalId, padraoVersaoId: v.padraoVersaoId,
      proximaOcorrenciaParadaPadraoId: v.proximaOcorrenciaParadaPadraoId,
      tipoRota: perna.modal, atualizadoEm: v.atualizadoEm,
      fontePosicao: v.fontePosicao, qualidadePosicao: v.qualidadePosicao,
    }));
    return { ...linha, posicoes };
  }), [desenhoRota, getVeiculosPorCodigo, estruturasRealtimePorVersao, itinerariosPorId]);

  // Proximidade de cada alternativa agrupada: minutos do veiculo
  // mais perto do embarque, no tempo real ja assinado acima. Sem
  // veiculo no sentido, fica fora e o painel ordena pela espera.
  const proximidadesRota = useMemo(() => {
    const resultado: Record<string, number> = {};
    for (const perna of desenhoRota.pernas) {
      if (!perna.pernaVariavel || !perna.chaveProximidade || !perna.embarque) continue;
      if (!["onibus", "brt", "vlt", "barca"].includes(perna.modal)) continue;
      const minutos = proximidadeAoEmbarque(
        { embarque: { nome: "", ...perna.embarque }, geometria: perna.geometria,
          geometriaAntesEmbarque: perna.geometriaAntesEmbarque },
        getVeiculosPorCodigo(perna.codigo));
      if (minutos != null) resultado[perna.chaveProximidade] = minutos;
    }
    return resultado;
  }, [desenhoRota.pernas, getVeiculosPorCodigo]);

  const railVehiclesVisiveis = useMemo(() => {
    const filtros = ferroviariasVisiveis
      .map((linha) => {
        const padroes = itinerariosPorId[linha.linhaId]?.padroesV2 ?? [];
        const sentidos = [...new Set(padroes.map((padrao) => padrao.sentidoId))];
        const sentidoId = linha.modoSentido === "ida" ? sentidos[0]
          : linha.modoSentido === "volta" ? sentidos[1] : undefined;
        return {
          linhaId: linha.linhaId,
          sentidoId,
          versoes: new Set(
            (linha.modoSentido !== "ambos" && !sentidoId ? [] : padroes)
              .filter((padrao) => !sentidoId || padrao.sentidoId === sentidoId)
              .map((padrao) => padrao.padraoVersaoId),
          ),
        };
      });
    return filtrarVeiculosFerroviariosVisiveis(
      railVehicles,
      filtros.filter((filtro) => filtro.versoes.size > 0).map((filtro) => ({
        linhaId: filtro.linhaId,
        sentidoId: filtro.sentidoId,
        padraoVersaoIds: filtro.versoes,
      })),
    );
  }, [railVehicles, ferroviariasVisiveis, itinerariosPorId]);

  const contextoTrens = useMemo(() => paradaSelecionada && linhasSelecionadasFiltradas.some(l => l.modal === 'trem' && l.ativa)
    ? paradaDetalhadaRadar(paradaSelecionada, linhasSelecionadasFiltradas.map(l => l.modal === 'trem' ? { ...l, modoSentido: 'ambos' as const } : l),
      viewMode === 'favoritos' ? 'todos' : normalModal, itinerariosPorId, estruturasRealtimePorVersao) : null,
  [paradaSelecionada, linhasSelecionadasFiltradas, viewMode, normalModal, itinerariosPorId, estruturasRealtimePorVersao]);
  const contextoFicha = contextoTrens ?? contextoDetalhe;
  // Granularidade de 1s: agora muda em ms a cada render e anularia os memos.
  const segundoConsulta = Math.ceil(consultaDetalhe.agora / 1000);
  const eventosFicha = useMemo(() => contextoTrens ? eventosValidosRadar(consultaDetalhe.eventosRecebidos, contextoTrens,
    consultaDetalhe.recebidoEm ?? consultaDetalhe.agora, consultaDetalhe.agora) : consultaDetalhe.eventos,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [contextoTrens, consultaDetalhe.eventosRecebidos, consultaDetalhe.recebidoEm, segundoConsulta, consultaDetalhe.eventos]);
  const metadadosRadar = radarConsultado.metadados;
  const chegadasParada = useMemo(() => chegadasDoRadar(eventosFicha, contextoFicha,
    linhasSelecionadasFiltradas, consultaDetalhe.recebidoEm, consultaDetalhe.agora,
    veiculos, railVehiclesVisiveis).map((item) => ({ ...item,
      plataforma: item.plataforma ?? (paradaSelecionada
        ? metadadosRadar[paradaSelecionada.paradaId]?.plataforma : null),
    })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [eventosFicha, contextoFicha, linhasSelecionadasFiltradas, consultaDetalhe.recebidoEm,
    segundoConsulta, veiculos, railVehiclesVisiveis, paradaSelecionada, metadadosRadar]);
  const focarEventoRadar = (evento: EventoParadaDto) => {
    const referencia = localizarVeiculoDoEvento(evento, veiculos, railVehiclesVisiveis);
    if (referencia) {
      mapRef.current?.fecharCardParada();
      setParadaCard(null);
      setParadaSelecionada(null);
      setParadaExpandida(false);
      mapRef.current?.focarVeiculo({ ...referencia, zoom: 17 });
    }
  };

  const linhasPendentes = linhasSelecionadasFiltradas.filter((linha) => linha.ativa);
  const focarVeiculoOrigem=(vehicle:TerminalPresence)=>{
    const target=terminalVehicleFocus(vehicle,Date.now());if(!target)return;
    mapRef.current?.fecharCardParada();setParadaCard(null);
    setParadaSelecionada(null);setParadaExpandida(false);
    mapRef.current?.focarVeiculo(target);
  };
  const carregandoEstruturas = !linhasHidratadas || !modalHidratado || linhasPendentes.some((linha) =>
    !estadosItinerarios[linha.linhaId] || estadosItinerarios[linha.linhaId].estado === "carregando");
  const falhaEstruturas = linhasPendentes.some((linha) => estadosItinerarios[linha.linhaId]?.estado === "erro");
  const semEstruturas = linhasPendentes.some((linha) => estadosItinerarios[linha.linhaId]?.estado === "indisponivel");
  const paradasVisiveisEscolha = dadosParaMapa.reduce(
    (total, linha) => total + (linha.paradas?.length ?? 0), 0);

  const managedTutorialLine = tutorial.chapter === 4 ? (viewMode === "favoritos" ? favoritasConfiguradas : linhasSelecionadasFiltradas).find(line => line.linhaId === tutorial.lineId) : null;
  const tutorialLine = tutorial.lineId ? dadosParaMapa.find(line => line.linhaId === tutorial.lineId) : dadosParaMapa[0];
  const tutorialContextKey = managedTutorialLine ? "manage:" + viewMode + ":" + managedTutorialLine.linhaId + ":" + managedTutorialLine.modal : tutorialLine ? `${viewMode}:${normalModal}:${tutorialLine.structureKey}` : '';
  useEffect(() => {
    if (tutorialLine && !tutorial.lineId) tutorial.setLineId(tutorialLine.linhaId);
    tutorial.setLineContext(managedTutorialLine ? {lineId: managedTutorialLine.linhaId, lineName: managedTutorialLine.nomeExibicao, modal: managedTutorialLine.modal, key: tutorialContextKey, favorites: viewMode === "favoritos"} : tutorialLine ? { lineId: tutorialLine.linhaId, lineName: tutorialLine.nome, modal: tutorialLine.modal, key: tutorialContextKey } : null);
  }, [tutorialContextKey, tutorial.lineId, tutorial.setLineId, tutorial.setLineContext]);

  useEffect(() => {
    if (tutorial.step === "stopDetails" && paradaSelecionada &&
      !tutorialLine?.paradas.some(item => item.paradaId === paradaSelecionada.paradaId)) {
      setParadaSelecionada(null);
      setParadaExpandida(false);
      tutorial.stopClosed();
    }
  }, [tutorial.step, tutorialLine, paradaSelecionada, tutorial.stopClosed]);

  const abrirLinhasMapa = useCallback(() => { adicionarLinhaPendenteRef.current = false; setContainerAberto(true); }, []);
  const onMapaPronto = useCallback(() => { setInitialMapReady(true); reportStartupReady?.(); }, [reportStartupReady]);
  const eventoTutorialMapaRef = useRef(tutorial.onMapEvent);
  eventoTutorialMapaRef.current = tutorial.onMapEvent;
  const stopTutorialRef = useRef(tutorial.stopSelected);
  stopTutorialRef.current = tutorial.stopSelected;
  const onEventoTutorialMapa = useCallback((event: TutorialMapEvent) => eventoTutorialMapaRef.current(event), []);
  const onParadaMapaPress = useCallback((parada: Parada, abrirFolha = false) => {
    setHomonimasEscolha(null);
    // Busca abre a folha direto, sem popup no mapa para manter depois.
    setParadaCard(abrirFolha && !pedidoEscolhaParada ? null : parada);
    if (abrirFolha || pedidoEscolhaParada || tutorial.step) {
      setParadaSelecionada(parada);
      setParadaExpandida(false);
    } else {
      setParadaSelecionada(null);
      setParadaExpandida(false);
    }
    if (tutorialLine?.paradas.some((item) => item.paradaId === parada.paradaId)) stopTutorialRef.current();
  }, [pedidoEscolhaParada, tutorial.step, tutorialLine]);
  const onParadaCardPress = useCallback((parada: Parada) => {
    setHomonimasEscolha(null);
    setParadaCard(parada);
    setParadaSelecionada(parada);
    setParadaExpandida(!pedidoEscolhaParada);
  }, [pedidoEscolhaParada]);
  const onParadaCardClose = useCallback((paradaId: string) => {
    setParadaCard((atual) => atual?.paradaId === paradaId ? null : atual);
    setParadaSelecionada((atual) => atual?.paradaId === paradaId ? null : atual);
    setParadaExpandida((atual) => paradaCard?.paradaId === paradaId ? false : atual);
  }, [paradaCard?.paradaId]);
  const focarLinhaDaParada = useCallback((linha: LinhaFocoParada) => {
    const existente = [...linhasSelecionadas, ...favoritasConfiguradas].find((item) =>
      linha.linhaIds.includes(item.linhaId)
      || (item.modal === linha.modal && item.linhaCodigo === linha.codigo));
    const config: LinhaSelecionadaInfo = existente
      ? { ...existente, ativa: true, modoSentido: "ambos", mostrarParadas: true }
      : {
          linhaId: linha.linhaId,
          linhaCodigo: linha.codigo || linha.nome,
          nomeExibicao: apresentarIdentidadeLinha(linha).titulo,
          subtitulo: apresentarIdentidadeLinha(linha).subtitulo,
          modal: linha.modal,
          cor: linha.modal === "trem"
            ? (corRamalTrem(linha.nome) ?? identidadeModalMapa(linha.modal).cor)
            : identidadeModalMapa(linha.modal).cor,
          ativa: true,
          modoSentido: "ambos",
          mostrarParadas: true,
        };
    const request = ++focoRequestRef.current;
    setLinhaFoco(config);
    setContainerAberto(false);
    fecharBusca();
    setParadaSelecionada(null);
    setParadaExpandida(false);
    void garantirItinerario(config.linhaId, config.linhaCodigo, config.modal, true)
      .then((itinerario) => {
        if (focoRequestRef.current !== request || !itinerario) return;
        const coordenadas = itinerario.segmentos.flatMap((segmento) =>
          segmento.map(([latitude, longitude]) => ({ latitude, longitude })));
        if (coordenadas.length > 1) mapRef.current?.fitToCoordinates(coordenadas);
      })
      .catch(() => {});
  }, [linhasSelecionadas, favoritasConfiguradas, corRamalTrem, fecharBusca, garantirItinerario]);
  const sairDoFoco = useCallback(() => {
    focoRequestRef.current += 1;
    setLinhaFoco(null);
  }, []);
  const linhaFocoNaLista = Boolean(linhaFoco && linhasSelecionadas.some((linha) =>
    linha.linhaId === linhaFoco.linhaId
    || (linha.modal === linhaFoco.modal && linha.linhaCodigo === linhaFoco.linhaCodigo)));
  const adicionarLinhaFoco = useCallback(() => {
    if (!linhaFoco) return;
    if (linhaFocoNaLista) { sairDoFoco(); return; }
    if (limiteDoModalAtingido(linhasSelecionadas, linhaFoco.modal)) {
      mostrarToast({ tipo: "neutro", titulo: "Limite de linhas",
        descricao: `Você já tem ${MAX_LINHAS_POR_MODAL} linhas neste modal. Remova uma para adicionar outra.` });
      return;
    }
    setLinhasSelecionadas((prev) => prev.some((linha) => linha.linhaId === linhaFoco.linhaId)
      || limiteDoModalAtingido(prev, linhaFoco.modal) ? prev : [...prev, { ...linhaFoco }]);
    setViewMode("normal");
    setNormalModal(linhaFoco.modal);
    sairDoFoco();
    mostrarToast({ tipo: "sucesso", titulo: `${apresentarIdentidadeLinha({ codigo: linhaFoco.linhaCodigo, nome: linhaFoco.subtitulo || linhaFoco.nomeExibicao, modal: linhaFoco.modal }).titulo} adicionada à lista` });
  }, [linhaFoco, linhaFocoNaLista, linhasSelecionadas, sairDoFoco]);
  const irParaHomonima = useCallback((delta: number) => {
    if (!homonimasEscolha) return;
    const indice = homonimasEscolha.indice + delta;
    const parada = homonimasEscolha.paradas[indice];
    if (!parada) return;
    setHomonimasEscolha({ ...homonimasEscolha, indice });
    setParadaSelecionada({
      paradaId: parada.paradaId, nome: parada.nome,
      latitude: parada.latitude, longitude: parada.longitude,
      ordem: 0, posicaoLinha: 0, distanciaMetros: parada.distanciaMetros,
    });
    mapRef.current?.focarVeiculo({
      latitude: parada.latitude, longitude: parada.longitude, zoom: 17,
    });
  }, [homonimasEscolha]);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <View onLayout={(event) => {
      const altura = Math.floor(event.nativeEvent.layout.height);
      setAlturaAreaMapa((anterior) => anterior === altura ? anterior : altura);
    }} style={{ flex: 1, backgroundColor: cores.fundoApp }}>
      <MapaOSM
        onTerminalVehiclesChange={setTerminalPresence}
        onReady={onMapaPronto}
        ref={mapRef}
        tutorialRequest={tutorial.mapRequest}
        onTutorialEvent={onEventoTutorialMapa}
        location={location}
        linhasParaMostrar={modoRotas ? linhasRotaComVeiculos : localMapa ? [...dadosParaMapa, {
          nome: localMapa.nome, cor: "#EF4444", segmentos: [],
          coordenadas: [[localMapa.latitude, localMapa.longitude]],
          structureKey: `local-mapa:${localMapa.latitude.toFixed(5)},${localMapa.longitude.toFixed(5)}`,
          mostrarParadas: true,
          paradas: [{ paradaId: "local-mapa", nome: localMapa.nome, ordem: 0,
            latitude: localMapa.latitude, longitude: localMapa.longitude, posicaoLinha: 0,
            destaqueRota: "final" as const }],
        }] : dadosParaMapa}
        railVehicles={modoRotas ? [] : railVehiclesVisiveis}
        physicalVehicles={modoRotas ? [] : physicalVehiclesMapa}
        darkMode={temaAtual === "escuro"}
        onStopPress={onParadaMapaPress}
        onStopCardPress={onParadaCardPress}
        onStopCardClose={onParadaCardClose}
        posicaoCreditoMapa={preferenciaLateralidade === "canhoto" ? "acima-navbar-direita" : "acima-navbar"}
      />

      {!modoRotas && <BuscaMapa value={busca} onChangeText={aoDigitarBusca} onClose={fecharBusca}
        onConfirm={confirmarBusca}
        active={buscaAberta} focusRequest={pedidoFocoBusca} onFocus={aoFocarBusca}
        modais={modaisBusca} modalSelecionadoId={searchCategory}
        onSelecionarModal={selecionarCategoriaBusca} onMenuAbertoChange={setMenuModalBuscaAberto}
        placeholderSuggestions={sugestoesBusca} />}
      {!modoRotas && <View style={{ position: "absolute", top: insets.top + 64, right: 12, zIndex: 20 }}><BotaoReporteFlutuante tamanho={40} /></View>}
      {modoRotas && <RotasPainel key={pedidoRotas?.id ?? "rotas"} localizacao={location?.coords ?? null} aoFechar={alternarModoRotas}
        aoAjustarFolha={(altura) => mapRef.current?.definirPaddingInferior(
          // Teto de 48% da area do mapa: padding maior que a faixa
          // visivel faz o fitBounds bater no zoom minimo e deslocar
          // o centro para o oceano (mapa azul vazio).
          altura > 0 ? Math.min(altura + alturaTotalNavBar(insets.bottom),
            (alturaAreaMapa ?? 0) > 0 ? (alturaAreaMapa ?? 0) * 0.48 : altura) : 0)}
        proximidades={proximidadesRota} destinoInicial={destinoInicialRotas} pedidoInicial={pedidoRotas}
        aoDesenhar={(linhas, pontos, pernas, apenasProximos, enquadrar) => {
          // Mesmo desenho nao remonta o estado: proximidade nova
          // nao pode virar ciclo painel -> mapa -> painel.
          const assinatura = JSON.stringify([apenasProximos,
            linhas.map((l) => [l.structureKey, l.paradas?.length ?? 0]),
            pernas.map((p) => [p.modal, p.codigo, p.chaveProximidade ?? "", p.indicePerna ?? -1, p.geometriaAntesEmbarque?.length ?? 0])]);
          if (assinatura !== assinaturaDesenhoRotaRef.current) {
            assinaturaDesenhoRotaRef.current = assinatura;
            setDesenhoRota({ linhas, pernas, apenasProximos });
          }
          if (enquadrar && linhas.length && pontos.length)
            setTimeout(() => mapRef.current?.fitToCoordinates(pontos), 300);
        }} />}
      {pedidoEscolhaParada && !paradaSelecionada && !buscaAberta && (
        <View style={{ position: "absolute", top: insets.top + 64, left: 12, right: 12,
          zIndex: 21, padding: 12, borderRadius: 16, backgroundColor: cores.fundoPainel,
          borderWidth: 1, borderColor: cores.bordaSuave,
          flexDirection: "row", alignItems: "center", gap: 10 }}>
          {carregandoEstruturas && paradasVisiveisEscolha === 0 && (
            <ActivityIndicator size="small" color={cores.textoPrimario} />
          )}
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 14, fontWeight: "700", color: cores.textoPrimario }}>
            {carregandoEstruturas && paradasVisiveisEscolha === 0
              ? "Carregando paradas no mapa…"
              : falhaEstruturas && paradasVisiveisEscolha === 0
              ? "Não foi possível carregar as paradas. Busque pelo nome ou tente de novo."
              : paradasVisiveisEscolha === 0
              ? "Nenhuma parada visível aqui. Busque pelo nome ou aproxime o mapa."
              : "Toque numa parada para acompanhar no Radar Programado"}
          </Text>
          {falhaEstruturas && paradasVisiveisEscolha === 0 && (
            <Pressable onPress={tentarNovamenteItinerarios}
              accessibilityRole="button" accessibilityLabel="Tentar carregar as paradas novamente"
              style={{ minHeight: 48, paddingHorizontal: 10, justifyContent: "center" }}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: cores.textoPrimario }}>Tentar de novo</Text>
            </Pressable>
          )}
          <Pressable onPress={() => encerrarEscolhaParada(null)}
            accessibilityRole="button" accessibilityLabel="Cancelar escolha da parada"
            style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 12,
              backgroundColor: cores.fundoSecundario, justifyContent: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: cores.textoPrimario }}>Cancelar</Text>
          </Pressable>
        </View>
      )}
      {buscaAberta && (
        <TutorialTarget kind="results" enabled={!menuModalBuscaAberto && (totalContextoBusca > 0 || carregandoBusca)} pointerEvents={menuModalBuscaAberto ? "none" : "auto"}
          style={{ position: "absolute", top: insets.top + 64, left: 12, right: 12, zIndex: 20,
          opacity: menuModalBuscaAberto ? 0 : 1,
          borderRadius: 18, overflow: "hidden", backgroundColor: cores.fundoCard,
          borderWidth: 0, shadowColor: "#000", shadowOpacity: 0.14,
          shadowRadius: 12, elevation: 8 }}>
          {(totalContextoBusca > 0 || carregandoBusca || busca.trim().length > 0) &&
            <SearchSections embedded
              // Teto pela area livre acima do teclado virtual (~300dp):
              // sem isso o fim da lista ficava atras do painel em tela baixa.
              maxHeight={(tutorial.step === 'search' || transportSearchStep(tutorial.step)) ? Math.max(100, (alturaAreaMapa ?? 600) - insets.top - (tutorial.example ? 260 : 220)) : Math.min(400, Math.max(160, (alturaAreaMapa ?? 800) - insets.top - 364))}
              recentes={contextoBusca.recentes} favoritosItens={contextoBusca.favoritos}
              paradasProximas={mostrarParadasProximas}
              paradasBuscadas={pedidoEscolhaParada ? paradasBuscadasClassificadas : []}
              modoEscolhaParada={Boolean(pedidoEscolhaParada)}
              onSelectParada={(parada) => {
                selecionandoBuscaRef.current = true;
                fecharBusca();
                onParadaMapaPress({
                  paradaId: parada.paradaId, nome: parada.nome,
                  latitude: parada.latitude, longitude: parada.longitude,
                  ordem: 0, posicaoLinha: 0, distanciaMetros: parada.distanciaMetros,
                }, true);
                setHomonimasEscolha(pedidoEscolhaParada
                  ? paradasComMesmoNome(paradasBuscadasClassificadas, parada)
                  : null);
                mapRef.current?.focarVeiculo({
                  latitude: parada.latitude, longitude: parada.longitude, zoom: 17,
                });
                selecionandoBuscaRef.current = false;
              }}
              locais={pedidoEscolhaParada ? [] : locaisBuscados}
              onSelectLocal={escolherLocalMapa}
              resultados={contextoBusca.resultados}
              carregando={carregandoBusca || carregandoParadasBuscadas}
              termo={busca} erro={erroBusca || erroParadasBuscadas} onTentarNovamente={confirmarBusca}
              onLimpar={() => setBusca("")}
              onSelectionStart={() => { selecionandoBuscaRef.current = true; }}
              onSelect={selecionarOpcao} />}
        </TutorialTarget>
      )}
      {!pedidoEscolhaParada && !buscaAberta && !menuModalBuscaAberto && !containerAberto && !paradaSelecionada &&
        !(viewMode === "favoritos" && favoritasConfiguradas.filter((linha) => linha.ativa).length > LIMITE_FAVORITAS_VISIVEIS) &&
        (carregandoEstruturas || falhaEstruturas || semEstruturas) && (
        <View style={{ position: "absolute", top: insets.top + 64, left: 12, right: 12,
          zIndex: 19, padding: 10, borderRadius: 12, backgroundColor: cores.fundoPainel,
          flexDirection: "row", alignItems: "center", gap: 8 }}>
          {carregandoEstruturas && <ActivityIndicator size="small" color={cores.textoPrimario} />}
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 13, color: cores.textoPrimario }}>
            {carregandoEstruturas
              ? (!linhasHidratadas || !modalHidratado ? "Carregando linhas salvas…" : "Carregando rota…")
              : falhaEstruturas
              ? "Itinerários temporariamente indisponíveis. Suas linhas foram preservadas."
              : "Há linhas sem percursos publicados disponíveis."}
          </Text>
          {falhaEstruturas && <Pressable onPress={tentarNovamenteItinerarios} accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: cores.textoPrimario, fontSize: 12 }}>Tentar novamente</Text>
          </Pressable>}
        </View>
      )}
      {viewMode === "favoritos" && favoritasConfiguradas.filter((linha) => linha.ativa).length > LIMITE_FAVORITAS_VISIVEIS
        && !containerAberto && !buscaAberta && !paradaSelecionada && <Pressable
          accessibilityRole="button" accessibilityLabel="Escolher favoritas visíveis"
          onPress={() => setContainerAberto(true)}
          style={{ position: "absolute", top: insets.top + 64, left: 12, right: 12, zIndex: 19,
            minHeight: 44, padding: 10, borderRadius: 12, backgroundColor: cores.fundoPainel }}>
          <Text style={{ fontSize: 12, color: cores.textoPrimario }}>
            Escolha até 10 favoritas para o mapa · {favoritasNoMapa.length}/10 visíveis
          </Text>
        </Pressable>}
      {!modoRotas && localMapa && !buscaAberta && (
        <View style={{ position: "absolute", left: 12, right: 12, zIndex: 22,
          bottom: alturaTotalNavBar(insets.bottom) + 12, padding: 14, borderRadius: 18,
          backgroundColor: cores.fundoCard, shadowColor: "#000", shadowOpacity: 0.16,
          shadowRadius: 14, elevation: 10, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={{ color: cores.textoPrimario, fontSize: 17, fontWeight: "800" }}>{localMapa.nome}</Text>
              <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 13 }}>
                {[localMapa.detalhe, localMapa.tipo].filter(Boolean).join(" · ") || "Local no mapa"}
              </Text>
            </View>
            <Pressable onPress={() => setLocalMapa(null)} accessibilityRole="button"
              accessibilityLabel="Fechar local" style={{ minWidth: 44, minHeight: 44,
              alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: cores.textoSecundario, fontSize: 20 }}>×</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable onPress={tracarRotaParaLocal} accessibilityRole="button"
              accessibilityLabel={`Traçar rota para ${localMapa.nome}`}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: "center",
                justifyContent: "center", backgroundColor: cores.textoPrimario }}>
              <Text style={{ color: cores.fundoCard, fontSize: 15, fontWeight: "800" }}>Traçar rota</Text>
            </Pressable>
            <Pressable onPress={buscarOutroLocal} accessibilityRole="button"
              accessibilityLabel="Buscar outro local"
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: "center",
                justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 15, fontWeight: "800" }}>Outro local</Text>
            </Pressable>
          </View>
        </View>
      )}
      {!linhaFoco && <MapControls
        radarBottom={radarControlsBottom}
        lateralidade={preferenciaLateralidade}
        modalAtivo={viewMode === "favoritos" ? "favoritos" : modalSelecionadoNome}
        temLocalizacao={Boolean(location?.coords)}
        onRequestLocation={solicitarLocalizacao}
        mapRef={mapRef}
        onOpenLines={abrirLinhasMapa}
        modoRotas={modoRotas}
        onToggleRotas={alternarModoRotas}
        disabled={!modoRotas && (Boolean(paradaSelecionada) || containerAberto || buscaAberta)}
      />}
      <LinhasContainer
        visualizacaoFavoritos={viewMode === "favoritos"}
        favoritasConfiguradas={favoritasConfiguradas}
        favoritasVisiveisIds={favoritasVisiveisIds}
        aoEscolherVisibilidadeFavorita={escolherVisibilidadeFavorita}
        aoAdicionarFavorita={adicionarFavoritaSelecionadas}
        todasLinhasSelecionadas={linhasSelecionadas}
        linhasSelecionadas={linhasBaseEfetivas}
        aoRemoverLinha={removerLinha}
        aoToggleAtiva={toggleAtiva}
        aoToggleSentido={toggleSentido}
        aoSelecionarSentido={selecionarSentido}
        aoToggleParadas={toggleParadas}
        aoAtualizarCor={atualizarCorLinha}
        sentidosPorLinha={sentidosPorLinha}
        aberto={containerAberto}
        aoToggleAberto={toggleContainer}
        modalAtivo={viewMode === "favoritos" ? "favoritos" : modalSelecionadoNome}
        mostrarBotaoToggle={false}
        opcoesModal={modais}
        modalSelecionadoId={viewMode === "favoritos" ? "favoritos" : normalModal}
        aoSelecionarModal={selecionarModalPainel}
        aoAdicionarLinha={adicionarLinha}
        aoFocarLinha={(linha) => {
          // Foco rapido da lista usa o mesmo modo foco da busca/parada:
          // so esta linha no mapa, sem desligar as outras da lista.
          focoRequestRef.current += 1;
          setLinhaFoco({ ...linha, ativa: true });
          setContainerAberto(false);
        }}
        aoRecolher={aoRecolherLinhas}
        limiteLinhasAtingido={limiteDoModalAtingido(linhasSelecionadas, normalModal)}
      />

      {linhaFoco && !containerAberto && (() => {
        const identidade = identidadeModalMapa(linhaFoco.modal);
        const IconeFoco = identidade.Icon;
        return <View style={{ position: "absolute", left: 12, right: 12,
          bottom: alturaTotalNavBar(insets.bottom) + 34, zIndex: 34,
          padding: 14, borderRadius: 20, borderWidth: 1, borderColor: cores.bordaSuave,
          backgroundColor: cores.fundoPainel, shadowColor: cores.sombra,
          shadowOpacity: temaAtual === "escuro" ? 0.3 : 0.14, shadowRadius: 14,
          elevation: 10, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
            <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: "center",
              justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
              <IconeFoco size={21} color={temaAtual === "escuro" ? identidade.cor : identidade.texto} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                <Text numberOfLines={1} style={{ flexShrink: 1, color: cores.textoPrimario, fontSize: 16, fontWeight: "800" }}>
                  {apresentarIdentidadeLinha({ codigo: linhaFoco.linhaCodigo, nome: linhaFoco.subtitulo || linhaFoco.nomeExibicao, modal: linhaFoco.modal }).titulo}
                </Text>
                {apresentarIdentidadeLinha({ codigo: linhaFoco.linhaCodigo, nome: linhaFoco.subtitulo || linhaFoco.nomeExibicao, modal: linhaFoco.modal }).turistica && <SeloTuristica />}
              </View>
              <TextoDeslizante
                texto={apresentarIdentidadeLinha({ codigo: linhaFoco.linhaCodigo, nome: linhaFoco.subtitulo || linhaFoco.nomeExibicao, modal: linhaFoco.modal }).subtitulo}
                style={{ color: cores.textoSecundario, fontSize: 12 }}
              />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2,
                alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3,
                backgroundColor: cores.fundoSecundario }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: linhaFoco.cor }} />
                <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "700" }}>
                  Foco nesta linha · as outras estão escondidas
                </Text>
              </View>
            </View>
            <BotaoFechar rotulo="Sair do modo foco" tamanho={36} onPress={sairDoFoco} />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PressablePadrao semEscala
              accessibilityRole="button"
              accessibilityLabel={linhaFocoNaLista ? "Sair do foco e ver todas as linhas" : "Adicionar linha à lista normal"}
              onPress={linhaFocoNaLista ? sairDoFoco : adicionarLinhaFoco}
              style={{ flex: 1, minHeight: 48, borderRadius: 14, flexDirection: "row",
                alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12,
                backgroundColor: cores.fundoPrimario }}>
              <Text style={{ color: cores.textoSobrePrimario, fontSize: 13, fontWeight: "800" }}>
                {linhaFocoNaLista ? "Ver todas as linhas" : "Adicionar à lista"}
              </Text>
            </PressablePadrao>
            <PressablePadrao semEscala accessibilityRole="button"
              accessibilityLabel="Trocar a linha em foco" onPress={abrirLinhasMapa}
              style={{ minHeight: 48, borderRadius: 14, alignItems: "center",
                justifyContent: "center", paddingHorizontal: 16,
                backgroundColor: cores.fundoSecundario }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: "800" }}>
                Trocar linha
              </Text>
            </PressablePadrao>
          </View>
        </View>;
      })()}
      <RadarParada bloqueadoPeloTutorial={radarBlocked(tutorial.step)} viewportHeight={alturaAreaMapa} onControlsBottomChange={atualizarPosicaoControlesRadar} radar={radar} linhas={linhasSelecionadasFiltradas} modal={modalRadar}
        acompanhamento={acompanhamento}
        abrirRadarSolicitacao={radarOpenRequest}
        onAberturaRadarConcluida={confirmarAberturaRadar}
        terminalPresence={radarTerminalPresence}
        onTerminalVehicle={focarVeiculoOrigem}
        physicalVehicles={physicalVehiclesMapa}
        lateralidade={preferenciaLateralidade}
        visivel={telaAtiva && !modoRotas && !linhaFoco && !buscaAberta && !menuModalBuscaAberto && !containerAberto && (!paradaSelecionada || tutorial.chapter === 5)}
        localizavel={(evento) => localizarVeiculoDoEvento(evento, veiculos, railVehiclesVisiveis) != null}
        onEvento={focarEventoRadar}
        onVerTodos={() => {
          if (!radar.parada || radar.foraContexto) return;
          setParadaSelecionada(radar.parada.parada);
          setParadaExpandida(true);
        }} />
      <ParadaSheet
        reduzirMovimento={Boolean(tutorial.step) && tutorial.reducedMotion}
        agora={consultaDetalhe.agora}
        vinculos={contextoFicha?.vinculos}
        terminalPresence={radarTerminalPresence}
        onTerminalVehicle={focarVeiculoOrigem}
        physicalVehicles={physicalVehiclesMapa}
        physicalModal={modalRadar}
        visivel={!modoRotas && !!paradaSelecionada && tutorial.chapter !== 5}
        parada={paradaSelecionada}
        linhas={linhasNaParada}
        chegadas={chegadasParada}
        carregandoChegadas={consultaDetalhe.carregando}
        erroChegadas={consultaDetalhe.erro}
        atualizadoEm={consultaDetalhe.atualizadoEm}
        statusConsulta={consultaDetalhe.statusConsulta}
        nativeProbeEnabled={nativeProbeEnabled}
        nativeProbeReady={nativeProbePresentation != null}
        nativeProbeActive={nativeProbeSession?.paradaId === paradaSelecionada?.paradaId}
        nativeProbeStarting={nativeProbeStarting}
        onStartNativeProbe={iniciarNativeProbe}
        contextoIndisponivel={Boolean(paradaSelecionada && !contextoDetalhe)}
        onRecuperarContexto={() => {
          setHomonimasEscolha(null);
          setParadaSelecionada(null);
          setParadaExpandida(false);
          radar.selecaoAutomatica();
        }}
        onMonitorarRadar={!tutorial.step && contextoDetalhe && !radarConsultado.foraContexto ? () => {
          radarConsultado.selecionar(contextoDetalhe);
          setParadaSelecionada(null);
          setParadaExpandida(false);
          const request = ++radarOpenRequestSequence.current;
          setRadarOpenRequest(request);
        } : undefined}
        onAtualizar={consultaDetalhe.atualizar}
        onFocarVeiculo={(chegada) => {
          const evento = consultaDetalhe.eventosPorId.get(chegada.id);
          if (evento) focarEventoRadar(evento);
        }}
        onFocarLinha={!pedidoEscolhaParada && !tutorial.step ? focarLinhaDaParada : undefined}
        onConfirmarEscolhaParada={pedidoEscolhaParada && paradaSelecionada
          ? () => encerrarEscolhaParada(paradaSelecionada)
          : undefined}
        onCancelarEscolhaParada={pedidoEscolhaParada
          ? () => encerrarEscolhaParada(null)
          : undefined}
        navegacaoHomonimas={pedidoEscolhaParada && homonimasEscolha
          && paradaSelecionada?.paradaId
            === homonimasEscolha.paradas[homonimasEscolha.indice]?.paradaId
          ? {
              indice: homonimasEscolha.indice,
              total: homonimasEscolha.paradas.length,
              descricao: descricaoParadaEscolha(
                homonimasEscolha.paradas[homonimasEscolha.indice]),
              onAnterior: () => irParaHomonima(-1),
              onProxima: () => irParaHomonima(1),
            }
          : undefined}
        expandido={paradaExpandida}
        onToggleExpandir={() => setParadaExpandida((p) => !p)}
        onFechar={() => {
          tutorial.stopClosed();
          setHomonimasEscolha(null);
          setParadaSelecionada(null);
          setParadaExpandida(false);
        }}
      />
    </View>
  );
};

export default Home;
