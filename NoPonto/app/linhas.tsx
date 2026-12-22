import { useUserLocationWatch } from '@/src/hooks/useUserLocationWatch';import { useTutorial } from "@/src/components/tutorial/TutorialProvider";
import Skeleton from "@/src/components/ui/Skeleton";
import SkeletonMapa from "@/src/components/ui/SkeletonMapa";
import { ALTURA_NAVBAR, alturaTotalNavBar } from "@/src/constants/navegacao";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";
import { CORES_RAMAIS_TREM } from "@/src/constants/coresRamalTrem";
import { ROAD_PRESENCE_ENABLED } from '@/src/services/roadPresence';
import EstadoFavoritos from "@/src/components/estadoFavoritos";
import { useFavoritos } from "@/src/hooks/useFavoritos";
import InputBusca from "@/src/components/inputBusca";
import Chegada from "@/src/components/linhasComponents/chegada";
import TecladoPesquisa from "@/src/components/linhasComponents/TecladoPesquisa"; // [TECLADO]
import LocalButton from "@/src/components/mapaComponents/localButton";
import SelectTransporte from "@/src/components/linhasComponents/selectTransporte";
import Tarifas from "@/src/components/linhasComponents/tarifas";
import type { ChegadaParadaInfo } from "@/src/components/mapaComponents/paradaSheet";
import MapaOSM from "@/src/components/mapOSM/mapOSM";
import { MapaOSMRef } from "@/src/components/mapOSM/types";
import { chegadasDoRadar } from "@/src/services/apresentacaoRadar";
import { localizarVeiculoDoEvento } from "@/src/services/eventosParada";
import { buscarIntervaloLinha } from "@/src/services/intervaloLinha";
import {
  distanciaGeografica,
  RAIO_RADAR_METROS,
  type ParadaRadar,
} from "@/src/services/radarParada";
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
  deveBuscarPois,
  gruposPresentes,
  iconeWebCategoria,
  ordenarPoisPor,
  paginarPois,
  POIS_LINHA_ENABLED,
  rotuloCategoria,
  textoDescida,
  textoResumoPois,
  type CriterioPois,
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
  BusFront,
  Camera,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Hospital,
  Landmark,
  LucideIcon,
  Mail,
  MapPin,
  Pill,
  School,
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  Check,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Train,
  TrainFrontTunnel,
  Trees,
  Trophy,
  University,
  X,
} from "lucide-react-native";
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
import Animated, {
  FadeInUp,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context"; // [TECLADO]

// ─── Categorias → ícones ──────────────────────────────────────────────────────
// So os codigos fechados do backend; o icone do mapa web vem de
// iconeWebCategoria, no mesmo cadastro de categorias.

const ICONE_CAT: Record<string, LucideIcon> = {
  hospital: Hospital,
  terminal: Bus,
  estacao: Train,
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

function iconeParaCategoria(cat: string): LucideIcon {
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
  onFechar: () => void;
  onMostrarMapa?: () => void;
  onAbrirMapa?: () => void;
}

function PainelPoi({
  poi,
  parada,
  onFechar,
  onMostrarMapa,
  onAbrirMapa,
}: PainelPoiProps) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const Icon = iconeParaCategoria(poi.categoria);
  const cor = corGrupoCategoria(poi.categoria);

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
        <Pressable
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
        </Pressable>
      </View>

      {/* Onde descer e quanto anda depois da parada */}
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
            Desça aqui: {poi.nomeParada || parada?.nome || "parada indicada"}
          </Text>
          <Text style={{ fontSize: 11, color: cores.textoSecundario }}>
            {textoDescida(poi)} · linha pontilhada no mapa
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        {onMostrarMapa && (
          <Pressable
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
          </Pressable>
        )}
        {onAbrirMapa && (
          <Pressable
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
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

// ─── Lista POIs ───────────────────────────────────────────────────────────────

interface PoisListaProps {
  resposta: PoisPorPadraoVersao;
  aoClicarPoi: (poi: PoiLinha) => void;
  scrollDown?: () => void;
}

const CRITERIOS_POIS: { criterio: CriterioPois; rotulo: string }[] = [
  { criterio: "relevancia", rotulo: "Relevância" },
  { criterio: "itinerario", rotulo: "No caminho" },
  { criterio: "distancia", rotulo: "Perto da parada" },
];

// Abaixo da tarifa: busca por nome dentro da linha, filtro por tipo,
// ordenacao por relevancia e paginacao local para nao poluir o
// painel. Clicar abre o painel do POI com a opcao de mostrar no mapa.
function PoisLista({ resposta, aoClicarPoi, scrollDown }: PoisListaProps) {
  const { cores } = useTema();
  const [termo, setTermo] = useState("");
  const [grupo, setGrupo] = useState<GrupoPoi | null>(null);
  const [somenteDestaques, setSomenteDestaques] = useState(false);
  const [criterio, setCriterio] = useState<CriterioPois>("relevancia");
  const [paginas, setPaginas] = useState(1);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const pois = resposta.itens;
  const grupos = gruposPresentes(pois);
  const filtrados = ordenarPoisPor(
    buscarPois(pois, { termo, grupo, somenteDestaques }),
    criterio,
  );
  const { exibidos, total, temMais } = paginarPois(filtrados, paginas);

  if (pois.length === 0) return null;

  const reiniciar = () => setPaginas(1);
  const filtrosAtivos = (grupo ? 1 : 0) + (somenteDestaques ? 1 : 0) + (criterio !== "relevancia" ? 1 : 0);

  const chip = (ativa: boolean) => ({
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ativa ? cores.fundoPrimario : cores.borda,
    backgroundColor: ativa ? cores.fundoPrimario : cores.fundoCard,
  });
  const chipTexto = (ativa: boolean) => ({
    fontSize: 12,
    fontWeight: "600" as const,
    color: ativa ? cores.textoSobrePrimario : cores.textoPrimario,
  });

  return (
    <View style={{ marginBottom: 16 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginHorizontal: 20,
          marginBottom: 4,
          marginTop: 4,
        }}
      >
        <Text
          style={{
            fontSize: 16,
            fontWeight: "700",
            flex: 1,
            color: cores.textoPrimario,
          }}
        >
          Pontos de Interesse
        </Text>
        <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
          {exibidos.length} de {total}
        </Text>
      </View>

      <Text
        style={{
          fontSize: 12,
          color: cores.textoSecundario,
          marginHorizontal: 20,
          marginBottom: 10,
        }}
      >
        {textoResumoPois(resposta)}
      </Text>

      {/* Busca e filtros numa linha so: o painel abre embaixo, sem
          empurrar a lista com duas fileiras de chips permanentes. */}
      <View style={{ flexDirection: "row", gap: 8, marginHorizontal: 20, marginBottom: 10 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard }}>
          <Search size={15} color={cores.textoSecundario} />
          <TextInput
            value={termo}
            onChangeText={(texto) => { setTermo(texto); reiniciar(); }}
            placeholder="Buscar nesta linha"
            placeholderTextColor={cores.textoSecundario}
            returnKeyType="search"
            accessibilityLabel="Buscar ponto de interesse nesta linha"
            style={{ flex: 1, paddingVertical: 10, fontSize: 13, color: cores.textoPrimario }}
          />
          {termo.length > 0 && (
            <Pressable onPress={() => { setTermo(""); reiniciar(); }} accessibilityLabel="Limpar busca" hitSlop={8}>
              <X size={15} color={cores.textoSecundario} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setFiltrosAbertos(!filtrosAbertos)}
          accessibilityRole="button"
          accessibilityLabel={filtrosAbertos ? "Fechar filtros" : "Abrir filtros e ordenação"}
          accessibilityState={{ expanded: filtrosAbertos }}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: filtrosAtivos > 0 ? cores.fundoPrimario : cores.borda, backgroundColor: filtrosAtivos > 0 ? cores.fundoPrimario : cores.fundoCard }}
        >
          <SlidersHorizontal size={15} color={filtrosAtivos > 0 ? cores.textoSobrePrimario : cores.textoPrimario} />
          <Text style={{ fontSize: 12, fontWeight: "700", color: filtrosAtivos > 0 ? cores.textoSobrePrimario : cores.textoPrimario }}>
            Filtros{filtrosAtivos > 0 ? ` (${filtrosAtivos})` : ""}
          </Text>
          <ChevronDown size={13} color={filtrosAtivos > 0 ? cores.textoSobrePrimario : cores.textoSecundario} style={{ transform: [{ rotate: filtrosAbertos ? "180deg" : "0deg" }] }} />
        </Pressable>
      </View>

      {!filtrosAbertos && filtrosAtivos > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 10, gap: 8 }}>
          {grupo && (
            <Pressable onPress={() => { setGrupo(null); reiniciar(); }} accessibilityLabel="Remover filtro de tipo" style={chip(true)}>
              <Text style={chipTexto(true)}>{grupos.find((g) => g.grupo === grupo)?.rotulo ?? grupo}  ×</Text>
            </Pressable>
          )}
          {somenteDestaques && (
            <Pressable onPress={() => { setSomenteDestaques(false); reiniciar(); }} accessibilityLabel="Remover filtro só destaques" style={chip(true)}>
              <Text style={chipTexto(true)}>Só destaques  ×</Text>
            </Pressable>
          )}
          {criterio !== "relevancia" && (
            <Pressable onPress={() => { setCriterio("relevancia"); reiniciar(); }} accessibilityLabel="Voltar ordenação para relevância" style={chip(true)}>
              <Text style={chipTexto(true)}>{CRITERIOS_POIS.find((c) => c.criterio === criterio)?.rotulo}  ×</Text>
            </Pressable>
          )}
        </ScrollView>
      )}

      {filtrosAbertos && (
        <View style={{ marginHorizontal: 20, marginBottom: 10, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoCard, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>Tipo de lugar</Text>
            {filtrosAtivos > 0 && (
              <Pressable onPress={() => { setGrupo(null); setSomenteDestaques(false); setCriterio("relevancia"); reiniciar(); }} hitSlop={8}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoDestaque }}>Limpar</Text>
              </Pressable>
            )}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[{ grupo: null as GrupoPoi | null, rotulo: "Todos", quantidade: pois.length }, ...grupos].map((opcao) => {
              const ativa = grupo === opcao.grupo;
              return (
                <Pressable key={opcao.grupo ?? "todos"} onPress={() => { setGrupo(opcao.grupo); reiniciar(); }} accessibilityState={{ selected: ativa }} style={[chip(ativa), { flexDirection: "row", alignItems: "center", gap: 4 }]}>
                  {ativa && <Check size={12} color={cores.textoSobrePrimario} strokeWidth={3} />}
                  <Text style={chipTexto(ativa)}>{opcao.rotulo} · {opcao.quantidade}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => { setSomenteDestaques(!somenteDestaques); reiniciar(); }} accessibilityState={{ selected: somenteDestaques }} style={[chip(somenteDestaques), { flexDirection: "row", alignItems: "center", gap: 4 }]}>
              <Star size={12} color={somenteDestaques ? cores.textoSobrePrimario : cores.textoSecundario} fill={somenteDestaques ? cores.textoSobrePrimario : "transparent"} />
              <Text style={chipTexto(somenteDestaques)}>Só destaques</Text>
            </Pressable>
          </View>
          <View style={{ height: 1, backgroundColor: cores.bordaSuave }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <ArrowUpDown size={13} color={cores.textoSecundario} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoPrimario }}>Ordenar por</Text>
          </View>
          <View style={{ flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
            {CRITERIOS_POIS.map((opcao) => {
              const ativa = criterio === opcao.criterio;
              return (
                <Pressable key={opcao.criterio} onPress={() => { setCriterio(opcao.criterio); reiniciar(); }} accessibilityState={{ selected: ativa }} style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: ativa ? cores.fundoCard : "transparent" }}>
                  <Text style={{ fontSize: 11, fontWeight: ativa ? "800" : "600", color: ativa ? cores.textoPrimario : cores.textoSecundario }}>{opcao.rotulo}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={() => setFiltrosAbertos(false)} style={{ paddingVertical: 10, borderRadius: 12, alignItems: "center", backgroundColor: cores.fundoPrimario }}>
            <Text style={{ fontSize: 12, fontWeight: "800", color: cores.textoSobrePrimario }}>Ver {total} {total === 1 ? "ponto" : "pontos"}</Text>
          </Pressable>
        </View>
      )}

      {total === 0 ? (
        <Text
          style={{
            fontSize: 13,
            color: cores.textoSecundario,
            marginHorizontal: 20,
            paddingVertical: 12,
          }}
        >
          Nenhum ponto nesta linha com esse filtro. Limpe a busca ou troque o
          tipo.
        </Text>
      ) : (
        <View
          style={{
            marginHorizontal: 20,
            borderRadius: 16,
            overflow: "hidden",
            backgroundColor: cores.fundoCard,
            borderWidth: 1,
            borderColor: cores.borda,
          }}
        >
          {exibidos.map((poi, index) => {
            const Icon = iconeParaCategoria(poi.categoria);
            const cor = corGrupoCategoria(poi.categoria);
            const isLast = index === exibidos.length - 1;
            return (
              <Pressable
                key={poi.poiId}
                onPress={() => aoClicarPoi(poi)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  padding: 14,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: cores.bordaSuave,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: cor.fundo,
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Icon size={16} color={cor.texto} />
                </View>
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Text
                      style={{
                        fontWeight: "600",
                        fontSize: 13,
                        color: cores.textoPrimario,
                        flexShrink: 1,
                      }}
                      numberOfLines={1}
                    >
                      {poi.nome}
                    </Text>
                    {poi.destaque && (
                      <Star size={12} color="#d97706" fill="#d97706" />
                    )}
                  </View>
                  <Text
                    style={{
                      fontSize: 11,
                      color: cores.textoSecundario,
                      marginTop: 1,
                    }}
                    numberOfLines={1}
                  >
                    {rotuloCategoria(poi.categoria)} · {textoDescida(poi)}
                  </Text>
                </View>
                <ChevronDown
                  size={14}
                  color={cores.textoSecundario}
                  style={{ transform: [{ rotate: "-90deg" }] }}
                />
              </Pressable>
            );
          })}
        </View>
      )}

      {(temMais || paginas > 1) && (
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            marginHorizontal: 20,
            marginTop: 10,
          }}
        >
          {temMais && (
            <Pressable
              onPress={() => {
                setPaginas(paginas + 1);
                if (scrollDown) setTimeout(scrollDown, 200);
              }}
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: cores.fundoPrimario,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: cores.textoInverso,
                }}
              >
                Mostrar mais ({exibidos.length} de {total})
              </Text>
              <ChevronDown size={13} color={cores.textoInverso} />
            </Pressable>
          )}
          {paginas > 1 && (
            <Pressable
              onPress={() => setPaginas(1)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: cores.borda,
                backgroundColor: cores.fundoCard,
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: cores.textoPrimario,
                }}
              >
                Menos
              </Text>
              <ChevronUp size={13} color={cores.textoPrimario} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

// Skeleton dos pontos de interesse no formato da lista final: a tela da
// linha entra na hora e so esta secao, que depende da rede, espera.
function PoisSkeleton() {
  const { cores } = useTema();
  return (
    <View accessibilityLabel="Carregando pontos de interesse" style={{ marginBottom: 16 }}>
      <View style={{ marginHorizontal: 20, marginBottom: 10, marginTop: 4 }}>
        <Skeleton style={{ width: 150, height: 17, borderRadius: 6}} />
      </View>
      <View style={{
        marginHorizontal: 20, borderRadius: 16, overflow: "hidden",
        backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.borda,
      }}>
        {[0, 1, 2].map((linha) => (
          <View key={linha} style={{
            flexDirection: "row", alignItems: "center", padding: 14,
            borderBottomWidth: linha === 2 ? 0 : 1, borderBottomColor: cores.bordaSuave,
          }}>
            <Skeleton style={{ width: 36, height: 36, borderRadius: 10, marginRight: 12}} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton style={{ width: linha === 1 ? "48%" : "64%", height: 13, borderRadius: 5}} />
              <Skeleton style={{ width: "34%", height: 11, borderRadius: 5}} />
            </View>
          </View>
        ))}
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
  const fecharTeclado = useCallback(() => { setTecladoAberto(false); Keyboard.dismiss(); }, []);

  // ─── Modal de transporte ──────────────────────────────────────────────────

  const [modal, setModal] = useState<string | null>("Onibus");

  const modalAlteradoPeloUsuario = useRef(false);
  useEffect(() => {
    let ativa = true;
    const lista = [
      { id: "onibus", nome: "Onibus" },
      { id: "brt", nome: "BRT" },
      { id: "trem", nome: "Trem" },
    ];
    carregarModalSelecionado().then((salvo) => {
      if (!ativa || modalAlteradoPeloUsuario.current) return;
      const escolhido = lista.find((item) => item.id === salvo) ?? lista[0];
      setModal(escolhido.nome);
    });
    return () => { ativa = false; };
  }, []);

  const iconeBusca = useMemo<LucideIcon>(() => {
    if (modal === "BRT") return Bus;
    if (modal === "Trem") return Train;
    if (modal === "Metro") return TrainFrontTunnel;
    return BusFront;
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

  // O rótulo é apresentação; cada opção preserva a identidade da versão V2.
  const opcoesPercurso = useMemo(() => {
    const nomeCurto = (nome: string) => nome.split("/")
      .map((parte) => parte.split("::")[0].trim()).filter(Boolean).join(" / ");
    const padroes = itinerario?.padroesV2 ?? [];
    const opcoes = padroes.map((padrao) => ({
      value: padrao.padraoVersaoId,
      sentidoId: padrao.sentidoId,
      label: nomeCurto(padrao.rotulo) || nomeCurto(padrao.sentidoNome),
      destino: nomeCurto(padrao.sentidoNome),
      plataforma: padrao.sentidoNome.match(/::\s*(Plat(?:aforma)?\.?\s*[^/:]+)/i)?.[1]?.trim(),
    }));
    const diferenciadas = opcoes.map((opcao) => {
      if (opcoes.filter((item) => item.label === opcao.label).length === 1) return opcao;
      const detalhes = [opcao.destino !== opcao.label ? opcao.destino : null, opcao.plataforma]
        .filter(Boolean).join(" · ");
      return { ...opcao, label: detalhes ? `${opcao.label} · ${detalhes}` : opcao.label };
    });
    return diferenciadas.map((opcao, index) => {
      const iguais = diferenciadas.filter((item) => item.label === opcao.label);
      // Não descarta padrões com nomes iguais, nem seleciona um deles automaticamente.
      const ordem = diferenciadas.slice(0, index + 1).filter((item) => item.label === opcao.label).length;
      return { ...opcao, label: iguais.length > 1 ? `${opcao.label} (variação ${ordem})` : opcao.label };
    });
  }, [itinerario]);
  const padraoSelecionado = itinerario?.padroesV2?.find((padrao) =>
    padrao.padraoVersaoId === padraoVersaoSelecionado && padrao.sentidoId === sentidoSelecionado);

  useEffect(() => {
    if (padraoVersaoSelecionado && !padraoSelecionado) {
      setSentidoSelecionado(null);
      setPadraoVersaoSelecionado(null);
    }
  }, [padraoVersaoSelecionado, padraoSelecionado]);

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

  // ─── Ao selecionar sentido: carrega POIs ─────────────────────────────────
  // Atras de EXPO_PUBLIC_POIS_LINHA_ENABLED, desligada por padrao:
  // desligada, a secao nem aparece e o endpoint nem e chamado.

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

  useEffect(() => {
    setParadaManualId(null);
  }, [linhaSelecionada?.linha.id, padraoVersaoSelecionado]);

  const paradaAutomatica = useMemo(() => {
    if (!location?.coords || paradasSentido.length === 0) return null;
    return paradasSentido.reduce<Parada | null>((melhor, parada) => {
      const distancia = distanciaGeografica(location.coords, parada);
      if (distancia > RAIO_RADAR_METROS) return melhor;
      if (!melhor) return parada;
      return distancia < distanciaGeografica(location.coords, melhor)
        ? parada
        : melhor;
    }, null);
  }, [location, paradasSentido]);

  const paradaAtual = useMemo(
    () =>
      (paradaManualId
        ? paradasSentido.find((parada) => parada.paradaId === paradaManualId)
        : null) ?? paradaAutomatica,
    [paradaManualId, paradasSentido, paradaAutomatica],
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

  const mapRef = useRef<MapaOSMRef>(null);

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

  const panGesture = Gesture.Pan()
    .onStart(() => {
      startH.value = containerH.value;
    })
    .onUpdate((e) => {
      const nh = startH.value - e.translationY;
      if (nh >= MIN_H && nh <= MAX_H) containerH.value = nh;
    })
    .onEnd((e) => {
      const nh = startH.value - e.translationY;
      if (nh < MIN_H + 60) containerH.value = withSpring(MIN_H);
      else if (nh > MAX_H - 60) containerH.value = withSpring(MAX_H);
      else if (Math.abs(nh - DEF_H) < 90) containerH.value = withSpring(DEF_H);
      else containerH.value = withSpring(Math.max(MIN_H, Math.min(MAX_H, nh)));
    });

  const animStyle = useAnimatedStyle(() => ({
    height: containerH.value,
    paddingTop: containerH.value > screenH * 0.95 ? sbH : 0,
  }));

  const localButtonStyle = useAnimatedStyle(() => ({
    bottom: containerH.value + 16,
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

  const scrollRef = useRef<FlatList>(null);
  const aoMapaPronto = useCallback(() => setMapaPronto(true), []);
  const aoTocarParadaMapa = useCallback((parada: Parada) => {
    if (paradasSentido.some((item) => item.paradaId === parada.paradaId))
      setParadaManualId(parada.paradaId);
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
      {jaFocou ? (
        <MapaOSM
          ref={mapRef}
          location={location}
          linhasParaMostrar={dadosParaMapa}
          darkMode={temaAtual === "escuro"}
          posicaoCreditoMapa="separacao-infos"
          onReady={aoMapaPronto}
          onStopPress={aoTocarParadaMapa}
        />
      ) : (
        <SkeletonMapa />
      )}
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
          onFechar={() => {
            setPoiSelecionado(null);
            setParadaPoi(null);
          }}
          onMostrarMapa={mostrarPoiNoMapa}
          onAbrirMapa={abrirNoMapa}
        />
      )}

      {/* Panel inferior */}
      <Animated.View
        style={[
          animStyle,
          {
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
          <View style={{ alignItems: "center", paddingVertical: 14 }}>
            <View
              style={{
                width: 44,
                height: 5,
                borderRadius: 3,
                backgroundColor: cores.borda,
              }}
            />
          </View>
        </GestureDetector>

        {/* Seletor de modal */}
        <View style={{ paddingBottom: 8, backgroundColor: cores.fundoApp }}>
          <Text
            style={{
              fontSize: 22,
              fontWeight: "700",
              textAlign: "center",
              color: cores.textoPrimario,
              marginTop: 2,
            }}
          >
            Linhas e Horários
          </Text>
          <SelectTransporte
            modal={modal}
            setModal={(m) => {
              modalAlteradoPeloUsuario.current = true;
              setModal(m);
            }}
          />
        </View>

        <FlatList
          ref={scrollRef}
          scrollEnabled={!buscaAtiva}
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
                  onSubmitEditing={fecharTeclado} // [TECLADO]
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
                {/* Uma escolha associa sentido e versão do padrão operacional V2. */}
                {linhaSelecionada && (
                  <View style={{ marginTop: 16 }}>
                    <Select
                      key={linhaSelecionada.linha.id}
                      placeholder={
                        estadoPercurso?.estado === "erro" ? "Percursos temporariamente indisponíveis"
                          : !estadoPercurso || estadoPercurso.estado === "carregando" ? "Carregando percursos…"
                          : opcoesPercurso.length === 0 ? "Nenhum percurso publicado"
                          : "Selecione o percurso"
                      }
                      className="!w-[90%] self-center"
                      options={opcoesPercurso}
                      value={padraoVersaoSelecionado}
                      onChange={(versaoId) => {
                        const percurso = opcoesPercurso.find((item) => item.value === versaoId);
                        if (!percurso) return;
                        setSentidoSelecionado(percurso.sentidoId);
                        setPadraoVersaoSelecionado(percurso.value);
                        setPoisResposta(POIS_VAZIO);
                        setPoiSelecionado(null);
                        setParadaPoi(null);
                        mapRef.current?.limparPoi();
                      }}
                    />
                    {estadoPercurso?.estado === "erro" && <Pressable accessibilityRole="button"
                      onPress={() => {
                        if (modalAtual) void garantirItinerario(linhaSelecionada.linha.id,
                          linhaSelecionada.linha.codigo || linhaSelecionada.linha.nome, modalAtual, true);
                      }} style={{ minHeight: 44, width: "90%", alignSelf: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 12, color: cores.textoPrimario }}>Tentar carregar percursos novamente</Text>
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
                  {/* Título: só código da linha */}
                  <Text
                    style={{
                      marginLeft: 20,
                      marginBottom: 12,
                      fontWeight: "700",
                      fontSize: 17,
                      color: cores.textoPrimario,
                    }}
                  >
                    {apresentarIdentidadeLinha({ ...linhaSelecionada.linha, modal: modalAtual }).titulo}
                    {"  "}
                    <Text
                      style={{
                        fontWeight: "400",
                        fontSize: 13,
                        color: cores.textoSecundario,
                      }}
                    >
                      {opcoesPercurso.find((percurso) => percurso.value === padraoVersaoSelecionado)?.label}
                    </Text>
                  </Text>

                  <Chegada
                    parada={paradaAtual}
                    chegada={chegadas[0] ?? null}
                    proxima={proximaChegada}
                    intervalo={
                      intervaloMinutos != null
                        ? `~${Math.round(intervaloMinutos)} min`
                        : null
                    }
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
                  />

                  {POIS_LINHA_ENABLED &&
                    (carregandoPois ? (
                      <PoisSkeleton />
                    ) : (
                      <PoisLista
                        key={poisResposta.padraoVersaoId || "pois"}
                        resposta={poisResposta}
                        aoClicarPoi={aoClicarPoi}
                        scrollDown={scrollDown}
                      />
                    ))}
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

      {/* [TECLADO] teclado virtual; o tipo muda conforme o modal selecionado */}
      <TecladoPesquisa
        visivel={tecladoAberto && modoTeclado === "noponto" && isFocused}
        modalId={categoriaBusca}
        value={busca}
        onChange={alterarBusca}
        onFechar={fecharBusca}
        onConfirmar={fecharTeclado}
      />
    </View>
  );
};

export default Linhas;