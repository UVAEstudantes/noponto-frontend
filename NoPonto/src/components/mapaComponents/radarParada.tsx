import { diagnosticoEventosRadar } from "@/src/services/diagnosticoEventosRadar";
import { instanteEventoRadar, motivoExclusaoEventoRadar } from "@/src/services/radarParada";
import TutorialTarget from "../tutorial/TutorialTarget";
import TutorialOverlay from "../tutorial/TutorialOverlay";
import { useTutorial } from "../tutorial/TutorialProvider";
import {passengerRadar} from '@/src/services/radarPassenger';
import type { PhysicalVehicle } from "@/src/services/physicalPresenceContract";
import React, { useEffect, useReducer, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ChevronLeft, ChevronRight, Eye, LocateFixed, MapPin, RefreshCw } from "lucide-react-native";
import CheckSelecao from "@/src/components/ui/CheckSelecao";
import BotaoFechar from "@/src/components/ui/BotaoFechar";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { BlurView } from "expo-blur";
import { hexParaRgba } from "@/src/utils/cores";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTema } from "@/src/hooks/useTema";
import type { useRadarParada } from "@/src/hooks/useRadarParada";
import type { LinhaSelecionadaInfo } from "@/src/hooks/useMobilidadeRio";
import type { EventoParadaDto } from "@/src/services/eventosParada";
import { rotuloQualidadeEvento } from "@/src/services/eventosParada";
import { estadoInicialPainelRadar, reduzirEstadoPainelRadar } from "@/src/services/estadoPainelRadar";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import { rotuloTipoBusca } from "@/src/services/searchContext";
import type { CategoriaTransporteV2 } from "@/src/types/estruturaV2";
import { apresentarEventoBarca, chegadasDoRadar, diferenciarCandidatasSeletor, resumoConsultaParada } from "@/src/services/apresentacaoRadar";
import { formatarTempoEspera } from "@/src/services/tempoEspera";
import {renderTerminalPresenceSection} from './terminalPresenceSection';
import {renderRadarVehicleCard} from './radarVehicleCardView';
import {fundoIdentificador,identidadeVeiculoRadar,textoSobreCor} from './radarVehicleCard';
import {terminalRadarVehicles,type TerminalPresence,type TerminalRadarVehicle} from '@/src/services/terminalTracking';
import type { PreviaNotificacaoRadar } from '@/src/services/previaNotificacaoRadar';
import RadarEsperaSection from './radarEsperaSection';
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import type { ControleRadarEspera } from '@/src/hooks/useRadarEspera';

interface Props {
  bloqueadoPeloTutorial?: boolean;
  acompanhamento?: ControleRadarEspera;
  abrirRadarSolicitacao: number;
  onAberturaRadarConcluida: (request: number) => void;
  terminalPresence?:TerminalPresence[];
  onTerminalVehicle?:(vehicle:TerminalRadarVehicle)=>void;
  radar: ReturnType<typeof useRadarParada> & { previaNotificacao?: PreviaNotificacaoRadar }; linhas: LinhaSelecionadaInfo[];
  modal: string; lateralidade: string; visivel: boolean;
  onVerTodos: () => void; onEvento: (evento: EventoParadaDto) => void;
  localizavel: (evento: EventoParadaDto) => boolean;
  viewportHeight: number | null;
  physicalVehicles?: PhysicalVehicle[];
  onControlsBottomChange: (bottom: number | null) => void;
}

