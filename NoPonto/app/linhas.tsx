import { useUserLocationWatch } from '@/src/hooks/useUserLocationWatch';import { useTutorial } from "@/src/components/tutorial/TutorialProvider";
import Skeleton from "@/src/components/ui/Skeleton";
import { registrarAberturaLinha } from "@/src/features/conquistas/acoesConquistas";
import SkeletonMapa from "@/src/components/ui/SkeletonMapa";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { FormularioReporte } from "@/src/components/FormularioReporte";
import { AvaliacoesLinhaParada } from "@/src/components/AvaliacoesSecao";
import SecaoRecolhivel from "@/src/components/ui/SecaoRecolhivel";
import { ALTURA_NAVBAR, alturaTotalNavBar } from "@/src/constants/navegacao";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";
import { CORES_RAMAIS_TREM } from "@/src/constants/coresRamalTrem";
import { ROAD_PRESENCE_ENABLED } from '@/src/services/roadPresence';
import EstadoFavoritos from "@/src/components/estadoFavoritos";
import { useFavoritos } from "@/src/hooks/useFavoritos";
import InputBusca from "@/src/components/inputBusca";
import Chegada from "@/src/components/linhasComponents/chegada";
import GradeHorarios from "@/src/components/linhasComponents/gradeHorarios";
import TecladoPesquisa from "@/src/components/linhasComponents/TecladoPesquisa"; // [TECLADO]
import LocalButton from "@/src/components/mapaComponents/localButton";
import SelectTransporte from "@/src/components/linhasComponents/selectTransporte";
import Tarifas from "@/src/components/linhasComponents/tarifas";
import FrequenciaMovimento, { type ResumoRapidoLinha } from "@/src/components/linhasComponents/frequenciaMovimento";
import { FREQUENCIA_LINHA_ENABLED } from "@/src/services/frequencia";
import type { ChegadaParadaInfo } from "@/src/components/mapaComponents/paradaSheet";
import MapaOSM from "@/src/components/mapOSM/mapOSM";
import { MapaOSMRef } from "@/src/components/mapOSM/types";
import { chegadasDoRadar } from "@/src/services/apresentacaoRadar";
import { localizarVeiculoDoEvento } from "@/src/services/eventosParada";
import { buscarIntervaloLinha } from "@/src/services/intervaloLinha";
import {
  distanciaGeografica,
  escolherParadaObservadaLinha,
  type ParadaRadar,
} from "@/src/services/radarParada";
import {
  agruparOpcoesSentido,
  opcaoSentidoDoPercurso,
  type OpcaoEmbarqueLinha,
} from "@/src/services/opcoesSentidoLinha";
import { useConsultaEventosParada } from "@/src/hooks/useConsultaEventosParada";
import type { LinhaSelecionadaInfo } from "@/src/hooks/useMobilidadeRio";
import SearchSections from "@/src/components/searchSections";
import Select from "@/src/components/select";
import { useMobilidadeRio } from "@/src/hooks/useMobilidadeRio";
import { useTema } from "@/src/hooks/useTema";
import {
  buscarOpcoesPorNome,
  buscarSugestoesBusca,
} from "@/src/services/mobilidadeRio";
import {
  buscarPois,
  corGrupoCategoria,
  filtrarPoisPorEscopo,
  deveBuscarPois,
  gruposPresentes,
  iconeWebCategoria,
  ordenarPoisPor,
  paginarPois,
  POIS_LINHA_ENABLED,
  POIS_POR_PAGINA,
  rotuloCategoria,
  rotuloParadaModal,
  textoDescida,
  textoResumoPois,
  type CriterioPois,
  type EscopoPois,
  type GrupoPoi,
  type PoiLinha,
  type PoisPorPadraoVersao,
} from "@/src/services/pois";
import { buscarPoisPorPadraoVersao } from "@/src/services/poisApi";
import { carregarHistoricoBusca, registrarSelecaoBusca,
  type SearchHistoryItem } from "@/src/services/searchHistory";
import { cacheBuscaCompartilhado, chaveCacheBusca, montarContextoBusca }
  from "@/src/services/searchContext";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import {
  carregarModalSelecionado,
  carregarModoTecladoPesquisa, // [TECLADO]
  type ModoTecladoPesquisa, // [TECLADO]
} from "@/src/services/storage";
import { useIsFocused } from "@react-navigation/native";
import {
  ModalApiTransporte,
  OpcaoBusca,
  Parada,
  VeiculoTempoReal,
} from "@/src/types/transporte";
import {
  getCurrentPositionAsync,
  LocationObject,
  requestForegroundPermissionsAsync,
  getForegroundPermissionsAsync,
} from "expo-location";
import {
  Banknote,
  Bus,
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flag,
  Footprints,
  ListFilter,
  MapPinned,
  Route,
  Sparkles,
  GraduationCap,
  Hospital,
  Landmark,
  LucideIcon,
  Mail,
  MapPin,
  Pill,
  School,
  Search,
  ArrowUpDown,
  Check,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trees,
  Trophy,
  University,
  X,
} from "lucide-react-native";
import { IconeBarca, IconeBrt, IconeMetro, IconeOnibus, IconeTrem, IconeVlt } from "@/src/components/iconesModais";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Dimensions,
  DeviceEventEmitter, // [TECLADO]
  FlatList,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  ControlePuxarParaAtualizar,
  usePuxarParaAtualizar,
} from "@/src/components/ui/PuxarParaAtualizar";
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeInUp,
  FadeOutDown,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context"; // [TECLADO]

// ─── Categorias → ícones ──────────────────────────────────────────────────────
// So os codigos fechados do backend; o icone do mapa web vem de
// iconeWebCategoria, no mesmo cadastro de categorias.

const ICONE_CAT: Record<string, any> = {
  hospital: Hospital,
  terminal: Bus,
  estacao: IconeTrem,
  shopping: ShoppingBag,
  universidade: University,
  estadio: Trophy,
  clinica_upa: Hospital,
  supermercado: ShoppingCart,
  farmacia: Pill,
  banco: Banknote,
  correios: Mail,
  faculdade: GraduationCap,
  mercado_feira: Store,
  escola: School,
  parque: Trees,
  atracao: Camera,
  marco: Landmark,
};

// VLT, metro, trem e barcas tem icone proprio; onibus e BRT seguem no
// icone generico de cada categoria/grupo.
function iconeModalPoi(
  modal: ModalApiTransporte | null | undefined,
): any {
  if (modal === "vlt") return IconeVlt;
  if (modal === "metro") return IconeMetro;
  if (modal === "barca") return IconeBarca;
  if (modal === "trem") return IconeTrem;
  return null;
}

function iconeParaCategoria(
  cat: string,
  modal?: ModalApiTransporte | null,
): any {
  if (cat === "terminal" || cat === "estacao") {
    const iconeModal = iconeModalPoi(modal);
    if (iconeModal) return iconeModal;
  }
  return ICONE_CAT[cat] ?? MapPin;
}


const POIS_VAZIO: PoisPorPadraoVersao = {
  padraoVersaoId: "",
  total: 0,
  truncado: false,
  itens: [],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalizarModal(m: string | null): ModalApiTransporte | null {
  if (!m) return null;
  const v = m.toLowerCase();
  if (v === "onibus") return "onibus";
  if (v === "brt") return "brt";
  if (v === "trem") return "trem";
  if (v === "metro") return "metro";
  if (v === "vlt") return "vlt";
  if (v === "barca" || v === "barcas") return "barca";
  return null;
}
const normalizarModalNome = (nome?: string | null) =>
  (nome ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// ─── Painel POI (parte inferior) ──────────────────────────────────────────────

interface PainelPoiProps {
  poi: PoiLinha;
  parada?: Parada | null;
  modalAtual?: ModalApiTransporte | null;
  onFechar: () => void;
  onMostrarMapa?: () => void;
  onAbrirMapa?: () => void;
}

function PainelPoi({
  poi,
  parada,
  modalAtual,
  onFechar,
  onMostrarMapa,
  onAbrirMapa,
}: PainelPoiProps) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const Icon = iconeParaCategoria(poi.categoria, modalAtual);
  const cor = corGrupoCategoria(poi.categoria);
  const rotuloParada = rotuloParadaModal(modalAtual);

  return (
    <Animated.View
      entering={FadeInUp.duration(350).springify()}
      exiting={FadeOutDown.duration(250)}
      style={{
        position: "absolute",
        bottom: alturaTotalNavBar(insets.bottom) + 16,
        left: 16,
        right: 16,
        backgroundColor: cores.fundoCard,
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: cores.borda,
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 12,
        elevation: 8,
        zIndex: 50,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            backgroundColor: cor.fundo,
            alignItems: "center",
            justifyContent: "center",
            marginRight: 12,
          }}
        >
          <Icon size={20} color={cor.texto} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontWeight: "700",
              fontSize: 15,
              color: cores.textoPrimario,
              marginBottom: 2,
            }}
          >
            {poi.nome}
          </Text>
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
            {rotuloCategoria(poi.categoria)}
            {poi.destaque ? " · destaque" : ""}
          </Text>
        </View>
        <PressablePadrao
          onPress={onFechar}
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            backgroundColor: cores.fundoSecundario,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={14} color={cores.textoSecundario} />
        </PressablePadrao>
      </View>

      {/* Onde descer e quanto anda depois da parada/estacao */}
      <View
        style={{
          marginTop: 12,
          padding: 10,
          borderRadius: 10,
          backgroundColor: cores.fundoSecundario,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <MapPin size={14} color={cores.iconePrimario} />
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: 12,
              fontWeight: "700",
              color: cores.textoPrimario,
            }}
          >
            Desça aqui: {poi.nomeParada || parada?.nome || `${rotuloParada} indicada`}
          </Text>
          <Text style={{ fontSize: 11, color: cores.textoSecundario }}>
            {textoDescida(poi)} · linha pontilhada no mapa
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        {onMostrarMapa && (
          <PressablePadrao
            onPress={onMostrarMapa}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: cores.fundoPrimario,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: cores.textoInverso,
              }}
            >
              Mostrar no mapa
            </Text>
          </PressablePadrao>
        )}
        {onAbrirMapa && (
          <PressablePadrao
            onPress={onAbrirMapa}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: cores.borda,
              backgroundColor: cores.fundoCard,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: cores.textoPrimario,
              }}
            >
              Como chegar a pé
            </Text>
          </PressablePadrao>
        )}
      </View>
    </Animated.View>
  );
}

