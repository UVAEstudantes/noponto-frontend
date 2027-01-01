import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, DeviceEventEmitter, Dimensions, Keyboard, ScrollView, Text, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowDown, ArrowLeft, Check, ArrowRight, ArrowUp, ArrowUpDown, Briefcase, Bus, ChevronDown, ChevronRight, CircleAlert, Clock3, Compass, Flag,
  Footprints, GraduationCap, Home, LogIn, LogOut, MapPin, Navigation, Plus, Repeat, Route as RouteIcon, School,
  Play, Search, SearchX, SlidersHorizontal, Star, TrainFront, Wallet, WifiOff, X, Zap,
} from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import PressablePadrao from "../ui/PressablePadrao";
import TecladoPesquisa from "../linhasComponents/TecladoPesquisa";
import Interruptor from "../ui/Interruptor";
import SecaoRecolhivel from "../ui/SecaoRecolhivel";
import type { LinhaParaMostrar } from "../mapOSM/types";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { alturaTotalNavBar } from "@/src/constants/navegacao";
import { MODAIS_ROTA, buscarLugares, buscarRotas, type LugarBusca, type ModalRota, type OrdenacaoRotas, type PontoRota, type RotaPlanejada } from "@/src/services/rotasApi";
import { carregarEnderecos, removerEndereco, salvarEndereco, type EnderecoSalvo, type IconeEndereco } from "@/src/services/enderecosSalvos";
import { agruparRotas, aplicarAlternativas, chaveAlternativa, nomeLinhaLegivel, type GrupoRotas } from "@/src/services/rotasAgrupamento";
import { buscarOpcoesPorNome } from "@/src/services/mobilidadeRio";
import { categoriaLinhaV2 } from "@/src/types/estruturaV2";
import { router } from "expo-router";
import SeletorHorario from "./radarProgramado/SeletorHorario";
import { DIAS_SEMANA } from "./radarProgramado/repeticao";
import {
  carregarRotinas, nomePadraoRotina, salvarRotina,
  type PedidoRotasMapa, type RotinaRota,
} from "@/src/services/rotinas";
import PercursoGuiado from "@/src/features/rotinas/PercursoGuiado";
import type {
  AvisoClimaRotina, AvisoDescerRotina, VozPercursoRotina,
} from "@/src/services/rotinasCore";

const ICONES: { id: IconeEndereco; rotulo: string; Icon: any }[] = [
  { id: "casa", rotulo: "Casa", Icon: Home }, { id: "trabalho", rotulo: "Trabalho", Icon: Briefcase },
  { id: "faculdade", rotulo: "Faculdade", Icon: GraduationCap }, { id: "escola", rotulo: "Escola", Icon: School },
  { id: "estrela", rotulo: "Favorito", Icon: Star }, { id: "pin", rotulo: "Lugar", Icon: MapPin },
];
const iconeDe = (id: IconeEndereco) => ICONES.find((i) => i.id === id)?.Icon ?? MapPin;
const fmtTempo = (min?: number | null) => min == null ? "—" : min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;
const fmtReal = (v?: number | null) => v == null ? "tarifa a confirmar" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDistancia = (m?: number | null) => m == null ? "" : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
const horaDe = (data: Date) => data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const chegada = (min?: number | null) => min == null ? "" : horaDe(new Date(Date.now() + min * 60000));
const trocasDe = (rota: RotaPlanejada) => rota.baldeacoes ?? Math.max(0, (rota.pernas?.length ?? 1) - 1);
const ROTULO_ORDENACAO: Record<OrdenacaoRotas, string> = {
  tempo: "Menor tempo", caminhada: "Menor caminhada", valor: "Menor valor", trocas: "Menos trocas",
};
// Linha escolhida nos filtros: so entra pela busca validada no
// teclado do app, nunca texto livre solto.
interface LinhaEscolhida { codigo: string; modal: ModalRota; rotulo: string }
const distanciaMetrosEntre = (a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }) => {
  const kx = 111320 * Math.cos(a.latitude * Math.PI / 180);
  return Math.hypot((b.longitude - a.longitude) * kx, (b.latitude - a.latitude) * 110540);
};
const ROTULO_MODAL: Record<string, string> = { onibus: "Ônibus", brt: "BRT", vlt: "VLT", metro: "Metrô", trem: "Trem", barca: "Barca" };
const rotuloModal = (modal?: string | null) => ROTULO_MODAL[modal ?? ""] ?? "Veículo";
// Paradas depois do embarque ate descer (inclui a do desembarque):
// a lista da perna traz embarque..desembarque, entao e tamanho - 1.
const paradasAteDescer = (perna?: { paradas?: unknown[]; embarque?: { ordem?: number | null } | null; desembarque?: { ordem?: number | null } | null } | null) => {
  const daLista = (perna?.paradas?.length ?? 0) - 1;
  if (daLista > 0) return daLista;
  const daOrdem = (perna?.desembarque?.ordem ?? 0) - (perna?.embarque?.ordem ?? 0);
  return daOrdem > 0 ? daOrdem : null;
};
const coordenadaValida = (lat?: number | null, lng?: number | null) =>
  lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)
  && lat >= -35 && lat <= 6 && lng >= -75 && lng <= -30;

export function desenhoDaRota(rota: RotaPlanejada | null, origem: PontoRota | null, destino: PontoRota | null): LinhaParaMostrar[] {
  const itens: LinhaParaMostrar[] = [];
  // Pinos de origem/destino sempre no mapa: na previa (antes de
  // buscar) sao eles que mostram onde cada ponta caiu e distinguem
  // lugares homonimos; com rota, marcam as pontas da caminhada.
  const pino = (ponto: PontoRota | null, papel: "origem" | "destino") => {
    if (!ponto || !coordenadaValida(ponto.latitude, ponto.longitude)) return;
    itens.push({ nome: papel === "origem" ? "Origem" : "Destino",
      cor: papel === "origem" ? "#22C55E" : "#EF4444", segmentos: [],
      coordenadas: [[ponto.latitude, ponto.longitude]],
      structureKey: `rota-pino:${papel}:${ponto.latitude.toFixed(5)},${ponto.longitude.toFixed(5)}`,
      mostrarParadas: true,
      paradas: [{ paradaId: `rota-previa-${papel}`, nome: ponto.nome, ordem: 0,
        latitude: ponto.latitude, longitude: ponto.longitude, posicaoLinha: 0,
        destaqueRota: papel === "origem" ? "embarque" as const : "final" as const }] });
  };
  pino(origem, "origem"); pino(destino, "destino");
  if (!rota) return itens;
  const totalPernas = rota.pernas?.length ?? 0;
  (rota.pernas ?? []).forEach((perna, i) => {
    let geo = (perna.geometria ?? []).filter((p) => coordenadaValida(p.latitude, p.longitude)).map((p) => [p.latitude, p.longitude] as [number, number]);
    // Sem geometria recortada, o tracado liga as paradas da perna:
    // melhor a linha pelas paradas do que nenhum tracado no mapa.
    if (geo.length < 2) geo = (perna.paradas ?? [])
      .filter((par) => coordenadaValida(par.latitude, par.longitude))
      .map((par) => [par.latitude!, par.longitude!] as [number, number]);
    // Paradas antes do embarque (quando o backend manda): bolinhas
    // cinza menores, para saber quao longe o veiculo ainda esta.
    // A do proprio embarque sai da lista, ela ja tem o pino verde.
    const embarquePerna = perna.paradas?.[0] ?? perna.embarque;
    const idsAntes = new Set<string>();
    const paradasAntes = [...(perna.paradasAntesEmbarque ?? [])]
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
      .filter((p) => coordenadaValida(p.latitude, p.longitude))
      .filter((p) => {
        const id = p.id ?? p.paradaId;
        if (id && idsAntes.has(String(id))) return false;
        if (id) idsAntes.add(String(id));
        if (!embarquePerna) return true;
        const mesmoId = id != null
          && String(id) === String(embarquePerna.id ?? embarquePerna.paradaId ?? "");
        const colada = coordenadaValida(embarquePerna.latitude, embarquePerna.longitude)
          && distanciaMetrosEntre(
            { latitude: p.latitude!, longitude: p.longitude! },
            { latitude: embarquePerna.latitude!, longitude: embarquePerna.longitude! }) < 25;
        return !mesmoId && !colada;
      });
    // Trecho antes do embarque em cinza tracejado, abaixo do
    // principal, so para ver o veiculo vindo. Fora de coordenadas
    // e do enquadramento, que continua sendo o da rota principal.
    // Sem geometria do backend, liga as paradas anteriores ate o
    // embarque: reta pelas paradas melhor que trecho nenhum.
    let antes = (perna.geometriaAntesEmbarque ?? [])
      .filter((p) => coordenadaValida(p.latitude, p.longitude))
      .map((p) => [p.latitude, p.longitude] as [number, number]);
    if (antes.length < 2 && paradasAntes.length) {
      antes = paradasAntes.map((p) => [p.latitude!, p.longitude!] as [number, number]);
      const ponta = geo[0] ?? (coordenadaValida(embarquePerna?.latitude, embarquePerna?.longitude)
        ? [embarquePerna!.latitude!, embarquePerna!.longitude!] as [number, number] : null);
      if (ponta && distanciaMetrosEntre(
        { latitude: antes[antes.length - 1][0], longitude: antes[antes.length - 1][1] },
        { latitude: ponta[0], longitude: ponta[1] }) >= 25) antes.push(ponta);
      if (antes.length < 2) antes = [];
    }
    if (geo.length > 1) itens.push({ nome: nomeLinhaLegivel(perna.linhaCodigo), modal: perna.modal ?? undefined,
      cor: identidadeModalMapa(perna.modal).cor, segmentos: [geo], coordenadas: geo,
      segmentosSuaves: antes.length > 1 ? [antes] : undefined,
      structureKey: `rota:${i}:${perna.linhaCodigo}:${geo.length}:${geo[0][0].toFixed(5)},${geo[0][1].toFixed(5)}:${geo[geo.length - 1][0].toFixed(5)},${geo[geo.length - 1][1].toFixed(5)}:antes${antes.length}:${antes[0]?.[0].toFixed(5) ?? ""},${antes[0]?.[1].toFixed(5) ?? ""}:${paradasAntes.length}:${paradasAntes[0]?.id ?? paradasAntes[0]?.paradaId ?? ""}`, mostrarParadas: true,
      // Paradas da rota primeiro (a [0] e o embarque, usada para
      // ordenar quem vem); as de antes vao no fim, em cinza.
      paradas: [...(perna.paradas ?? []).filter((p) => p.latitude != null && p.longitude != null)
        .map((p, j, lista) => ({ paradaId: p.id ?? p.paradaId ?? `rota-${i}-${j}`, nome: p.nome, ordem: p.ordem ?? j,
          latitude: p.latitude!, longitude: p.longitude!, posicaoLinha: j,
          // Embarque/desembarque/troca/final ganham pino maior no mapa;
          // as intermediarias ficam visiveis mesmo com zoom afastado.
          destaqueRota: j === 0 ? (i === 0 ? "embarque" as const : "troca" as const)
            : j === lista.length - 1 ? (i === totalPernas - 1 ? "final" as const : "troca" as const)
            : "rota" as const })),
        ...paradasAntes.map((p, j) => ({
          paradaId: p.id ?? p.paradaId ?? `rota-antes-${i}-${j}`, nome: p.nome,
          ordem: p.ordem ?? j - paradasAntes.length,
          latitude: p.latitude!, longitude: p.longitude!,
          posicaoLinha: j - paradasAntes.length, destaqueRota: "antes" as const }))] });
  });
  // Caminhadas como segmentos próprios (origem→embarque, troca, desembarque→destino).
  (rota.etapas ?? []).filter((e) => (e.tipo === "caminhada" || e.tipo === "baldeacao") && (e.geometria?.length ?? 0) > 1)
    .forEach((e, i) => { const geo = e.geometria!.filter((p) => coordenadaValida(p.latitude, p.longitude)).map((p) => [p.latitude, p.longitude] as [number, number]);
      // Chave com as pontas: so indice+tamanho reaproveitava
      // o desenho anterior quando a geometria nova tinha o
      // mesmo numero de pontos (reta velha no lugar do
      // caminho real da etapa).
      itens.push({ nome: "Caminhada", cor: "#9CA3AF", segmentos: [geo], coordenadas: geo,
        structureKey: `rota-pe:${i}:${geo.length}:${geo[0]?.[0].toFixed(5)},${geo[0]?.[1].toFixed(5)}:${geo[geo.length - 1]?.[0].toFixed(5)},${geo[geo.length - 1]?.[1].toFixed(5)}`,
        mostrarParadas: false, paradas: [] }); });
  if (!itens.length && (rota.geometria?.length ?? 0) > 1) {
    const geo = rota.geometria!.filter((p) => coordenadaValida(p.latitude, p.longitude)).map((p) => [p.latitude, p.longitude] as [number, number]);
    itens.push({ nome: nomeLinhaLegivel(rota.linhaCodigo), cor: identidadeModalMapa(rota.pernas?.[0]?.modal).cor,
      segmentos: [geo], coordenadas: geo, structureKey: "rota:geral", mostrarParadas: false, paradas: [] });
  }
  // Caminhada sem geometria: reta origem->embarque e
  // desembarque->destino, para as pontas nao sumirem do mapa.
  const pernasRota = rota.pernas ?? [];
  const reta = (a: { latitude?: number | null; longitude?: number | null } | null | undefined,
    b: { latitude?: number | null; longitude?: number | null } | null | undefined, chave: string) => {
    if (!coordenadaValida(a?.latitude, a?.longitude) || !coordenadaValida(b?.latitude, b?.longitude)) return;
    const geo: [number, number][] = [[a!.latitude!, a!.longitude!], [b!.latitude!, b!.longitude!]];
    itens.push({ nome: "Caminhada", cor: "#9CA3AF", segmentos: [geo], coordenadas: geo,
      structureKey: chave, mostrarParadas: false, paradas: [] });
  };
  if (!itens.some((item) => item.nome === "Caminhada")) {
    reta(origem, pernasRota[0]?.embarque, "rota-pe:origem");
    reta(pernasRota[pernasRota.length - 1]?.desembarque, destino, "rota-pe:destino");
  }
  return itens;
}