export default function RadarParada({ bloqueadoPeloTutorial = false, radar, linhas, modal, lateralidade, visivel, abrirRadarSolicitacao,
  onAberturaRadarConcluida, terminalPresence=[], acompanhamento,
  onVerTodos, onEvento, localizavel, viewportHeight, onControlsBottomChange,onTerminalVehicle }: Props) {
  const tutorial = useTutorial();
  const invalidateTutorialTargets = tutorial.invalidateTargets;
  const tutorialRadar = Boolean(tutorial.step) && tutorial.chapter === 5;
  const [configAberta, setConfigAberta] = useState(false);
  const tutorialOwned = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const { cores, temaAtual } = useTema();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [estadoPainel, enviarAcaoPainel] = useReducer(reduzirEstadoPainelRadar, estadoInicialPainelRadar);
  const recolhido = estadoPainel.modo !== "aberto";
  const [conteudoMontado, setConteudoMontado] = useState(!recolhido);
  const ultimaSolicitacaoAbrir = useRef(0);

  const chegadas = chegadasDoRadar(radar.eventos, radar.parada, linhas, radar.recebidoEm, radar.agora, [], []);
  const terminalVehicles = radar.foraContexto||!['onibus','todos'].includes(modal) ? [] : terminalRadarVehicles(terminalPresence,radar.parada?.parada.paradaId,radar.parada?.vinculos??[],chegadas,radar.agora);
  const compactos = passengerRadar(terminalVehicles,chegadas,radar.parada?.parada.paradaId,radar.agora,2);
  const temEventos = radar.eventos.length > 0 || terminalVehicles.length > 0;
  useEffect(() => {
    if (typeof __DEV__ === 'undefined' || !__DEV__ || !visivel || recolhido || !conteudoMontado || bloqueadoPeloTutorial) return;
    const rows = compactos;
    diagnosticoEventosRadar.selection(radar.contextoConsulta, radar.eventosRecebidos, {
      at: radar.agora,
      displayed: rows.flatMap(r => r.kind === 'arrival' ? [r.arrival.id] : []),
      physical: rows.flatMap(r => r.kind === 'physical' ? [r.vehicle.key] : []),
      presences: terminalVehicles.map(v => ({ id: v.key, vehicle: v.order, line: v.lineId, state: v.state,
        physicalAt: v.physicalAt, validUntil: v.validUntil, pattern: v.knownPattern, confirmed: v.operationalConfirmed })),
      events: radar.eventosRecebidos.map(e => {
        const at = instanteEventoRadar(e, radar.recebidoEm, radar.agora);
        const eta = at == null || at < radar.agora ? null : Math.ceil((at-radar.agora)/1000);
        return { id: e.eventId, eta, reason: motivoExclusaoEventoRadar(e, radar.parada, radar.recebidoEm, radar.agora)
          ?? (eta == null ? 'eta_indisponivel_ou_passado' : !radar.eventos.some(v => v.eventId === e.eventId)
            ? 'excluido_da_consulta' : !rows.some(r => r.kind === 'arrival' && r.arrival.id === e.eventId)
              ? 'reconciliacao_fisica_ou_limite_de_vagas' : null) };
      }),
    });
  });

  const [alturaPainel, setAlturaPainel] = useState(0);
  const [seletor, setSeletor] = useState(false);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  useEffect(() => {
    if (!visivel || bloqueadoPeloTutorial || tutorialRadar || seletor) return;
    enviarAcaoPainel({ tipo: "observar", contexto: radar.contextoConsulta,
      amostra: `${radar.atualizadoEm}:${temEventos}`, concluida: radar.consultaConcluida,
      temEventos });
  }, [visivel, bloqueadoPeloTutorial, tutorialRadar, seletor, radar.contextoConsulta, radar.atualizadoEm, radar.consultaConcluida, temEventos]);
  useEffect(() => {
    if (!visivel || bloqueadoPeloTutorial || abrirRadarSolicitacao <= ultimaSolicitacaoAbrir.current) return;
    ultimaSolicitacaoAbrir.current = abrirRadarSolicitacao;
    enviarAcaoPainel({ tipo: "abrir" });
  }, [visivel, bloqueadoPeloTutorial, abrirRadarSolicitacao]);
  useEffect(() => {
    if (!bloqueadoPeloTutorial) return;
    enviarAcaoPainel({ tipo: 'recolher' }); setSeletor(false);
    ultimaSolicitacaoAbrir.current = abrirRadarSolicitacao;
    if (abrirRadarSolicitacao) onAberturaRadarConcluida(abrirRadarSolicitacao);
  }, [bloqueadoPeloTutorial, abrirRadarSolicitacao, onAberturaRadarConcluida]);
  useEffect(() => {
    if (tutorialRadar) {
      if (recolhido) { tutorialOwned.current = true; enviarAcaoPainel({tipo: "abrir"}); }
    } else if (tutorialOwned.current && !configAberta) {
      tutorialOwned.current = false; setSeletor(false); enviarAcaoPainel({tipo: "recolher"});
    }
  }, [tutorialRadar, configAberta]);
  useEffect(() => {
    if (tutorialRadar && !seletor && tutorial.radarHost === "stopPicker") tutorial.setRadarHost("root");
  }, [seletor, tutorialRadar, tutorial.radarHost]);
  useEffect(() => {
    if (tutorial.step && tutorial.step !== "radarStop") setSeletor(false);
  }, [tutorial.step]);
  const progress = useSharedValue(0);
  const lado = lateralidade === "canhoto" ? "left" : "right";
  const { Icon, cor } = identidadeModalMapa(modal);
  const ladoAba = lado === "right" ? "left" : "right";
  const escuro = temaAtual === "escuro";
  const bottom = Math.max(insets.bottom + 70, 88);
  // Busca existente: safe area + 12 + 44. Reserva também os controles (48 + 10 + 48).
  const alturaDisponivel = Math.max(0, Math.min(
    (viewportHeight ?? height) - (insets.top + 56 + 16) - 106 - 12 - bottom - 2,
    tutorialRadar ? (viewportHeight ?? height) - bottom - insets.top - Math.min(260, height * 0.32) - 24 : Infinity,
  ));
  useEffect(() => {
    onControlsBottomChange(visivel && !bloqueadoPeloTutorial && !recolhido && alturaPainel > 0
      ? bottom + Math.min(alturaPainel, alturaDisponivel) + 2 + 12 : null);
  }, [visivel, bloqueadoPeloTutorial, recolhido, alturaPainel, alturaDisponivel, bottom, onControlsBottomChange]);
  useEffect(() => {
    if (!recolhido) setConteudoMontado(true);
    progress.value = withTiming(recolhido ? 1 : 0, { duration: tutorialRadar && tutorial.reducedMotion ? 0 : 260 }, (finished) => {
      if (finished && recolhido) runOnJS(setConteudoMontado)(false);
      if (finished && tutorialRadar) runOnJS(invalidateTutorialTargets)();
    });
  }, [recolhido, progress, tutorialRadar, tutorial.reducedMotion, invalidateTutorialTargets]);
  useEffect(() => { if (!visivel) setSeletor(false); }, [visivel]);
  const painelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * width * (ladoAba === "right" ? 1 : -1) }],
    opacity: 1 - progress.value,
  }));
  const abaStyle = useAnimatedStyle(() => ({ opacity: progress.value,
    transform: [{ translateX: (1 - progress.value) * 65 * (ladoAba === "right" ? 1 : -1) }] }));
  if ((!visivel && !configAberta) || bloqueadoPeloTutorial) return null;
  const quantidade = radar.foraContexto ? 0 : new Set(radar.parada?.vinculos.map((item) => item.linhaId) ?? []).size;
  const Recolher = ladoAba === "right" ? ChevronRight : ChevronLeft;
  const Reabrir = ladoAba === "right" ? ChevronLeft : ChevronRight;
  const metadata = radar.parada ? radar.metadados[radar.parada.parada.paradaId] : null;
  const nomeParada = metadata?.nome?.trim() || radar.parada?.parada.nome?.trim();
  // Somente apresentação: não reclassifica nem filtra os eventos recebidos.
  const apenasPartidas = radar.eventos.length > 0
    && radar.eventos.every((evento) => evento.eventType === "DEPARTURE");
  const preposicao = /^estação\b/i.test(nomeParada ?? "") ? "na"
    : /^terminal\b/i.test(nomeParada ?? "") ? "no" : "em";
  const temSaidaBarca = radar.eventos.some((evento) => evento.modal === "barca"
    && evento.eventType === "DEPARTURE");
  const titulo = nomeParada
    ? modal === "barca"
      ? temSaidaBarca ? `Saídas de ${nomeParada}` : `Barcas em ${nomeParada}`
      : `${apenasPartidas ? "Saindo de" : `Chegando ${preposicao}`} ${nomeParada}`
    : "Parada não selecionada";
  const metros = (value: number) => value >= 1000 ? `${(value / 1000).toFixed(1)} km` : `${Math.round(value)} m`;
  const corConsulta = radar.statusConsulta === "erro" ? cores.perigo
    : radar.statusConsulta === "sucesso" ? cores.sucesso : cores.textoSecundario;
  // Seletor de parada: linhas, destinos e modais iguais em todas as
  // candidatas aparecem uma vez no cabecalho; o card so mostra a
  // diferenca daquela parada, a plataforma e a distancia.
  const identidadesCandidatas = radar.candidatos.map((item) => ({
    codigos: [...new Set(item.vinculos
      .map((vinculo) => linhas.find((linha) => linha.linhaId === vinculo.linhaId)?.linhaCodigo)
      .filter(Boolean) as string[])],
    destinos: [...new Set(item.vinculos
      .map((vinculo) => vinculo.destino?.split('::')[0].trim())
      .filter(Boolean) as string[])],
    modais: [...new Set(item.vinculos
      .map((vinculo) => linhas.find((linha) => linha.linhaId === vinculo.linhaId)?.modal)
      .filter(Boolean) as string[])],
  }));
  const resumoSeletor = diferenciarCandidatasSeletor(identidadesCandidatas);
  return <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 22 }]}>
    {(!recolhido || conteudoMontado || configAberta) && <Animated.View pointerEvents={recolhido || !visivel ? "none" : "auto"}
      accessibilityElementsHidden={recolhido} importantForAccessibility={recolhido ? "no-hide-descendants" : "auto"}
      style={[{ position: "absolute", left: Math.max(14, insets.left + 8), right: Math.max(14, insets.right + 8),
        bottom, borderRadius: 26, backgroundColor: "transparent",
        borderWidth: 1, borderColor: cores.bordaSuave, shadowColor: cores.sombra,
        shadowOpacity: temaAtual === "escuro" ? 0.3 : 0.1, shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 }, elevation: 5 }, painelStyle, !visivel && {opacity: 0}]}>
      <View onLayout={(event) => {
        const medida = Math.ceil(event.nativeEvent.layout.height);
        setAlturaPainel((anterior) => anterior === medida ? anterior : medida);
      }} style={{ maxHeight: alturaDisponivel, borderRadius: 26, overflow: "hidden" }}>
        {Platform.OS === "ios" && <BlurView pointerEvents="none" intensity={24}
          tint={escuro ? "dark" : "light"} style={StyleSheet.absoluteFillObject} />}
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, {
          backgroundColor: hexParaRgba(cores.fundoPainel, Platform.OS === "ios" ? 0.78 : 0.95),
        }]} />
        <ScrollView ref={scrollRef} style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 4 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: corConsulta }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityLabel={titulo}
            style={{ fontSize: 13, fontWeight: "700", color: cores.textoPrimario }}>
            {titulo}
          </Text>
          <Text style={{ fontSize: 10, color: cores.textoSecundario, marginTop: 2 }}>
            {radar.manual ? "Manual" : "Automático"}
          </Text>
        </View>
        <Pressable onPress={() => enviarAcaoPainel({ tipo: "recolher" })} accessibilityRole="button"
          accessibilityLabel="Recolher painel de próximos veículos"
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center",
            justifyContent: "center", backgroundColor: hexParaRgba(cores.bordaSuave, 0.4) }}>
          <Recolher size={19} color={cores.iconeSecundario} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center",
        justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
        <TutorialTarget kind="radar" enabled={tutorial.step === "radarStop" && tutorial.radarHost === "root"} reveal clipRef={scrollRef}>
        <Pressable onPress={() => { enviarAcaoPainel({ tipo: "abrir" }); setSeletor(true); void radar.carregarMetadados(); }}
          accessibilityRole="button" accessibilityLabel="Trocar parada monitorada"
          style={{ minHeight: 44, maxWidth: "100%", borderRadius: 22, paddingHorizontal: 10,
            paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 6,
            backgroundColor: hexParaRgba(cores.bordaSuave, escuro ? 0.7 : 0.4) }}>
          <MapPin size={15} color={cores.textoSecundario} />
          <Text style={{ flexShrink: 1, fontSize: 12, fontWeight: "600", color: cores.textoPrimario }}>Trocar parada</Text>
          <ChevronRight size={15} color={cores.textoSecundario} />
        </Pressable>
        </TutorialTarget>
        <Pressable onPress={onVerTodos} disabled={!radar.parada || radar.foraContexto}
          accessibilityRole="button" accessibilityLabel="Ver todos os eventos da parada"
          accessibilityState={{ disabled: !radar.parada || radar.foraContexto }}
          style={{ minHeight: 44, maxWidth: "100%", marginLeft: "auto", borderRadius: 22,
            paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 6,
            borderWidth: 1, borderColor: hexParaRgba(cores.iconePrimario, 0.4),
            backgroundColor: hexParaRgba(cores.iconePrimario, escuro ? 0.12 : 0.09),
            opacity: !radar.parada || radar.foraContexto ? 0.5 : 1 }}>
          <Text style={{ flexShrink: 1, color: escuro ? cores.iconePrimario : "#956000", fontWeight: "700", fontSize: 12 }}>Ver todos</Text>
          <ChevronRight size={15} color={escuro ? cores.iconePrimario : "#956000"} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 11, color: corConsulta }}>
          {resumoConsultaParada(radar.statusConsulta, radar.atualizadoEm)}
        </Text>
        <Pressable onPress={radar.atualizar} disabled={radar.carregando || !radar.contextoConsulta}
          accessibilityRole="button" accessibilityLabel={radar.erro ? "Tentar atualizar novamente" : "Atualizar próximos veículos"}
          accessibilityState={{ disabled: radar.carregando || !radar.contextoConsulta, busy: radar.carregando }}
          style={{ minHeight: 44, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 5,
            opacity: radar.carregando || !radar.contextoConsulta ? 0.5 : 1 }}>
          <RefreshCw size={14} color={cores.textoPrimario} />
          <Text style={{ fontSize: 11, color: cores.textoPrimario }}>{radar.erro ? "Tentar novamente" : "Atualizar"}</Text>
        </Pressable>
      </View>
      {compactos.map((row,index)=>{
        // Identidade so aparece quando duas passagens ficariam iguais na
        // tela; no caso comum o card fica com linha, tempo e destino.
        const repetida = row.kind==='arrival' && compactos.some((outra,outroIndice)=>
          outroIndice!==index && outra.kind==='arrival'
          && outra.arrival.codigo===row.arrival.codigo
          && Math.ceil((outra.arrival.etaSeg??-60)/60)===Math.ceil((row.arrival.etaSeg??-60)/60));
        if(row.kind==='physical')return renderTerminalPresenceSection([row.vehicle],radar.agora,cores,onTerminalVehicle,{first:index===0,dark:escuro,accent:cor,lineColors:Object.fromEntries(linhas.map(l=>[l.linhaId,l.cor]))});
        const chegada=row.arrival;
        const evento=radar.eventos.find(e => e.eventId === chegada.id)!;
        const linha = linhas.find((item) => item.linhaId === evento.linhaId);
        const minutos = chegada.etaSeg == null ? null : Math.ceil(chegada.etaSeg / 60);
        const destinoVinculo = radar.parada?.vinculos.find((item) => item.linhaId === evento.linhaId
          && item.sentidoId === evento.sentidoId && item.padraoVersaoId === evento.padraoVersaoId)?.destino;
        // Destino do próprio evento antes do vínculo: passagens curtas da
        // mesma linha podem terminar em lugares diferentes.
        const destino = (chegada.destino || destinoVinculo || linha?.nomeExibicao)?.split('::')[0].trim() || undefined;
        const evidenciaGps = evento.lastRealtimeEvidenceUtc ? Date.parse(evento.lastRealtimeEvidenceUtc) : NaN;
        // Duas passagens da mesma linha com a mesma previsão arredondada só
        // se distinguem por veículo, horário, distância ou idade do GPS.
        const identidade = identidadeVeiculoRadar({
          identificador: chegada.ordem ? `${evento.modal === 'trem' ? 'Trem' : 'Veículo'} ${chegada.ordem}` : null,
          horarioPrevistoLocal: chegada.horarioPrevistoLocal,
          distanciaMetros: chegada.distanciaMetros,
          gpsHaSegundos: Number.isFinite(evidenciaGps) && evidenciaGps <= radar.agora
            ? (radar.agora - evidenciaGps) / 1000 : null,
        });
        const identidadeCurta = repetida ? identidadeVeiculoRadar({
          identificador: chegada.ordem ? `${evento.modal === 'trem' ? 'Trem' : 'Veículo'} ${chegada.ordem}` : null,
          horarioPrevistoLocal: chegada.horarioPrevistoLocal,
          distanciaMetros: chegada.distanciaMetros,
        }) : undefined;
        const expandido = expandidoId === evento.eventId;
        const barca = evento.modal === "barca"
          ? apresentarEventoBarca({ eventType: evento.eventType, destino,
            nomeLinha: linha?.nomeExibicao ?? chegada.lineName, nomeParada })
          : null;
        const tempoTexto = formatarTempoEspera(chegada.etaSeg);
        return renderRadarVehicleCard({cardKey:evento.eventId,cores,accent:cor,badgeColor:fundoIdentificador(linha?.cor??cor),dark:escuro,first:index===0,
          onPress:()=>setExpandidoId(atual=>atual===evento.eventId?null:evento.eventId),expanded:expandido,
          accessibilityLabel:barca
            ? `${barca.titulo}, ${barca.selo.toLocaleLowerCase("pt-BR")}, ${tempoTexto ? `em ${tempoTexto}` : "horário indisponível"}${chegada.horarioPrevistoLocal ? `, às ${chegada.horarioPrevistoLocal}` : ''}`
            : `${apresentarIdentidadeLinha({codigo:evento.codigoLinha,modal:evento.modal}).titulo}, ${evento.eventType === "DEPARTURE" ? "saída" : "chegada"}, ${tempoTexto ? `em ${tempoTexto}` : "horário indisponível"}${destino ? `, destino ${destino}` : ''}${identidade ? `, ${identidade}` : ''}`,
          badge:<Text numberOfLines={1} style={{color:textoSobreCor(linha?.cor??cor),fontSize:16,fontWeight:'800'}}>{apresentarIdentidadeLinha({codigo:linha?.linhaCodigo??evento.codigoLinha,nome:linha?.nomeExibicao,modal:evento.modal}).titulo}</Text>,
          title:barca?barca.titulo:minutos==null?'Sem previsão':evento.eventType==='DEPARTURE'?`Saída em ${tempoTexto}`:`Chega em ${tempoTexto}`,
          subtitle:barca?`${barca.selo}${chegada.horarioPrevistoLocal?` · ${chegada.horarioPrevistoLocal}`:''}`:destino,
          metadata:identidadeCurta?<Text numberOfLines={1} style={{fontSize:10,color:cores.textoSecundario,marginTop:2}}>{identidadeCurta}</Text>:undefined,
          trailing:barca?<View style={{ alignItems: "flex-end", maxWidth: 110, marginLeft: 8 }}>
            <Text numberOfLines={1} style={{ fontSize: barca.saida ? 20 : 15,
              fontWeight: "800", color: barca.saida ? cores.textoPrimario : cores.textoSecundario }}>
              {tempoTexto ?? "Sem previsão"}
            </Text>
          </View>:<View style={{ alignItems: "flex-end", maxWidth: 110 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: cores.textoSecundario }}>
              {rotuloQualidadeEvento(evento)}
            </Text>
          </View>,
          children:expandido?<View style={{marginTop:8,paddingTop:8,borderTopWidth:1,borderColor:cores.bordaSuave}}>
            {!!identidade&&<Text style={{fontSize:12,color:cores.textoSecundario}}>{identidade}</Text>}
            {localizavel(evento)&&<Pressable accessibilityRole="button"
              accessibilityLabel={`Mostrar ${apresentarIdentidadeLinha({codigo:evento.codigoLinha,modal:evento.modal}).titulo} no mapa`}
              onPress={event=>{event?.stopPropagation?.();onEvento(evento);}}
              style={{minHeight:44,borderRadius:10,borderWidth:1,borderColor:cores.bordaSuave,
                flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,marginTop:8,
                backgroundColor:cores.fundoCard}}>
              <MapPin size={15} color={cor}/><Text style={{color:cor,fontSize:12,fontWeight:'700'}}>Mostrar no mapa</Text>
            </Pressable>}
          </View>:undefined
        });
      })}
      {radar.estado && <Text style={{ fontSize: 12, color: cores.textoSecundario, paddingVertical: 4 }}>{radar.estado}</Text>}
      {radar.foraContexto && <Pressable onPress={radar.selecaoAutomatica} accessibilityRole="button">
        <Text style={{ color: cores.iconePrimario, fontSize: 12, fontWeight: "600" }}>Voltar à seleção automática</Text>
      </Pressable>}
      {Platform.OS === 'android' && acompanhamento && <RadarEsperaSection onVisualOpenChange={setConfigAberta} controle={acompanhamento}
        solicitacaoAbrir={abrirRadarSolicitacao} onSolicitacaoConcluida={onAberturaRadarConcluida} />}
        </ScrollView>
      </View>
    </Animated.View>}
    <Animated.View pointerEvents={recolhido && visivel ? "auto" : "none"} accessibilityElementsHidden={!recolhido}
      importantForAccessibility={!recolhido ? "no-hide-descendants" : "auto"}
      style={[{ position: "absolute", [ladoAba]: Math.max(0, insets[ladoAba]), bottom: bottom + 30,
        backgroundColor: cores.fundoPainel, borderColor: cores.bordaSuave, borderWidth: 1,
        borderTopLeftRadius: ladoAba === "right" ? 32 : 0, borderBottomLeftRadius: ladoAba === "right" ? 32 : 0,
        borderTopRightRadius: ladoAba === "left" ? 32 : 0, borderBottomRightRadius: ladoAba === "left" ? 32 : 0,
        shadowColor: cores.sombra, shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 }, abaStyle, !visivel && {opacity: 0}]}>
      <Pressable onPress={() => enviarAcaoPainel({ tipo: "abrir" })} accessibilityRole="button" accessibilityLabel="Abrir painel de próximos veículos"
        style={{ height: 64, width: 60, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}>
        <Reabrir size={20} color={cores.textoPrimario} />
        <View style={{ alignItems: "center", gap: 3 }}><Icon size={17} color={cor} />
          <Text style={{ color: cor, fontSize: 11, fontWeight: "700" }}>{quantidade}</Text></View>
      </Pressable>
    </Animated.View>
    <Modal visible={seletor && visivel} transparent animationType={tutorialRadar ? "none" : "fade"} onShow={() => { if (tutorialRadar) { tutorial.setRadarHost("stopPicker"); tutorial.invalidateTargets(); } }} onRequestClose={() => setSeletor(false)}>
      <View style={{ flex: 1, justifyContent: tutorialRadar ? "flex-start" : "flex-end", paddingTop: tutorialRadar ? insets.top + 8 : 0, paddingHorizontal: 14,
        paddingBottom: Math.max(insets.bottom + 16, 24), backgroundColor: cores.overlay }}>
        <Pressable onPress={() => setSeletor(false)} accessibilityLabel="Fechar seletor de paradas" style={StyleSheet.absoluteFillObject} />
        {tutorialRadar && <TutorialOverlay host="stopPicker" docked />}
        <TutorialTarget kind="radar" enabled={tutorial.step === "radarStop" && tutorial.radarHost === "stopPicker"} style={{ width: "100%",
          maxHeight: Math.min(height * 0.78, height - insets.top - Math.max(insets.bottom + 16, 24) - 16),
          flexShrink: 1, borderRadius: 24, padding: 14, paddingBottom: 10, overflow: "hidden",
          borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.fundoPainel }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: cores.textoPrimario }}>Monitorar parada</Text>
              {(!!resumoSeletor.codigosComuns.length || !!resumoSeletor.destinosComuns.length) && (
                <Text numberOfLines={2} style={{ fontSize: 12, color: cores.textoSecundario, marginTop: 3, lineHeight: 16 }}>
                  {resumoSeletor.modaisComuns.map((item) => rotuloTipoBusca(item as CategoriaTransporteV2)).join(" · ")}
                  {!!resumoSeletor.modaisComuns.length && !!resumoSeletor.codigosComuns.length ? " · " : ""}
                  {!!resumoSeletor.codigosComuns.length && <>Suas linhas{" "}
                    <Text style={{ fontWeight: "800", color: cores.textoPrimario }}>{resumoSeletor.codigosComuns.join(" · ")}</Text></>}
                  {!!resumoSeletor.destinosComuns.length && <>
                    {(!!resumoSeletor.modaisComuns.length || !!resumoSeletor.codigosComuns.length) ? " · " : ""}
                    {"→ "}{resumoSeletor.destinosComuns.slice(0, 2).join(" · ")}
                    {resumoSeletor.destinosComuns.length > 2 ? ` · e mais ${resumoSeletor.destinosComuns.length - 2}` : ""}
                  </>}
                </Text>
              )}
            </View>
            <BotaoFechar rotulo="Fechar seletor de paradas" onPress={() => setSeletor(false)} />
          </View>
          <PressablePadrao semEscala onPress={() => { radar.selecaoAutomatica(); setSeletor(false); if (tutorial.step === "radarStop" && radar.parada) tutorial.advance("next"); }}
            accessibilityRole="button" accessibilityState={{ selected: !radar.manual }}
            accessibilityLabel={`Seleção automática${!radar.manual ? ", selecionada" : ""}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12,
              paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16,
              borderWidth: !radar.manual ? 2 : 1,
              borderColor: !radar.manual ? cores.fundoPrimario : cores.bordaSuave,
              backgroundColor: cores.fundoCard }}>
            <View style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 12, alignItems: "center",
              justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
              <LocateFixed size={19} color={cores.textoPrimario} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "700", color: cores.textoPrimario }}>Seleção automática</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: cores.textoSecundario, marginTop: 1 }}>
                Segue a parada elegível mais perto de você
              </Text>
            </View>
            <CheckSelecao selecionado={!radar.manual} />
          </PressablePadrao>
          {!!radar.candidatos.length && (
            <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.6, color: cores.textoSecundario,
              marginTop: 14, marginBottom: 6 }}>PARADAS PERTO DE VOCÊ</Text>
          )}
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            style={{ flexShrink: 1, minHeight: 0 }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
            {radar.candidatos.map((item, indice) => {
              const selecionada = radar.parada?.parada.paradaId === item.parada.paradaId && !radar.foraContexto;
              const identidade = identidadesCandidatas[indice];
              const diferenca = resumoSeletor.itens[indice];
              const plataforma = radar.metadados[item.parada.paradaId]?.plataforma;
              const nome = radar.metadados[item.parada.paradaId]?.nome ?? item.parada.nome;
              const identidadeModal = identidadeModalMapa(identidade.modais[0] ?? modal);
              const IconeModal = identidadeModal.Icon;
              const temDiferenca = !!diferenca.codigos.length || !!diferenca.destinos.length
                || !!diferenca.modais.length;
              return <PressablePadrao semEscala key={item.parada.paradaId} accessibilityRole="button"
                accessibilityState={{ selected: selecionada }}
                accessibilityLabel={[nome, ...identidade.modais.map((m) => rotuloTipoBusca(m as CategoriaTransporteV2)),
                  identidade.codigos.length ? `suas linhas ${identidade.codigos.join(", ")}` : "",
                  identidade.destinos.length ? `destino ${identidade.destinos.join(", ")}` : "",
                  plataforma ? `plataforma ${plataforma}` : "",
                  `a ${metros(item.distancia)}`, selecionada ? "selecionada" : ""].filter(Boolean).join(", ")}
                onPress={() => { radar.selecionar(item); setSeletor(false); if (tutorial.step === "radarStop") tutorial.advance("next"); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10,
                  paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16,
                  borderWidth: selecionada ? 2 : 1,
                  borderColor: selecionada ? cores.fundoPrimario : cores.bordaSuave,
                  backgroundColor: cores.fundoCard }}>
                <View style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 12, alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: cores.fundoSecundario }}>
                  <IconeModal size={19} color={escuro ? identidadeModal.cor : identidadeModal.texto} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontWeight: "700", color: cores.textoPrimario }}>{nome}</Text>
                    {!!plataforma && (
                      <View style={{ flexShrink: 0, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999,
                        backgroundColor: cores.fundoSecundario }}>
                        <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: cores.textoSecundario }}>
                          Plataforma {plataforma}
                        </Text>
                      </View>
                    )}
                  </View>
                  {temDiferenca && (
                    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                      {diferenca.modais.map((m) => {
                        const selo = identidadeModalMapa(m);
                        return (
                          <View key={m} style={{ flexShrink: 0, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999,
                            backgroundColor: cores.fundoSecundario }}>
                            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700",
                              color: cores.textoPrimario }}>
                              {rotuloTipoBusca(m as CategoriaTransporteV2)}
                            </Text>
                          </View>
                        );
                      })}
                      {!!diferenca.codigos.length && (
                        <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 3,
                          paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999,
                          backgroundColor: cores.fundoSecundario }}>
                          <Eye size={12} color={cores.iconeSecundario} />
                          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700",
                            color: cores.textoPrimario }}>
                            {diferenca.codigos.join(" · ")}
                          </Text>
                        </View>
                      )}
                      {!!diferenca.destinos.length && (
                        <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, color: cores.textoSecundario }}>
                          {"→ "}{diferenca.destinos.slice(0, 2).join(" · ")}
                          {diferenca.destinos.length > 2 ? ` · e mais ${diferenca.destinos.length - 2}` : ""}
                        </Text>
                      )}
                    </View>
                  )}
                </View>
                <View style={{ alignItems: "flex-end", flexShrink: 0, gap: 5 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: cores.textoPrimario }}>{metros(item.distancia)}</Text>
                  <CheckSelecao selecionado={selecionada} />
                </View>
              </PressablePadrao>;
            })}
            {!radar.candidatos.length && <Text style={{ color: cores.textoSecundario, paddingVertical: 12 }}>Nenhuma parada elegível próxima.</Text>}
          </ScrollView>
        </TutorialTarget>
      </View>
    </Modal>
  </View>;
}