// ─── Lista POIs ───────────────────────────────────────────────────────────────

interface PoisListaProps {
  resposta: PoisPorPadraoVersao;
  paradaAtual?: Parada | null;
  modalAtual?: ModalApiTransporte | null;
  aoClicarPoi: (poi: PoiLinha) => void;
  aoMudancaMapa: (itens: PoiLinha[]) => void;
  scrollDown?: () => void;
}

function criteriosPois(rotuloParada: string, rotuloParadas: string): {
  criterio: CriterioPois;
  rotulo: string;
  descricao: string;
  Icone: LucideIcon;
}[] {
  return [
    {
      criterio: "relevancia",
      rotulo: "Mais úteis primeiro",
      descricao: `Lugares mais procurados e perto da ${rotuloParada} aparecem antes.`,
      Icone: Sparkles,
    },
    {
      criterio: "itinerario",
      rotulo: "Na ordem da viagem",
      descricao: `Segue a sequência das ${rotuloParadas} neste sentido.`,
      Icone: Route,
    },
    {
      criterio: "distancia",
      rotulo: "Menor caminhada",
      descricao: `Quem fica mais perto da ${rotuloParada} de descida vem primeiro.`,
      Icone: Footprints,
    },
  ];
}

const ICONE_GRUPO: Record<GrupoPoi, LucideIcon> = {
  saude: Hospital,
  transporte: Bus,
  compras: ShoppingBag,
  educacao: GraduationCap,
  lazer: Trees,
  servicos: Banknote,
};

// Abaixo da tarifa. A pergunta que a secao responde e simples: esta
// linha passa perto de onde eu quero ir, e onde eu desco?
function PoisLista({ resposta, paradaAtual, modalAtual, aoClicarPoi, aoMudancaMapa, scrollDown }: PoisListaProps) {
  const { cores } = useTema();
  const [termo, setTermo] = useState("");
  const [grupo, setGrupo] = useState<GrupoPoi | null>(null);
  const [criterio, setCriterio] = useState<CriterioPois>("relevancia");
  const [escopo, setEscopo] = useState<EscopoPois>("linha");
  const [mostrarNoMapa, setMostrarNoMapa] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [ordenacaoAberta, setOrdenacaoAberta] = useState(false);
  const [paginas, setPaginas] = useState(1);
  const pois = resposta.itens;
  const escopoEfetivo: EscopoPois = paradaAtual ? escopo : "linha";
  const daParada = filtrarPoisPorEscopo(pois, "parada", paradaAtual?.paradaId);
  const base = filtrarPoisPorEscopo(pois, escopoEfetivo, paradaAtual?.paradaId);
  const grupos = gruposPresentes(base);
  const filtrados = ordenarPoisPor(buscarPois(base, { termo, grupo }), criterio);
  const { exibidos, total, temMais } = paginarPois(filtrados, paginas);
  const rotuloParada = rotuloParadaModal(modalAtual);
  const rotuloParadas = rotuloParada === "estação" ? "estações" : "paradas";
  const criterios = criteriosPois(rotuloParada, rotuloParadas);
  const criterioAtual = criterios.find((item) => item.criterio === criterio)!;

  useEffect(() => {
    aoMudancaMapa(mostrarNoMapa ? filtrados : []);
    // filtrados muda a cada render; a chave abaixo resume o que o mapa ve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarNoMapa, termo, grupo, criterio, escopoEfetivo, paradaAtual?.paradaId, resposta.padraoVersaoId]);
  useEffect(() => () => aoMudancaMapa([]), [aoMudancaMapa]);

  if (pois.length === 0) return null;
  const reiniciar = () => setPaginas(1);
  const chip = (ativa: boolean) => ({
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ativa ? cores.fundoPrimario : cores.borda,
    backgroundColor: ativa ? cores.fundoPrimario : cores.fundoCard,
  });
  const chipTexto = (ativa: boolean) => ({
    fontSize: 12,
    fontWeight: "700" as const,
    color: ativa ? cores.textoSobrePrimario : cores.textoPrimario,
  });

  return (
    <SecaoRecolhivel
      titulo="Pontos de Interesse"
      subtitulo="Onde descer nesta linha"
      resumo={`${total} ${total === 1 ? "lugar" : "lugares"}`}
      Icone={MapPinned}
      aberto={aberto}
      onAlternar={() => setAberto(!aberto)}
      ajudaAberta={ajudaAberta}
      onAlternarAjuda={() => { setAjudaAberta(!ajudaAberta); if (!ajudaAberta) setAberto(true); }}
      rotuloAjuda="O que são os pontos de interesse"
    >
      <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
      {ajudaAberta && (
        <Animated.View entering={FadeIn.duration(180)} style={{ marginHorizontal: 0, marginBottom: 10, padding: 12, borderRadius: 14, backgroundColor: cores.fundoSecundario }}>
          <Text style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}>
            São lugares perto das {rotuloParadas} desta linha, como hospitais, shoppings e escolas. Toque em um lugar para ver onde descer e quanto você anda depois da {rotuloParada}.
          </Text>
        </Animated.View>
      )}

      {/* lineHeight fixo: o skeleton reserva exatamente esta altura. */}
      <Text style={{ fontSize: 12, lineHeight: 15, color: cores.textoSecundario, marginHorizontal: 0, marginBottom: 10 }}>
        {escopoEfetivo === "parada"
          ? `${daParada.length} ${daParada.length === 1 ? "lugar" : "lugares"} para descer em ${paradaAtual?.nome}`
          : textoResumoPois(resposta)}
      </Text>

      {/* Escopo: a linha inteira ou so a parada observada. */}
      <View style={{ flexDirection: "row", marginHorizontal: 0, marginBottom: 10, padding: 3, borderRadius: 14, backgroundColor: cores.fundoSecundario }}>
        {([
          { valor: "linha" as EscopoPois, rotulo: "Linha toda", Icone: Route, quantidade: pois.length },
          { valor: "parada" as EscopoPois, rotulo: `Nesta ${rotuloParada}`, Icone: MapPin, quantidade: daParada.length },
        ]).map((opcao) => {
          const ativa = escopoEfetivo === opcao.valor;
          const desabilitada = opcao.valor === "parada" && !paradaAtual;
          const Icone = opcao.Icone;
          return (
            <PressablePadrao
              key={opcao.valor}
              disabled={desabilitada}
              onPress={() => { setEscopo(opcao.valor); setGrupo(null); reiniciar(); }}
              accessibilityState={{ selected: ativa, disabled: desabilitada }}
              semEscala
              style={({ pressed }) => ({ flex: 1, minHeight: 42, borderRadius: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: ativa ? cores.fundoCard : "transparent", opacity: desabilitada ? 0.45 : pressed ? 0.7 : 1 })}
            >
              <Icone size={15} color={ativa ? cores.textoDestaque : cores.textoSecundario} />
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: ativa ? "800" : "600", color: ativa ? cores.textoPrimario : cores.textoSecundario }}>
                {opcao.rotulo} · {opcao.quantidade}
              </Text>
            </PressablePadrao>
          );
        })}
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 0, marginBottom: 10 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
          <Search size={16} color={cores.textoSecundario} />
          <TextInput
            value={termo}
            onChangeText={(texto) => { setTermo(texto); reiniciar(); }}
            placeholder="Procurar hospital, shopping..."
            placeholderTextColor={cores.textoSecundario}
            returnKeyType="search"
            accessibilityLabel="Buscar ponto de interesse nesta linha"
            style={{ flex: 1, minHeight: 46, fontSize: 13, color: cores.textoPrimario }}
          />
          {termo.length > 0 && (
            <PressablePadrao onPress={() => { setTermo(""); reiniciar(); }} accessibilityLabel="Limpar busca" hitSlop={8}>
              <X size={16} color={cores.textoSecundario} />
            </PressablePadrao>
          )}
        </View>
        <PressablePadrao
          onPress={() => setMostrarNoMapa(!mostrarNoMapa)}
          accessibilityRole="switch"
          accessibilityLabel="Mostrar pontos de interesse no mapa"
          accessibilityState={{ checked: mostrarNoMapa }}
          style={({ pressed }) => ({ minWidth: 76, minHeight: 46, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: mostrarNoMapa ? cores.fundoPrimario : cores.borda, backgroundColor: mostrarNoMapa ? cores.fundoPrimario : cores.fundoCard, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.75 : 1 })}
        >
          <MapPinned size={17} color={mostrarNoMapa ? cores.textoSobrePrimario : cores.textoPrimario} />
          <Text style={{ fontSize: 12, fontWeight: "800", color: mostrarNoMapa ? cores.textoSobrePrimario : cores.textoPrimario }}>Mapa</Text>
        </PressablePadrao>
      </View>

      {/* A margem fica no ScrollView, nao so no conteudo: assim os
          chips sao cortados na margem da tela ao rolar, sem ir ate
          a ponta. O padding do conteudo sai para nao dobrar a margem. */}
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ marginHorizontal: 0 }} contentContainerStyle={{ paddingBottom: 10, gap: 8 }}>
        {[{ grupo: null as GrupoPoi | null, rotulo: "Todos", quantidade: base.length }, ...grupos].map((opcao) => {
          const ativa = grupo === opcao.grupo;
          const Icone = opcao.grupo === "transporte"
            ? iconeModalPoi(modalAtual) ?? ICONE_GRUPO.transporte
            : opcao.grupo ? ICONE_GRUPO[opcao.grupo] : ListFilter;
          return (
            <PressablePadrao
              key={opcao.grupo ?? "todos"}
              onPress={() => { setGrupo(opcao.grupo); reiniciar(); }}
              accessibilityState={{ selected: ativa }}
              style={({ pressed }) => [chip(ativa), { flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.75 : 1 }]}
            >
              <Icone size={15} color={ativa ? cores.textoSobrePrimario : cores.textoSecundario} />
              <Text style={chipTexto(ativa)}>{opcao.rotulo}</Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: ativa ? cores.textoSobrePrimario : cores.textoSecundario }}>{opcao.quantidade}</Text>
            </PressablePadrao>
          );
        })}
      </ScrollView>

      <View style={{ marginHorizontal: 0, marginBottom: 10 }}>
        <PressablePadrao
          onPress={() => setOrdenacaoAberta(!ordenacaoAberta)}
          accessibilityRole="button"
          semEscala
          accessibilityLabel={`Ordenação atual: ${criterioAtual.rotulo}. Trocar ordenação`}
          accessibilityState={{ expanded: ordenacaoAberta }}
          style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.75 : 1 })}
        >
          <ArrowUpDown size={15} color={cores.textoSecundario} />
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>Ordenar:</Text>
          <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: "800", color: cores.textoPrimario }}>{criterioAtual.rotulo}</Text>
          <ChevronDown size={15} color={cores.textoSecundario} style={{ transform: [{ rotate: ordenacaoAberta ? "180deg" : "0deg" }] }} />
        </PressablePadrao>
        {ordenacaoAberta && (
          <Animated.View entering={FadeInUp.duration(180)} style={{ padding: 6, borderRadius: 16, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
            {criterios.map((opcao) => {
              const ativa = criterio === opcao.criterio;
              const Icone = opcao.Icone;
              return (
                <PressablePadrao
                  key={opcao.criterio}
                  onPress={() => { setCriterio(opcao.criterio); setOrdenacaoAberta(false); reiniciar(); }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: ativa }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, backgroundColor: ativa ? cores.fundoSecundario : "transparent", opacity: pressed ? 0.75 : 1 })}
                >
                  <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: ativa ? cores.fundoPrimario : cores.fundoSecundario }}>
                    <Icone size={17} color={ativa ? cores.textoSobrePrimario : cores.textoSecundario} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: cores.textoPrimario }}>{opcao.rotulo}</Text>
                    <Text style={{ fontSize: 11, lineHeight: 15, color: cores.textoSecundario }}>{opcao.descricao}</Text>
                  </View>
                  {ativa && <Check size={17} color={cores.textoDestaque} strokeWidth={3} />}
                </PressablePadrao>
              );
            })}
          </Animated.View>
        )}
      </View>

      {total === 0 ? (
        <View style={{ marginHorizontal: 0, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
            {escopoEfetivo === "parada" && base.length === 0 ? `Nenhum lugar conhecido perto desta ${rotuloParada}` : "Nada encontrado com esses filtros"}
          </Text>
          <Text style={{ fontSize: 12, lineHeight: 17, marginTop: 4, color: cores.textoSecundario }}>
            {escopoEfetivo === "parada" && base.length === 0
              ? `Troque para Linha toda para ver os lugares das outras ${rotuloParadas}.`
              : "Limpe a busca ou escolha outro tipo de lugar."}
          </Text>
        </View>
      ) : (
        <View style={{ marginHorizontal: 0, borderRadius: 16, overflow: "hidden", backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.borda }}>
          {exibidos.map((poi, index) => {
            const Icon = iconeParaCategoria(poi.categoria, modalAtual);
            const cor = corGrupoCategoria(poi.categoria);
            const isLast = index === exibidos.length - 1;
            return (
              <Animated.View key={`poi-${poi.poiId}`} entering={FadeInUp.duration(220).delay(Math.min(index, 7) * 25)}>
                <PressablePadrao
                  onPress={() => aoClicarPoi(poi)}
                  semEscala
                  accessibilityLabel={`${poi.nome}. ${textoDescida(poi)}`}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: isLast ? 0 : 1, borderBottomColor: cores.bordaSuave, opacity: pressed ? 0.72 : 1 })}
                >
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: cor.fundo, alignItems: "center", justifyContent: "center", marginRight: 12 }}>
                    <Icon size={17} color={cor.texto} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontWeight: "700", fontSize: 13, color: cores.textoPrimario }} numberOfLines={1}>{poi.nome}</Text>
                    <Text style={{ fontSize: 11, color: cores.textoSecundario, marginTop: 2 }} numberOfLines={1}>
                      {rotuloCategoria(poi.categoria)} · {textoDescida(poi)}
                    </Text>
                  </View>
                  <ChevronDown size={14} color={cores.textoSecundario} style={{ transform: [{ rotate: "-90deg" }] }} />
                </PressablePadrao>
              </Animated.View>
            );
          })}
        </View>
      )}

      {(temMais || paginas > 1) && (
        <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 0, marginTop: 10 }}>
          {temMais && (
            <PressablePadrao
              onPress={() => { setPaginas(paginas + 1); if (scrollDown) setTimeout(scrollDown, 200); }}
              style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 12, backgroundColor: cores.fundoPrimario, opacity: pressed ? 0.8 : 1 })}
            >
              <Text style={{ fontSize: 12, fontWeight: "800", color: cores.textoSobrePrimario }}>Mostrar mais ({exibidos.length} de {total})</Text>
              <ChevronDown size={13} color={cores.textoSobrePrimario} />
            </PressablePadrao>
          )}
          {paginas > 1 && (
            <PressablePadrao onPress={() => setPaginas(1)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>Menos</Text>
              <ChevronUp size={13} color={cores.textoPrimario} />
            </PressablePadrao>
          )}
        </View>
      )}
      </View>
    </SecaoRecolhivel>
  );
}