export interface PernaDesenho {
  codigo: string; modal: string; sentidoNome?: string | null;
  // Nas alternativas agrupadas: indice da rota e perna que muda,
  // para o mapa assinar o tempo real e medir a proximidade.
  chaveProximidade?: string; pernaVariavel?: boolean; indicePerna?: number;
  embarque?: { latitude: number; longitude: number } | null;
  geometria?: { latitude: number; longitude: number }[];
  geometriaAntesEmbarque?: { latitude: number; longitude: number }[];
}
interface Props {
  localizacao: { latitude: number; longitude: number } | null;
  aoFechar: () => void;
  aoDesenhar: (linhas: LinhaParaMostrar[], pontos: { latitude: number; longitude: number }[],
    pernas: PernaDesenho[], apenasProximos: boolean, enquadrar: boolean) => void;
  aoAjustarFolha: (alturaPx: number) => void;
  // Minutos do veiculo mais perto do embarque, por alternativa
  // (chaveAlternativa: rota:perna:codigo).
  proximidades?: Record<string, number>;
  destinoInicial?: LugarBusca | null;
  // Pedido vindo das Rotinas: criar entra limpo para escolher as
  // pontas; startar entra preenchido e buscando ate os detalhes.
  pedidoInicial?: PedidoRotasMapa | null;
}

type Tela = "busca" | "filtros" | "resultados" | "detalhes" | "percurso";

