import React, { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import * as Location from "expo-location";
import {
  ArrowLeft,
  BellRing,
  Check,
  ChevronRight,
  CloudRain,
  Flag,
  Footprints,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Play,
  Sun,
  TriangleAlert,
  Volume2,
  X,
} from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Interruptor from "@/src/components/ui/Interruptor";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import { nomeLinhaLegivel } from "@/src/services/rotasAgrupamento";
import type { PontoRota, RotaPlanejada } from "@/src/services/rotasApi";
import { ROTINA_PADRAO, type RotinaRota } from "@/src/services/rotinasCore";
import {
  avisoClima,
  calcularSaida,
  chegouAoDestino,
  deveAvisarDescer,
  distanciaAoTracado,
  distanciaMetros,
  avaliarEmbarque,
  detectarProblemaRota,
  deveFalar,
  rumoCompativel,
  rumoDoTracado,
  type VozPercurso,
  paradasRestantes,
  textoGuiaCompleto,
  categoriaNotificacaoPercurso,
  formatarDuracaoPercurso,
  textoNotificacaoPercurso,
  type ClimaResumoPercurso,
  type FasePercurso,
} from "@/src/services/percursoCore";
import {
  buscarClimaPercurso,
  encerrarNotificacaoPercurso,
  falarPercurso,
  pararVozPercurso,
  assinarAcoesNotificacaoPercurso,
  publicarNotificacaoPercurso,
  registrarViagem,
} from "@/src/services/percurso";

export interface EquivalentePrimeiraPerna {
  codigo: string;
  modal: string;
  minutos: number | null;
  ativa: boolean;
  aoEscolher: () => void;
}

interface Props {
  rota: RotaPlanejada;
  origem: PontoRota;
  destino: PontoRota;
  localizacao: { latitude: number; longitude: number } | null;
  rotina?: RotinaRota | null;
  equivalentes?: EquivalentePrimeiraPerna[];
  aoVoltar: () => void;
}

const fmtTempo = (min?: number | null) =>
  min == null ? "—"
    : min < 60 ? `${Math.round(min)} min`
      : `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;
const fmtReal = (v?: number | null) =>
  v == null ? "tarifa a confirmar"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const horaDe = (data: Date) =>
  data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

// Percurso guiado da rota escolhida, no desenho dos detalhes:
// instrucao grande no topo, linha do tempo das pernas, proxima
// perna quando a descida aproxima e botoes grandes de confirmacao.
// O GPS sugere (pergunta embarque, avisa descida, detecta
// chegada); quem confirma cada virada e a pessoa.
export default function PercursoGuiado({
  rota, origem, destino, localizacao, rotina, equivalentes = [], aoVoltar,
}: Props) {
  const { cores } = useTema();
  const pernas = useMemo(() => rota.pernas ?? [], [rota]);
  const [fase, setFase] = useState<FasePercurso>("aguardando");
  const [pernaIndice, setPernaIndice] = useState(0);
  const [posicao, setPosicao] = useState(localizacao);
  const [velocidadeKmh, setVelocidadeKmh] = useState<number | null>(null);
  const [vozModo, setVozModo] = useState<VozPercurso>(
    rotina?.vozModo ?? (rotina?.voz ? "tudo" : ROTINA_PADRAO.vozModo));
  const [rumoGps, setRumoGps] = useState<number | null>(null);
  const [metodosEmbarque, setMetodosEmbarque] = useState<string[]>([]);
  const [notificacao, setNotificacao] = useState(
    rotina?.notificacao ?? ROTINA_PADRAO.notificacao);
  const [climaBruto, setClimaBruto] = useState<ClimaResumoPercurso | null>(null);
  const [registrado, setRegistrado] = useState(false);
  const [agoraMs, setAgoraMs] = useState(Date.now());
  const inicioRef = useRef(new Date());
  const menorDistEmbarqueRef = useRef<number | null>(null);
  const perguntouRef = useRef<Set<number>>(new Set());
  const chegouNaParadaRef = useRef<number | null>(null);
  const menorMinVeiculoRef = useRef<number | null>(null);
  const restantesInicioRef = useRef<number | null>(null);
  const ultimoGpsRef = useRef(Date.now());
  const problemaFaladoRef = useRef<string>("");
  const veiculoFaladoRef = useRef<string>("");
  const configClima = rotina?.clima ?? ROTINA_PADRAO.clima;
  const configDescer = rotina?.avisoDescer ?? ROTINA_PADRAO.avisoDescer;

  const perna = pernas[Math.min(pernaIndice, Math.max(0, pernas.length - 1))];
  const proximaPerna = pernas[pernaIndice + 1] ?? null;
  const nomeLinha = perna
    ? perna.linhaNomeExibicao ?? nomeLinhaLegivel(perna.linhaCodigo)
    : null;
  const nomeProxima = proximaPerna
    ? proximaPerna.linhaNomeExibicao
      ?? nomeLinhaLegivel(proximaPerna.linhaCodigo)
    : null;
  const restantes = paradasRestantes(posicao, perna?.paradas);
  // Descida pelo metodo principal: GPS do usuario sobre o
  // itinerario da perna. A proxima parada e a seguinte a mais
  // perto do GPS dentro da lista embarque..desembarque.
  const proximaParada = restantes != null && perna?.paradas?.length
    ? perna.paradas[perna.paradas.length - restantes] ?? null : null;
  const distEmbarque = posicao && perna?.embarque?.latitude != null
    && perna.embarque.longitude != null
    ? distanciaMetros(posicao, {
      latitude: perna.embarque.latitude,
      longitude: perna.embarque.longitude,
    }) : null;
  const distDesembarque = posicao && perna?.desembarque?.latitude != null
    && perna.desembarque.longitude != null
    ? distanciaMetros(posicao, {
      latitude: perna.desembarque.latitude,
      longitude: perna.desembarque.longitude,
    }) : null;
  const distDestino = posicao ? distanciaMetros(posicao, destino) : null;
  const chegadaEstimadaRef = useRef(
    rota.tempoTotalMinutos != null
      ? Date.now() + rota.tempoTotalMinutos * 60000 : null);
  const chegadaLocal = chegadaEstimadaRef.current != null
    ? horaDe(new Date(chegadaEstimadaRef.current)) : null;
  const minutosRestantes = chegadaEstimadaRef.current != null
    ? Math.max(0, (chegadaEstimadaRef.current - agoraMs) / 60000) : null;
  const saida = rotina?.chegadaAlvoLocal && rota.tempoTotalMinutos != null
    ? calcularSaida({
      chegadaAlvoLocal: rotina.chegadaAlvoLocal,
      tempoTotalMinutos: rota.tempoTotalMinutos,
      margemMinutos: rotina.margemMinutos ?? ROTINA_PADRAO.margemMinutos,
    }) : null;
  const clima = avisoClima(configClima, climaBruto);

  // Relogio do percurso: restante e notificacao andam mesmo sem
  // ponto novo de GPS, sem republicar a cada segundo.
  useEffect(() => {
    const id = setInterval(() => setAgoraMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // GPS do percurso: so com permissao ja dada ou pedida ao
  // iniciar; sem permissao o percurso segue pelos botoes.
  useEffect(() => {
    let assinatura: Location.LocationSubscription | null = null;
    let ativo = true;
    void (async () => {
      let permissao = await Location.getForegroundPermissionsAsync();
      if (!permissao.granted && permissao.canAskAgain)
        permissao = await Location.requestForegroundPermissionsAsync();
      if (!ativo || !permissao.granted) return;
      assinatura = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 15,
          timeInterval: 4000,
        },
        (local) => {
          setPosicao({
            latitude: local.coords.latitude,
            longitude: local.coords.longitude,
          });
          setVelocidadeKmh(
            local.coords.speed != null && local.coords.speed >= 0
              ? local.coords.speed * 3.6 : null);
          setRumoGps(local.coords.heading != null
            && local.coords.heading >= 0 ? local.coords.heading : null);
          ultimoGpsRef.current = Date.now();
        },
      );
      if (!ativo) assinatura.remove();
    })().catch(() => undefined);
    return () => {
      ativo = false;
      assinatura?.remove();
    };
  }, []);

  useEffect(() => {
    let ativo = true;
    void buscarClimaPercurso(destino.latitude, destino.longitude)
      .then((resultado) => { if (ativo) setClimaBruto(resultado); });
    return () => { ativo = false; };
  }, [destino.latitude, destino.longitude]);

  // Embarque por varios metodos somados (afastamento, velocidade,
  // tracado, rumo, paradas avancando, veiculo que passou): vira
  // pergunta uma vez por perna, nunca confirmacao sozinha.
  const minutosVeiculo = equivalentes.length
    ? Math.min(...equivalentes.map((alt) => alt.minutos ?? Infinity))
    : null;
  useEffect(() => {
    if (fase !== "aguardando" || !perna) return;
    if (distEmbarque != null) {
      menorDistEmbarqueRef.current = menorDistEmbarqueRef.current == null
        ? distEmbarque
        : Math.min(menorDistEmbarqueRef.current, distEmbarque);
      if (distEmbarque <= 300 && chegouNaParadaRef.current == null)
        chegouNaParadaRef.current = Date.now();
    }
    if (minutosVeiculo != null && Number.isFinite(minutosVeiculo))
      menorMinVeiculoRef.current = menorMinVeiculoRef.current == null
        ? minutosVeiculo
        : Math.min(menorMinVeiculoRef.current, minutosVeiculo);
    if (restantes != null && restantesInicioRef.current == null)
      restantesInicioRef.current = restantes;
    if (perguntouRef.current.has(pernaIndice)) return;
    const avaliacao = avaliarEmbarque({
      menorDistanciaEmbarqueMetros: menorDistEmbarqueRef.current,
      distanciaEmbarqueAgoraMetros: distEmbarque,
      velocidadeKmh,
      distanciaAoTracadoMetros: posicao
        ? distanciaAoTracado(posicao, perna.geometria) : null,
      rumoCompativel: posicao
        ? rumoCompativel(rumoGps, rumoDoTracado(posicao, perna.geometria))
        : null,
      paradasAvancadas: restantes != null
        && restantesInicioRef.current != null
        ? restantesInicioRef.current - restantes : null,
      veiculoPassou: menorMinVeiculoRef.current != null
        && menorMinVeiculoRef.current <= 2
        && (minutosVeiculo == null || !Number.isFinite(minutosVeiculo)
          || minutosVeiculo >= menorMinVeiculoRef.current + 4),
      minutosEsperando: chegouNaParadaRef.current
        ? (Date.now() - chegouNaParadaRef.current) / 60000 : null,
    });
    if (avaliacao.nivel) {
      perguntouRef.current.add(pernaIndice);
      setMetodosEmbarque(avaliacao.metodos);
      setFase("perguntarEmbarque");
    }
  }, [fase, perna, pernaIndice, distEmbarque, velocidadeKmh, posicao,
    rumoGps, restantes, minutosVeiculo]);

  // Descida perto e chegada: avisos automaticos, sem encerrar
  // nada sozinho.
  useEffect(() => {
    if (fase === "emViagem"
      && deveAvisarDescer(configDescer, restantes, distDesembarque))
      setFase("pertoDescida");
  }, [fase, configDescer, restantes, distDesembarque]);
  useEffect(() => {
    if ((fase === "caminhadaFinal" || fase === "pertoDescida")
      && chegouAoDestino(distDestino))
      setFase("chegou");
  }, [fase, distDestino]);

  const problema = detectarProblemaRota({
    fase,
    minutosVeiculoMaisPerto: minutosVeiculo != null
      && Number.isFinite(minutosVeiculo) ? minutosVeiculo : null,
    esperaEstimadaMinutos: perna?.tempoEsperaMinutos,
    distanciaAoTracadoMetros: posicao && perna
      ? distanciaAoTracado(posicao, perna.geometria) : null,
    minutosAtrasoAlvo: saida && !saida.dentroDoAlvoSeSairAgora
      ? -saida.minutosAteSaida : null,
    segundosSemGps: (Date.now() - ultimoGpsRef.current) / 1000,
  });

  const texto = textoNotificacaoPercurso({
    fase,
    linha: nomeLinha,
    embarqueNome: perna?.embarque?.nome,
    desembarqueNome: perna?.desembarque?.nome,
    destinoNome: destino.nome,
    paradasRestantes: restantes,
    proximaLinha: nomeProxima,
    chegadaLocal,
    minutosRestantes,
    veiculoMinutos: minutosVeiculo != null
      && Number.isFinite(minutosVeiculo) ? minutosVeiculo : null,
    sentidoNome: perna?.sentidoNome,
  });

  // Notificacao persistente atualizavel + voz opcional nas
  // viradas. Desligar a notificacao remove a que esta na tela.
  useEffect(() => {
    if (fase === "encerrado") return;
    if (!notificacao) {
      void encerrarNotificacaoPercurso();
      return;
    }
    void publicarNotificacaoPercurso(texto.titulo, texto.corpo, false, {
      subtitulo: texto.subtitulo,
      categoria: categoriaNotificacaoPercurso(fase),
      urgente: fase === "pertoDescida" || fase === "perguntarEmbarque",
    });
    // texto muda com paradas/chegada; a chave interna evita repetir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, notificacao, texto.titulo, texto.corpo]);
  const guiaTexto = textoGuiaCompleto({
    fase,
    linha: nomeLinha,
    sentidoNome: perna?.sentidoNome,
    embarqueNome: perna?.embarque?.nome,
    desembarqueNome: perna?.desembarque?.nome,
    destinoNome: destino.nome,
    paradasRestantes: restantes,
    proximaParadaNome: proximaParada?.nome,
    proximaLinha: nomeProxima,
    proximoEmbarqueNome: proximaPerna?.embarque?.nome,
    chegadaLocal,
  });
  useEffect(() => {
    if (fase === "encerrado") return;
    // Guia completo (e tudo) fala desde o aguardando: pegar
    // onde, descer onde e o que vem depois, a cada virada.
    if (vozModo === "guia" || vozModo === "tudo") {
      falarPercurso(guiaTexto, true);
      return;
    }
    if (fase === "aguardando") return;
    const categoria = fase === "perguntarEmbarque" ? "embarque"
      : fase === "pertoDescida" || fase === "emViagem" ? "descida"
        : fase === "chegou" || fase === "caminhadaFinal" ? "chegada"
          : "geral";
    falarPercurso(`${texto.titulo}. ${texto.corpo}`,
      deveFalar(vozModo, categoria));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, vozModo, pernaIndice]);
  // Veiculo proximo do embarque: fala uma vez por linha ao entrar
  // na faixa de 3 min, so nos modos veiculos e tudo.
  useEffect(() => {
    if (fase !== "aguardando" || pernaIndice !== 0) return;
    const perto = equivalentes
      .filter((alt) => alt.minutos != null && alt.minutos <= 3)
      .sort((a, b) => (a.minutos ?? 99) - (b.minutos ?? 99))[0];
    if (!perto) return;
    const chave = `${perto.codigo}:${Math.round(perto.minutos ?? 0)}`;
    if (veiculoFaladoRef.current === chave) return;
    veiculoFaladoRef.current = chave;
    falarPercurso(
      `O ${nomeLinhaLegivel(perto.codigo)} chega em cerca de `
      + `${Math.max(1, Math.round(perto.minutos ?? 1))} minutos.`,
      deveFalar(vozModo, "veiculo"));
  }, [fase, pernaIndice, equivalentes, vozModo]);
  // Problema da rota: card sempre, voz nos modos problemas e tudo.
  useEffect(() => {
    if (!problema || problemaFaladoRef.current === problema.tipo) return;
    problemaFaladoRef.current = problema.tipo;
    falarPercurso(`${problema.titulo}. ${problema.detalhe}`,
      deveFalar(vozModo, "problema"));
  }, [problema, vozModo]);
  useEffect(() => () => {
    pararVozPercurso();
    void encerrarNotificacaoPercurso();
  }, []);

  const registrar = async (chegou: boolean) => {
    if (registrado) return;
    setRegistrado(true);
    const fim = new Date();
    await registrarViagem({
      id: `viagem-${inicioRef.current.getTime()}`,
      rotinaId: rotina?.id ?? null,
      nome: rotina?.nome ?? `Para ${destino.nome}`,
      origemNome: origem.nome,
      destinoNome: destino.nome,
      inicioEm: inicioRef.current.toISOString(),
      fimEm: fim.toISOString(),
      duracaoMinutos: Math.max(
        1, Math.round((fim.getTime() - inicioRef.current.getTime()) / 60000)),
      valor: rota.tarifa ?? null,
      linhas: pernas.map((item) =>
        item.linhaNomeExibicao ?? nomeLinhaLegivel(item.linhaCodigo)),
      chegou,
    }).catch(() => undefined);
  };

  const encerrar = (chegou: boolean) => {
    void registrar(chegou);
    pararVozPercurso();
    void encerrarNotificacaoPercurso();
    setFase("encerrado");
  };

  const confirmarEmbarque = () => setFase("emViagem");
  const confirmarDescida = () => {
    if (proximaPerna) {
      setPernaIndice(pernaIndice + 1);
      menorDistEmbarqueRef.current = null;
      chegouNaParadaRef.current = null;
      menorMinVeiculoRef.current = null;
      restantesInicioRef.current = null;
      setMetodosEmbarque([]);
      setFase("aguardando");
    } else {
      setFase("caminhadaFinal");
    }
  };

  const acaoNotificacaoRef = useRef<(id: string) => void>(() => undefined);
  acaoNotificacaoRef.current = (id) => {
    if (id === "embarquei") confirmarEmbarque();
    else if (id === "aindaNao") setFase("aguardando");
    else if (id === "desci") confirmarDescida();
    else if (id === "cheguei") setFase("chegou");
    else if (id === "encerrar") encerrar(fase === "chegou");
  };
  useEffect(() => assinarAcoesNotificacaoPercurso(
    (id) => acaoNotificacaoRef.current(id)), []);

  const botaoPrincipal = (rotulo: string, Icon: any, aoTocar: () => void) => (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      style={{
        minHeight: 56, borderRadius: 16, backgroundColor: cores.fundoPrimario,
        flexDirection: "row", alignItems: "center", justifyContent: "center",
        gap: 8, paddingHorizontal: 18,
      }}
    >
      <Icon size={20} color={cores.textoSobrePrimario} />
      <Text style={{
        color: cores.textoSobrePrimario, fontSize: 16, fontWeight: "800",
      }}>
        {rotulo}
      </Text>
    </PressablePadrao>
  );
  const botaoSecundario = (rotulo: string, aoTocar: () => void) => (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      style={{
        flex: 1, minHeight: 52, borderRadius: 14,
        backgroundColor: cores.fundoSecundario, alignItems: "center",
        justifyContent: "center", paddingHorizontal: 14,
      }}
    >
      <Text style={{
        color: cores.textoPrimario, fontSize: 14, fontWeight: "800",
        textAlign: "center",
      }}>
        {rotulo}
      </Text>
    </PressablePadrao>
  );

  const instrucao = (() => {
    switch (fase) {
      case "aguardando":
        return {
          titulo: nomeLinha
            ? `Pegue o ${nomeLinha}` : "Vá até a parada",
          detalhe: `Embarque em ${perna?.embarque?.nome ?? "parada"}`
            + (perna?.sentidoNome ? ` · sentido ${perna.sentidoNome}` : ""),
        };
      case "perguntarEmbarque":
        return {
          titulo: nomeLinha
            ? `Você embarcou no ${nomeLinha}?` : "Você embarcou?",
          detalhe: metodosEmbarque.length
            ? `Sinais: ${metodosEmbarque.join(", ")}. Quem confirma é você.`
            : "Seu movimento parece o da rota, mas quem confirma é você.",
        };
      case "emViagem":
        return {
          titulo: `Desça em ${perna?.desembarque?.nome ?? "sua parada"}`,
          detalhe: restantes != null
            ? `${restantes} parada${restantes === 1 ? "" : "s"} até descer`
              + (proximaParada?.nome
                ? ` · próxima parada: ${proximaParada.nome}` : "")
            : "Acompanhe as paradas; aviso quando a descida estiver perto.",
        };
      case "pertoDescida":
        return {
          titulo: `Prepare-se: desça em ${perna?.desembarque?.nome ?? "sua parada"}`,
          detalhe: restantes != null && restantes > 0
            ? `Faltam ${restantes} parada${restantes === 1 ? "" : "s"}`
            : "Sua descida é a próxima.",
        };
      case "caminhadaFinal":
        return {
          titulo: `Ande até ${destino.nome}`,
          detalhe: distDestino != null
            ? `${Math.round(distDestino)} m até o destino`
            : "Último trecho a pé.",
        };
      case "chegou":
        return {
          titulo: `Você chegou a ${destino.nome}`,
          detalhe: "Confira o tempo e o valor e encerre o percurso.",
        };
      default:
        return {
          titulo: "Percurso encerrado",
          detalhe: registrado
            ? "Viagem registrada neste aparelho, com tempo e valor."
            : "Tempo e valor ficam no histórico das Rotinas.",
        };
    }
  })();

  const identidade = identidadeModalMapa(perna?.modal);
  const IconModal = identidade.Icon;

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Voltar para os detalhes da rota"
          onPress={aoVoltar}
          style={{
            minHeight: 44, flexDirection: "row", alignItems: "center",
            gap: 5, paddingRight: 8,
          }}
        >
          <ArrowLeft size={19} color={cores.iconePrimario} />
          <Text style={{
            color: cores.textoDestaque, fontWeight: "800", fontSize: 14,
          }}>
            Detalhes
          </Text>
        </PressablePadrao>
        <View style={{ flex: 1 }} />
        <View style={{
          flexDirection: "row", alignItems: "center", gap: 5,
          borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
          backgroundColor: cores.fundoPrimarioSuave,
        }}>
          <Navigation size={13} color={cores.textoDestaque} />
          <Text style={{
            fontSize: 11, fontWeight: "800", color: cores.textoDestaque,
          }}>
            Percurso guiado
          </Text>
        </View>
      </View>

      <View style={{
        borderRadius: 24, padding: 18, gap: 14,
        backgroundColor: "#17191D",
        shadowColor: "#000000", shadowOpacity: 0.22,
        shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
        elevation: 6,
      }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{
            width: 52, height: 52, borderRadius: 16,
            alignItems: "center", justifyContent: "center",
            backgroundColor: identidade.cor,
          }}>
            {fase === "caminhadaFinal" || fase === "chegou"
              ? <Flag size={24} color={identidade.sobreCor} />
              : <IconModal size={25} color={identidade.sobreCor} />}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{
              fontSize: 11, fontWeight: "800", letterSpacing: 0.8,
              color: "#FFC107",
            }}>
              {fase === "chegou" ? "CHEGADA"
                : fase === "emViagem" || fase === "pertoDescida"
                  ? "AGORA · NO VEÍCULO" : "AGORA"}
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={{
                fontSize: 21, lineHeight: 26, fontWeight: "800",
                color: "#FFFFFF",
              }}
            >
              {instrucao.titulo}
            </Text>
            <Text style={{
              fontSize: 13, lineHeight: 18, color: "#C9CDD3",
            }}>
              {instrucao.detalhe}
            </Text>
          </View>
        </View>
        {pernas.length > 1 && (
          <View
            accessibilityLabel={`Trecho ${Math.min(pernaIndice + 1, pernas.length)} de ${pernas.length}`}
            style={{ flexDirection: "row", gap: 5 }}>
            {pernas.map((item, i) => (
              <View key={i} style={{
                flex: 1, height: 4, borderRadius: 999,
                backgroundColor: i < pernaIndice ? "#22C55E"
                  : i === pernaIndice ? "#FFC107" : "#343A40",
              }} />
            ))}
          </View>
        )}
        <View style={{
          flexDirection: "row", gap: 8,
          paddingTop: 12, borderTopWidth: 1, borderTopColor: "#2C3036",
        }}>
          {[
            {
              rotulo: "Restante",
              valor: formatarDuracaoPercurso(minutosRestantes)
                ?? fmtTempo(rota.tempoTotalMinutos),
            },
            {
              rotulo: "Chegada",
              valor: chegadaLocal ? `~${chegadaLocal}` : "—",
            },
            { rotulo: "Valor", valor: fmtReal(rota.tarifa) },
          ].map((item) => (
            <View key={item.rotulo} style={{ flex: 1, gap: 2 }}>
              <Text style={{
                fontSize: 10.5, fontWeight: "800", letterSpacing: 0.6,
                color: "#9AA3AD",
              }}>
                {item.rotulo.toUpperCase()}
              </Text>
              <Text numberOfLines={1} style={{
                fontSize: 15, fontWeight: "800", color: "#FFFFFF",
              }}>
                {item.valor}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {saida && fase === "aguardando" && pernaIndice === 0 && (
        <View style={{
          borderRadius: 16, padding: 14, gap: 4,
          backgroundColor: cores.fundoPrimarioSuave,
        }}>
          <Text style={{
            fontSize: 15, fontWeight: "800", color: cores.textoPrimario,
          }}>
            {saida.minutosAteSaida > 0
              ? `Saia às ${saida.saidaLocal} para chegar até ${saida.chegadaAlvoLocal}`
              : saida.dentroDoAlvoSeSairAgora
                ? `Saia agora para chegar até ${saida.chegadaAlvoLocal}`
                : `Saindo agora, chegada estimada às ${saida.chegadaSeSairAgoraLocal}`}
          </Text>
          <Text style={{ fontSize: 12.5, color: cores.textoSecundario }}>
            Calculado pelo tempo da rota
            {rotina?.margemMinutos
              ? ` mais ${rotina.margemMinutos} min de margem` : ""}
            {saida.minutosAteSaida > 0
              ? ` · faltam ${saida.minutosAteSaida} min para sair` : ""}
          </Text>
        </View>
      )}

      {problema && fase !== "encerrado" && (
        <View style={{
          flexDirection: "row", gap: 10, borderRadius: 16, padding: 14,
          backgroundColor: cores.fundoCard, borderWidth: 1,
          borderColor: cores.perigo,
        }}>
          <View style={{
            width: 40, height: 40, borderRadius: 12, alignItems: "center",
            justifyContent: "center", backgroundColor: cores.fundoSecundario,
          }}>
            <TriangleAlert size={20} color={cores.perigo} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{
              fontSize: 14, fontWeight: "800", color: cores.textoPrimario,
            }}>
              {problema.titulo}
            </Text>
            <Text style={{
              fontSize: 12.5, lineHeight: 17, color: cores.textoSecundario,
            }}>
              {problema.detalhe}
            </Text>
          </View>
        </View>
      )}

      {clima && fase !== "encerrado" && (
        <View style={{
          flexDirection: "row", gap: 10, borderRadius: 16, padding: 14,
          backgroundColor: cores.fundoCard, borderWidth: 1,
          borderColor: cores.bordaSuave,
        }}>
          <View style={{
            width: 40, height: 40, borderRadius: 12, alignItems: "center",
            justifyContent: "center", backgroundColor: cores.fundoSecundario,
          }}>
            {clima.tipo === "chuva"
              ? <CloudRain size={20} color={cores.iconePrimario} />
              : <Sun size={20} color={cores.iconePrimario} />}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{
              fontSize: 14, fontWeight: "800", color: cores.textoPrimario,
            }}>
              {clima.titulo}
            </Text>
            <Text style={{
              fontSize: 12.5, lineHeight: 17, color: cores.textoSecundario,
            }}>
              {clima.detalhe}
            </Text>
          </View>
        </View>
      )}

      {fase === "aguardando" && pernaIndice === 0
        && equivalentes.length > 1 && (
          <View style={{ gap: 8 }}>
            <Text style={{
              fontSize: 12, fontWeight: "700", color: cores.textoSecundario,
            }}>
              Linhas equivalentes · veículo mais perto primeiro
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
              {equivalentes.map((alt) => {
                const idAlt = identidadeModalMapa(alt.modal);
                return (
                  <PressablePadrao
                    key={alt.codigo}
                    accessibilityRole="button"
                    accessibilityLabel={`Usar a linha ${nomeLinhaLegivel(alt.codigo)} no primeiro trecho${alt.minutos != null ? `, veículo em cerca de ${Math.max(1, Math.round(alt.minutos))} minutos` : ""}`}
                    accessibilityState={{ selected: alt.ativa }}
                    onPress={alt.aoEscolher}
                    style={{
                      minHeight: 44, flexDirection: "row", alignItems: "center",
                      gap: 6, paddingHorizontal: 12, borderRadius: 999,
                      borderWidth: alt.ativa ? 2 : 1,
                      borderColor: alt.ativa ? idAlt.cor : cores.bordaSuave,
                      backgroundColor: alt.ativa
                        ? idAlt.cor : cores.fundoSecundario,
                    }}
                  >
                    <Text style={{
                      fontSize: 13, fontWeight: "800",
                      color: alt.ativa ? idAlt.sobreCor : cores.textoPrimario,
                    }}>
                      {nomeLinhaLegivel(alt.codigo)}
                    </Text>
                    {alt.minutos != null && (
                      <Text style={{
                        fontSize: 11, fontWeight: "700",
                        color: alt.ativa
                          ? idAlt.sobreCor : cores.textoSecundario,
                      }}>
                        ~{Math.max(1, Math.round(alt.minutos))} min
                      </Text>
                    )}
                  </PressablePadrao>
                );
              })}
            </View>
          </View>
        )}

      {(fase === "pertoDescida" || fase === "emViagem") && proximaPerna && (
        <View style={{
          borderRadius: 16, padding: 14, gap: 6,
          backgroundColor: cores.fundoCard, borderWidth: 1,
          borderColor: cores.bordaSuave,
        }}>
          <Text style={{
            fontSize: 11, fontWeight: "800", letterSpacing: 0.7,
            color: cores.textoSecundario,
          }}>
            PRÓXIMO TRECHO
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{
              flex: 1, fontSize: 15, fontWeight: "800",
              color: cores.textoPrimario,
            }}>
              {nomeProxima}
            </Text>
            <ChevronRight size={17} color={cores.textoSecundario} />
            <Text style={{ fontSize: 13, color: cores.textoSecundario }}>
              {fmtTempo(proximaPerna.tempoViagemMinutos)}
            </Text>
          </View>
          <Text style={{
            fontSize: 12.5, lineHeight: 17, color: cores.textoSecundario,
          }}>
            Embarque em {proximaPerna.embarque?.nome ?? "parada"}
            {proximaPerna.sentidoNome
              ? ` · sentido ${proximaPerna.sentidoNome}` : ""}
            {` · desça em ${proximaPerna.desembarque?.nome ?? "destino"}`}
          </Text>
        </View>
      )}

      {pernas.length > 1 && fase !== "encerrado" && (
        <View style={{ gap: 0 }}>
          {pernas.map((item, i) => {
            const idItem = identidadeModalMapa(item.modal);
            const IconItem = idItem.Icon;
            const estado = i < pernaIndice ? "feito"
              : i === pernaIndice ? "atual" : "depois";
            return (
              <View key={i} style={{ flexDirection: "row", gap: 11 }}>
                <View style={{ alignItems: "center" }}>
                  <View style={{
                    width: 36, height: 36, borderRadius: 999,
                    alignItems: "center", justifyContent: "center",
                    backgroundColor: estado === "depois"
                      ? cores.fundoSecundario : idItem.cor,
                  }}>
                    {estado === "feito"
                      ? <Check size={18} color={idItem.sobreCor} />
                      : <IconItem
                        size={18}
                        color={estado === "depois"
                          ? cores.textoSecundario : idItem.sobreCor}
                      />}
                  </View>
                  {i < pernas.length - 1 && (
                    <View style={{
                      flex: 1, width: 2, minHeight: 16,
                      backgroundColor: cores.borda,
                    }}
                    />
                  )}
                </View>
                <View style={{ flex: 1, paddingTop: 6, paddingBottom: 14 }}>
                  <Text style={{
                    fontSize: 14,
                    fontWeight: estado === "atual" ? "800" : "700",
                    color: estado === "depois"
                      ? cores.textoSecundario : cores.textoPrimario,
                  }}>
                    {item.linhaNomeExibicao
                      ?? nomeLinhaLegivel(item.linhaCodigo)}
                    {estado === "atual" ? " · você está aqui" : ""}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: cores.textoSecundario }}>
                    {item.embarque?.nome ?? "parada"}
                    {" → "}
                    {item.desembarque?.nome ?? "destino"}
                  </Text>
                </View>
              </View>
            );
          })}
          <View style={{ flexDirection: "row", gap: 11 }}>
            <View style={{
              width: 36, height: 36, borderRadius: 999, alignItems: "center",
              justifyContent: "center",
              backgroundColor: fase === "chegou"
                ? cores.sucesso : cores.fundoSecundario,
            }}>
              <MapPin
                size={18}
                color={fase === "chegou" ? "#FFFFFF" : cores.textoSecundario}
              />
            </View>
            <Text style={{
              flex: 1, paddingTop: 8, fontSize: 14, fontWeight: "800",
              color: cores.textoPrimario,
            }}>
              {destino.nome}
            </Text>
          </View>
        </View>
      )}

      {fase !== "encerrado" && (
        <View style={{
          borderRadius: 16, padding: 14, gap: 6,
          backgroundColor: cores.fundoCard, borderWidth: 1,
          borderColor: cores.bordaSuave,
        }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <BellRing size={19} color={cores.iconePrimario} />
            <View style={{ flex: 1 }}>
              <Text style={{
                fontSize: 14, fontWeight: "800", color: cores.textoPrimario,
              }}>
                Notificação do percurso
              </Text>
              <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                Fixa e atualizada a cada etapa, como no Maps
              </Text>
            </View>
            <Interruptor
              compacto
              valor={notificacao}
              rotulo="Notificação fixa do percurso"
              onAlternar={(valor) => {
                setNotificacao(valor);
                if (valor)
                  void publicarNotificacaoPercurso(
                    texto.titulo, texto.corpo, true, {
                      subtitulo: texto.subtitulo,
                      categoria: categoriaNotificacaoPercurso(fase),
                    });
              }}
            />
          </View>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Volume2 size={19} color={cores.iconePrimario} />
              <View style={{ flex: 1 }}>
                <Text style={{
                  fontSize: 14, fontWeight: "800", color: cores.textoPrimario,
                }}>
                  Voz do percurso
                </Text>
                <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                  Escolha o que ela fala
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
              {([
                { id: "desligada", rotulo: "Desligada" },
                { id: "veiculos", rotulo: "Só veículos próximos" },
                { id: "descida", rotulo: "Descida" },
                { id: "problemas", rotulo: "Problemas da rota" },
                { id: "guia", rotulo: "Guia completo" },
                { id: "tudo", rotulo: "Tudo" },
              ] as { id: VozPercurso; rotulo: string }[]).map((opcao) => {
                const ativa = vozModo === opcao.id;
                return (
                  <PressablePadrao key={opcao.id} accessibilityRole="button"
                    accessibilityLabel={`Voz do percurso: ${opcao.rotulo}`}
                    accessibilityState={{ selected: ativa }}
                    onPress={() => setVozModo(opcao.id)}
                    style={{ minHeight: 46, flexGrow: 1, flexBasis: "46%", borderRadius: 14,
                      alignItems: "center", justifyContent: "center",
                      paddingHorizontal: 10,
                      backgroundColor: ativa
                        ? cores.fundoPrimario : cores.fundoSecundario }}>
                    <Text style={{ fontSize: 12.5, fontWeight: "800",
                      color: ativa
                        ? cores.textoSobrePrimario : cores.textoPrimario }}>
                      {opcao.rotulo}
                    </Text>
                  </PressablePadrao>
                );
              })}
            </View>
            <PressablePadrao accessibilityRole="button"
              accessibilityLabel="Ouvir o guia completo agora"
              onPress={() => falarPercurso(guiaTexto, true, true)}
              style={{ minHeight: 44, flexDirection: "row",
                alignItems: "center", justifyContent: "center", gap: 7,
                borderRadius: 12, backgroundColor: cores.fundoSecundario }}>
              <Volume2 size={17} color={cores.iconePrimario} />
              <Text style={{ fontSize: 13, fontWeight: "800",
                color: cores.textoPrimario }}>
                Ouvir guia agora: pegar onde, descer onde
              </Text>
            </PressablePadrao>
          </View>
        </View>
      )}

      {fase === "aguardando" && (
        <>
          {botaoPrincipal(
            nomeLinha ? `Embarquei no ${nomeLinha}` : "Embarquei",
            LogIn, confirmarEmbarque)}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {botaoSecundario("Encerrar percurso", () => encerrar(false))}
          </View>
        </>
      )}
      {fase === "perguntarEmbarque" && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {botaoSecundario("Ainda não embarquei", () => setFase("aguardando"))}
          <View style={{ flex: 1 }}>
            {botaoPrincipal("Sim, embarquei", Check, confirmarEmbarque)}
          </View>
        </View>
      )}
      {(fase === "emViagem" || fase === "pertoDescida") && (
        <>
          {botaoPrincipal(
            proximaPerna ? "Desci, próximo trecho" : "Desci, trecho final",
            LogOut, confirmarDescida)}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {botaoSecundario("Encerrar percurso", () => encerrar(false))}
          </View>
        </>
      )}
      {fase === "caminhadaFinal" && (
        <>
          {botaoPrincipal("Cheguei", Flag, () => setFase("chegou"))}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {botaoSecundario("Encerrar percurso", () => encerrar(false))}
          </View>
        </>
      )}
      {fase === "chegou" && (
        <>
          <View style={{
            flexDirection: "row", alignItems: "center", gap: 10,
            borderRadius: 16, padding: 14,
            backgroundColor: cores.fundoPrimarioSuave,
          }}>
            <Footprints size={20} color={cores.iconePrimario} />
            <Text style={{
              flex: 1, fontSize: 13.5, lineHeight: 18,
              color: cores.textoPrimario,
            }}>
              Ao encerrar, o tempo desta viagem e o valor de{" "}
              {fmtReal(rota.tarifa)} ficam registrados nas Rotinas.
            </Text>
          </View>
          {botaoPrincipal("Encerrar e registrar", Check, () => encerrar(true))}
        </>
      )}
      {fase === "encerrado" && (
        <>
          {botaoPrincipal("Voltar aos detalhes", Play, aoVoltar)}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {botaoSecundario("Fechar", aoVoltar)}
          </View>
        </>
      )}
      {fase !== "encerrado" && (
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Cancelar percurso guiado"
          onPress={() => {
            pararVozPercurso();
            void encerrarNotificacaoPercurso();
            aoVoltar();
          }}
          style={{
            minHeight: 44, flexDirection: "row", alignItems: "center",
            justifyContent: "center", gap: 6,
          }}
        >
          <X size={16} color={cores.textoSecundario} />
          <Text style={{
            fontSize: 13, fontWeight: "700", color: cores.textoSecundario,
          }}>
            Cancelar sem registrar
          </Text>
        </PressablePadrao>
      )}
    </View>
  );
}