// Skeleton dos pontos de interesse no formato da secao final: a tela da
// linha entra na hora e so esta secao, que depende da rede, espera.
// Cada bloco repete margem e altura do bloco real (titulo, resumo,
// escopo, busca + Mapa, chips, ordenacao, primeira pagina da lista e
// botao Mostrar mais), entao quando a resposta chega nada abaixo se
// move. A reserva e a da pagina cheia, o caso comum; linha com menos
// pontos que uma pagina encolhe uma vez, sem como saber antes.
function PoisSkeleton() {
  const { cores } = useTema();
  const largurasTitulo: `${number}%`[] = ["64%", "48%", "58%", "42%", "66%", "52%", "46%", "60%"];
  return (
    <View
      accessibilityLabel="Carregando pontos de interesse"
      accessibilityState={{ busy: true }}
      style={{ marginBottom: 16 }}
    >
      {/* Titulo + contagem: mesma linha de 32 do titulo com o "?". */}
      <View style={{ flexDirection: "row", alignItems: "center", height: 32, marginHorizontal: 20, marginBottom: 4, marginTop: 4 }}>
        <Skeleton style={{ width: 150, height: 17, borderRadius: 6 }} />
        <View style={{ flex: 1 }} />
        <Skeleton style={{ width: 36, height: 12, borderRadius: 5 }} />
      </View>

      {/* Resumo: uma linha de 15, igual ao lineHeight do texto real. */}
      <View style={{ height: 15, justifyContent: "center", marginHorizontal: 20, marginBottom: 10 }}>
        <Skeleton style={{ width: "64%", height: 12, borderRadius: 5 }} />
      </View>

      {/* Escopo Linha toda / Nesta parada: trilho com a metade ativa. */}
      <View style={{ flexDirection: "row", marginHorizontal: 20, marginBottom: 10, padding: 3, borderRadius: 14, backgroundColor: cores.fundoSecundario }}>
        {[92, 104].map((largura, indice) => (
          <View
            key={largura}
            style={{
              flex: 1, minHeight: 42, borderRadius: 11,
              alignItems: "center", justifyContent: "center",
              backgroundColor: indice === 0 ? cores.fundoCard : "transparent",
            }}
          >
            <Skeleton
              style={{
                width: largura, height: 12, borderRadius: 5,
                // Na metade inativa o fundo do skeleton e o do trilho:
                // a borda separa a barra sem inventar cor nova.
                backgroundColor: indice === 0 ? cores.fundoSecundario : cores.borda,
              }}
            />
          </View>
        ))}
      </View>

      {/* Busca + botao Mapa: 48 de altura, como a linha real
          (campo de 46 mais a borda). */}
      <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 20, marginBottom: 10 }}>
        <View style={{ flex: 1, height: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
          <Skeleton style={{ width: 16, height: 16, borderRadius: 8 }} />
          <Skeleton style={{ width: "58%", height: 12, borderRadius: 5 }} />
        </View>
        <View style={{ minWidth: 76, height: 48, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard, alignItems: "center", justifyContent: "center" }}>
          <Skeleton style={{ width: 44, height: 12, borderRadius: 5 }} />
        </View>
      </View>

      {/* Chips de tipo: fileira cortada na margem, como a rolavel. */}
      <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 20, paddingBottom: 10, overflow: "hidden" }}>
        {[86, 104, 118, 96].map((largura) => (
          <Skeleton key={largura} style={{ width: largura, height: 40, borderRadius: 999 }} />
        ))}
      </View>

      {/* Ordenacao: linha de 44 igual a real. */}
      <View style={{ marginHorizontal: 20, marginBottom: 10 }}>
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Skeleton style={{ width: 15, height: 15, borderRadius: 4 }} />
          <Skeleton style={{ width: 52, height: 12, borderRadius: 5 }} />
          <Skeleton style={{ width: 130, height: 12, borderRadius: 5 }} />
          <View style={{ flex: 1 }} />
          <Skeleton style={{ width: 15, height: 15, borderRadius: 4 }} />
        </View>
      </View>

      {/* Primeira pagina da lista: icone de 38 manda na altura da
          linha (66 com o padding), igual ao item real. */}
      <View style={{
        marginHorizontal: 20, borderRadius: 16, overflow: "hidden",
        backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.borda,
      }}>
        {Array.from({ length: POIS_POR_PAGINA }, (_, linha) => (
          <View key={linha} style={{
            flexDirection: "row", alignItems: "center", padding: 14,
            borderBottomWidth: linha === POIS_POR_PAGINA - 1 ? 0 : 1,
            borderBottomColor: cores.bordaSuave,
          }}>
            <Skeleton style={{ width: 38, height: 38, borderRadius: 12, marginRight: 12 }} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton style={{ width: largurasTitulo[linha % largurasTitulo.length], height: 13, borderRadius: 5 }} />
              <Skeleton style={{ width: "34%", height: 11, borderRadius: 5 }} />
            </View>
            <Skeleton style={{ width: 14, height: 14, borderRadius: 4, marginLeft: 8 }} />
          </View>
        ))}
      </View>

      {/* Mostrar mais: reserva o botao de 44 da pagina cheia. */}
      <View style={{ marginHorizontal: 20, marginTop: 10 }}>
        <Skeleton style={{ height: 44, borderRadius: 12 }} />
      </View>
    </View>
  );
}

// ─── Tela principal ───────────────────────────────────────────────────────────