export default function RotasPainel({ localizacao, aoFechar, aoDesenhar, aoAjustarFolha, proximidades, destinoInicial, pedidoInicial }: Props) {
  const { cores } = useTema(); const insets = useSafeAreaInsets();
  const [tela, setTela] = useState<Tela>("busca");
  const [voltaFiltros, setVoltaFiltros] = useState<"busca" | "resultados">("busca");
  const [origem, setOrigem] = useState<LugarBusca | null>(pedidoInicial?.origem ?? null);
  const [destino, setDestino] = useState<LugarBusca | null>(
    pedidoInicial?.destino ?? destinoInicial ?? null);
  const [texto, setTexto] = useState({
    origem: pedidoInicial?.origem?.nome ?? "",
    destino: pedidoInicial?.destino?.nome ?? destinoInicial?.nome ?? "",
  });
  // Formulario de adicionar rotina, no mesmo desenho da programacao:
  // nome, horario e dias, com origem e destino ja escolhidos acima.
  const [formRotina, setFormRotina] = useState(
    Boolean(pedidoInicial?.criarRotina && pedidoInicial?.origem && pedidoInicial?.destino));
  const [nomeRotina, setNomeRotina] = useState("");
  const [horaRotina, setHoraRotina] = useState("08:00");
  const [diasRotina, setDiasRotina] = useState<number[]>([1, 2, 3, 4, 5]);
  const [seletorHoraRotina, setSeletorHoraRotina] = useState(false);
  const [salvandoRotina, setSalvandoRotina] = useState(false);
  const [rotinaSalva, setRotinaSalva] = useState<string | null>(null);
  // Chegada alvo manda no start calculado; sem ela, horaLocal e a
  // saida. Clima e aviso de descida sao da rotina, nao da rota.
  const [chegadaAlvoRotina, setChegadaAlvoRotina] = useState(false);
  const [climaRotina, setClimaRotina] = useState<AvisoClimaRotina>("chuva");
  const [descerRotina, setDescerRotina] =
    useState<AvisoDescerRotina>("tresAntes");
  const [vozRotina, setVozRotina] = useState<VozPercursoRotina>("desligada");
  const [rotinaStartada, setRotinaStartada] = useState<RotinaRota | null>(null);
  const navegarAoAbrirRef = useRef(Boolean(pedidoInicial?.navegar));
  const [campo, setCampo] = useState<"origem" | "destino" | null>(null);
  const [sugestoes, setSugestoes] = useState<LugarBusca[]>([]);
  const [salvos, setSalvos] = useState<EnderecoSalvo[]>([]);
  const [modais, setModais] = useState<ModalRota[]>(MODAIS_ROTA.map((m) => m.id));
  const [ordenacao, setOrdenacao] = useState<OrdenacaoRotas>("tempo");
  const [baldeacoes, setBaldeacoes] = useState<0 | 1 | 2>(2);
  const [forcadas, setForcadas] = useState<LinhaEscolhida[]>([]);
  const [costume, setCostume] = useState<LinhaEscolhida[]>([]);
  const [secaoFiltro, setSecaoFiltro] = useState<"modais" | "priorizar" | "baldeacoes" | "linhas" | null>("modais");
  const [alturaTeclado, setAlturaTeclado] = useState(0);
  const [buscaLinha, setBuscaLinha] = useState({ forcadas: "", costume: "" });
  const [sugestoesLinhas, setSugestoesLinhas] = useState<
    { forcadas: LinhaEscolhida[]; costume: LinhaEscolhida[] }>({ forcadas: [], costume: [] });
  // Busca de linhas usa o teclado do NoPonto, um campo por vez,
  // com o modal escolhido valendo para o layout e para a busca.
  const [campoLinhaAtivo, setCampoLinhaAtivo] = useState<"forcadas" | "costume" | null>(null);
  const [modalBuscaLinha, setModalBuscaLinha] = useState<
    { forcadas: ModalRota; costume: ModalRota }>({ forcadas: "onibus", costume: "onibus" });
  const [buscandoLinha, setBuscandoLinha] = useState(false);
  const [ajudaLinhas, setAjudaLinhas] = useState<"forcadas" | "costume" | null>(null);
  const [alturaTecladoNoPonto, setAlturaTecladoNoPonto] = useState(0);
  const [alturaDockLinhas, setAlturaDockLinhas] = useState(0);
  const timerLinha = useRef<any>(null);
  const sequenciaBuscaLinha = useRef(0);
  const rolagemTopoRef = useRef<ScrollView>(null);
  const [rotas, setRotas] = useState<RotaPlanejada[]>([]);
  const [grupoSelecionado, setGrupoSelecionado] = useState(0);
  // Pernas abertas nos detalhes, por opcao/perna/linha. Sem toque
  // ainda, a primeira perna abre e as outras ficam no resumo.
  const [pernasAbertas, setPernasAbertas] = useState<Record<string, boolean>>({});
  const [escolhasAlternativas, setEscolhasAlternativas] = useState<
    Record<string, Record<number, string>>>({});
  const [buscando, setBuscando] = useState(false); const [mapeando, setMapeando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Distingue falha de rede de busca sem rota: cada estado tem ações próprias.
  const [estadoBusca, setEstadoBusca] = useState<"ok" | "erro" | "semRota" | null>(null);
  const [apenasProximos, setApenasProximos] = useState(true);
  const [salvando, setSalvando] = useState<"origem" | "destino" | null>(null);
  const [nomeSalvar, setNomeSalvar] = useState(""); const [iconeSalvar, setIconeSalvar] = useState<IconeEndereco>("pin");
  const timer = useRef<any>(null);
  const enquadradoRef = useRef("");
  // Folha inferior ajustavel igual a da tela de Linhas: arrastar pelo
  // cabecalho, resistencia nas bordas e mola sem quique ao soltar.
  const screenH = Dimensions.get("window").height;
  const MIN_H = screenH * 0.28, DEF_H = screenH * 0.45, MAX_H = screenH * 0.86;
  const folhaH = useSharedValue(DEF_H); const folhaInicioH = useSharedValue(DEF_H);
  const pontosFolha = [MIN_H, DEF_H, screenH * 0.58, screenH * 0.75, MAX_H];
  const telaRef = useRef<Tela>("busca");
  useAnimatedReaction(() => Math.round(folhaH.value / 40),
    (degrau, anterior) => {
      // Padding so existe com a folha inferior na tela; na busca/filtros
      // ele deslocava a camera e o enquadramento caia no oceano azul.
      if (degrau !== anterior && (telaRef.current === "resultados" || telaRef.current === "detalhes"))
        runOnJS(aoAjustarFolha)(degrau * 40);
    });
  const gestoFolha = Gesture.Pan().activeOffsetY([-6, 6]).failOffsetX([-24, 24])
    .onStart(() => { cancelAnimation(folhaH); folhaInicioH.value = folhaH.value; })
    .onUpdate((e) => { const bruto = folhaInicioH.value - e.translationY;
      if (bruto < MIN_H) folhaH.value = MIN_H - Math.min(24, (MIN_H - bruto) * 0.16);
      else if (bruto > MAX_H) folhaH.value = MAX_H + Math.min(24, (bruto - MAX_H) * 0.16);
      else folhaH.value = bruto; })
    .onEnd((e) => { const projetado = folhaInicioH.value - e.translationY - e.velocityY * 0.09;
      let destino = pontosFolha[0], menor = Math.abs(projetado - destino);
      for (const ponto of pontosFolha) { const d = Math.abs(projetado - ponto);
        if (d < menor) { destino = ponto; menor = d; } }
      const alvo = menor < 80 ? destino
        : Math.max(MIN_H, Math.min(MAX_H, folhaInicioH.value - e.translationY));
      folhaH.value = withSpring(alvo, { damping: 34, stiffness: 240, mass: 0.9,
        velocity: -e.velocityY * 0.6, overshootClamping: true }); });
  const estiloFolha = useAnimatedStyle(() => ({ height: folhaH.value }));

  useEffect(() => { void carregarEnderecos().then(setSalvos); }, []);
  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (e) => {
      setAlturaTeclado(e.endCoordinates.height);
      // Nos filtros o campo de linhas fica no fim: rola ate ele
      // depois que a folha encolhe, para nao ficar atras do teclado.
      if (telaRef.current === "filtros")
        setTimeout(() => rolagemTopoRef.current?.scrollToEnd({ animated: true }), 300);
    });
    const esconder = Keyboard.addListener("keyboardDidHide", () => setAlturaTeclado(0));
    return () => { mostrar.remove(); esconder.remove(); };
  }, []);
  // Altura real do teclado do NoPonto: a folha encolhe e a caixa
  // de sugestoes ancora logo acima dele, sem chute de tamanho.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener("noponto:teclado-pesquisa-altura",
      (e: any) => setAlturaTecladoNoPonto(Number(e?.altura) || 0));
    return () => sub.remove();
  }, []);
  // Teclado de linhas so existe nos filtros: sair da tela fecha.
  useEffect(() => { if (tela !== "filtros") setCampoLinhaAtivo(null); }, [tela]);
  useEffect(() => { if (localizacao && !origem) { setOrigem({ ...localizacao, nome: "Minha localização" }); setTexto((t) => ({ ...t, origem: "Minha localização" })); } }, [localizacao]); // eslint-disable-line

  // Opcoes equivalentes viram um card so; a principal de cada
  // perna e a linha com veiculo mais perto do embarque (tempo
  // real) ou, sem ele, a de menor espera.
  const chaveProximidades = proximidades
    ? Object.entries(proximidades).map(([k, v]) => `${k}:${Math.round(v * 2)}`).sort().join("|") : "";
  const grupos = useMemo(() => agruparRotas(rotas, proximidades),
    [rotas, chaveProximidades]); // eslint-disable-line
  const grupoAtual = grupos[Math.min(grupoSelecionado, Math.max(0, grupos.length - 1))] ?? null;
  const rotaAtual = grupoAtual
    ? aplicarAlternativas(grupoAtual, escolhasAlternativas[grupoAtual.chave] ?? {})
    : null;
  const selecionarGrupo = (indice: number) => {
    setGrupoSelecionado(indice);
  };
  const selecionarAlternativa = (grupo: GrupoRotas, perna: number, codigo: string) => {
    setGrupoSelecionado(grupos.indexOf(grupo));
    setEscolhasAlternativas((atual) => ({ ...atual,
      [grupo.chave]: { ...(atual[grupo.chave] ?? {}), [perna]: codigo } }));
  };
  useEffect(() => {
    const desenho = desenhoDaRota(rotaAtual, origem, destino);
    // Enquadra o tracado inteiro (geometria + paradas + pontas), nao so
    // origem/destino: com so as pontas a rota saia da faixa visivel.
    // Enquadramento so precisa dos cantos do retangulo da rota:
    // mandar a geometria inteira injeta milhares de coordenadas no
    // WebView e um ponto invalido joga a camera para longe.
    const todos = [
      ...([origem, destino].filter(Boolean) as PontoRota[]),
      ...desenho.flatMap((l) => (l.coordenadas ?? []).map(([latitude, longitude]) => ({ latitude, longitude }))),
      // Parada antes do embarque nao enquadra: o trecho cinza fica
      // fora do zoom inicial, igual a geometria dele.
      ...desenho.flatMap((l) => (l.paradas ?? [])
        .filter((par) => par.destaqueRota !== "antes")
        .map((par) => ({ latitude: par.latitude, longitude: par.longitude }))),
    ].filter((p) => coordenadaValida(p.latitude, p.longitude));
    const pontos = todos.length ? [
      { latitude: Math.min(...todos.map((p) => p.latitude)), longitude: Math.min(...todos.map((p) => p.longitude)) },
      { latitude: Math.max(...todos.map((p) => p.latitude)), longitude: Math.max(...todos.map((p) => p.longitude)) },
    ] : [];
    // Sem rota ainda, a previa enquadra os pinos escolhidos. A
    // margem ao norte compensa a folha do topo, para os pinos
    // cairem na faixa visivel do mapa.
    // Origem automatica (minha localizacao) sozinha nao enquadra:
    // abrir o modo rotas nao pode dar zoom sem a pessoa escolher.
    const previa = !rotaAtual && (destino || (origem && origem.nome !== "Minha localização"));
    const pontosPrevia = previa ? (() => {
      const pontas = [origem, destino].filter(Boolean) as PontoRota[];
      const lats = pontas.map((pt) => pt.latitude), lngs = pontas.map((pt) => pt.longitude);
      const margem = Math.max(0.012, (Math.max(...lats) - Math.min(...lats)) * 0.9);
      return [{ latitude: Math.min(...lats), longitude: Math.min(...lngs) },
        { latitude: Math.max(...lats) + margem, longitude: Math.max(...lngs) }];
    })() : pontos;
    const chave = rotaAtual ? [grupoAtual?.chave, origem?.latitude, origem?.longitude,
      destino?.latitude, destino?.longitude,
      ...(rotaAtual.pernas ?? []).map((p) => `${p.modal}:${p.linhaCodigo}:${p.sentidoNome}`)].join("|")
      : previa ? `previa:${origem?.latitude},${origem?.longitude}:${destino?.latitude},${destino?.longitude}` : "";
    const enquadrar = Boolean(chave) && chave !== enquadradoRef.current;
    if (enquadrar) enquadradoRef.current = chave;
    // Pernas da rota selecionada desenham veiculos; as alternativas
    // dos grupos entram so para assinar o tempo real e medir quem
    // esta mais perto do embarque.
    const pernasDesenho: PernaDesenho[] = (rotaAtual?.pernas ?? [])
      .map((perna, indicePerna) => ({ perna, indicePerna }))
      .filter(({ perna }) => perna.linhaCodigo)
      .map(({ perna, indicePerna }) => ({ codigo: perna.linhaCodigo!,
        modal: perna.modal ?? "onibus", sentidoNome: perna.sentidoNome, indicePerna }));
    for (const grupo of grupos) {
      for (const variavel of grupo.pernasVariaveis) {
        for (const alt of variavel.alternativas) {
          const perna = alt.perna;
          pernasDesenho.push({ codigo: alt.codigo, modal: alt.modal,
            sentidoNome: perna.sentidoNome, pernaVariavel: true,
            indicePerna: variavel.perna,
            chaveProximidade: chaveAlternativa(grupo.indice, variavel.perna, alt.codigo),
            embarque: perna.embarque?.latitude != null && perna.embarque?.longitude != null
              ? { latitude: perna.embarque.latitude, longitude: perna.embarque.longitude } : null,
            geometria: perna.geometria,
            geometriaAntesEmbarque: perna.geometriaAntesEmbarque });
        }
      }
    }
    aoDesenhar(desenho, pontosPrevia, pernasDesenho, apenasProximos, enquadrar);
  }, [rotaAtual, origem, destino, apenasProximos, grupos]); // eslint-disable-line
  useEffect(() => {
    telaRef.current = tela;
    if (tela === "resultados" || tela === "detalhes") aoAjustarFolha(Math.round(folhaH.value));
    else aoAjustarFolha(0);
  }, [tela]); // eslint-disable-line

  const digitar = (qual: "origem" | "destino", valor: string) => {
    setTexto((t) => ({ ...t, [qual]: valor })); setCampo(qual);
    if (qual === "origem") setOrigem(null); else setDestino(null);
    clearTimeout(timer.current);
    if (valor.trim().length < 3) { setSugestoes([]); return; }
    timer.current = setTimeout(() => { void buscarLugares(valor.trim()).then(setSugestoes); }, 350);
  };
  const escolher = (lugar: PontoRota) => {
    if (!campo) return;
    if (campo === "origem") setOrigem(lugar); else setDestino(lugar);
    setTexto((t) => ({ ...t, [campo]: lugar.nome })); setSugestoes([]); setCampo(null); setErro(null);
    Keyboard.dismiss();
  };
  const inverter = () => {
    setOrigem(destino); setDestino(origem);
    setTexto({ origem: texto.destino, destino: texto.origem });
    setSugestoes([]); setCampo(null);
  };
  const alternarModal = (id: ModalRota) => {
    const ligado = modais.includes(id);
    setModais((atual) => ligado ? (atual.length > 1 ? atual.filter((x) => x !== id) : atual) : [...atual, id]);
  };
  const abrirFiltros = (volta: "busca" | "resultados") => { setVoltaFiltros(volta); setTela("filtros"); };

  // Busca de linhas dos filtros reaproveita a busca de linhas do
  // app, filtrada pelo modal escolhido no teclado: digitou 11 com
  // BRT escolhido, aparece BRT 11, sem onibus 11xx misturado. So
  // entra linha que existe, com o modal validado.
  const buscarLinhaParaFiltro = (qual: "forcadas" | "costume", valor: string,
    modal: ModalRota = modalBuscaLinha[qual]) => {
    setBuscaLinha((atual) => ({ ...atual, [qual]: valor }));
    clearTimeout(timerLinha.current);
    const sequencia = ++sequenciaBuscaLinha.current;
    if (!valor.trim()) {
      setBuscandoLinha(false);
      setSugestoesLinhas((atual) => ({ ...atual, [qual]: [] }));
      return;
    }
    setBuscandoLinha(true);
    timerLinha.current = setTimeout(() => {
      void buscarOpcoesPorNome(valor.trim(), 1, 12, modal).then((opcoes) => {
        if (sequencia !== sequenciaBuscaLinha.current) return;
        const vistas = new Set<string>();
        const linhas: LinhaEscolhida[] = [];
        for (const opcao of opcoes) {
          const modalLinha = categoriaLinhaV2({ tipoRota: opcao.linha.tipoRota ?? "", modal: opcao.linha.modal ?? "" }) as ModalRota;
          if (modalLinha !== modal || !opcao.linha.codigo) continue;
          const chave = `${modalLinha}:${opcao.linha.codigo}`;
          if (vistas.has(chave)) continue;
          vistas.add(chave);
          linhas.push({ codigo: opcao.linha.codigo, modal: modalLinha,
            rotulo: nomeLinhaLegivel(opcao.linha.codigo) });
        }
        setBuscandoLinha(false);
        setSugestoesLinhas((atual) => ({ ...atual, [qual]: linhas.slice(0, 6) }));
      }).catch(() => {
        if (sequencia !== sequenciaBuscaLinha.current) return;
        setBuscandoLinha(false);
        setSugestoesLinhas((atual) => ({ ...atual, [qual]: [] }));
      });
    }, 300);
  };

  const fecharTecladoLinhas = () => setCampoLinhaAtivo(null);
  const abrirTecladoLinhas = (qual: "forcadas" | "costume") => {
    Keyboard.dismiss();
    setCampoLinhaAtivo(qual);
    // Texto que ficou de antes refaz a busca no modal do campo.
    if (buscaLinha[qual].trim()) buscarLinhaParaFiltro(qual, buscaLinha[qual]);
  };
  const trocarModalBuscaLinha = (qual: "forcadas" | "costume", modal: ModalRota) => {
    setModalBuscaLinha((atual) => ({ ...atual, [qual]: modal }));
    // Sugestao do modal anterior nao fica na tela: refaz a busca
    // com o texto atual ja filtrada pelo modal novo.
    setSugestoesLinhas((atual) => ({ ...atual, [qual]: [] }));
    if (buscaLinha[qual].trim()) buscarLinhaParaFiltro(qual, buscaLinha[qual], modal);
  };

  // Adicionar limpa o texto e mantem o teclado aberto para a
  // proxima linha; no limite, fecha e avisa.
  const adicionarLinhaFiltro = (qual: "forcadas" | "costume", linha: LinhaEscolhida) => {
    const escolhidas = qual === "forcadas" ? forcadas : costume;
    const definir = qual === "forcadas" ? setForcadas : setCostume;
    // Forcadas e costume: ate 6 linhas em cada lista.
    const limite = 6;
    if (escolhidas.length >= limite) {
      setErro(`No máximo ${limite} linhas aqui. Remova uma para adicionar outra.`);
      fecharTecladoLinhas();
      return;
    }
    if (escolhidas.some((l) => l.codigo === linha.codigo && l.modal === linha.modal)) {
      setErro(`A linha ${linha.rotulo} já está na lista.`);
      buscarLinhaParaFiltro(qual, "");
      return;
    }
    setErro(null);
    definir([...escolhidas, linha]);
    // Linha de modal desligado liga o modal junto, senao a busca
    // ignoraria a linha escolhida sem explicar.
    if (!modais.includes(linha.modal)) setModais((atual) => [...atual, linha.modal]);
    buscarLinhaParaFiltro(qual, "");
    if (escolhidas.length + 1 >= limite) {
      setErro(`Pronto: ${limite} linhas adicionadas, que é o limite aqui.`);
      fecharTecladoLinhas();
    }
  };

  // Confirmar no layout alfabetico do teclado: adiciona a linha
  // exata (ou a unica sugestao); sem isso, pede a escolha na lista.
  const confirmarBuscaLinha = () => {
    if (!campoLinhaAtivo) return;
    const textoBusca = buscaLinha[campoLinhaAtivo].trim().toLowerCase();
    const sugestoes = sugestoesLinhas[campoLinhaAtivo];
    const exata = sugestoes.find((l) => l.codigo.toLowerCase() === textoBusca
      || l.rotulo.toLowerCase() === textoBusca)
      ?? (sugestoes.length === 1 ? sugestoes[0] : undefined);
    if (exata) adicionarLinhaFiltro(campoLinhaAtivo, exata);
    else setErro("Escolha uma linha das sugestões para adicionar.");
  };

  // ajuste permite às ações do estado sem rota buscar já com o filtro liberado.
  const buscar = async (ajuste?: { modais?: ModalRota[]; baldeacoes?: 0 | 1 | 2 }) => {
    Keyboard.dismiss(); fecharTecladoLinhas();
    if (!origem || !destino) {
      setErro("Escolha origem e destino nas sugestões."); setTela("busca"); return false;
    }
    const modaisEfetivos = ajuste?.modais ?? modais;
    const linhaSemModal = [...forcadas, ...costume]
      .find((linha) => !modaisEfetivos.includes(linha.modal));
    if (linhaSemModal) {
      setErro(`Ative o modal ${rotuloModal(linhaSemModal.modal)} para usar a linha ${linhaSemModal.rotulo}, ou remova a linha dos filtros.`);
      abrirFiltros(tela === "resultados" ? "resultados" : "busca");
      return false;
    }
    const modaisBusca = ajuste?.modais ?? modais;
    const baldeacoesBusca = ajuste?.baldeacoes ?? baldeacoes;
    const forcadasBusca = forcadas.slice(0, 6);
    // Cadeia forcada longa manda nas trocas: 4 a 6 linhas pedem 3
    // a 5 baldeacoes, acima do filtro comum (no maximo 2). Sem
    // isso o backend cortaria a cadeia no filtro e a rota do
    // costume nao montava. Ate 3 forcadas, vale o filtro da tela.
    const maximoBaldeacoes = forcadasBusca.length > 3
      ? Math.min(5, forcadasBusca.length - 1) : baldeacoesBusca;
    if (ajuste?.modais) setModais(ajuste.modais);
    if (ajuste?.baldeacoes != null) setBaldeacoes(ajuste.baldeacoes);
    setTela("resultados");
    setBuscando(true); setMapeando(true); setErro(null); setEstadoBusca(null);
    setRotas([]); setGrupoSelecionado(0); setEscolhasAlternativas({});
    try {
      const r = await buscarRotas({ origem, destino, modaisPermitidos: modaisBusca, ordenacao,
        maximoBaldeacoes, limite: 10,
        linhasForcadas: forcadasBusca.map((linha) => linha.codigo),
        linhasPreferidas: costume.slice(0, 6).map((linha) => linha.codigo) },
        (parciais, ainda) => {
          setRotas(parciais); setMapeando(ainda);
          // Startando uma rotina, a primeira opcao que chega ja abre
          // nos detalhes com o tracado no mapa, sem esperar o resto.
          if (navegarAoAbrirRef.current && parciais.length) setTela("detalhes");
        });
      setRotas(r.rotas);
      if (!r.rotas.length) {
        setEstadoBusca("semRota");
        setErro(r.motivoSemRota ?? "Nenhuma rota encontrada com esses filtros.");
        if (navegarAoAbrirRef.current) setTela("resultados");
      } else {
        setEstadoBusca("ok");
        if (navegarAoAbrirRef.current) setTela("detalhes");
      }
      return r.rotas.length > 0;
    } catch (e: any) {
      setEstadoBusca("erro");
      setErro(e?.message ?? "Não foi possível buscar rotas agora.");
      if (navegarAoAbrirRef.current) setTela("resultados");
      return false;
    } finally { setBuscando(false); setMapeando(false); }
  };

  // Startar rotina: busca sozinha ao abrir, com as pontas que vieram
  // preenchidas. Uma vez so; editar depois nao redispara.
  const buscaAutomaticaRef = useRef(false);
  useEffect(() => {
    if (!pedidoInicial?.navegar || buscaAutomaticaRef.current) return;
    if (!pedidoInicial.origem || !pedidoInicial.destino) return;
    buscaAutomaticaRef.current = true;
    void buscar().finally(() => { navegarAoAbrirRef.current = false; });
    // buscar le origem e destino iniciais deste pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Editando uma rotina existente, o formulario ja vem com nome,
  // horario e dias dela; salvar atualiza o mesmo card.
  useEffect(() => {
    if (!pedidoInicial?.rotinaId) return;
    let ativo = true;
    void carregarRotinas().then((rotinas) => {
      const rotina = rotinas.find((item) => item.id === pedidoInicial.rotinaId);
      if (!ativo || !rotina) return;
      setRotinaStartada(rotina);
      setNomeRotina(rotina.nome);
      setHoraRotina(rotina.chegadaAlvoLocal ?? rotina.horaLocal);
      setChegadaAlvoRotina(Boolean(rotina.chegadaAlvoLocal));
      setClimaRotina(rotina.clima ?? "chuva");
      setDescerRotina(rotina.avisoDescer ?? "tresAntes");
      setVozRotina(rotina.vozModo ?? (rotina.voz ? "tudo" : "desligada"));
      setDiasRotina(rotina.dias);
    });
    return () => { ativo = false; };
  }, [pedidoInicial?.rotinaId]);

  const abrirFormRotina = () => {
    if (!origem || !destino) {
      setErro("Escolha origem e destino nas sugestões para adicionar a rotina.");
      setTela("busca");
      return;
    }
    setErro(null);
    setRotinaSalva(null);
    if (!nomeRotina.trim()) setNomeRotina(nomePadraoRotina(origem, destino));
    setFormRotina(true);
    setTela("busca");
  };

  const salvarRotinaDoMapa = async () => {
    if (!origem || !destino || salvandoRotina) return;
    if (!diasRotina.length) {
      setErro("Selecione ao menos um dia da semana para a rotina.");
      return;
    }
    setSalvandoRotina(true);
    try {
      const { rotina, atualizada } = await salvarRotina({
        id: pedidoInicial?.rotinaId ?? "",
        nome: nomeRotina.trim() || nomePadraoRotina(origem, destino),
        origem, destino,
        horaLocal: chegadaAlvoRotina
          ? (rotinaStartada?.horaLocal ?? horaRotina) : horaRotina,
        chegadaAlvoLocal: chegadaAlvoRotina ? horaRotina : null,
        margemMinutos: rotinaStartada?.margemMinutos ?? 5,
        clima: climaRotina, avisoDescer: descerRotina,
        voz: vozRotina !== "desligada", vozModo: vozRotina,
        notificacao: rotinaStartada?.notificacao ?? true,
        dias: diasRotina, ativa: true,
      });
      setRotinaSalva(atualizada
        ? `Rotina "${rotina.nome}" atualizada.`
        : `Rotina "${rotina.nome}" salva.`);
      setFormRotina(false);
      setErro(null);
    } catch {
      setErro("Não foi possível salvar a rotina neste aparelho.");
    } finally { setSalvandoRotina(false); }
  };

  const botaoAdicionarRotina = (
    <PressablePadrao onPress={abrirFormRotina} accessibilityRole="button"
      accessibilityLabel="Adicionar rotina com esta origem e destino"
      style={{ minHeight: 56, borderRadius: 16, flexDirection: "row", alignItems: "center",
        gap: 11, paddingHorizontal: 14, borderWidth: 1,
        borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
      <View style={{ width: 36, height: 36, borderRadius: 12,
        alignItems: "center", justifyContent: "center",
        backgroundColor: cores.fundoPrimarioSuave }}>
        <Repeat size={18} color={cores.iconePrimario} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 14.5 }}>
          Salvar como rotina
        </Text>
        <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
          Horário, dias, voz e avisos deste caminho
        </Text>
      </View>
      <ChevronRight size={18} color={cores.textoSecundario} />
    </PressablePadrao>
  );

  // Escolha curta em fileira, no mesmo desenho dos chips de modal:
  // selecionado no amarelo da marca, resto no fundo secundario.
  const segmentoRotina = (
    rotulo: string,
    opcoes: { id: string; rotulo: string }[],
    valor: string,
    aoEscolher: (id: string) => void,
  ) => (
    <View style={{ gap: 7 }}>
      <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "800", letterSpacing: 0.7 }}>
        {rotulo.toUpperCase()}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {opcoes.map((opcao) => {
          const ativa = opcao.id === valor;
          return (
            <PressablePadrao key={opcao.id} accessibilityRole="button"
              accessibilityLabel={`${rotulo}: ${opcao.rotulo}`}
              accessibilityState={{ selected: ativa }}
              onPress={() => aoEscolher(opcao.id)}
              style={{ flexGrow: 1, flexBasis: "30%", minHeight: 44, borderRadius: 999,
                alignItems: "center", justifyContent: "center",
                paddingHorizontal: 8,
                backgroundColor: ativa ? cores.fundoPrimario : cores.fundoSecundario }}>
              <Text style={{ fontSize: 12.5, fontWeight: "800", textAlign: "center",
                color: ativa ? cores.textoSobrePrimario : cores.textoPrimario }}>
                {opcao.rotulo}
              </Text>
            </PressablePadrao>
          );
        })}
      </View>
    </View>
  );

  const formularioRotina = formRotina && origem && destino && (
    <View style={{ gap: 12, padding: 14, borderRadius: 16,
      borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
      <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 15 }}>
        Adicionar rotina
      </Text>
      <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 13 }}>
        {origem.nome} → {destino.nome}
      </Text>
      <TextInput value={nomeRotina} onChangeText={setNomeRotina}
        placeholder="Nome: Ida para a faculdade, Volta para casa…"
        placeholderTextColor={cores.textoSecundario}
        accessibilityLabel="Nome da rotina" maxLength={80}
        style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12,
          backgroundColor: cores.fundoSecundario, color: cores.textoPrimario }} />
      <PressablePadrao onPress={() => setSeletorHoraRotina(true)} accessibilityRole="button"
        accessibilityLabel={`Horário da rotina: ${horaRotina}`}
        style={{ minHeight: 52, borderRadius: 12, paddingHorizontal: 12,
          backgroundColor: cores.fundoSecundario, flexDirection: "row",
          alignItems: "center", gap: 10 }}>
        <Clock3 size={19} color={cores.iconePrimario} />
        <Text style={{ flex: 1, color: cores.textoPrimario, fontWeight: "700", fontSize: 14 }}>
          {chegadaAlvoRotina ? "Chegar até" : "Sair às"}
        </Text>
        <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 20 }}>
          {horaRotina}
        </Text>
      </PressablePadrao>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {DIAS_SEMANA.map((dia, i) => {
          const selecionado = diasRotina.includes(i);
          return (
            <PressablePadrao key={dia} accessibilityRole="checkbox"
              accessibilityLabel={dia} accessibilityState={{ checked: selecionado }}
              onPress={() => setDiasRotina(selecionado
                ? diasRotina.filter((d) => d !== i)
                : [...diasRotina, i].sort((a, b) => a - b))}
              style={{ flex: 1, height: 40, borderRadius: 20, alignItems: "center",
                justifyContent: "center",
                backgroundColor: selecionado ? "#FFC107" : cores.fundoSecundario }}>
              <Text style={{ fontSize: 13, fontWeight: "800",
                color: selecionado ? "#302600" : cores.textoSecundario }}>
                {dia[0]}
              </Text>
            </PressablePadrao>
          );
        })}
      </View>
      {segmentoRotina("Horário da rotina", [
        { id: "saida", rotulo: "Sair às" },
        { id: "chegada", rotulo: "Chegar até" },
      ], chegadaAlvoRotina ? "chegada" : "saida",
        (id) => setChegadaAlvoRotina(id === "chegada"))}
      {chegadaAlvoRotina && (
        <Text style={{ color: cores.textoSecundario, fontSize: 12.5 }}>
          Ao iniciar, o NoPonto calcula a hora de sair pelo tempo da
          rota e avisa se já passou.
        </Text>)}
      {segmentoRotina("Aviso de clima", [
        { id: "chuva", rotulo: "Só chuva" },
        { id: "tudo", rotulo: "Tudo" },
        { id: "nunca", rotulo: "Nunca" },
      ], climaRotina, (id) => setClimaRotina(id as AvisoClimaRotina))}
      {segmentoRotina("Aviso para descer", [
        { id: "tresAntes", rotulo: "3 paradas antes" },
        { id: "descida", rotulo: "Só na descida" },
      ], descerRotina, (id) => setDescerRotina(id as AvisoDescerRotina))}
      {segmentoRotina("Voz do percurso", [
        { id: "desligada", rotulo: "Desligada" },
        { id: "veiculos", rotulo: "Só veículos próximos" },
        { id: "descida", rotulo: "Descida" },
        { id: "problemas", rotulo: "Problemas da rota" },
        { id: "guia", rotulo: "Guia completo" },
        { id: "tudo", rotulo: "Tudo" },
      ],
        vozRotina, (id) => setVozRotina(id as VozPercursoRotina))}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <PressablePadrao onPress={() => setFormRotina(false)} accessibilityRole="button"
          accessibilityLabel="Cancelar adicionar rotina"
          style={{ flex: 1, minHeight: 50, borderRadius: 12, alignItems: "center",
            justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
          <Text style={{ color: cores.textoPrimario, fontWeight: "800" }}>Cancelar</Text>
        </PressablePadrao>
        <PressablePadrao onPress={() => void salvarRotinaDoMapa()} disabled={salvandoRotina}
          accessibilityRole="button" accessibilityLabel="Salvar rotina"
          accessibilityState={{ disabled: salvandoRotina }}
          style={{ flex: 2, minHeight: 50, borderRadius: 12, alignItems: "center",
            justifyContent: "center", backgroundColor: "#FFC107",
            opacity: salvandoRotina ? 0.6 : 1 }}>
          <Text style={{ color: "#302600", fontWeight: "800" }}>
            {salvandoRotina ? "Salvando…" : "Salvar rotina"}
          </Text>
        </PressablePadrao>
      </View>
    </View>
  );

  const avisoRotinaSalva = !!rotinaSalva && (
    <View accessibilityLiveRegion="polite" style={{
      flexDirection: "row", alignItems: "center", gap: 10,
      paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16,
      borderWidth: 1, borderColor: cores.bordaSuave,
      backgroundColor: cores.fundoCard,
    }}>
      <View style={{
        width: 34, height: 34, borderRadius: 999,
        alignItems: "center", justifyContent: "center",
        backgroundColor: cores.sucesso,
      }}>
        <Check size={18} color="#FFFFFF" />
      </View>
      <Text numberOfLines={2} style={{
        flex: 1, color: cores.textoPrimario, fontSize: 13.5,
        lineHeight: 18, fontWeight: "700",
      }}>
        {rotinaSalva}
      </Text>
      <PressablePadrao accessibilityRole="button" accessibilityLabel="Ver rotinas"
        onPress={() => { aoFechar(); router.navigate("/favoritos"); }}
        style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
        <Text style={{ color: cores.textoDestaque, fontSize: 13.5, fontWeight: "800" }}>
          Ver
        </Text>
      </PressablePadrao>
      <PressablePadrao accessibilityRole="button" accessibilityLabel="Fechar aviso de rotina salva"
        onPress={() => setRotinaSalva(null)}
        style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
        <X size={17} color={cores.textoSecundario} />
      </PressablePadrao>
    </View>
  );

  // ---------- Peças compartilhadas ----------

  const rotuloSecao = (textoRotulo: string) => (
    <Text style={{ color: cores.textoSecundario, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 }}>
      {textoRotulo.toUpperCase()}
    </Text>
  );

  const botaoCircular = (rotulo: string, Icon: any, aoTocar: () => void) => (
    <PressablePadrao onPress={aoTocar} accessibilityLabel={rotulo} accessibilityRole="button" hitSlop={4}
      style={{ width: 44, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
      <Icon size={20} color={cores.textoPrimario} />
    </PressablePadrao>
  );

  const chipModal = (id: ModalRota, rotulo: string, _grande = false) => {
    const ligado = modais.includes(id);
    const identidade = identidadeModalMapa(id);
    const Icon = identidade.Icon;
    return (
      <PressablePadrao key={id} onPress={() => alternarModal(id)} accessibilityRole="button"
        accessibilityLabel={`Modal ${rotulo}`} accessibilityState={{ selected: ligado }}
        style={{ minHeight: 46, flexGrow: 1, flexBasis: "30%",
          flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
          paddingHorizontal: 8, borderRadius: 14,
          borderWidth: 1,
          borderColor: ligado ? identidade.cor : cores.bordaSuave,
          backgroundColor: ligado ? identidade.cor : cores.fundoCard }}>
        {ligado
          ? <Check size={15} color={identidade.sobreCor} />
          : <Icon size={16} color={cores.textoSecundario} />}
        <Text numberOfLines={1} style={{ fontWeight: "800", fontSize: 13,
          color: ligado ? identidade.sobreCor : cores.textoSecundario }}>{rotulo}</Text>
      </PressablePadrao>
    );
  };

  // Sequência de badges de linha na cor de cada modal, com chevron entre elas.
  const sequenciaLinhas = (rota: RotaPlanejada) => {
    const pernas = rota.pernas?.length ? rota.pernas : [{ linhaCodigo: rota.linhaCodigo, modal: null }];
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
        {pernas.map((perna, j) => {
          const identidade = identidadeModalMapa(perna.modal);
          const Icon = identidade.Icon;
          return (
            <React.Fragment key={j}>
              {j > 0 && <ChevronRight size={15} color={cores.textoSecundario} />}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9,
                paddingVertical: 5, borderRadius: 999, backgroundColor: identidade.cor }}>
                <Icon size={14} color={identidade.sobreCor} />
                <Text style={{ fontSize: 12, fontWeight: "800", color: identidade.sobreCor }}>
                  {perna.linhaNomeExibicao ?? (perna.linhaCodigo ? nomeLinhaLegivel(perna.linhaCodigo) : rotuloModal(perna.modal))}
                </Text>
              </View>
            </React.Fragment>
          );
        })}
      </View>
    );
  };

  // Linhas equivalentes de cada perna do grupo, da mais perto do
  // embarque para a mais longe. Tocar troca a linha daquela perna
  // (tracado, veiculos e tempo total ajustado).
  const chipsAlternativas = (grupo: GrupoRotas) => {
    if (!grupo.pernasVariaveis.length) return null;
    return (
      <View style={{ gap: 10 }}>
        {grupo.pernasVariaveis.map((variavel) => {
          const escolhida = escolhasAlternativas[grupo.chave]?.[variavel.perna]
            ?? variavel.alternativas[0]?.codigo;
          return (
            <View key={variavel.perna} style={{ gap: 7 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>
                {grupo.rotaBase.pernas && grupo.rotaBase.pernas.length > 1
                  ? `Mesma rota no trecho ${variavel.perna + 1}, escolha a linha (mais perto do embarque primeiro):`
                  : "Mesma rota, escolha a linha (mais perto do embarque primeiro):"}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {variavel.alternativas.map((alt) => {
                  const identidade = identidadeModalMapa(alt.modal);
                  const ativa = alt.codigo === escolhida;
                  const espera = alt.proximidadeMinutos ?? alt.perna.tempoEsperaMinutos;
                  return (
                    <PressablePadrao key={alt.codigo} accessibilityRole="button"
                      accessibilityLabel={`Usar a linha ${alt.linhaNomeExibicao ?? nomeLinhaLegivel(alt.codigo)} nesta rota${espera != null ? `, veiculo em cerca de ${Math.max(1, Math.round(espera))} minutos` : ""}`}
                      accessibilityState={{ selected: ativa }}
                      onPress={() => selecionarAlternativa(grupo, variavel.perna, alt.codigo)}
                      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6,
                        paddingHorizontal: 12, borderRadius: 999,
                        borderWidth: ativa ? 2 : 1,
                        borderColor: ativa ? identidade.cor : cores.bordaSuave,
                        backgroundColor: ativa ? identidade.cor : cores.fundoSecundario }}>
                      <Text style={{ fontSize: 13, fontWeight: "800",
                        color: ativa ? identidade.sobreCor : cores.textoPrimario }}>
                        {nomeLinhaLegivel(alt.codigo)}
                      </Text>
                      {espera != null && (
                        <Text style={{ fontSize: 11, fontWeight: "700",
                          color: ativa ? identidade.sobreCor : cores.textoSecundario }}>
                          ~{Math.max(1, Math.round(espera))} min
                        </Text>)}
                    </PressablePadrao>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  const folhaTopo = (conteudo: React.ReactNode) => (
    <View style={{ position: "absolute", top: insets.top + 10, left: 12, right: 12, zIndex: 30,
      // Com teclado aberto (sistema ou NoPonto + sugestoes) a folha
      // encolhe ate a faixa visivel e o conteudo rola dentro dela,
      // em vez de o campo sumir atras do teclado.
      maxHeight: (() => {
        const ocupado = Math.max(alturaTeclado,
          campoLinhaAtivo ? (alturaTecladoNoPonto || 320) + alturaDockLinhas + 12 : 0);
        return ocupado > 0
          ? Math.max(200, screenH - ocupado - insets.top - 24)
          : screenH * 0.88;
      })(),
      borderRadius: 24, backgroundColor: cores.fundoPainel, borderWidth: 1,
      borderColor: cores.bordaSuave, shadowColor: cores.sombra, shadowOpacity: 0.18, shadowRadius: 14, elevation: 10 }}>
      <ScrollView ref={rolagemTopoRef} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, gap: 14 }}>
        {conteudo}
      </ScrollView>
    </View>
  );

  const folhaInferior = (conteudo: React.ReactNode) => (
    <Animated.View style={[estiloFolha, { position: "absolute", left: 0, right: 0, zIndex: 30,
      bottom: alturaTotalNavBar(insets.bottom),
      borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: cores.fundoPainel,
      borderWidth: 1, borderColor: cores.bordaSuave, shadowColor: cores.sombra,
      shadowOpacity: 0.18, shadowRadius: 14, elevation: 10, overflow: "hidden" }]}>
      <GestureDetector gesture={gestoFolha}>
        <View accessibilityLabel="Arraste para ajustar o tamanho do mapa"
          style={{ alignItems: "center", justifyContent: "center", minHeight: 30, paddingTop: 10, paddingBottom: 4 }}>
          <View style={{ width: 52, height: 5, borderRadius: 999, backgroundColor: cores.textoSecundario, opacity: 0.55 }} />
        </View>
      </GestureDetector>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 24, gap: 12 }}>
        {conteudo}
      </ScrollView>
    </Animated.View>
  );

  // Topo compacto de resultados/detalhes: editar, trajeto resumido, inverter e filtros.
  const topoCompacto = () => (
    <View style={{ position: "absolute", top: insets.top + 10, left: 12, right: 12, zIndex: 30,
      flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 20, padding: 8,
      backgroundColor: cores.fundoPainel, borderWidth: 1, borderColor: cores.bordaSuave,
      shadowColor: cores.sombra, shadowOpacity: 0.18, shadowRadius: 14, elevation: 10 }}>
      {botaoCircular("Editar origem e destino", ArrowLeft, () => setTela("busca"))}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: cores.sucesso }} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
            {origem?.nome ?? texto.origem ?? "Origem"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <MapPin size={13} color={cores.perigo} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
            {destino?.nome ?? texto.destino ?? "Destino"}
          </Text>
        </View>
      </View>
      {botaoCircular("Inverter origem e destino", ArrowUpDown, inverter)}
      {botaoCircular("Filtros da rota", SlidersHorizontal, () => abrirFiltros("resultados"))}
    </View>
  );

  const avisoErro = !!erro && (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <CircleAlert size={17} color={cores.perigo} />
      <Text style={{ flex: 1, color: cores.perigo, fontSize: 13 }}>{erro}</Text>
    </View>
  );

  // ---------- Tela de busca ----------

  const linhaCampo = (qual: "origem" | "destino", rotulo: string) => {
    const ponto = qual === "origem" ? origem : destino;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 52 }}>
        <TextInput value={texto[qual]} onChangeText={(v) => digitar(qual, v)} onFocus={() => setCampo(qual)}
          placeholder={rotulo} placeholderTextColor={cores.textoSecundario} accessibilityLabel={rotulo}
          returnKeyType="search" onSubmitEditing={() => { if (origem && destino) void buscar(); else Keyboard.dismiss(); }}
          style={{ flex: 1, minHeight: 52, color: cores.textoPrimario, fontSize: 15, fontWeight: "600" }} />
        {!!texto[qual] && (
          <PressablePadrao accessibilityLabel={`Limpar ${qual}`} accessibilityRole="button" hitSlop={4}
            onPress={() => { setTexto((t) => ({ ...t, [qual]: "" })); setCampo(qual); setSugestoes([]);
              if (qual === "origem") setOrigem(null); else setDestino(null); }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <X size={18} color={cores.textoSecundario} />
          </PressablePadrao>)}
        {!!ponto && (
          <PressablePadrao accessibilityLabel={`Salvar ${qual} nos lugares salvos`} accessibilityRole="button" hitSlop={4}
            onPress={() => { setSalvando(qual); setNomeSalvar(ponto.nome); }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Star size={20} color={cores.iconePrimario} />
          </PressablePadrao>)}
      </View>
    );
  };

  const iconeSugestao = (s: LugarBusca) => {
    const tipo = `${s.tipo ?? ""} ${s.detalhe ?? ""}`.toLowerCase();
    if (/esta[çc][ãa]o|metr[ôo]|trem|brt|vlt/.test(tipo)) return TrainFront;
    if (/parada|ponto|rua|endere[çc]o|avenida/.test(tipo)) return MapPin;
    return Compass;
  };

  const telaBusca = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPrimarioSuave }}>
          <Navigation size={20} color={cores.iconePrimario} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ fontSize: 19, fontWeight: "800", color: cores.textoPrimario }}>Como chegar</Text>
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
            Compare tempo, caminhada, trocas e valor
          </Text>
        </View>
        {botaoCircular("Fechar modo rotas", X, aoFechar)}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16,
        borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard, paddingHorizontal: 12 }}>
        <View style={{ alignItems: "center", alignSelf: "stretch", paddingVertical: 18 }}>
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: cores.sucesso }} />
          <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: cores.borda }} />
          <MapPin size={17} color={cores.perigo} />
        </View>
        <View style={{ flex: 1 }}>
          {linhaCampo("origem", "Origem")}
          <View style={{ height: 1, backgroundColor: cores.bordaSuave }} />
          {linhaCampo("destino", "Para onde você vai?")}
        </View>
        {botaoCircular("Inverter origem e destino", ArrowUpDown, inverter)}
      </View>

      {(origem?.detalhe || destino?.detalhe) && (
        <View style={{ gap: 3 }}>
          {!!origem?.detalhe && <Text numberOfLines={1} style={{ fontSize: 12, color: cores.textoSecundario }}>Origem: {origem.nome} · {origem.detalhe}</Text>}
          {!!destino?.detalhe && <Text numberOfLines={1} style={{ fontSize: 12, color: cores.textoSecundario }}>Destino: {destino.nome} · {destino.detalhe}</Text>}
        </View>)}

      {campo && sugestoes.length > 0 && (
        <View style={{ borderRadius: 16, borderWidth: 1, borderColor: cores.bordaSuave, overflow: "hidden", backgroundColor: cores.fundoCard }}>
          {sugestoes.slice(0, 8).map((s, i) => {
            const Icon = iconeSugestao(s);
            return (
              <PressablePadrao key={`${s.nome}-${i}`} onPress={() => escolher(s)} semEscala
                accessibilityRole="button" accessibilityLabel={s.detalhe ? `${s.nome}, ${s.detalhe}` : s.nome}
                style={{ minHeight: 58, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 12,
                  borderTopWidth: i ? 1 : 0, borderTopColor: cores.bordaSuave }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
                  <Icon size={19} color={cores.iconePrimario} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 14 }}>{s.nome}</Text>
                  <Text numberOfLines={2} style={{ color: cores.textoSecundario, fontSize: 12 }}>
                    {[s.detalhe, (() => { const ref = campo === "destino" ? (origem ?? localizacao) : localizacao;
                      return ref ? `${fmtDistancia(distanciaMetrosEntre(ref, s))} ${campo === "destino" && origem ? "da origem" : "de voce"}` : null; })()]
                      .filter(Boolean).join(" · ")}
                  </Text>
                </View>
                {!!s.tipo && (
                  <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: cores.fundoPrimarioSuave }}>
                    <Text style={{ fontSize: 11, fontWeight: "800", color: cores.textoDestaque }}>{s.tipo}</Text>
                  </View>)}
              </PressablePadrao>
            );
          })}
        </View>)}

      <View style={{ gap: 10 }}>
        {rotuloSecao("Lugares salvos")}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>
          {salvos.map((s) => {
            const Icon = iconeDe(s.icone);
            return (
              <PressablePadrao key={s.id} accessibilityRole="button" accessibilityLabel={`Ir para ${s.nome}`}
                accessibilityHint="Segure para remover dos lugares salvos"
                onPress={() => { setDestino(s); setTexto((t) => ({ ...t, destino: s.nome })); setErro(null); Keyboard.dismiss(); }}
                onLongPress={() => void removerEndereco(s.id).then(setSalvos)}
                style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 6, paddingRight: 13, borderRadius: 999, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
                <View style={{ width: 34, height: 34, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
                  <Icon size={17} color={cores.iconePrimario} />
                </View>
                <Text numberOfLines={1} style={{ color: cores.textoPrimario, fontWeight: "700", fontSize: 13 }}>{s.nome}</Text>
              </PressablePadrao>
            );
          })}
          <PressablePadrao accessibilityRole="button" accessibilityLabel="Salvar novo lugar"
            onPress={() => {
              if (!destino) { setErro("Escolha um destino primeiro para salvar como novo lugar."); return; }
              setErro(null); setSalvando("destino"); setNomeSalvar(destino.nome);
            }}
            style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 6, paddingRight: 13, borderRadius: 999, borderWidth: 1, borderStyle: "dashed", borderColor: cores.borda }}>
            <View style={{ width: 34, height: 34, borderRadius: 999, alignItems: "center", justifyContent: "center",
              borderWidth: 1.5, borderStyle: "dashed", borderColor: cores.borda }}>
              <Plus size={17} color={cores.textoSecundario} />
            </View>
            <Text numberOfLines={1} style={{ color: cores.textoSecundario, fontWeight: "700", fontSize: 13 }}>Novo lugar</Text>
          </PressablePadrao>
        </ScrollView>
      </View>

      {salvando && (
        <View style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: cores.fundoSecundario }}>
          <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 14 }}>Salvar lugar</Text>
          <TextInput value={nomeSalvar} onChangeText={setNomeSalvar} placeholder="Nome: Casa, Trabalho, Faculdade…"
            placeholderTextColor={cores.textoSecundario} accessibilityLabel="Nome do endereço salvo"
            style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: cores.fundoCard, color: cores.textoPrimario }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ICONES.map(({ id, rotulo, Icon }) => (
              <PressablePadrao key={id} onPress={() => setIconeSalvar(id)} accessibilityRole="button"
                accessibilityLabel={rotulo} accessibilityState={{ selected: iconeSalvar === id }}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, borderRadius: 999,
                  backgroundColor: iconeSalvar === id ? cores.fundoPrimario : cores.fundoCard }}>
                <Icon size={16} color={iconeSalvar === id ? cores.textoSobrePrimario : cores.iconePrimario} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: iconeSalvar === id ? cores.textoSobrePrimario : cores.textoPrimario }}>{rotulo}</Text>
              </PressablePadrao>))}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <PressablePadrao onPress={() => setSalvando(null)} accessibilityRole="button" accessibilityLabel="Cancelar salvar lugar"
              style={{ flex: 1, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoCard }}>
              <Text style={{ color: cores.textoPrimario, fontWeight: "800" }}>Cancelar</Text>
            </PressablePadrao>
            <PressablePadrao accessibilityRole="button" accessibilityLabel="Confirmar salvar endereço"
              onPress={() => { const ponto = salvando === "origem" ? origem : destino; if (!ponto || !nomeSalvar.trim()) return;
                void salvarEndereco({ nome: nomeSalvar.trim(), icone: iconeSalvar, latitude: ponto.latitude, longitude: ponto.longitude }).then(setSalvos); setSalvando(null); Keyboard.dismiss(); }}
              style={{ flex: 2, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoPrimario }}>
              <Text style={{ color: cores.textoSobrePrimario, fontWeight: "800" }}>Salvar endereço</Text>
            </PressablePadrao>
          </View>
        </View>)}

      <View style={{ gap: 9 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}>{rotuloSecao("Mostrar só")}</View>
          <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>
            {modais.length === MODAIS_ROTA.length
              ? "Todos os modais" : `${modais.length} de ${MODAIS_ROTA.length}`}
          </Text>
          {modais.length < MODAIS_ROTA.length && (
            <PressablePadrao accessibilityRole="button"
              accessibilityLabel="Ativar todos os modais"
              onPress={() => setModais(MODAIS_ROTA.map((m) => m.id))}
              style={{ minHeight: 36, justifyContent: "center" }}>
              <Text style={{ fontSize: 12.5, fontWeight: "800", color: cores.textoDestaque }}>
                Todos
              </Text>
            </PressablePadrao>
          )}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {MODAIS_ROTA.map((m) => <React.Fragment key={m.id}>{chipModal(m.id, m.rotulo)}</React.Fragment>)}
        </View>
      </View>

      {!destino && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Compass size={17} color={cores.textoSecundario} />
          <Text style={{ flex: 1, color: cores.textoSecundario, fontSize: 13 }}>
            Escolha um destino nas sugestões ou toque em um lugar salvo.
          </Text>
        </View>)}

      {avisoErro}

      <View style={{ flexDirection: "row", gap: 10 }}>
        <PressablePadrao onPress={() => abrirFiltros("busca")} accessibilityRole="button" accessibilityLabel="Filtros da rota"
          style={{ minWidth: 104, minHeight: 54, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
          <SlidersHorizontal size={18} color={cores.iconePrimario} />
          <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 15 }}>Filtros</Text>
        </PressablePadrao>
        <PressablePadrao onPress={() => void buscar()} disabled={buscando} accessibilityRole="button"
          accessibilityLabel="Buscar rotas" accessibilityState={{ disabled: buscando }}
          style={{ flex: 1, minHeight: 54, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
            backgroundColor: cores.fundoPrimario, opacity: buscando ? 0.6 : 1 }}>
          <RouteIcon size={19} color={cores.textoSobrePrimario} />
          <Text style={{ color: cores.textoSobrePrimario, fontWeight: "800", fontSize: 15 }}>{buscando ? "Buscando…" : "Buscar rotas"}</Text>
        </PressablePadrao>
      </View>

      {pedidoInicial?.criarRotina && !formRotina && !rotinaSalva && (
        <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>
          Escolha origem e destino e toque em Adicionar rotina para guardar
          este caminho com horário e dias.
        </Text>)}
      {botaoAdicionarRotina}
      {formularioRotina}
      {avisoRotinaSalva}
      <SeletorHorario visivel={seletorHoraRotina} horaLocal={horaRotina}
        onCancelar={() => setSeletorHoraRotina(false)}
        onConfirmar={(hora) => { setHoraRotina(hora); setSeletorHoraRotina(false); }} />
    </>
  );

  // ---------- Tela de filtros ----------

  const limparFiltros = () => {
    fecharTecladoLinhas();
    setModais(MODAIS_ROTA.map((m) => m.id)); setOrdenacao("tempo");
    setBaldeacoes(2); setForcadas([]); setCostume([]);
    setBuscaLinha({ forcadas: "", costume: "" });
    setSugestoesLinhas({ forcadas: [], costume: [] });
  };

  const opcoesPriorizar: { id: OrdenacaoRotas; rotulo: string; Icon: any }[] = [
    { id: "tempo", rotulo: "Menor tempo", Icon: Zap },
    { id: "caminhada", rotulo: "Menor caminhada", Icon: Footprints },
    { id: "valor", rotulo: "Menor valor", Icon: Wallet },
    { id: "trocas", rotulo: "Menos trocas", Icon: ArrowRight },
  ];

  // Seletor de linhas especificas: campo abre o teclado do
  // NoPonto (modal escolhido muda layout e busca), chips na ordem
  // escolhida com subir/descer/remover. Nada de texto livre solto.
  const seletorLinhas = (qual: "forcadas" | "costume") => {
    const escolhidas = qual === "forcadas" ? forcadas : costume;
    const definir = qual === "forcadas" ? setForcadas : setCostume;
    // Forcadas e costume: ate 6 linhas em cada lista.
    const limite = 6;
    const textoBusca = buscaLinha[qual];
    const modalCampo = modalBuscaLinha[qual];
    const identidadeCampo = identidadeModalMapa(modalCampo);
    const IconeCampo = identidadeCampo.Icon;
    const ativo = campoLinhaAtivo === qual;
    const mover = (indice: number, delta: number) => {
      const alvo = indice + delta;
      if (alvo < 0 || alvo >= escolhidas.length) return;
      const copia = [...escolhidas];
      [copia[indice], copia[alvo]] = [copia[alvo], copia[indice]];
      definir(copia);
    };
    return (
      <View style={{ gap: 10 }}>
        {escolhidas.map((linha, i) => {
          const identidade = identidadeModalMapa(linha.modal);
          const Icon = identidade.Icon;
          const semModal = !modais.includes(linha.modal);
          return (
            <View key={`${linha.modal}-${linha.codigo}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52,
                paddingHorizontal: 10, borderRadius: 14, backgroundColor: cores.fundoSecundario,
                borderWidth: semModal ? 1.5 : 0, borderColor: cores.perigo }}>
              <Text style={{ fontSize: 12, fontWeight: "800", color: cores.textoSecundario }}>{i + 1}ª</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10,
                paddingVertical: 6, borderRadius: 999, backgroundColor: identidade.cor }}>
                <Icon size={15} color={identidade.sobreCor} />
                <Text style={{ fontSize: 13, fontWeight: "800", color: identidade.sobreCor }}>{linha.rotulo}</Text>
              </View>
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, color: semModal ? cores.perigo : cores.textoSecundario }}>
                {semModal ? `modal ${rotuloModal(linha.modal)} desligado` : rotuloModal(linha.modal)}
              </Text>
              {qual === "forcadas" && (<>
                <PressablePadrao accessibilityRole="button" hitSlop={4}
                  accessibilityLabel={`Mover ${linha.rotulo} para antes na ordem`}
                  accessibilityState={{ disabled: i === 0 }} disabled={i === 0}
                  onPress={() => mover(i, -1)}
                  style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: i === 0 ? 0.35 : 1 }}>
                  <ArrowUp size={18} color={cores.textoPrimario} />
                </PressablePadrao>
                <PressablePadrao accessibilityRole="button" hitSlop={4}
                  accessibilityLabel={`Mover ${linha.rotulo} para depois na ordem`}
                  accessibilityState={{ disabled: i === escolhidas.length - 1 }}
                  disabled={i === escolhidas.length - 1}
                  onPress={() => mover(i, 1)}
                  style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center", opacity: i === escolhidas.length - 1 ? 0.35 : 1 }}>
                  <ArrowDown size={18} color={cores.textoPrimario} />
                </PressablePadrao>
              </>)}
              <PressablePadrao accessibilityRole="button" hitSlop={4}
                accessibilityLabel={`Remover linha ${linha.rotulo}`}
                onPress={() => definir(escolhidas.filter((_, j) => j !== i))}
                style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
                <X size={18} color={cores.textoSecundario} />
              </PressablePadrao>
            </View>
          );
        })}
        {escolhidas.length < limite ? (
          <PressablePadrao accessibilityRole="button"
            accessibilityLabel={qual === "forcadas"
              ? `Buscar linha que a rota deve usar, modal ${rotuloModal(modalCampo)}`
              : `Buscar linha de costume, modal ${rotuloModal(modalCampo)}`}
            accessibilityState={{ selected: ativo }}
            onPress={() => ativo ? fecharTecladoLinhas() : abrirTecladoLinhas(qual)}
            style={{ minHeight: 52, borderRadius: 12, paddingHorizontal: 12,
              flexDirection: "row", alignItems: "center", gap: 9,
              backgroundColor: cores.fundoSecundario,
              borderWidth: ativo ? 2 : 0, borderColor: identidadeCampo.cor }}>
            <View style={{ width: 34, height: 34, borderRadius: 999, alignItems: "center",
              justifyContent: "center", backgroundColor: identidadeCampo.cor }}>
              <IconeCampo size={18} color={identidadeCampo.sobreCor} />
            </View>
            <Text style={{ fontSize: 13, fontWeight: "800", color: cores.textoPrimario }}>
              {rotuloModal(modalCampo)}
            </Text>
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 14,
              fontWeight: textoBusca ? "800" : "600",
              color: textoBusca ? cores.textoPrimario : cores.textoSecundario }}>
              {textoBusca || (qual === "forcadas"
                ? "Toque e digite a linha…"
                : "Toque e digite a linha do costume…")}
            </Text>
            <Search size={18} color={cores.textoSecundario} />
          </PressablePadrao>
        ) : (
          <Text style={{ fontSize: 12.5, color: cores.textoSecundario }}>
            Limite de {limite} linhas atingido. Remova uma para trocar.
          </Text>)}
      </View>
    );
  };

  // Secoes recolhiveis padrao do app: fechadas ocupam uma linha com
  // o resumo do que esta valendo; uma aberta por vez.
  const secaoFiltroRecolhivel = (id: NonNullable<typeof secaoFiltro>, titulo: string,
    resumo: string, Icone: any, conteudo: React.ReactNode) => (
    <View style={{ marginHorizontal: -20, marginBottom: -14 }}>
      <SecaoRecolhivel titulo={titulo} resumo={resumo} Icone={Icone}
        aberto={secaoFiltro === id}
        onAlternar={() => {
          // Sair da secao de linhas recolhe o teclado junto.
          if (id !== "linhas" || secaoFiltro === id) fecharTecladoLinhas();
          setSecaoFiltro(secaoFiltro === id ? null : id);
        }}>
        <View style={{ padding: 14 }}>{conteudo}</View>
      </SecaoRecolhivel>
    </View>
  );

  // Rotulo com "?" pequeno: a explicacao so aparece ao tocar,
  // sem texto permanente ocupando a secao.
  const rotuloComAjuda = (qual: "forcadas" | "costume", titulo: string, ajuda: string) => (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        {rotuloSecao(titulo)}
        <PressablePadrao accessibilityRole="button" hitSlop={8}
          accessibilityLabel={`Ajuda: ${titulo.toLowerCase()}`}
          accessibilityState={{ selected: ajudaLinhas === qual }}
          onPress={() => setAjudaLinhas(ajudaLinhas === qual ? null : qual)}
          style={{ width: 22, height: 22, borderRadius: 999, alignItems: "center", justifyContent: "center",
            backgroundColor: ajudaLinhas === qual ? cores.fundoPrimario : cores.fundoSecundario }}>
          <Text style={{ fontSize: 12, fontWeight: "800",
            color: ajudaLinhas === qual ? cores.textoSobrePrimario : cores.textoSecundario }}>?</Text>
        </PressablePadrao>
      </View>
      {ajudaLinhas === qual && (
        <View style={{ padding: 11, borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
          <Text style={{ fontSize: 13, lineHeight: 18, color: cores.textoPrimario }}>{ajuda}</Text>
        </View>)}
    </View>
  );

  const telaFiltros = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 12, color: cores.textoSecundario }}>
            {(origem?.nome ?? texto.origem) || "Origem"} → {(destino?.nome ?? texto.destino) || "Destino"}
          </Text>
          <Text style={{ fontSize: 18, fontWeight: "800", color: cores.textoPrimario }}>Preferências da rota</Text>
        </View>
        <PressablePadrao onPress={limparFiltros} accessibilityRole="button" accessibilityLabel="Limpar filtros"
          style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
          <Text style={{ color: cores.textoDestaque, fontWeight: "800", fontSize: 14 }}>Limpar</Text>
        </PressablePadrao>
        {botaoCircular("Voltar", X, () => { Keyboard.dismiss(); fecharTecladoLinhas(); setTela(voltaFiltros); })}
      </View>

      {secaoFiltroRecolhivel("modais", "Modais aceitos",
        modais.length === MODAIS_ROTA.length ? "Todos" : MODAIS_ROTA.filter((m) => modais.includes(m.id)).map((m) => m.rotulo).join(", "),
        Bus,
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {MODAIS_ROTA.map((m) => <React.Fragment key={m.id}>{chipModal(m.id, m.rotulo, true)}</React.Fragment>)}
        </View>)}

      {secaoFiltroRecolhivel("priorizar", "Priorizar",
        ROTULO_ORDENACAO[ordenacao], Zap,
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {opcoesPriorizar.map(({ id, rotulo, Icon }) => {
            const ativo = ordenacao === id;
            return (
              <PressablePadrao key={id} onPress={() => setOrdenacao(id)} accessibilityRole="button"
                accessibilityLabel={`Priorizar ${rotulo.toLowerCase()}`} accessibilityState={{ selected: ativo }}
                style={{ width: "48%", minHeight: 64, flexDirection: "row", alignItems: "center", gap: 9,
                  paddingHorizontal: 13, borderRadius: 16, borderWidth: ativo ? 2 : 1,
                  borderColor: ativo ? cores.fundoPrimario : cores.bordaSuave,
                  backgroundColor: ativo ? cores.fundoPrimarioSuave : cores.fundoCard }}>
                <Icon size={20} color={ativo ? cores.iconePrimario : cores.textoSecundario} />
                <Text style={{ flex: 1, fontWeight: "800", fontSize: 13, color: cores.textoPrimario }}>{rotulo}</Text>
              </PressablePadrao>
            );
          })}
        </View>)}

      {secaoFiltroRecolhivel("baldeacoes", "Baldeações no máximo",
        // Cadeia forcada longa define as trocas; o resumo mostra o
        // que vale na busca, nao o filtro comum parado em 2.
        forcadas.length > 3 ? `${forcadas.length - 1} trocas (linhas escolhidas)`
          : baldeacoes === 0 ? "Direta" : `${baldeacoes} troca${baldeacoes > 1 ? "s" : ""}`, Repeat,
        <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: cores.fundoSecundario }}>
          {[0, 1, 2].map((n) => {
            const ativo = baldeacoes === n;
            const rotulo = n === 0 ? "Direta" : `${n} troca${n > 1 ? "s" : ""}`;
            return (
              <PressablePadrao key={n} onPress={() => setBaldeacoes(n as 0 | 1 | 2)} accessibilityRole="button"
                accessibilityLabel={`No máximo ${rotulo.toLowerCase()}`} accessibilityState={{ selected: ativo }}
                style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center",
                  backgroundColor: ativo ? cores.fundoPrimario : "transparent" }}>
                <Text style={{ fontWeight: "800", fontSize: 13, color: ativo ? cores.textoSobrePrimario : cores.textoSecundario }}>{rotulo}</Text>
              </PressablePadrao>
            );
          })}
        </View>
        {forcadas.length > 3 && (
          <Text style={{ fontSize: 12.5, lineHeight: 17, color: cores.textoSecundario }}>
            Com {forcadas.length} linhas escolhidas em cadeia, a busca usa {forcadas.length - 1} trocas, acima deste filtro.
          </Text>)}
        </View>)}

      {secaoFiltroRecolhivel("linhas", "Linhas específicas",
        forcadas.length || costume.length
          ? [...forcadas, ...costume].map((l) => l.rotulo).join(", ") : "Nenhuma",
        RouteIcon,
        <View style={{ gap: 18 }}>
          <View style={{ gap: 10 }}>
            {rotuloComAjuda("forcadas", "Usar estas linhas, nesta ordem",
              "A rota precisa passar por estas linhas, nesta ordem (até 6). Ex.: BRT 12 → BRT 22 → Metrô Linha 1 monta a rota do seu costume. Com mais de 3 linhas, as trocas da cadeia valem mesmo acima do filtro de baldeações. Toque no campo, escolha o modal, digite e toque numa sugestão para adicionar; o teclado continua aberto para a próxima.")}
            {seletorLinhas("forcadas")}
          </View>
          <View style={{ gap: 10 }}>
            {rotuloComAjuda("costume", "Linhas que você costuma pegar",
              "Prefere rotas que usem estas linhas, sem obrigar (até 6). Se outra linha for bem melhor, ela ainda pode aparecer. Toque no campo, escolha o modal, digite e toque numa sugestão para adicionar.")}
            {seletorLinhas("costume")}
          </View>
        </View>)}

      {avisoErro}

      <PressablePadrao accessibilityRole="button" accessibilityLabel="Aplicar filtros e buscar rotas"
        disabled={buscando} accessibilityState={{ disabled: buscando }}
        onPress={() => {
          Keyboard.dismiss(); fecharTecladoLinhas();
          if (!origem || !destino) { setErro("Escolha origem e destino nas sugestões."); setTela("busca"); return; }
          void buscar();
        }}
        style={{ minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center",
          backgroundColor: cores.fundoPrimario, opacity: buscando ? 0.6 : 1 }}>
        <Text style={{ color: cores.textoSobrePrimario, fontWeight: "800", fontSize: 15 }}>Aplicar e buscar rotas</Text>
      </PressablePadrao>
    </>
  );

  // ---------- Tela de resultados ----------

  // Destaque de cada card: melhor em tempo, valor ou trocas; a primeira é a melhor opção.
  const destaqueDe = (rota: RotaPlanejada, indice: number): string | null => {
    const principais = grupos.map((g) => aplicarAlternativas(g, {}));
    const menor = (valor: (r: RotaPlanejada) => number | null | undefined) =>
      Math.min(...principais.map((r) => valor(r) ?? Number.POSITIVE_INFINITY));
    if (rota.tempoTotalMinutos != null && rota.tempoTotalMinutos === menor((r) => r.tempoTotalMinutos)) return "Mais rápida";
    if (rota.tarifa != null && rota.tarifa === menor((r) => r.tarifa)) return "Menor valor";
    if (trocasDe(rota) === menor(trocasDe)) return "Menos trocas";
    return indice === 0 ? "Melhor opção" : null;
  };

  const acaoEstado = (rotulo: string, aoTocar: () => void, primaria = false) => (
    <PressablePadrao onPress={aoTocar} accessibilityRole="button" accessibilityLabel={rotulo}
      style={{ minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16,
        backgroundColor: primaria ? cores.fundoPrimario : cores.fundoSecundario }}>
      <Text style={{ fontWeight: "800", fontSize: 14, color: primaria ? cores.textoSobrePrimario : cores.textoPrimario }}>{rotulo}</Text>
    </PressablePadrao>
  );

  const estadoVazio = (Icon: any, titulo: string, descricao: string, acoes: React.ReactNode) => (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 18 }}>
      <View style={{ width: 64, height: 64, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
        <Icon size={30} color={cores.textoSecundario} />
      </View>
      <Text style={{ fontSize: 16, fontWeight: "800", color: cores.textoPrimario, textAlign: "center" }}>{titulo}</Text>
      <Text style={{ fontSize: 13, color: cores.textoSecundario, textAlign: "center" }}>{descricao}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 4 }}>{acoes}</View>
    </View>
  );

  const telaResultados = (
    <>
      {botaoAdicionarRotina}
      {avisoRotinaSalva}
      {mapeando && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, padding: 12, borderRadius: 14, backgroundColor: cores.fundoPrimarioSuave }}>
          <ActivityIndicator size="small" color={cores.iconePrimario} />
          <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13, fontWeight: "700" }}>
            Mapeando outras rotas… {rotas.length > 0 ? `${rotas.length} encontrada${rotas.length > 1 ? "s" : ""} até agora` : "procurando as primeiras opções"}
          </Text>
        </View>)}

      {rotas.length > 0 && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 15, fontWeight: "800", color: cores.textoPrimario }}>
            {grupos.length} opç{grupos.length > 1 ? "ões" : "ão"} de rota{(() => { const linhas = grupos.reduce((soma, g) => soma + Math.max(1, ...g.pernasVariaveis.map((v) => v.alternativas.length)), 0); return linhas > grupos.length ? ` · ${linhas} linhas` : ""; })()}
          </Text>
          <Text style={{ fontSize: 12, color: cores.textoSecundario }}>Ordenado: {ROTULO_ORDENACAO[ordenacao]}</Text>
        </View>)}

      {buscando && rotas.length === 0 && [0, 1, 2].map((i) => (
        <View key={i} accessibilityLabel="Carregando rotas" style={{ padding: 14, borderRadius: 16, gap: 10,
          borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
          <View style={{ width: "38%", height: 24, borderRadius: 8, backgroundColor: cores.fundoSecundario }} />
          <View style={{ width: "70%", height: 16, borderRadius: 8, backgroundColor: cores.fundoSecundario }} />
          <View style={{ width: "52%", height: 14, borderRadius: 8, backgroundColor: cores.fundoSecundario }} />
        </View>))}

      {!buscando && estadoBusca === "erro" && estadoVazio(WifiOff,
        "Não foi possível calcular agora",
        erro ?? "Verifique sua conexão e tente novamente.",
        <>
          {acaoEstado("Tentar de novo", () => void buscar(), true)}
          {acaoEstado("Editar", () => setTela("busca"))}
        </>)}

      {!buscando && estadoBusca === "semRota" && estadoVazio(SearchX,
        "Nenhuma rota encontrada",
        erro ?? "Os filtros atuais restringiram o trajeto. Tente liberar mais modais ou trocas.",
        <>
          {baldeacoes < 2 && acaoEstado("Liberar trocas", () => void buscar({ baldeacoes: 2 }), true)}
          {modais.length < MODAIS_ROTA.length &&
            acaoEstado("Ativar todos os modais", () => void buscar({ modais: MODAIS_ROTA.map((m) => m.id) }))}
          {acaoEstado("Ajustar filtros", () => abrirFiltros("resultados"))}
        </>)}

      {grupos.map((grupo, i) => {
        // Card mostra as alternativas escolhidas do grupo, ou as
        // principais (veiculo mais perto do embarque).
        const rota = aplicarAlternativas(grupo, escolhasAlternativas[grupo.chave] ?? {});
        const noMapa = grupo === grupoAtual;
        const destaque = destaqueDe(aplicarAlternativas(grupo, {}), i);
        const trocas = trocasDe(rota);
        return (
          <View key={grupo.chave} style={{ padding: 14, borderRadius: 16, gap: 9, backgroundColor: cores.fundoCard,
              borderWidth: noMapa ? 2 : 1,
              borderColor: noMapa ? cores.fundoPrimario : cores.bordaSuave }}>
            <PressablePadrao semEscala accessibilityRole="button"
              accessibilityLabel={`Mostrar opção ${i + 1} no mapa, ${fmtTempo(rota.tempoTotalMinutos)}, ${fmtReal(rota.tarifa)}`}
              accessibilityState={{ selected: noMapa }}
              onPress={() => selecionarGrupo(i)}
              style={{ gap: 9 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {destaque && (
                <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: cores.fundoPrimarioSuave }}>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: cores.textoDestaque }}>{destaque}</Text>
                </View>)}
              {noMapa && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <MapPin size={13} color={cores.iconePrimario} />
                  <Text style={{ fontSize: 11, fontWeight: "800", color: cores.textoDestaque }}>No mapa</Text>
                </View>)}
              <View style={{ flex: 1 }} />
              <Text style={{ fontSize: 15, fontWeight: "800", color: cores.textoPrimario }}>{fmtReal(rota.tarifa)}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 9, flexWrap: "wrap" }}>
              <Text style={{ fontSize: 25, fontWeight: "800", color: cores.textoPrimario }}>{fmtTempo(rota.tempoTotalMinutos)}</Text>
              {rota.tempoTotalMinutos != null && (
                <Text style={{ fontSize: 13, color: cores.textoSecundario }}>chega às ~{chegada(rota.tempoTotalMinutos)} (estimado)</Text>)}
            </View>
            {sequenciaLinhas(rota)}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {rota.tempoCaminhadaMinutos != null && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Footprints size={15} color={cores.textoSecundario} />
                  <Text style={{ fontSize: 12, color: cores.textoSecundario }}>{fmtTempo(rota.tempoCaminhadaMinutos)} a pé</Text>
                </View>)}
              <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                {trocas === 0 ? "Direta" : `${trocas} troca${trocas > 1 ? "s" : ""}`}
              </Text>
              {rota.tempoEsperaMinutos != null && (
                <Text style={{ fontSize: 12, color: cores.textoSecundario }}>espera {fmtTempo(rota.tempoEsperaMinutos)}</Text>)}
              {(() => { const total = (rota.pernas ?? []).reduce((soma, perna) => soma + (paradasAteDescer(perna) ?? 0), 0);
                return total > 0 ? <Text style={{ fontSize: 12, color: cores.textoSecundario }}>{total} paradas</Text> : null; })()}
            </View>
            </PressablePadrao>
            {chipsAlternativas(grupo)}
            <PressablePadrao accessibilityRole="button"
              accessibilityLabel={`Ver detalhes da opção ${i + 1}`}
              onPress={() => { selecionarGrupo(i); setTela("detalhes"); }}
              style={{ minHeight: 44, borderRadius: 12, flexDirection: "row", alignItems: "center",
                justifyContent: "center", gap: 6, backgroundColor: cores.fundoSecundario }}>
              <Text style={{ fontSize: 13.5, fontWeight: "800", color: cores.textoPrimario }}>Detalhes</Text>
              <ChevronRight size={17} color={cores.textoSecundario} />
            </PressablePadrao>
          </View>
        );
      })}
    </>
  );

  // ---------- Tela de detalhes ----------

  const telaDetalhes = (() => {
    if (!rotaAtual) return null;
    const trocas = trocasDe(rotaAtual);
    // Linha do tempo curta montada das pernas/etapas: o texto do
    // servidor e verboso ("espera assumida... sem tempo real nesta
    // medicao") e confunde; aqui fica so acao, parada e numero.
    const pernas = rotaAtual.pernas ?? [];
    // Hierarquia: a perna (espera + embarque + viagem + desembarque)
    // e o bloco principal, em card com a cor do modal. Caminhada e
    // troca sao passos de ligacao, compactos e com icone proprio,
    // para nao competirem com a linha que a pessoa vai pegar.
    type Passo =
      | { tipo: "caminhada"; titulo: string; detalhe: string; tempoMinutos?: number | null }
      | { tipo: "troca"; titulo: string; detalhe: string; tempoMinutos?: number | null }
      | { tipo: "perna"; indicePerna: number; modal?: string | null; codigo: string; nomeExibicao?: string | null; sentidoNome?: string | null;
          embarqueNome: string; desembarqueNome: string; paradas: number | null;
          esperaMinutos?: number | null; tempoMinutos?: number | null; distanciaMetros?: number | null;
          tarifa?: number | null };
    const passos: Passo[] = [];
    const etapasServidor = rotaAtual.etapas ?? [];
    const detalheTempoDistancia = (tempo?: number | null, distancia?: number | null) =>
      [tempo != null ? fmtTempo(tempo) : null, fmtDistancia(distancia) || null].filter(Boolean).join(" \u00b7 ");
    const passoPerna = (perna: (typeof pernas)[number] | undefined, indicePerna: number,
      espera: number | null | undefined,
      tempoViagem: number | null | undefined, distancia: number | null | undefined): Passo => ({
      tipo: "perna", indicePerna, modal: perna?.modal, codigo: perna?.linhaCodigo ?? "",
      nomeExibicao: perna?.linhaNomeExibicao ?? null,
      sentidoNome: perna?.sentidoNome, embarqueNome: perna?.embarque?.nome ?? "parada",
      desembarqueNome: perna?.desembarque?.nome ?? "destino", paradas: paradasAteDescer(perna),
      esperaMinutos: espera, tempoMinutos: tempoViagem, distanciaMetros: distancia,
      tarifa: perna?.tarifa ?? null });
    if (etapasServidor.length) {
      let indicePerna = 0;
      let esperaPendente: number | null = null;
      etapasServidor.forEach((etapa, indice) => {
        const perna = pernas[Math.min(indicePerna, Math.max(0, pernas.length - 1))];
        if (etapa.tipo === "caminhada") {
          const ultima = indice === etapasServidor.length - 1;
          passos.push({ tipo: "caminhada", tempoMinutos: etapa.tempoMinutos,
            titulo: ultima ? `Ande at\u00e9 ${destino?.nome ?? "o destino"}`
              : `Ande at\u00e9 ${perna?.embarque?.nome ?? "a parada"}`,
            detalhe: detalheTempoDistancia(etapa.tempoMinutos, etapa.distanciaMetros) });
        } else if (etapa.tipo === "espera") {
          // Espera nao e passo solto: entra no card da linha seguinte.
          esperaPendente = etapa.tempoMinutos ?? null;
        } else if (etapa.tipo === "baldeacao") {
          const anterior = pernas[indicePerna - 1]; const atual = perna;
          const mesmaParada = !etapa.distanciaMetros;
          passos.push({ tipo: "troca", tempoMinutos: etapa.tempoMinutos,
            titulo: `Troca em ${anterior?.desembarque?.nome ?? "parada"}`,
            detalhe: mesmaParada
              ? `des\u00e7a do ${nomeLinhaLegivel(anterior?.linhaCodigo)} e pegue o ${nomeLinhaLegivel(atual?.linhaCodigo)} na mesma parada`.trim()
              : `des\u00e7a do ${nomeLinhaLegivel(anterior?.linhaCodigo)} e ande ${fmtDistancia(etapa.distanciaMetros)} at\u00e9 ${atual?.embarque?.nome ?? "a outra parada"}`.trim() });
        } else {
          passos.push(passoPerna(perna, indicePerna, perna?.tempoEsperaMinutos ?? esperaPendente,
            etapa.tempoMinutos ?? perna?.tempoViagemMinutos,
            etapa.distanciaMetros ?? perna?.distanciaViagemMetros));
          esperaPendente = null;
          indicePerna += 1;
        }
      });
    } else {
      pernas.forEach((perna, indice) => passos.push(passoPerna(perna, indice, perna.tempoEsperaMinutos,
        perna.tempoViagemMinutos, perna.distanciaViagemMetros)));
    }
    let acumulado = 0;
    const agora = Date.now();
    return (
      <>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <PressablePadrao onPress={() => setTela("resultados")} accessibilityRole="button" accessibilityLabel="Voltar para as opções"
            style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5, paddingRight: 8 }}>
            <ArrowLeft size={19} color={cores.iconePrimario} />
            <Text style={{ color: cores.textoDestaque, fontWeight: "800", fontSize: 14 }}>Opções</Text>
          </PressablePadrao>
          <View style={{ flex: 1 }} />
          <Text style={{ fontSize: 12, color: cores.textoPrimario, fontWeight: "700" }}>Só veículos perto do embarque</Text>
          <Interruptor compacto valor={apenasProximos} onAlternar={setApenasProximos}
            rotulo="Mostrar só veículos próximos do embarque" />
        </View>

        {botaoAdicionarRotina}
        {avisoRotinaSalva}

        <View style={{ gap: 7 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
            <Text style={{ flex: 1, fontSize: 30, fontWeight: "800", color: cores.textoPrimario }}>{fmtTempo(rotaAtual.tempoTotalMinutos)}</Text>
            <Text style={{ fontSize: 17, fontWeight: "800", color: cores.textoPrimario }}>{fmtReal(rotaAtual.tarifa)}</Text>
          </View>
          <Text style={{ fontSize: 13, color: cores.textoSecundario }}>
            {rotaAtual.tempoTotalMinutos != null ? `chega às ~${chegada(rotaAtual.tempoTotalMinutos)} (estimado)` : ""}
            {rotaAtual.tempoCaminhadaMinutos != null ? ` · ${fmtTempo(rotaAtual.tempoCaminhadaMinutos)} a pé` : ""}
            {` · ${trocas === 0 ? "direta" : `${trocas} troca${trocas > 1 ? "s" : ""}`}`}
          </Text>
          {sequenciaLinhas(rotaAtual)}
          {grupoAtual && chipsAlternativas(grupoAtual)}
          <PressablePadrao accessibilityRole="button"
            accessibilityLabel="Iniciar percurso guiado desta rota"
            onPress={() => setTela("percurso")}
            style={{ minHeight: 56, borderRadius: 16, flexDirection: "row",
              alignItems: "center", justifyContent: "center", gap: 8,
              backgroundColor: cores.fundoPrimario }}>
            <Play size={20} color={cores.textoSobrePrimario} />
            <Text style={{ color: cores.textoSobrePrimario, fontSize: 16, fontWeight: "800" }}>
              Iniciar percurso
            </Text>
          </PressablePadrao>
          <Text style={{ fontSize: 12.5, color: cores.textoSecundario }}>
            Acompanha embarque, descida e chegada, com notificação fixa
            e voz se você ligar.
          </Text>
        </View>

        <View>
          {passos.map((passo, j) => {
            const acumuladoAntes = acumulado;
            const horaPasso = horaDe(new Date(agora + acumulado * 60000));
            acumulado += (passo.tipo === "perna" ? (passo.esperaMinutos ?? 0) : 0) + (passo.tempoMinutos ?? 0);
            const ultimo = j === passos.length - 1;
            const trilho = (cor: string) => (
              <View style={{ flex: 1, width: 2, minHeight: 18, backgroundColor: ultimo ? "transparent" : cor }} />);
            if (passo.tipo === "perna") {
              const identidade = identidadeModalMapa(passo.modal);
              const IconModal = identidade.Icon;
              const nomeLinha = passo.nomeExibicao ?? (nomeLinhaLegivel(passo.codigo) !== passo.codigo
                ? nomeLinhaLegivel(passo.codigo)
                : `${rotuloModal(passo.modal)} ${passo.codigo}`);
              // Resumo sempre visivel: linha, sentido, embarque,
              // desembarque, paradas ate descer e tempo da perna.
              // Expandir mostra o resto (espera, distancia, tarifa,
              // chegada). Primeira perna abre sozinha; as outras
              // comecam fechadas para a rota longa caber na folha.
              const chaveAberta = `${grupoSelecionado}:${passo.indicePerna}:${passo.codigo}`;
              const aberta = pernasAbertas[chaveAberta] ?? passo.indicePerna === 0;
              const chegadaPerna = passo.tempoMinutos != null
                ? horaDe(new Date(agora + (acumuladoAntes
                    + (passo.esperaMinutos ?? 0) + passo.tempoMinutos) * 60000)) : null;
              const temDetalhe = passo.esperaMinutos != null
                || !!fmtDistancia(passo.distanciaMetros)
                || passo.tarifa != null || chegadaPerna != null;
              const linhaInfo = (Icon: any, texto: React.ReactNode) => (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                  <Icon size={15} color={cores.textoSecundario} />
                  <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: cores.textoSecundario }}>{texto}</Text>
                </View>);
              const resumo = (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10,
                      paddingVertical: 5, borderRadius: 999, backgroundColor: identidade.cor }}>
                      <IconModal size={15} color={identidade.sobreCor} />
                      <Text style={{ fontSize: 14, fontWeight: "800", color: identidade.sobreCor }}>
                        {nomeLinha}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }} />
                    {passo.tempoMinutos != null && (
                      <Text style={{ fontSize: 13, fontWeight: "800", color: cores.textoPrimario }}>
                        {fmtTempo(passo.tempoMinutos)}
                      </Text>)}
                    {temDetalhe && (
                      <View style={{ transform: [{ rotate: aberta ? "180deg" : "0deg" }] }}>
                        <ChevronDown size={19} color={cores.textoSecundario} />
                      </View>)}
                  </View>
                  {!!passo.sentidoNome && (
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                      <Navigation size={14} color={cores.textoSecundario} style={{ marginTop: 2 }} />
                      <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 18, fontWeight: "700", color: cores.textoPrimario }}>
                        sentido {nomeLinhaLegivel(passo.sentidoNome)}
                      </Text>
                    </View>)}
                  {linhaInfo(LogIn, `embarque em ${passo.embarqueNome}`)}
                  {linhaInfo(LogOut, passo.paradas != null
                    ? <><Text style={{ fontWeight: "800", color: cores.textoPrimario }}>
                        {passo.paradas} parada{passo.paradas > 1 ? "s" : ""}</Text>
                        {` até descer em ${passo.desembarqueNome}`}</>
                    : `desça em ${passo.desembarqueNome}`)}
                </>);
              return (
                <View key={j} style={{ flexDirection: "row", gap: 11 }}>
                  <Text style={{ width: 44, paddingTop: 14, fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>{horaPasso}</Text>
                  <View style={{ alignItems: "center" }}>
                    <View style={{ width: 40, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center",
                      backgroundColor: identidade.cor }}>
                      <IconModal size={20} color={identidade.sobreCor} />
                    </View>
                    {trilho(identidade.cor)}
                  </View>
                  <View style={{ flex: 1, marginBottom: 14, borderRadius: 16, overflow: "hidden",
                    backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.bordaSuave,
                    borderLeftWidth: 4, borderLeftColor: identidade.cor }}>
                    {temDetalhe ? (
                      <PressablePadrao accessibilityRole="button"
                        accessibilityLabel={`${aberta ? "Recolher" : "Expandir"} detalhes da linha ${nomeLinha}`}
                        accessibilityState={{ expanded: aberta }}
                        onPress={() => setPernasAbertas((atual) =>
                          ({ ...atual, [chaveAberta]: !aberta }))}
                        style={{ minHeight: 56, padding: 13, gap: 8 }}>
                        {resumo}
                      </PressablePadrao>
                    ) : (
                      <View style={{ padding: 13, gap: 8 }}>{resumo}</View>)}
                    {temDetalhe && aberta && (
                      <Animated.View entering={FadeIn.duration(160)}
                        style={{ paddingHorizontal: 13, paddingBottom: 13, gap: 8 }}>
                        <View style={{ height: 1, backgroundColor: cores.bordaSuave }} />
                        {passo.esperaMinutos != null && linhaInfo(Clock3,
                          `espera estimada de ${fmtTempo(passo.esperaMinutos)} em ${passo.embarqueNome}`)}
                        {!!fmtDistancia(passo.distanciaMetros) && linhaInfo(RouteIcon,
                          `${fmtDistancia(passo.distanciaMetros)} de viagem`)}
                        {passo.tarifa != null && linhaInfo(Wallet,
                          `tarifa desta perna: ${fmtReal(passo.tarifa)}`)}
                        {chegadaPerna != null && linhaInfo(Flag,
                          `chegada estimada às ${chegadaPerna} em ${passo.desembarqueNome}`)}
                      </Animated.View>)}
                  </View>
                </View>
              );
            }
            const troca = passo.tipo === "troca";
            const IconPasso = troca ? Repeat : Footprints;
            return (
              <View key={j} style={{ flexDirection: "row", gap: 11 }}>
                <Text style={{ width: 44, paddingTop: 8, fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>{horaPasso}</Text>
                <View style={{ alignItems: "center" }}>
                  <View style={{ width: 32, height: 32, borderRadius: 999, alignItems: "center", justifyContent: "center",
                    backgroundColor: troca ? cores.fundoPrimarioSuave : cores.fundoSecundario }}>
                    <IconPasso size={16} color={troca ? cores.iconePrimario : cores.textoSecundario} />
                  </View>
                  {trilho(cores.borda)}
                </View>
                <View style={{ flex: 1, paddingTop: 5, paddingBottom: 16 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: troca ? "800" : "700", color: cores.textoPrimario }}>
                    {passo.titulo}
                  </Text>
                  {!!passo.detalhe && <Text style={{ fontSize: 12.5, color: cores.textoSecundario }}>{passo.detalhe}</Text>}
                </View>
              </View>
            );
          })}
          <View style={{ flexDirection: "row", gap: 11 }}>
            <Text style={{ width: 44, paddingTop: 9, fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>
              {rotaAtual.tempoTotalMinutos != null ? chegada(rotaAtual.tempoTotalMinutos) : horaDe(new Date(agora + acumulado * 60000))}
            </Text>
            <View style={{ width: 36, height: 36, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: cores.perigo }}>
              <Flag size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, paddingTop: 6 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: cores.textoPrimario }}>{destino?.nome ?? "Destino"}</Text>
              <Text style={{ fontSize: 12, color: cores.textoSecundario }}>chegada estimada</Text>
            </View>
          </View>
        </View>
      </>
    );
  })();

  // Caixa da busca de linhas ancorada logo acima do teclado do
  // NoPonto: modal escolhido, texto digitado e sugestoes sempre
  // visiveis, sem depender da rolagem da folha de filtros.
  const caixaBuscaLinhas = () => {
    if (!campoLinhaAtivo) return null;
    const qual = campoLinhaAtivo;
    const escolhidas = qual === "forcadas" ? forcadas : costume;
    // Forcadas e costume: ate 6 linhas em cada lista.
    const limite = 6;
    const textoBusca = buscaLinha[qual];
    const sugestoesLinha = sugestoesLinhas[qual];
    const modalCampo = modalBuscaLinha[qual];
    return (
      <View onLayout={(e) => setAlturaDockLinhas(e.nativeEvent.layout.height)}
        style={{ position: "absolute", left: 12, right: 12, zIndex: 55, elevation: 55,
          bottom: (alturaTecladoNoPonto || 320) + 10,
          borderRadius: 20, padding: 12, gap: 10, backgroundColor: cores.fundoPainel,
          borderWidth: 1, borderColor: cores.bordaSuave, shadowColor: cores.sombra,
          shadowOpacity: 0.18, shadowRadius: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: "800", color: cores.textoPrimario }}>
            {qual === "forcadas" ? "Usar estas linhas" : "Linhas do costume"}
            {` · ${escolhidas.length} de ${limite}`}
          </Text>
          {!!textoBusca && (
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "800", color: cores.textoDestaque }}>
              {textoBusca}
            </Text>)}
          {!!textoBusca && (
            <PressablePadrao accessibilityRole="button" hitSlop={6}
              accessibilityLabel="Limpar texto da busca de linha"
              onPress={() => buscarLinhaParaFiltro(qual, "")}
              style={{ width: 36, height: 36, borderRadius: 999, alignItems: "center",
                justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
              <X size={16} color={cores.textoSecundario} />
            </PressablePadrao>)}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 7, paddingRight: 4 }}>
          {MODAIS_ROTA.map((m) => {
            const identidade = identidadeModalMapa(m.id);
            const Icon = identidade.Icon;
            const selecionado = modalCampo === m.id;
            return (
              <PressablePadrao key={m.id} accessibilityRole="button"
                accessibilityLabel={`Buscar linha de ${m.rotulo}`}
                accessibilityState={{ selected: selecionado }}
                onPress={() => trocarModalBuscaLinha(qual, m.id)}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6,
                  paddingHorizontal: 13, borderRadius: 999,
                  backgroundColor: selecionado ? identidade.cor : cores.fundoSecundario }}>
                <Icon size={17} color={selecionado ? identidade.sobreCor : cores.textoSecundario} />
                <Text style={{ fontSize: 13, fontWeight: "800",
                  color: selecionado ? identidade.sobreCor : cores.textoSecundario }}>{m.rotulo}</Text>
              </PressablePadrao>
            );
          })}
        </ScrollView>
        {sugestoesLinha.length > 0 ? (
          <ScrollView style={{ maxHeight: 208 }} keyboardShouldPersistTaps="handled">
            <View style={{ borderRadius: 14, borderWidth: 1, borderColor: cores.bordaSuave,
              overflow: "hidden", backgroundColor: cores.fundoCard }}>
              {sugestoesLinha.map((linha, i) => {
                const identidade = identidadeModalMapa(linha.modal);
                const Icon = identidade.Icon;
                const jaEscolhida = escolhidas.some((l) =>
                  l.codigo === linha.codigo && l.modal === linha.modal);
                return (
                  <PressablePadrao key={`${linha.modal}-${linha.codigo}`} semEscala
                    accessibilityRole="button"
                    accessibilityLabel={jaEscolhida
                      ? `Linha ${linha.rotulo} ja adicionada`
                      : `Adicionar linha ${linha.rotulo}, ${rotuloModal(linha.modal)}`}
                    onPress={() => adicionarLinhaFiltro(qual, linha)}
                    style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10,
                      paddingHorizontal: 12, opacity: jaEscolhida ? 0.55 : 1,
                      borderTopWidth: i ? 1 : 0, borderTopColor: cores.bordaSuave }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10,
                      paddingVertical: 6, borderRadius: 999, backgroundColor: identidade.cor }}>
                      <Icon size={15} color={identidade.sobreCor} />
                      <Text style={{ fontSize: 13, fontWeight: "800", color: identidade.sobreCor }}>{linha.rotulo}</Text>
                    </View>
                    <Text style={{ flex: 1, fontSize: 12, color: cores.textoSecundario }}>
                      {jaEscolhida ? "já adicionada" : rotuloModal(linha.modal)}
                    </Text>
                    {!jaEscolhida && <Plus size={18} color={cores.iconePrimario} />}
                  </PressablePadrao>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          <Text style={{ fontSize: 13, color: cores.textoSecundario }}>
            {buscandoLinha
              ? `Buscando linhas de ${rotuloModal(modalCampo)}…`
              : textoBusca.trim()
                ? `Nenhuma linha de ${rotuloModal(modalCampo)} encontrada para "${textoBusca.trim()}".`
                : `Escolha o modal e digite a linha. Ex.: ${modalCampo === "brt" ? "11 acha o BRT 11" : modalCampo === "onibus" ? "838 acha o ônibus 838" : "toque numa linha do teclado"}.`}
          </Text>)}
      </View>
    );
  };

  // Percurso guiado da rota atual: equivalentes da primeira perna
  // vem do grupo (mais perto do embarque primeiro) e trocar a
  // linha aqui troca a rota inteira, como nos chips dos detalhes.
  const telaPercurso = rotaAtual && origem && destino ? (
    <PercursoGuiado
      rota={rotaAtual}
      origem={origem}
      destino={destino}
      localizacao={localizacao}
      rotina={rotinaStartada}
      equivalentes={(grupoAtual?.pernasVariaveis
        .find((variavel) => variavel.perna === 0)?.alternativas ?? [])
        .map((alt) => ({
          codigo: alt.codigo,
          modal: alt.modal,
          minutos: alt.proximidadeMinutos ?? alt.perna.tempoEsperaMinutos ?? null,
          ativa: alt.codigo === rotaAtual.pernas?.[0]?.linhaCodigo,
          aoEscolher: () => {
            if (grupoAtual) selecionarAlternativa(grupoAtual, 0, alt.codigo);
          },
        }))}
      aoVoltar={() => setTela("detalhes")}
    />
  ) : null;

  if (tela === "resultados" || tela === "detalhes" || tela === "percurso") {
    return (
      <>
        {topoCompacto()}
        {folhaInferior(tela === "resultados" ? telaResultados
          : tela === "percurso" ? telaPercurso : telaDetalhes)}
      </>
    );
  }
  return (
    <>
      {folhaTopo(tela === "filtros" ? telaFiltros : telaBusca)}
      {tela === "filtros" && caixaBuscaLinhas()}
      <TecladoPesquisa
        visivel={tela === "filtros" && campoLinhaAtivo != null}
        modalId={modalBuscaLinha[campoLinhaAtivo ?? "forcadas"]}
        value={buscaLinha[campoLinhaAtivo ?? "forcadas"]}
        onChange={(valor) => { if (campoLinhaAtivo) buscarLinhaParaFiltro(campoLinhaAtivo, valor); }}
        onFechar={fecharTecladoLinhas}
        onConfirmar={confirmarBuscaLinha} />
    </>
  );
}