const Linhas = () => {
  const { temaAtual, cores } = useTema();
  const insets = useSafeAreaInsets(); // [TECLADO]
  const isFocused = useIsFocused();
  const favoritos = useFavoritos();
  const { itinerariosPorId, estadosItinerarios, garantirItinerario, getVeiculosPorCodigo } =
    useMobilidadeRio({ enabled: isFocused });
  const tutorial = useTutorial();
  const tutorialRef = React.useRef(tutorial);
  tutorialRef.current = tutorial;
  // A casca pode ser pre-carregada fora de foco; mapa, permissao de
  // localizacao e sugestoes so entram no primeiro foco, para o pre-load
  // nao pedir permissao nem montar a segunda WebView em segundo plano.
  const [jaFocouEstado, setJaFocou] = useState(false);
  useEffect(() => { if (isFocused) setJaFocou(true); }, [isFocused]);
  // Derivado no render: a WebView monta no mesmo commit do primeiro
  // foco, sem esperar o efeito acima rodar e renderizar de novo.
  const jaFocou = jaFocouEstado || isFocused;
  const [mapaPronto, setMapaPronto] = useState(false);
  const [location, setLocation] = useState<LocationObject | null>(null);
  const [locationGranted, setLocationGranted] = useState(false);

  useEffect(() => {
    if (!jaFocou) return;
    (async () => {
      const { granted } = await (tutorialRef.current.step ? getForegroundPermissionsAsync() : requestForegroundPermissionsAsync());
      setLocationGranted(granted);
      if (granted) setLocation(await getCurrentPositionAsync());
    })();
  }, [jaFocou]);

  useUserLocationWatch(isFocused && locationGranted, setLocation);

  // ─── Teclado de pesquisa ─────────────────────────────────────────────────
  // [TECLADO]
  const [modoTeclado, setModoTeclado] = useState<ModoTecladoPesquisa>("noponto");
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const [reporteLinhaAberto, setReporteLinhaAberto] = useState(false);
  useEffect(() => {
    let ativo = true;
    carregarModoTecladoPesquisa().then((modo) => { if (ativo) setModoTeclado(modo); });
    const sub = DeviceEventEmitter.addListener(
      "noponto:modo-teclado-pesquisa",
      (modo: ModoTecladoPesquisa) => {
        setModoTeclado(modo);
        if (modo !== "noponto") setTecladoAberto(false);
      },
    );
    return () => { ativo = false; sub.remove(); };
  }, []);
  useEffect(() => {
    if (!isFocused) setTecladoAberto(false);
  }, [isFocused]);
  const abrirTeclado = useCallback(() => {
    if (modoTeclado === "noponto") setTecladoAberto(true);
  }, [modoTeclado]);

  // ─── Modal de transporte ──────────────────────────────────────────────────

  const [modal, setModal] = useState<string | null>("Onibus");

  const modalAlteradoPeloUsuario = useRef(false);
  useEffect(() => {
    let ativa = true;
    const lista = [
      { id: "onibus", nome: "Onibus" },
      { id: "brt", nome: "BRT" },
      { id: "trem", nome: "Trem" },
      { id: "metro", nome: "Metro" },
      { id: "vlt", nome: "VLT" },
      { id: "barca", nome: "Barcas" },
    ];
    carregarModalSelecionado().then((salvo) => {
      if (!ativa || modalAlteradoPeloUsuario.current) return;
      const escolhido = lista.find((item) => item.id === salvo) ?? lista[0];
      setModal(escolhido.nome);
    });
    return () => { ativa = false; };
  }, []);

  const iconeBusca = useMemo<any>(() => {
    if (modal === "BRT") return IconeBrt;
    if (modal === "Trem") return IconeTrem;
    if (modal === "Metro") return IconeMetro;
    if (modal === "VLT") return IconeVlt;
    if (modal === "Barcas") return IconeBarca;
    return IconeOnibus;
  }, [modal]);

  // ─── Busca ────────────────────────────────────────────────────────────────

  const [busca, setBusca] = useState("");
  const [opcoesBusca, setOpcoesBusca] = useState<OpcaoBusca[]>([]);
  const [sugestoesBusca, setSugestoesBusca] = useState<string[]>([]);
  const [carregandoBusca, setCarregandoBusca] = useState(false);
  const [erroBusca, setErroBusca] = useState(false);
  const [tentativaBusca, setTentativaBusca] = useState(0);
  const [buscaFocada, setBuscaFocada] = useState(false);
  const [historicoBusca, setHistoricoBusca] = useState<SearchHistoryItem[]>([]);
  const [linhaSelecionada, setLinhaSelecionada] = useState<OpcaoBusca | null>(
    null,
  );
  const categoriaBusca = normalizarModal(modal) ?? "onibus";
  // Sinal local das conquistas ocultas de abrir linha.
  useEffect(() => {
    if (!linhaSelecionada) return;
    registrarAberturaLinha({
      linhaId: String(linhaSelecionada.linha.id),
      modal: categoriaBusca,
      favorita: favoritos.linhas.some(
        (item) => String(item.linhaId) === String(linhaSelecionada.linha.id),
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linhaSelecionada?.linha.id]);
  useEffect(() => {
    if (!jaFocou) return;
    let active = true;
    setBusca("");
    setOpcoesBusca([]);
    buscarSugestoesBusca(categoriaBusca).then((items) => {
      if (active) setSugestoesBusca(items);
    });
    return () => { active = false; };
  }, [categoriaBusca, jaFocou]);

  useEffect(() => {
    if (buscaFocada) carregarHistoricoBusca().then(setHistoricoBusca);
  }, [buscaFocada]);
  const contextoBusca = React.useMemo(() => montarContextoBusca({
    historico: historicoBusca, favoritos: favoritos.linhas,
    categoria: categoriaBusca, query: busca, resultados: opcoesBusca,
  }), [historicoBusca, favoritos.linhas, categoriaBusca, busca, opcoesBusca]);
  // Fechar a busca fecha a lista junto, em qualquer caminho (Fechar,
  // voltar, trocar de aba): a lista so existe com a busca focada.
  const fecharBusca = useCallback(() => {
    setBuscaFocada(false);
    setTecladoAberto(false);
    Keyboard.dismiss();
  }, []);
  useEffect(() => {
    if (!isFocused) fecharBusca();
  }, [isFocused, fecharBusca]);
  useEffect(() => {
    if (modoTeclado !== "sistema") return;
    const sub = Keyboard.addListener("keyboardDidHide", fecharBusca);
    return () => sub.remove();
  }, [modoTeclado, fecharBusca]);
  const mostrarContextoBusca = !linhaSelecionada && buscaFocada
    && (contextoBusca.recentes.length > 0 || contextoBusca.favoritos.length > 0
      || contextoBusca.resultados.length > 0 || carregandoBusca || busca.trim().length > 0);

  const itinerario = linhaSelecionada
    ? (itinerariosPorId[linhaSelecionada.linha.id] ?? null)
    : null;

  useEffect(() => {
    if (!busca.trim() || linhaSelecionada) {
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
    const chaveCache = chaveCacheBusca(categoriaBusca, busca);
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
            normalizarModal(modal) ?? undefined,
            controller.signal,
          );
        if (active) {
          cacheBuscaCompartilhado.set(chaveCache, opcoes);
          setOpcoesBusca(opcoes);
        }
      } catch {
        // Erro de rede nao limpa o que ja esta na tela.
        if (active && !controller.signal.aborted) setErroBusca(true);
      } finally { if (active) setCarregandoBusca(false); }
    }, 300);
    return () => { active = false; controller.abort(); clearTimeout(id); };
  }, [busca, linhaSelecionada, modal, tentativaBusca]);

  const buscaAtiva = mostrarContextoBusca;

  // [TECLADO] mesma lógica que antes ficava inline no onChangeText do InputBusca
  const alterarBusca = (t: string) => {
    setBusca(t);
    if (
      linhaSelecionada &&
      t !== (linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome)
    ) {
      setLinhaSelecionada(null);
      setSentidoSelecionado(null);
      setPadraoVersaoSelecionado(null);
      setPoisResposta(POIS_VAZIO);
      setPoiSelecionado(null);
    }
  };

  // ─── Sentidos reais ───────────────────────────────────────────────────────

  const [padraoVersaoSelecionado, setPadraoVersaoSelecionado] = useState<string | null>(null);
  const [sentidoSelecionado, setSentidoSelecionado] = useState<string | null>(
    null,
  );

  // Sentido e ida ou volta: padrao que so muda a plataforma de
  // embarque (BRT 22, A16 ou A18) vira detalhe dentro do sentido,
  // nao outra opcao igual na lista. A variante escolhida continua
  // sendo a versao V2 que alimenta paradas, veiculos e grade.
  const opcoesSentido = useMemo(
    () => agruparOpcoesSentido(itinerario?.padroesV2 ?? []),
    [itinerario],
  );
  const percursoEscolhido = opcaoSentidoDoPercurso(
    opcoesSentido, padraoVersaoSelecionado, sentidoSelecionado);
  const padraoSelecionado = itinerario?.padroesV2?.find((padrao) =>
    padrao.padraoVersaoId === padraoVersaoSelecionado && padrao.sentidoId === sentidoSelecionado);

  useEffect(() => {
    if (padraoVersaoSelecionado && !padraoSelecionado) {
      setSentidoSelecionado(null);
      setPadraoVersaoSelecionado(null);
    }
  }, [padraoVersaoSelecionado, padraoSelecionado]);

  const mapRef = useRef<MapaOSMRef>(null);

  // ─── POIs ─────────────────────────────────────────────────────────────────

  const [poisResposta, setPoisResposta] =
    useState<PoisPorPadraoVersao>(POIS_VAZIO);
  const [carregandoPois, setCarregandoPois] = useState(false);
  const [poiSelecionado, setPoiSelecionado] = useState<PoiLinha | null>(null);
  const [paradaPoi, setParadaPoi] = useState<Parada | null>(null);

  // Clicar na lista abre o painel do POI; mostrar no mapa e a
  // opcao dentro dele, com a parada de descida e o caminho
  // pontilhado ate o POI.
  const aoClicarPoi = useCallback(
    (poi: PoiLinha) => {
      setPoiSelecionado(poi);
      const itId = padraoVersaoSelecionado;
      const paradasRef = itId
        ? itinerario?.paradasPorItinerario?.[itId]
        : itinerario?.paradas;
      const parada =
        paradasRef?.find((item) => item.paradaId === poi.paradaId) ?? null;
      setParadaPoi(parada);
      mapRef.current?.limparPoi();
    },
    [itinerario, padraoVersaoSelecionado],
  );

  const atualizarPoisMapa = useCallback((itens: PoiLinha[]) => {
    if (itens.length === 0) {
      mapRef.current?.limparPois();
      return;
    }
    mapRef.current?.mostrarPois({
      itens: itens.map((poi) => {
        const cor = corGrupoCategoria(poi.categoria);
        return {
          poiId: poi.poiId,
          lat: poi.latitude,
          lng: poi.longitude,
          nome: poi.nome,
          icone: iconeWebCategoria(poi.categoria),
          cor: cor.texto,
          fundo: cor.fundo,
        };
      }),
    });
  }, []);
  const aoClicarPoiMapa = useCallback((poiId: string) => {
    const poi = poisResposta.itens.find((item) => item.poiId === poiId);
    if (poi) aoClicarPoi(poi);
  }, [poisResposta.itens, aoClicarPoi]);

  // ─── Selecionar linha ─────────────────────────────────────────────────────

  const modalAtual = normalizarModal(modal);

  const selecionarLinha = useCallback(
    async (opcao: OpcaoBusca) => {
      modalAlteradoPeloUsuario.current = true;
      setBusca(opcao.displayName);
      setOpcoesBusca([]);
      void registrarSelecaoBusca(opcao.linha, categoriaBusca);
      setLinhaSelecionada(opcao);
      setSentidoSelecionado(null);
      setPadraoVersaoSelecionado(null);
      setPoisResposta(POIS_VAZIO);
      setPoiSelecionado(null);
      setBuscaFocada(false);
      setTecladoAberto(false); // [TECLADO]
      Keyboard.dismiss();

    },
    [categoriaBusca],
  );

  // A conclusão de cada pedido fica indexada por linha; nenhuma resposta antiga seleciona IDs.
  useEffect(() => {
    if (!linhaSelecionada || !modalAtual || !isFocused) return;
    void garantirItinerario(linhaSelecionada.linha.id,
      linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome, modalAtual, true);
  }, [linhaSelecionada, modalAtual, isFocused, garantirItinerario]);
  const estadoPercurso = linhaSelecionada ? estadosItinerarios[linhaSelecionada.linha.id] : undefined;
  // Puxar para atualizar: relê o itinerario da linha aberta da
  // rede, as sugestoes de busca, o historico e os favoritos. Os
  // veiculos ja vem em tempo real com a tela focada.
  const { atualizando: atualizandoPuxando, aoPuxar } =
    usePuxarParaAtualizar(async () => {
      const tarefas: Promise<unknown>[] = [
        buscarSugestoesBusca(categoriaBusca)
          .then(setSugestoesBusca)
          .catch(() => {}),
        carregarHistoricoBusca().then(setHistoricoBusca).catch(() => {}),
        Promise.resolve(favoritos.tentarNovamente()).catch(() => {}),
      ];
      if (linhaSelecionada && modalAtual) {
        tarefas.push(
          garantirItinerario(
            linhaSelecionada.linha.id,
            linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome,
            modalAtual,
            true,
            { forcar: true },
          ).catch(() => null),
        );
      }
      await Promise.allSettled(tarefas);
    });
  useEffect(() => {
    if (!linhaSelecionada || !sentidoSelecionado) return;
    registrarAberturaLinha({
      linhaId: String(linhaSelecionada.linha.id),
      modal: categoriaBusca,
      favorita: false,
      sentidoId: sentidoSelecionado,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentidoSelecionado]);

  // ─── Ao selecionar sentido: carrega POIs ─────────────────────────────────
  // Ligado por padrao; com EXPO_PUBLIC_POIS_LINHA_ENABLED=false a
  // secao nem aparece e o endpoint nem e chamado.

  useEffect(() => {
    const itId = padraoVersaoSelecionado;
    if (!sentidoSelecionado || !itinerario || !deveBuscarPois(POIS_LINHA_ENABLED, itId)) {
      setPoisResposta(POIS_VAZIO);
      setCarregandoPois(false);
      return;
    }

    let cancelado = false;
    setPoisResposta(POIS_VAZIO);
    setCarregandoPois(true);
    buscarPoisPorPadraoVersao(itId as string)
      .then((res) => {
        if (!cancelado) setPoisResposta(res);
      })
      .catch(() => {
        if (!cancelado) setPoisResposta(POIS_VAZIO);
      })
      .finally(() => {
        if (!cancelado) setCarregandoPois(false);
      });

    return () => {
      cancelado = true;
    };
  }, [sentidoSelecionado, padraoVersaoSelecionado, itinerario]);

  // ─── Veículos para mapa ───────────────────────────────────────────────────

  const padraoVersaoFiltro = padraoVersaoSelecionado;

  const segmentosTrajeto = useMemo(() => {
    if (!itinerario) return [] as [number, number][][];
    const padrao = itinerario.padroesV2?.find(
      (p) => p.padraoVersaoId === padraoVersaoSelecionado,
    );
    return padrao ? [itinerario.segmentos[padrao.segmentoIndice]] : [];
  }, [itinerario, padraoVersaoSelecionado]);

  const paradasSentido = useMemo(() => {
    if (!itinerario) return [] as Parada[];
    if (!padraoVersaoFiltro) return itinerario.paradas ?? [];
    return (
      itinerario.paradasPorItinerario?.[padraoVersaoFiltro] ??
      itinerario.paradas ??
      []
    );
  }, [itinerario, padraoVersaoFiltro]);

  // ─── Parada monitorada e chegadas reais ───────────────────────────────────

  const [paradaManualId, setParadaManualId] = useState<string | null>(null);
  const [intervaloMinutos, setIntervaloMinutos] = useState<number | null>(null);
  const [intervaloGrade, setIntervaloGrade] = useState<string | null>(null);
  const aoIntervaloGrade = useCallback((intervalo: string | null) => {
    setIntervaloGrade((atual) => (atual === intervalo ? atual : intervalo));
  }, []);
  const [resumoRapido, setResumoRapido] = useState<ResumoRapidoLinha | null>(null);
  const aoResumoRapido = useCallback((resumo: ResumoRapidoLinha) => {
    setResumoRapido((atual) =>
      JSON.stringify(atual) === JSON.stringify(resumo) ? atual : resumo,
    );
  }, []);
  useEffect(() => { setResumoRapido(null); }, [padraoVersaoSelecionado]);
  // Modal de grade nao tem frequencia medida por GPS: o intervalo vem da
  // propria grade e a secao Frequencia e movimento nao entra.
  const modalDeGrade = modalAtual === "barca" || modalAtual === "trem" || modalAtual === "metro";

  useEffect(() => {
    setParadaManualId(null);
  }, [linhaSelecionada?.linha.id, padraoVersaoSelecionado]);

  // Manual (setas ou toque no mapa) vence; perto, a mais proxima;
  // longe, comeca no terminal inicial do sentido e as setas percorrem.
  const paradaAtual = useMemo(
    () =>
      escolherParadaObservadaLinha(
        paradasSentido,
        paradaManualId,
        location?.coords ?? null,
      ),
    [paradaManualId, paradasSentido, location],
  );

  const paradasOrdenadas = useMemo(
    () => [...paradasSentido].sort((a, b) => a.ordem - b.ordem),
    [paradasSentido],
  );
  const indiceParadaAtual = paradasOrdenadas.findIndex(
    (parada) => parada.paradaId === paradaAtual?.paradaId,
  );
  const podeParadaAnterior = indiceParadaAtual > 0;
  const podeProximaParada =
    indiceParadaAtual >= 0 && indiceParadaAtual < paradasOrdenadas.length - 1;
  const irParaParada = (indice: number) => {
    const parada = paradasOrdenadas[indice];
    if (!parada) return;
    setParadaManualId(parada.paradaId);
    mapRef.current?.fitToCoordinates([
      { latitude: parada.latitude - 0.0015, longitude: parada.longitude - 0.0015 },
      { latitude: parada.latitude + 0.0015, longitude: parada.longitude + 0.0015 },
    ]);
  };

  const paradaRadar = useMemo<ParadaRadar | null>(() => {
    if (
      !paradaAtual ||
      !linhaSelecionada ||
      !sentidoSelecionado ||
      !padraoVersaoSelecionado
    )
      return null;
    return {
      parada: paradaAtual,
      distancia: location?.coords
        ? distanciaGeografica(location.coords, paradaAtual)
        : 0,
      vinculos: [
        {
          linhaId: linhaSelecionada.linha.id,
          sentidoId: sentidoSelecionado,
          padraoVersaoId: padraoVersaoSelecionado,
          padraoOperacionalId: padraoSelecionado?.padraoOperacionalId ?? null,
          destino: padraoSelecionado?.sentidoNome ?? "",
        },
      ],
    };
    // Sem location nas dependencias: a distancia daqui nao e exibida nesta
    // tela, e depender do GPS recriava o contexto (e as chegadas) a cada 1s.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    paradaAtual,
    linhaSelecionada,
    sentidoSelecionado,
    padraoVersaoSelecionado,
    padraoSelecionado,
  ]);

  const consultaChegada = useConsultaEventosParada(
    paradaRadar,
    modalAtual ?? "onibus",
    Boolean(paradaRadar) && isFocused,
  );

  const linhasRadar = useMemo<LinhaSelecionadaInfo[]>(
    () =>
      linhaSelecionada
        ? [
            {
              linhaId: linhaSelecionada.linha.id,
              linhaCodigo:
                linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome,
              nomeExibicao: linhaSelecionada.nomeExibicao,
              modal: modalAtual ?? "onibus",
              cor: "#2563eb",
              ativa: true,
              modoSentido: "ambos",
              mostrarParadas: true,
            },
          ]
        : [],
    [linhaSelecionada, modalAtual],
  );

  useEffect(() => {
    setIntervaloMinutos(null);
    if (!linhaSelecionada || !paradaAtual || !modalAtual) return;
    let ativo = true;
    void buscarIntervaloLinha({
      linhaId: linhaSelecionada.linha.id,
      codigoLinha:
        linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome,
      paradaId: paradaAtual.paradaId,
      sentidoId: sentidoSelecionado,
      padraoVersaoId: padraoVersaoSelecionado,
    })
      .then((intervalo) => {
        if (ativo) setIntervaloMinutos(intervalo?.intervaloMinutos ?? null);
      })
      .catch(() => {
        if (ativo) setIntervaloMinutos(null);
      });
    return () => {
      ativo = false;
    };
  }, [
    linhaSelecionada,
    paradaAtual,
    sentidoSelecionado,
    padraoVersaoSelecionado,
    modalAtual,
  ]);

  const veiculos = useMemo<VeiculoTempoReal[]>(() => {
    if (!linhaSelecionada || !modalAtual || !sentidoSelecionado
      || (!padraoVersaoSelecionado
        && !(ROAD_PRESENCE_ENABLED && (modalAtual==='onibus' || modalAtual==='brt')))) return [];
    const codigo = linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome;
    const linhaId = linhaSelecionada.linha.id;
    // Sem a versão do padrão, o vínculo pelo sentido ainda identifica o ônibus.
    return getVeiculosPorCodigo(codigo, null, linhaId).filter((v) =>
      (!v.linhaId || v.linhaId === linhaId)
      && (v.padraoVersaoId === padraoVersaoFiltro
        || (!v.padraoVersaoId
          && (!v.sentidoId || v.sentidoId === sentidoSelecionado))),
    );
  }, [
    linhaSelecionada,
    modalAtual,
    sentidoSelecionado,
    padraoVersaoSelecionado,
    padraoVersaoFiltro,
    getVeiculosPorCodigo,
  ]);

  const segundoChegada = Math.ceil(consultaChegada.agora / 1000);
  const chegadas = useMemo(
    () =>
      paradaRadar
        ? chegadasDoRadar(
            consultaChegada.eventos,
            paradaRadar,
            linhasRadar,
            consultaChegada.recebidoEm,
            consultaChegada.agora,
            veiculos,
            [],
          )
        : [],
    // Granularidade de 1s: agora muda em ms a cada render e anularia o memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paradaRadar, consultaChegada.eventos, consultaChegada.recebidoEm,
      segundoChegada, linhasRadar, veiculos],
  );

  // A próxima viagem é o próximo veículo distinto, não outra etapa do mesmo.
  const proximaChegada = useMemo(() => {
    const primeira = chegadas[0];
    if (!primeira) return null;
    const identidade = primeira.vehicleId ?? primeira.id;
    return chegadas.slice(1)
      .find((item) => (item.vehicleId ?? item.id) !== identidade) ?? null;
  }, [chegadas]);

  const dadosParaMapa = useMemo(() => {
    if (!linhaSelecionada || !modalAtual || ((!sentidoSelecionado || !padraoVersaoSelecionado)
      && !(ROAD_PRESENCE_ENABLED && (modalAtual==='onibus' || modalAtual==='brt')))) return [];

    const itinerarioSegmentoMap = padraoVersaoSelecionado
      ? { [padraoVersaoSelecionado]: 0 }
      : {};

    const corLinha =
      modalAtual === "trem"
        ? (Object.entries(CORES_RAMAIS_TREM).find(([ramal]) =>
            normalizarModalNome(linhaSelecionada.nomeExibicao).includes(ramal),
          )?.[1] ?? "#64a70b")
        : "#2563eb";
    return [
      {
        structureKey: [linhaSelecionada.linha.id, corLinha, padraoVersaoSelecionado,
          sentidoSelecionado].join(":"),
        nome: linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome,
        cor: corLinha,
        modal: modalAtual,
        segmentos: segmentosTrajeto,
        coordenadas: segmentosTrajeto[0] ?? [],
        paradas: paradasSentido,
        mostrarParadas: true,
        modoSentido: "ambos" as const,
        itinerarioSegmentoMap, // ← novo
        posicoes: veiculos.map((v) => ({
          id: v.id,
          idVisual: v.idVisual,
          presencaEstado:v.presencaEstado,
          presencaRotulo:v.presencaRotulo,
          presencaIdadeSegundos:v.presencaIdadeSegundos,
          gpsAtrasado:v.gpsAtrasado,
          runtime: v.runtime,
          latitude: v.latitude,
          longitude: v.longitude,
          direcao: v.direcao,
          velocidade: v.velocidade,
          velocidadeMedia: v.velocidadeMedia ?? null,
          sentidoNome: padraoSelecionado?.sentidoNome,
          timestamp: v.timestamp,
          proximaParadaNome: v.proximaParadaNome ?? null,
          distanciaProximaParadaMetros: v.distanciaProximaParadaMetros ?? null,
          status: v.status ?? 0,
          posicaoNaRota: v.posicaoNaRota ?? null, // ← novo
          comprimentoRotaMetros: v.comprimentoRotaMetros ?? null, // ← novo
          linhaId: v.linhaId,
          sentidoId: v.sentidoId,
          padraoOperacionalId: v.padraoOperacionalId,
          padraoVersaoId: v.padraoVersaoId,
          proximaOcorrenciaParadaPadraoId:
            v.proximaOcorrenciaParadaPadraoId,
          tipoRota: modalAtual,
          atualizadoEm: v.atualizadoEm,
          fontePosicao: v.fontePosicao,
          qualidadePosicao: v.qualidadePosicao,
        })),
      },
    ];
  }, [
    linhaSelecionada,
    modalAtual,
    sentidoSelecionado,
    segmentosTrajeto,
    padraoSelecionado,
    paradasSentido,
    padraoVersaoSelecionado,
    veiculos,
  ]);

  const focarChegada = useCallback(
    (chegada: ChegadaParadaInfo) => {
      const evento = consultaChegada.eventosPorId.get(chegada.id);
      const referencia = evento
        ? localizarVeiculoDoEvento(evento, veiculos, [])
        : null;
      if (referencia) mapRef.current?.focarVeiculo({ ...referencia, zoom: 17 });
    },
    [consultaChegada.eventosPorId, veiculos],
  );

  const focarParada = useCallback((parada: Parada) => {
    mapRef.current?.fitToCoordinates([
      { latitude: parada.latitude - 0.0015, longitude: parada.longitude - 0.0015 },
      { latitude: parada.latitude + 0.0015, longitude: parada.longitude + 0.0015 },
    ]);
  }, []);

  useEffect(() => {
    if (!poiSelecionado) {
      mapRef.current?.limparPoi();
    }
  }, [poiSelecionado]);

  useEffect(() => {
    if (!linhaSelecionada || segmentosTrajeto.length === 0) return;
    const coords = (segmentosTrajeto[0] ?? []).map(([lat, lng]) => ({
      latitude: lat,
      longitude: lng,
    }));
    if (coords.length > 0)
      setTimeout(() => mapRef.current?.fitToCoordinates(coords), 500);
  }, [linhaSelecionada, segmentosTrajeto]);

  // ─── Reset ao trocar modal ────────────────────────────────────────────────

  useEffect(() => {
    setBusca("");
    setOpcoesBusca([]);
    setLinhaSelecionada(null);
    setSentidoSelecionado(null);
    setPadraoVersaoSelecionado(null);
    setPoisResposta(POIS_VAZIO);
    setPoiSelecionado(null);
    setParadaPoi(null);
    mapRef.current?.limparPoi();
  }, [modal]);

  const abrirNoMapa = useCallback(() => {
    if (!poiSelecionado) return;
    const destino = `${poiSelecionado.latitude},${poiSelecionado.longitude}`;
    if (paradaPoi) {
      const origem = `${paradaPoi.latitude},${paradaPoi.longitude}`;
      const url = `https://www.google.com/maps/dir/?api=1&origin=${origem}&destination=${destino}&travelmode=walking`;
      Linking.openURL(url).catch(() => undefined);
      return;
    }
    const url = `https://www.google.com/maps/search/?api=1&query=${destino}`;
    Linking.openURL(url).catch(() => undefined);
  }, [poiSelecionado, paradaPoi]);

  // ─── Panel deslizável ─────────────────────────────────────────────────────

  const screenH = Dimensions.get("window").height;
  const sbH = Platform.OS === "android" ? StatusBar.currentHeight || 0 : 0;
  const MIN_H = screenH * 0.3;
  const MAX_H = screenH * 1.0;
  const DEF_H = screenH * 0.5;

  const containerH = useSharedValue(DEF_H);
  const startH = useSharedValue(DEF_H);

  useEffect(() => {
    const up = Keyboard.addListener("keyboardDidShow", () => {
      containerH.value = withSpring(screenH * 0.82);
    });
    const dn = Keyboard.addListener("keyboardDidHide", () => {
      containerH.value = withSpring(
        sentidoSelecionado
          ? screenH * 0.75
          : linhaSelecionada
            ? screenH * 0.55
            : DEF_H,
      );
    });
    return () => {
      up.remove();
      dn.remove();
    };
  }, [linhaSelecionada, sentidoSelecionado, containerH, screenH, DEF_H]);

  useEffect(() => {
    if (sentidoSelecionado && linhaSelecionada)
      containerH.value = withSpring(screenH * 0.75);
  }, [sentidoSelecionado, linhaSelecionada, containerH, screenH]);

  // [TECLADO] teclado virtual aberto: painel ocupa a tela toda; ao fechar, volta ao tamanho normal
  useEffect(() => {
    if (tecladoAberto) {
      containerH.value = withSpring(screenH);
    } else {
      containerH.value = withSpring(
        sentidoSelecionado
          ? screenH * 0.75
          : linhaSelecionada
            ? screenH * 0.55
            : DEF_H,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tecladoAberto]);

  const pontosPainel = [MIN_H, DEF_H, screenH * 0.75, MAX_H];
  // Padding inferior do mapa acompanha o painel em degraus: a camera
  // centra na faixa visivel sem injetar JS a cada frame do arrasto.
  const aplicarPaddingMapa = useCallback((altura: number) => {
    mapRef.current?.definirPaddingInferior(Math.round(altura));
  }, []);
  useAnimatedReaction(
    () => Math.round(containerH.value / 40),
    (degrau, anterior) => {
      if (degrau !== anterior) runOnJS(aplicarPaddingMapa)(degrau * 40);
    },
  );

  const panGesture = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .failOffsetX([-24, 24])
    .onStart(() => {
      cancelAnimation(containerH);
      startH.value = containerH.value;
    })
    .onUpdate((e) => {
      const bruto = startH.value - e.translationY;
      // Resistencia nas bordas: o painel acompanha o dedo sem bater
      // num limite seco, e volta com mola ao soltar.
      if (bruto < MIN_H) containerH.value = MIN_H - Math.min(24, (MIN_H - bruto) * 0.16);
      else if (bruto > MAX_H) containerH.value = MAX_H + Math.min(24, (bruto - MAX_H) * 0.16);
      else containerH.value = bruto;
    })
    .onEnd((e) => {
      const projetado = startH.value - e.translationY - e.velocityY * 0.09;
      let destino = pontosPainel[0];
      let menorDistancia = Math.abs(projetado - destino);
      for (const ponto of pontosPainel) {
        const distancia = Math.abs(projetado - ponto);
        if (distancia < menorDistancia) {
          destino = ponto;
          menorDistancia = distancia;
        }
      }
      // Perto de um ponto de parada, encaixa; longe, fica onde soltou.
      const alvo = menorDistancia < 80
        ? destino
        : Math.max(MIN_H, Math.min(MAX_H, startH.value - e.translationY));
      // Mola sem quique: assenta onde soltou, sem elastico de volta.
      containerH.value = withSpring(alvo, {
        damping: 34,
        stiffness: 240,
        mass: 0.9,
        velocity: -e.velocityY * 0.6,
        overshootClamping: true,
      });
    });

  const animStyle = useAnimatedStyle(() => ({
    height: containerH.value,
    paddingTop: containerH.value > screenH * 0.95 ? sbH : 0,
  }));

  const localButtonStyle = useAnimatedStyle(() => ({
    bottom: containerH.value + 16,
  }));

  const creditoStyle = useAnimatedStyle(() => ({
    bottom: containerH.value + 6,
    opacity: containerH.value > screenH * 0.92 ? 0 : 1,
  }));

  const mostrarPoiNoMapa = useCallback(() => {
    if (!poiSelecionado) return;
    const cor = corGrupoCategoria(poiSelecionado.categoria);
    const distancia =
      poiSelecionado.distanciaAPeMetros ??
      poiSelecionado.distanciaAproximadaMetros;
    mapRef.current?.mostrarPoi({
      poi: {
        lat: poiSelecionado.latitude,
        lng: poiSelecionado.longitude,
        nome: poiSelecionado.nome,
      },
      parada: paradaPoi
        ? {
            lat: paradaPoi.latitude,
            lng: paradaPoi.longitude,
            nome: paradaPoi.nome,
          }
        : null,
      distancia: Math.round(distancia),
      icone: iconeWebCategoria(poiSelecionado.categoria),
      cor: cor.texto,
      fundo: cor.fundo,
    });
    if (paradaPoi) {
      mapRef.current?.fitToCoordinates([
        { latitude: paradaPoi.latitude, longitude: paradaPoi.longitude },
        {
          latitude: poiSelecionado.latitude,
          longitude: poiSelecionado.longitude,
        },
      ]);
    } else {
      mapRef.current?.fitToCoordinates([
        {
          latitude: poiSelecionado.latitude,
          longitude: poiSelecionado.longitude,
        },
        {
          latitude: poiSelecionado.latitude + 0.0005,
          longitude: poiSelecionado.longitude + 0.0005,
        },
      ]);
    }
    // Recolhe o painel para o mapa aparecer com parada e caminho.
    containerH.value = withSpring(MIN_H);
  }, [poiSelecionado, paradaPoi, containerH, MIN_H]);

  // Trocar de sentido ou so de plataforma de embarque cai aqui: a
  // variante escolhida e a versao V2 que a tela inteira segue.
  const selecionarEmbarque = (embarque: OpcaoEmbarqueLinha) => {
    setSentidoSelecionado(embarque.sentidoId);
    setPadraoVersaoSelecionado(embarque.padraoVersaoId);
    setPoisResposta(POIS_VAZIO);
    setPoiSelecionado(null);
    setParadaPoi(null);
    mapRef.current?.limparPoi();
  };

  const scrollRef = useRef<FlatList>(null);
  const aoMapaPronto = useCallback(() => setMapaPronto(true), []);
  const aoTocarParadaMapa = useCallback((parada: Parada) => {
    const escolhida = paradasSentido.find(
      (item) => String(item.paradaId) === String(parada.paradaId),
    );
    if (escolhida) setParadaManualId(escolhida.paradaId);
  }, [paradasSentido]);
  const scrollDown = useCallback(() => {
    setTimeout(
      () => scrollRef.current?.scrollToOffset({ offset: 600, animated: true }),
      300,
    );
  }, []);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundoApp }}>
      {/* Mapa em tela cheia atras do painel: arrastar o painel nao
          redimensiona a WebView a cada frame, que era a travada. */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {jaFocou ? (
        <MapaOSM
          ref={mapRef}
          location={location}
          linhasParaMostrar={dadosParaMapa}
          darkMode={temaAtual === "escuro"}
          posicaoCreditoMapa="separacao-infos"
          onReady={aoMapaPronto}
          onStopPress={aoTocarParadaMapa}
          onPoiPress={aoClicarPoiMapa}
        />
      ) : (
        <SkeletonMapa />
      )}
      </View>
      {jaFocou && !mapaPronto && (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
          <SkeletonMapa />
        </View>
      )}

      {/* Painel POI selecionado */}
      {poiSelecionado && (
        <PainelPoi
          poi={poiSelecionado}
          parada={paradaPoi}
          modalAtual={modalAtual}
          onFechar={() => {
            setPoiSelecionado(null);
            setParadaPoi(null);
          }}
          onMostrarMapa={mostrarPoiNoMapa}
          onAbrirMapa={abrirNoMapa}
        />
      )}

      <Animated.View
        pointerEvents="none"
        style={[
          creditoStyle,
          { position: "absolute", left: 8, zIndex: 25, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 999, backgroundColor: temaAtual === "escuro" ? "rgba(15,23,42,.72)" : "rgba(255,255,255,.78)" },
        ]}
      >
        <Text style={{ fontSize: 7.2, color: temaAtual === "escuro" ? "#e2e8f0" : "#1e293b" }}>
          © OpenStreetMap contributors © CARTO
        </Text>
      </Animated.View>

      {/* Panel inferior */}
      <Animated.View
        style={[
          animStyle,
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 20,
            backgroundColor: cores.fundoApp,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: 0.18,
            shadowRadius: 6,
            elevation: 10,
            overflow: "hidden",
          },
        ]}
      >
        <GestureDetector gesture={panGesture}>
          <View accessibilityLabel="Arraste para ajustar o tamanho do mapa">
            <View style={{ alignItems: "center", justifyContent: "center", minHeight: 30, paddingTop: 10, paddingBottom: 4 }}>
              <View style={{ width: 52, height: 5, borderRadius: 999, backgroundColor: cores.textoSecundario, opacity: 0.55 }} />
            </View>
            <Text style={{ fontSize: 22, fontWeight: "700", textAlign: "center", color: cores.textoPrimario, marginTop: 2, paddingBottom: 2 }}>
              Linhas e Horários
            </Text>
          </View>
        </GestureDetector>

        {/* Seletor de modal */}
        <View style={{ paddingBottom: 8, backgroundColor: cores.fundoApp }}>
          <SelectTransporte
            modal={modal}
            setModal={(m) => {
              modalAlteradoPeloUsuario.current = true;
              setModal(m);
            }}
          />
        </View>

        <FlatList
          style={{ flex: 1 }}
          ref={scrollRef}
          scrollEnabled={!buscaAtiva}
          refreshControl={
            <ControlePuxarParaAtualizar
              atualizando={atualizandoPuxando}
              aoPuxar={aoPuxar}
            />
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          data={[{ key: "content" }]}
          keyExtractor={(i) => i.key}
          contentContainerStyle={{ paddingBottom: tecladoAberto ? 320 + insets.bottom : ALTURA_NAVBAR + insets.bottom + 24 }} // [TECLADO]
          renderItem={() => (
            <>
              {/* Busca */}
              <View style={{ paddingTop: 12, backgroundColor: cores.fundoApp }}>
                <View style={{ width: "90%", alignSelf: "center", borderRadius: 18, overflow: "hidden",
                  backgroundColor: cores.fundoCard, borderWidth: 0 }}>
                <InputBusca
                  embedded
                  placeholderSuggestions={sugestoesBusca}
                  icon={iconeBusca}
                  className="w-full"
                  value={busca}
                  showSoftInputOnFocus={modoTeclado === "sistema"} // [TECLADO]
                  onFocus={() => { setBuscaFocada(true); abrirTeclado(); }} // [TECLADO]
                  onBlur={() => setBuscaFocada(false)}
                  onPressIn={() => { setBuscaFocada(true); abrirTeclado(); }} // [TECLADO]
                  onSubmitEditing={fecharBusca} // [TECLADO]
                  onClear={() => { alterarBusca(""); setOpcoesBusca([]); setBuscaFocada(true); }}
                  placeholderAtivo={isFocused && !linhaSelecionada}
                  onChangeText={alterarBusca} // [TECLADO]
                />

                {mostrarContextoBusca && (
                  <SearchSections embedded recentes={contextoBusca.recentes}
                    favoritosItens={contextoBusca.favoritos}
                    resultados={contextoBusca.resultados}
                    carregando={carregandoBusca} termo={busca} erro={erroBusca}
                    onTentarNovamente={() => setTentativaBusca((v) => v + 1)}
                    onLimpar={() => { alterarBusca(""); setOpcoesBusca([]); }}
                    favoritos={{ ids: new Set(favoritos.linhas.map((item) => item.linhaId)),
                      disabled: favoritos.status !== "pronto", onToggle: ({ linha }) =>
                        favoritos.linhas.some((item) => item.linhaId === linha.id)
                          ? favoritos.removerComDesfazer(linha.id)
                          : favoritos.alternar({
                            linhaId: linha.id, codigo: linha.codigo, nome: linha.nome, modalId: linha.modalId,
                            modal: categoriaLinhaV2({ modal: linha.modal ?? "", tipoRota: linha.tipoRota ?? "" }),
                          }) }}
                    onSelect={selecionarLinha}
                    maxHeight={260} />
                )}
                </View>

                <EstadoFavoritos {...favoritos} />
                {/* Sentido e ida ou volta; plataforma de embarque
                    e detalhe dentro do sentido, nos chips abaixo. */}
                {linhaSelecionada && (
                  <View style={{ marginTop: 16 }}>
                    <Select
                      key={`sentido-${linhaSelecionada.linha.id}`}
                      placeholder={
                        estadoPercurso?.estado === "erro" ? "Sentidos temporariamente indisponíveis"
                          : !estadoPercurso || estadoPercurso.estado === "carregando" ? "Carregando sentidos…"
                          : opcoesSentido.length === 0 ? "Nenhum sentido publicado"
                          : "Selecione o sentido"
                      }
                      className="!w-[90%] self-center"
                      options={opcoesSentido}
                      value={percursoEscolhido?.sentido.value ?? null}
                      onChange={(identidade) => {
                        const sentido = opcoesSentido.find((item) => item.value === identidade);
                        if (!sentido) return;
                        // Reescolher o mesmo sentido mantem o embarque
                        // ja escolhido; sentido novo comeca no
                        // primeiro embarque e o detalhe fica nos chips.
                        const embarque = percursoEscolhido?.sentido.value === sentido.value
                          ? percursoEscolhido.embarque
                          : sentido.embarques[0];
                        if (embarque) selecionarEmbarque(embarque);
                      }}
                    />
                    {percursoEscolhido && percursoEscolhido.sentido.embarques.length > 1 && (
                      <View style={{ width: "90%", alignSelf: "center", marginTop: 10,
                        flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>
                          {percursoEscolhido.sentido.embarqueTitulo}
                        </Text>
                        {percursoEscolhido.sentido.embarques.map((embarque) => {
                          const ativa = embarque.value === percursoEscolhido.embarque.value;
                          return (
                            <PressablePadrao
                              key={embarque.value}
                              onPress={() => selecionarEmbarque(embarque)}
                              accessibilityRole="radio"
                              accessibilityLabel={`${percursoEscolhido.sentido.embarqueTitulo}: ${embarque.label}`}
                              accessibilityState={{ selected: ativa }}
                              style={({ pressed }) => ({
                                minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
                                borderRadius: 999, borderWidth: 1, justifyContent: "center",
                                borderColor: ativa ? cores.fundoPrimario : cores.borda,
                                backgroundColor: ativa ? cores.fundoPrimario : cores.fundoCard,
                                opacity: pressed ? 0.75 : 1,
                              })}
                            >
                              <Text style={{ fontSize: 12, fontWeight: "700",
                                color: ativa ? cores.textoSobrePrimario : cores.textoPrimario }}>
                                {embarque.label}
                              </Text>
                            </PressablePadrao>
                          );
                        })}
                      </View>
                    )}
                    {estadoPercurso?.estado === "erro" && <Pressable accessibilityRole="button"
                      onPress={() => {
                        if (modalAtual) void garantirItinerario(linhaSelecionada.linha.id,
                          linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome, modalAtual, true);
                      }} style={{ minHeight: 44, width: "90%", alignSelf: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 12, color: cores.textoPrimario }}>Tentar carregar sentidos novamente</Text>
                    </Pressable>}
                  </View>
                )}
              </View>

              {/* Conteúdo da linha */}
              {linhaSelecionada && sentidoSelecionado && padraoVersaoSelecionado && (
                <Animated.View
                  entering={FadeInUp.duration(400).springify()}
                  style={{ width: "100%", marginTop: 20 }}
                >
                  {/* Título da linha: código em destaque, destino do
                      sentido logo abaixo, selo nas turísticas. */}
                  <View
                    style={{
                      marginHorizontal: 20,
                      marginBottom: 12,
                      padding: 14,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: cores.borda,
                      backgroundColor: cores.fundoCard,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View style={{ minWidth: 56, maxWidth: "52%", flexShrink: 1, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, backgroundColor: cores.fundoPrimario, alignItems: "center", justifyContent: "center" }}>
                      <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.72} style={{ fontWeight: "800", fontSize: 17, lineHeight: 20, textAlign: "center", color: cores.textoSobrePrimario }}>
                        {apresentarIdentidadeLinha({ ...linhaSelecionada.linha, modal: modalAtual }).titulo}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text numberOfLines={2} style={{ flexShrink: 1, fontWeight: "700", fontSize: 15, color: cores.textoPrimario }}>
                          {percursoEscolhido?.sentido.label}
                        </Text>
                        {apresentarIdentidadeLinha({ ...linhaSelecionada.linha, modal: modalAtual }).turistica && <SeloTuristica />}
                      </View>
                      <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                        {percursoEscolhido && percursoEscolhido.sentido.embarques.length > 1
                          ? `${percursoEscolhido.sentido.embarqueTitulo}: ${percursoEscolhido.embarque.label}`
                          : "Sentido selecionado"}
                      </Text>
                    </View>
                  </View>

                  <Chegada
                    modal={modalAtual}
                    parada={paradaAtual}
                    chegada={chegadas[0] ?? null}
                    proxima={proximaChegada}
                    intervalo={
                      modalDeGrade
                        ? intervaloGrade
                        : intervaloMinutos != null
                          ? `a cada ~${Math.round(intervaloMinutos)} min`
                          : resumoRapido?.intervalo ?? null
                    }
                    intervaloApoio={
                      modalDeGrade
                        ? "pelo horário programado"
                        : intervaloMinutos != null
                          ? "medido nesta parada"
                          : resumoRapido?.intervaloApoio ?? null
                    }
                    movimento={modalDeGrade ? null : resumoRapido?.movimento ?? null}
                    carregando={consultaChegada.carregando}
                    podeAnterior={podeParadaAnterior}
                    podeProxima={podeProximaParada}
                    onParadaAnterior={() => irParaParada(indiceParadaAtual - 1)}
                    onProximaParada={() => irParaParada(indiceParadaAtual + 1)}
                    onFocarParada={focarParada}
                    onFocarChegada={focarChegada}
                  />
                  <Tarifas
                    linhaId={linhaSelecionada.linha.id}
                    padraoVersaoId={padraoVersaoSelecionado}
                    modal={modalAtual}
                  />
                  <GradeHorarios
                    modal={modalAtual}
                    codigoLinha={linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome}
                    origemParadaCodigo={modalAtual === "trem" ? paradaAtual?.codigo : paradasOrdenadas[0]?.codigo}
                    origemNome={modalAtual === "trem" ? paradaAtual?.nome : paradasOrdenadas[0]?.nome}
                    padraoVersaoId={padraoVersaoSelecionado}
                    sentidoId={sentidoSelecionado}
                    onIntervaloGrade={aoIntervaloGrade}
                  />

                  {FREQUENCIA_LINHA_ENABLED && !modalDeGrade && (
                    <FrequenciaMovimento
                      key={`frequencia-${padraoVersaoSelecionado}-${modalAtual === "brt" ? paradaAtual?.paradaId ?? "sem-estacao" : ""}`}
                      padraoVersaoId={padraoVersaoSelecionado}
                      modal={modalAtual}
                      paradaId={paradaAtual?.paradaId}
                      paradaNome={paradaAtual?.nome}
                      onResumoRapido={aoResumoRapido}
                    />
                  )}

                  {POIS_LINHA_ENABLED &&
                    (carregandoPois ? (
                      <PoisSkeleton />
                    ) : (
                      <PoisLista
                        key={`pois-${poisResposta.padraoVersaoId || "sem-padrao"}`}
                        resposta={poisResposta}
                        paradaAtual={paradaAtual}
                        modalAtual={modalAtual}
                        aoClicarPoi={aoClicarPoi}
                        aoMudancaMapa={atualizarPoisMapa}
                        scrollDown={scrollDown}
                      />
                    ))}

                  {/* Avaliações fecham o conteúdo da linha, logo
                      antes do card de reporte, com abas Linha e
                      Parada atual. Os alvos são o linhaId estável
                      (com o modal) e o id da parada selecionada, não
                      os nomes exibidos. */}
                  <AvaliacoesLinhaParada
                    linhaAlvoId={linhaSelecionada.linha.id}
                    modal={modalAtual ?? undefined}
                    codigoLinha={linhaSelecionada.linha.codigo}
                    paradaAtual={paradaAtual}
                    style={{ marginHorizontal: 20, marginTop: 16 }}
                  />

                  {/* Reporte da linha fecha a tela, depois de todas as
                      seções: card discreto, toque abre o formulário já
                      com o contexto desta linha. */}
                  <PressablePadrao
                    accessibilityRole="button"
                    accessibilityLabel="Algo errado nesta linha? Avisar o NoPonto"
                    onPress={() => setReporteLinhaAberto(true)}
                    style={{
                      marginHorizontal: 20,
                      marginTop: 16,
                      padding: 14,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: cores.bordaSuave,
                      backgroundColor: cores.fundoCard,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: cores.fundoSecundario,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Flag size={20} color={cores.iconePrimario} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "700",
                          color: cores.textoPrimario,
                        }}
                      >
                        Algo errado nesta linha?
                      </Text>
                      <Text
                        style={{ fontSize: 12, color: cores.textoSecundario }}
                      >
                        Avisar o NoPonto e ajudar a corrigir as informações
                      </Text>
                    </View>
                    <ChevronRight size={18} color={cores.textoSecundario} />
                  </PressablePadrao>
                </Animated.View>
              )}
            </>
          )}
        />
      </Animated.View>

      <Animated.View
        pointerEvents="box-none"
        style={[
          { position: "absolute", right: 16, zIndex: 30, elevation: 30 },
          localButtonStyle,
        ]}
      >
        <LocalButton temLocalizacao={Boolean(location?.coords)} mapRef={mapRef} />
      </Animated.View>

      <FormularioReporte
        visivel={reporteLinhaAberto}
        aoFechar={() => setReporteLinhaAberto(false)}
        contexto="linha"
        contextoEstruturado={{
          origem: "linha",
          modal: modalAtual ?? undefined,
          linhaCodigo: linhaSelecionada?.linha.codigo || undefined,
          linhaNome: linhaSelecionada?.linha.nome || undefined,
          paradaId: paradaAtual?.paradaId,
          paradaNome: paradaAtual?.nome,
          sentido: percursoEscolhido ? `${percursoEscolhido.sentido.label} · ${percursoEscolhido.embarque.label}` : undefined,
        }}
      />

      {/* [TECLADO] teclado virtual; o tipo muda conforme o modal selecionado */}
      <TecladoPesquisa
        visivel={tecladoAberto && modoTeclado === "noponto" && isFocused}
        modalId={categoriaBusca}
        value={busca}
        onChange={alterarBusca}
        onFechar={fecharBusca}
        onConfirmar={fecharBusca}
      />
    </View>
  );
};

export default Linhas;

export { FronteiraErroTela as ErrorBoundary } from "@/src/components/FronteiraErroTela";
