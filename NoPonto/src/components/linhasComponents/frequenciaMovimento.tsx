import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { Activity, ChevronDown, ChevronUp, CircleHelp } from "lucide-react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTema } from "@/src/hooks/useTema";
import type { CoresTema } from "@/src/constants/tema";
import {
  barrasGraficoFrequencia,
  formatarIntervalo,
  horaDaFrequencia,
  intervaloDaHora,
  rotuloHora,
  textoDestaqueFrequencia,
  tipoDiaDeHoje,
  TIPOS_DIA_FREQUENCIA,
  type FrequenciaPorPadraoVersao,
  type TipoDiaFrequencia,
} from "@/src/services/frequencia";
import { buscarFrequenciaPorPadraoVersao } from "@/src/services/frequenciaApi";
import {
  barrasGraficoMovimento,
  detalheEmbarquesHora,
  deveBuscarLotacaoJae,
  formatarValorIndice,
  LOTACAO_JAE_ENABLED,
  textoJanelaBase,
  textoLimiaresMovimento,
  resumoMovimentoRapido,
  textoMovimentoHora,
  type FaixaMovimento,
  type PerfilLotacaoJae,
} from "@/src/services/lotacaoJae";
import { buscarPerfilLotacaoJae } from "@/src/services/lotacaoJaeApi";

const ALTURA_GRAFICO = 96;
const LARGURA_EIXO = 46;

type AbaGrafico = "frequencia" | "movimento";

const ABAS_GRAFICO: { aba: AbaGrafico; rotulo: string }[] = [
  { aba: "frequencia", rotulo: "Frequência" },
  { aba: "movimento", rotulo: "Movimento" },
];
const FAIXAS_MOVIMENTO: { faixa: FaixaMovimento; rotulo: string }[] = [
  { faixa: "pouco_movimento", rotulo: "Pouco" },
  { faixa: "moderado_movimento", rotulo: "Moderado" },
  { faixa: "muito_movimento", rotulo: "Muito" },
];

// Abaixo da tarifa, perto dos pontos de interesse. Quem abre a linha
// quer ler de relance, no topo, em duas colunas: neste sentido e
// neste horario, a cada quantos minutos costuma passar (e a faixa
// usual) e como e o movimento (faixa do backend ou, sem indice, os
// embarques por hora em forma curta). O grafico e apoio e mostra um
// dado por vez, nas abas Frequencia e Movimento, em barras com eixo
// rotulado e valor curto, sem misturar escalas e sem faixa relativa
// ao pico. A frequencia medida e do sentido inteiro (ainda nao ha
// medida so da parada selecionada) e o rotulo diz isso. O movimento
// e inferido dos embarques Jae da linha e, no BRT, da estacao;
// pagamento mede embarque, nao ocupacao, entao a aba se chama
// Movimento, nunca lotacao, e nenhuma frase afirma veiculo cheio.
// Numero inteiro, amostra, janela da base e o porque de cada medida
// sao detalhe e ficam na ajuda do ?; o rodape do grafico e uma
// linha so. Sem base, a coluna diz que ainda esta medindo, em vez
// de inventar um numero.

// Uma coluna do resumo de relance: rotulo pequeno (o que, quando e
// onde), valor grande e complemento curto. O ponto colorido so
// aparece com faixa do backend; sem faixa, ponto cinza lia como
// desligado e nao informava nada.
function ColunaResumo({
  cores,
  rotulo,
  valor,
  complemento,
  titulo,
  ponto,
}: {
  cores: CoresTema;
  rotulo: string;
  valor: string;
  complemento: string;
  titulo: string;
  ponto?: { fundo: string; opacidade: number; borda: string } | null;
}) {
  return (
    <View
      style={{ flex: 1, minWidth: 0 }}
      accessible
      accessibilityLabel={titulo}
      accessibilityLiveRegion="polite"
    >
      <Text
        numberOfLines={2}
        style={{
          fontSize: 10,
          lineHeight: 13,
          fontWeight: "800",
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: cores.textoSecundario,
          minHeight: 26,
        }}
      >
        {rotulo}
      </Text>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}
      >
        {ponto && (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: ponto.fundo,
              opacity: ponto.opacidade,
              borderWidth: 1,
              borderColor: ponto.borda,
            }}
          />
        )}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={{
            flexShrink: 1,
            fontSize: valor.length > 14 ? 18 : valor.length > 10 ? 20 : 22,
            lineHeight: 26,
            fontWeight: "800",
            color: cores.textoPrimario,
          }}
        >
          {valor}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        style={{
          fontSize: 12,
          lineHeight: 16,
          marginTop: 2,
          color: cores.textoSecundario,
          minHeight: 32,
        }}
      >
        {complemento}
      </Text>
    </View>
  );
}

// Topico da ajuda do ?: titulo curto e uma ou duas frases, em vez
// de parede de texto. O detalhe mora aqui, nao no resumo.
function TopicoAjuda({
  cores,
  titulo,
  texto,
  primeiro,
}: {
  cores: CoresTema;
  titulo: string;
  texto: string;
  primeiro?: boolean;
}) {
  return (
    <View style={{ marginTop: primeiro ? 0 : 10 }}>
      <Text
        style={{ fontSize: 12, fontWeight: "800", color: cores.textoPrimario }}
      >
        {titulo}
      </Text>
      <Text
        style={{
          fontSize: 12,
          lineHeight: 17,
          marginTop: 1,
          color: cores.textoSecundario,
        }}
      >
        {texto}
      </Text>
    </View>
  );
}

export interface ResumoRapidoLinha {
  intervalo: string | null;
  intervaloApoio: string | null;
  movimento: { titulo: string; apoio: string } | null;
}

export default function FrequenciaMovimento({
  padraoVersaoId,
  modal,
  paradaId,
  paradaNome,
  onResumoRapido,
}: {
  padraoVersaoId: string;
  modal?: string | null;
  paradaId?: string | null;
  paradaNome?: string | null;
  onResumoRapido?: (resumo: ResumoRapidoLinha) => void;
}) {
  const { cores } = useTema();
  const agora = useMemo(() => new Date(), []);
  const tipoDiaHoje = tipoDiaDeHoje(agora);
  const horaAtual = agora.getHours();
  const [tipoDia, setTipoDia] = useState<TipoDiaFrequencia>(tipoDiaHoje);
  const [horaSelecionada, setHoraSelecionada] = useState(horaAtual);
  const [aba, setAba] = useState<AbaGrafico>("frequencia");
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [larguraGrafico, setLarguraGrafico] = useState(0);
  // undefined: ainda nao buscou este tipo de dia; null: buscou e o
  // backend nao tem medida (404, erro ou sem base), ou seja, ainda
  // medindo. Trocar de dia e voltar nao busca de novo.
  const [porTipoDia, setPorTipoDia] = useState<
    Partial<Record<TipoDiaFrequencia, FrequenciaPorPadraoVersao | null>>
  >({});
  const buscadosRef = useRef(new Set<TipoDiaFrequencia>());

  useEffect(() => {
    const buscados = buscadosRef.current;
    if (buscados.has(tipoDia)) return;
    buscados.add(tipoDia);
    const controller = new AbortController();
    let cancelado = false;
    let concluido = false;
    buscarFrequenciaPorPadraoVersao(padraoVersaoId, tipoDia, controller.signal)
      .then((resposta) => {
        concluido = true;
        if (!cancelado) {
          setPorTipoDia((atual) => ({ ...atual, [tipoDia]: resposta }));
        }
      })
      .catch(() => {
        concluido = true;
        if (!cancelado) {
          setPorTipoDia((atual) => ({ ...atual, [tipoDia]: null }));
        }
      });
    return () => {
      cancelado = true;
      controller.abort();
      // Se saiu antes da resposta, permite buscar de novo ao voltar;
      // resposta ja guardada fica no cache do card.
      if (!concluido) buscados.delete(tipoDia);
    };
  }, [padraoVersaoId, tipoDia]);

  // Movimento Jae segue o mesmo cache por tipo de dia da frequencia.
  // Fora de onibus/BRT nem busca; null e "sem perfil ainda", e a aba
  // Movimento diz que ainda esta medindo sem mexer na frequencia.
  const elegivelMovimento = deveBuscarLotacaoJae(
    LOTACAO_JAE_ENABLED,
    modal,
    padraoVersaoId,
    paradaId,
  );
  const [movimentoPorTipoDia, setMovimentoPorTipoDia] = useState<
    Partial<Record<TipoDiaFrequencia, PerfilLotacaoJae | null>>
  >({});
  const movimentoBuscadosRef = useRef(new Set<TipoDiaFrequencia>());

  useEffect(() => {
    const buscados = movimentoBuscadosRef.current;
    if (!elegivelMovimento || buscados.has(tipoDia)) return;
    buscados.add(tipoDia);
    const controller = new AbortController();
    let cancelado = false;
    let concluido = false;
    buscarPerfilLotacaoJae(modal, padraoVersaoId, paradaId, tipoDia, controller.signal)
      .then((resposta) => {
        concluido = true;
        if (!cancelado) {
          setMovimentoPorTipoDia((atual) => ({ ...atual, [tipoDia]: resposta }));
        }
      })
      .catch(() => {
        concluido = true;
        if (!cancelado) {
          setMovimentoPorTipoDia((atual) => ({ ...atual, [tipoDia]: null }));
        }
      });
    return () => {
      cancelado = true;
      controller.abort();
      if (!concluido) buscados.delete(tipoDia);
    };
  }, [elegivelMovimento, modal, padraoVersaoId, paradaId, tipoDia]);

  const frequencia = porTipoDia[tipoDia];
  const movimento = elegivelMovimento ? movimentoPorTipoDia[tipoDia] : null;
  // O skeleton espera as duas series, para o resumo de movimento nao
  // entrar empurrando o card depois; fora de onibus/BRT, so a
  // frequencia.
  const carregando =
    frequencia === undefined || (elegivelMovimento && movimento === undefined);
  const itemSelecionado = horaDaFrequencia(frequencia ?? null, horaSelecionada);
  const destaque = textoDestaqueFrequencia({
    tipoDia,
    tipoDiaHoje,
    horaSelecionada,
    horaAtual,
    item: itemSelecionado,
  });
  const barrasFrequencia = useMemo(
    () =>
      frequencia
        ? barrasGraficoFrequencia(frequencia.horas, larguraGrafico, ALTURA_GRAFICO)
        : [],
    [frequencia, larguraGrafico],
  );
  const picoFrequencia = barrasFrequencia.reduce(
    (maior, barra) => Math.max(maior, barra.movimento),
    0,
  );
  const graficoMovimento = useMemo(
    () =>
      movimento
        ? barrasGraficoMovimento(movimento, larguraGrafico, ALTURA_GRAFICO)
        : { barras: [], picoValor: 0 },
    [movimento, larguraGrafico],
  );
  const colunaGrafico = larguraGrafico / 24;
  const textoMovimento = movimento
    ? textoMovimentoHora(movimento, horaSelecionada)
    : null;
  // Cor da faixa nos dois temas, sem vermelho: pouco movimento no
  // verde do tema e o resto na escala do amarelo da marca, mais
  // forte conforme a faixa, sempre com contorno legivel sobre o
  // card. Barra sem faixa (embarques por hora, indice ainda nao
  // fechado) e neutra: cor nao afirma faixa que o backend nao deu.
  const corFaixa = (faixa: FaixaMovimento | null) =>
    faixa === "pouco_movimento"
      ? { fill: cores.sucesso, fillOpacity: 0.75, stroke: cores.sucesso }
      : faixa === null
        ? {
            fill: cores.textoSecundario,
            fillOpacity: 0.45,
            stroke: cores.textoSecundario,
          }
        : {
            fill: cores.fundoPrimario,
            fillOpacity: faixa === "moderado_movimento" ? 0.55 : 1,
            stroke: cores.iconePrimario,
          };
  // Coluna do movimento no resumo: faixa do backend quando ha
  // indice; sem indice, os embarques por hora em forma curta, sem
  // faixa inventada. O perfil da linha soma os dois sentidos no
  // backend, entao o rotulo e "nesta linha"; no BRT com estacao
  // casada, a estacao. Sem perfil ainda, a coluna diz que esta
  // medindo em vez de sumir; fora de onibus/BRT nao ha coluna.
  const escopoMovimento =
    movimento?.escopo === "estacao"
      ? paradaNome
        ? `em ${paradaNome}`
        : "nesta estação"
      : "nesta linha";
  const resumoMovimento =
    textoMovimento ??
    (elegivelMovimento
      ? {
          titulo: "Ainda medindo o movimento neste horário",
          rotulo: "Movimento",
          valor: "Ainda medindo",
          complemento: "sem base de embarques Jaé ainda",
          faixa: null,
        }
      : null);
  const janelaBase = movimento ? textoJanelaBase(movimento) : null;
  const unidadeMovimento =
    movimento?.indice === "embarquesPorViagem"
      ? "embarques por viagem"
      : "embarques por hora";
  const atualizadoEm = frequencia?.atualizadoEm
    ? new Date(frequencia.atualizadoEm)
    : null;
  const textoAtualizado =
    atualizadoEm && !Number.isNaN(atualizadoEm.getTime())
      ? ` · atualizado em ${atualizadoEm.toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
        })}`
      : "";
  const semDadoAba =
    aba === "frequencia"
      ? !frequencia
        ? "Ainda medindo a frequência neste sentido."
        : null
      : graficoMovimento.barras.length === 0
        ? elegivelMovimento
          ? "Ainda medindo o movimento: sem base de embarques Jaé para esta linha neste tipo de dia."
          : "Ainda medindo o movimento para este modal."
        : null;

  // A lista rapida acima le intervalo e movimento da hora atual
  // mesmo com esta secao recolhida; explorar outro dia/hora aqui
  // nao muda o resumo de agora.
  const frequenciaHoje = porTipoDia[tipoDiaHoje];
  const movimentoHoje = elegivelMovimento ? movimentoPorTipoDia[tipoDiaHoje] : null;
  const itemAgora = horaDaFrequencia(frequenciaHoje ?? null, horaAtual);
  const intervaloAgora = itemAgora ? intervaloDaHora(itemAgora) : null;
  const resumoRapido: ResumoRapidoLinha = {
    intervalo: intervaloAgora !== null ? `a cada ~${formatarIntervalo(intervaloAgora)}` : null,
    intervaloApoio:
      itemAgora?.faixaMinSegundos != null && itemAgora?.faixaMaxSegundos != null
        ? `geralmente ${formatarIntervalo(itemAgora.faixaMinSegundos)}–${formatarIntervalo(itemAgora.faixaMaxSegundos)} · neste sentido`
        : intervaloAgora !== null
          ? "neste sentido"
          : null,
    movimento: movimentoHoje ? resumoMovimentoRapido(movimentoHoje, horaAtual) : null,
  };
  const chaveResumo = JSON.stringify(resumoRapido);
  useEffect(() => {
    onResumoRapido?.(JSON.parse(chaveResumo) as ResumoRapidoLinha);
  }, [chaveResumo, onResumoRapido]);

  return (
    <View style={{ marginBottom: 16 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginHorizontal: 20,
          marginBottom: 8,
          marginTop: 4,
        }}
      >
        <PressablePadrao
          onPress={() => setAberto(!aberto)}
          accessibilityRole="button"
          accessibilityLabel={aberto ? "Recolher frequência e movimento" : "Expandir frequência e movimento"}
          accessibilityState={{ expanded: aberto }}
          semEscala
          style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.75 : 1 })}
        >
          <Text style={{ fontSize: 16, fontWeight: "700", color: cores.textoPrimario }}>
            Frequência e movimento
          </Text>
          {aberto ? <ChevronUp size={18} color={cores.textoSecundario} /> : <ChevronDown size={18} color={cores.textoSecundario} />}
        </PressablePadrao>
        <PressablePadrao
          onPress={() => setAjudaAberta(!ajudaAberta)}
          accessibilityRole="button"
          accessibilityLabel="Como a frequência e o movimento são medidos"
          accessibilityState={{ expanded: ajudaAberta }}
          hitSlop={10}
          style={{
            width: 32,
            height: 32,
            marginLeft: 2,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CircleHelp
            size={17}
            color={ajudaAberta ? cores.textoDestaque : cores.textoSecundario}
          />
        </PressablePadrao>
      </View>

      {ajudaAberta && (
        <Animated.View
          entering={FadeIn.duration(180)}
          style={{
            marginHorizontal: 20,
            marginBottom: 10,
            padding: 12,
            borderRadius: 14,
            backgroundColor: cores.fundoSecundario,
          }}
        >
          <TopicoAjuda
            cores={cores}
            primeiro
            titulo="Frequência"
            texto="Ritmo real das viagens neste sentido inteiro, ainda sem medida só da parada selecionada. A faixa usual é onde a maioria dos intervalos caiu: pode demorar mais ou menos que o número principal."
          />
          <TopicoAjuda
            cores={cores}
            titulo="Movimento"
            texto={
              movimento
                ? `Embarques pagos no Jaé ${escopoMovimento}${movimento.escopo === "linha" ? ", somando os dois sentidos" : ""}. Barra mais alta é mais embarque naquele horário. ${textoLimiaresMovimento(movimento)} É tendência de horário, não a ocupação do veículo agora.`
                : elegivelMovimento
                  ? "Sem perfil de embarques do Jaé para esta linha ainda: fica medindo, sem estimativa."
                  : "Sem perfil de embarques do Jaé para este modal."
            }
          />
          {!carregando && (frequencia || movimento) && (
            <TopicoAjuda
              cores={cores}
              titulo={`Nesta hora · ${rotuloHora(horaSelecionada)}`}
              texto={[
                frequencia
                  ? `Frequência: ${destaque.detalhe || "ainda medindo neste horário"}${textoAtualizado}.`
                  : "Frequência deste sentido ainda medindo.",
                movimento && textoMovimento
                  ? `Movimento: ${detalheEmbarquesHora(movimento, horaSelecionada)} ${textoMovimento.detalhe}`
                  : null,
                janelaBase ? `${janelaBase}.` : null,
              ]
                .filter(Boolean)
                .join(" ")}
            />
          )}
        </Animated.View>
      )}

      {/* Recolhido por padrao: a lista rapida ja traz intervalo e
          movimento; o grafico e detalhe para quem quiser abrir. */}
      {aberto && (
      <View
        style={{
          marginHorizontal: 20,
          padding: 16,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: cores.borda,
          backgroundColor: cores.fundoCard,
        }}
      >
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
          {TIPOS_DIA_FREQUENCIA.map((opcao) => {
            const ativa = tipoDia === opcao.tipoDia;
            return (
              <PressablePadrao
                key={opcao.tipoDia}
                onPress={() => setTipoDia(opcao.tipoDia)}
                accessibilityRole="radio"
                accessibilityState={{ selected: ativa }}
                semEscala
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 44,
                  paddingHorizontal: 8,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: ativa ? cores.fundoPrimario : cores.borda,
                  backgroundColor: ativa ? cores.fundoPrimario : cores.fundoCard,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: ativa
                      ? cores.textoSobrePrimario
                      : cores.textoPrimario,
                  }}
                >
                  {opcao.rotulo}
                </Text>
              </PressablePadrao>
            );
          })}
        </View>

        {carregando ? (
          // Skeleton no formato do conteudo final: resumo, abas,
          // grafico e eixo reservam a mesma altura, entao nada
          // abaixo se move quando a resposta chega.
          <View
            accessibilityLabel="Carregando frequência e movimento"
            accessibilityState={{ busy: true }}
          >
            <View style={{ flexDirection: "row", gap: 16 }}>
              <View style={{ flex: 1 }}>
                <Skeleton style={{ width: "80%", height: 11, borderRadius: 5 }} />
                <Skeleton
                  style={{ width: "64%", height: 22, borderRadius: 6, marginTop: 8 }}
                />
                <Skeleton
                  style={{ width: "88%", height: 12, borderRadius: 5, marginTop: 8 }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Skeleton style={{ width: "80%", height: 11, borderRadius: 5 }} />
                <Skeleton
                  style={{ width: "64%", height: 22, borderRadius: 6, marginTop: 8 }}
                />
                <Skeleton
                  style={{ width: "88%", height: 12, borderRadius: 5, marginTop: 8 }}
                />
              </View>
            </View>
            <Skeleton
              style={{ width: "100%", height: 44, borderRadius: 999, marginTop: 14 }}
            />
            <Skeleton
              style={{
                width: "100%",
                height: ALTURA_GRAFICO,
                borderRadius: 12,
                marginTop: 12,
              }}
            />
            <Skeleton
              style={{ width: "48%", height: 11, borderRadius: 5, marginTop: 10 }}
            />
          </View>
        ) : frequencia === null && !movimento ? (
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            accessibilityLiveRegion="polite"
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: cores.fundoSecundario,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Activity size={18} color={cores.textoSecundario} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "700",
                  color: cores.textoPrimario,
                }}
              >
                Ainda medindo esta linha
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  lineHeight: 17,
                  marginTop: 2,
                  color: cores.textoSecundario,
                }}
              >
                Estamos observando as viagens neste sentido para mostrar de
                quanto em quanto tempo ela costuma passar.
              </Text>
            </View>
          </View>
        ) : (
          <>
            {/* Resumo de relance em duas colunas, antes de qualquer
                grafico: intervalo e faixa usual neste sentido de um
                lado, faixa do movimento ou embarques por hora do
                outro. Numero inteiro, amostra e base ficam no ?. */}
            <View style={{ flexDirection: "row", gap: 14 }}>
              <ColunaResumo
                cores={cores}
                rotulo={destaque.rotulo}
                valor={frequencia ? destaque.valor : "Ainda medindo"}
                complemento={
                  frequencia
                    ? destaque.complemento
                    : "sem viagens o bastante neste sentido"
                }
                titulo={destaque.titulo}
              />
              {resumoMovimento && (
                <>
                  <View
                    style={{ width: 1, backgroundColor: cores.bordaSuave }}
                  />
                  <ColunaResumo
                    cores={cores}
                    rotulo={
                      movimento?.escopo === "estacao" && paradaNome
                        ? `${resumoMovimento.faixa ? "Movimento" : "Embarques"} · em ${paradaNome}`
                        : resumoMovimento.rotulo
                    }
                    valor={resumoMovimento.valor}
                    complemento={resumoMovimento.complemento}
                    titulo={resumoMovimento.titulo}
                    ponto={
                      resumoMovimento.faixa
                        ? {
                            fundo: corFaixa(resumoMovimento.faixa).fill,
                            opacidade: corFaixa(resumoMovimento.faixa)
                              .fillOpacity,
                            borda: corFaixa(resumoMovimento.faixa).stroke,
                          }
                        : null
                    }
                  />
                </>
              )}
            </View>

            {/* Um dado por vez: a aba troca o grafico inteiro, sem
                sobrepor frequencia e movimento na mesma escala. */}
            <View
              accessibilityRole="tablist"
              style={{
                flexDirection: "row",
                gap: 4,
                marginTop: 14,
                padding: 4,
                borderRadius: 999,
                backgroundColor: cores.fundoSecundario,
              }}
            >
              {ABAS_GRAFICO.map((opcao) => {
                const ativa = aba === opcao.aba;
                return (
                  <PressablePadrao
                    key={opcao.aba}
                    onPress={() => setAba(opcao.aba)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: ativa }}
                    semEscala
                    style={({ pressed }) => ({
                      flex: 1,
                      minHeight: 40,
                      borderRadius: 999,
                      backgroundColor: ativa
                        ? cores.fundoPrimario
                        : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: pressed ? 0.75 : 1,
                    })}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 13,
                        fontWeight: "700",
                        color: ativa
                          ? cores.textoSobrePrimario
                          : cores.textoPrimario,
                      }}
                    >
                      {opcao.rotulo}
                    </Text>
                  </PressablePadrao>
                );
              })}
            </View>

            {/* Eixo vertical rotulado nas duas abas: unidade acima,
                valor do pico no topo e zero na base. */}
            <Text
              style={{
                fontSize: 11,
                fontWeight: "700",
                color: cores.textoSecundario,
                marginLeft: LARGURA_EIXO,
                marginTop: 12,
              }}
            >
              {aba === "frequencia" ? "viagens por hora" : unidadeMovimento}
            </Text>
            <View style={{ flexDirection: "row", marginTop: 4 }}>
              <View
                style={{
                  width: LARGURA_EIXO,
                  height: ALTURA_GRAFICO,
                  justifyContent: "space-between",
                  alignItems: "flex-end",
                  paddingRight: 6,
                }}
              >
                <Text style={{ fontSize: 11, color: cores.textoSecundario }}>
                  {formatarValorIndice(
                    aba === "frequencia"
                      ? picoFrequencia
                      : graficoMovimento.picoValor,
                  )}
                </Text>
                <Text style={{ fontSize: 11, color: cores.textoSecundario }}>
                  0
                </Text>
              </View>
              <View
                style={{ flex: 1, height: ALTURA_GRAFICO }}
                onLayout={(evento) =>
                  setLarguraGrafico(evento.nativeEvent.layout.width)
                }
              >
                {semDadoAba ? (
                  <View
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 16,
                    }}
                    accessibilityLiveRegion="polite"
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        lineHeight: 18,
                        textAlign: "center",
                        color: cores.textoSecundario,
                      }}
                    >
                      {semDadoAba}
                    </Text>
                  </View>
                ) : (
                  larguraGrafico > 0 && (
                    <Svg width={larguraGrafico} height={ALTURA_GRAFICO}>
                      {aba === "frequencia"
                        ? barrasFrequencia.map((barra) => (
                            <Rect
                              key={`frequencia-${barra.hora}`}
                              x={barra.x - colunaGrafico / 2 + 1}
                              y={barra.y}
                              width={Math.max(colunaGrafico - 2, 2)}
                              height={Math.max(ALTURA_GRAFICO - barra.y, 2)}
                              rx={2}
                              fill={cores.fundoPrimario}
                              opacity={barra.hora === horaSelecionada ? 1 : 0.45}
                            />
                          ))
                        : graficoMovimento.barras.map((barra) => {
                            const cor = corFaixa(barra.faixa);
                            const selecionada = barra.hora === horaSelecionada;
                            // Sem faixa a barra e neutra, mas a hora
                            // escolhida acende no amarelo da marca:
                            // cinza igual nas 24 horas nao mostra
                            // onde o resumo esta lendo.
                            const semFaixaSelecionada =
                              selecionada && barra.faixa === null;
                            return (
                              <Rect
                                key={`movimento-${barra.hora}`}
                                x={barra.x}
                                y={barra.y}
                                width={barra.largura}
                                height={barra.altura}
                                rx={2}
                                fill={
                                  semFaixaSelecionada
                                    ? cores.fundoPrimario
                                    : cor.fill
                                }
                                fillOpacity={
                                  semFaixaSelecionada ? 1 : cor.fillOpacity
                                }
                                stroke={
                                  selecionada ? cores.textoPrimario : cor.stroke
                                }
                                strokeWidth={selecionada ? 1.5 : 1}
                              />
                            );
                          })}
                    </Svg>
                  )
                )}
                {/* Uma coluna tocavel por hora do dia sobre o grafico
                    da aba aberta: tocar escolhe a hora do resumo. */}
                {!semDadoAba && (
                  <View
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      flexDirection: "row",
                    }}
                  >
                    {Array.from({ length: 24 }, (_, hora) => {
                      const item = horaDaFrequencia(frequencia ?? null, hora);
                      const intervalo = item ? intervaloDaHora(item) : null;
                      const selecionada = hora === horaSelecionada;
                      return (
                        <PressablePadrao
                          key={hora}
                          onPress={() => setHoraSelecionada(hora)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: selecionada }}
                          accessibilityLabel={
                            aba === "frequencia"
                              ? intervalo !== null
                                ? `${rotuloHora(hora)}, a cada cerca de ${formatarIntervalo(intervalo)} neste sentido`
                                : `${rotuloHora(hora)}, ainda medindo neste sentido`
                              : movimento
                                ? `${rotuloHora(hora)}, ${textoMovimentoHora(movimento, hora).titulo.toLowerCase()}`
                                : `${rotuloHora(hora)}, ainda medindo o movimento`
                          }
                          semEscala
                          semRipple
                          style={({ pressed }) => ({
                            flex: 1,
                            alignSelf: "stretch",
                            borderRadius: 6,
                            backgroundColor: selecionada
                              ? cores.fundoSecundario
                              : "transparent",
                            opacity: pressed ? 0.6 : selecionada ? 0.45 : 1,
                          })}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 6,
                marginLeft: LARGURA_EIXO,
              }}
            >
              {[0, 6, 12, 18, 23].map((hora) => {
                const ehAgora = tipoDia === tipoDiaHoje && hora === horaAtual;
                return (
                  <Text
                    key={hora}
                    style={{
                      fontSize: 11,
                      fontWeight:
                        hora === horaSelecionada || ehAgora ? "800" : "400",
                      color:
                        hora === horaSelecionada
                          ? cores.textoPrimario
                          : cores.textoSecundario,
                    }}
                  >
                    {rotuloHora(hora)}
                    {ehAgora ? " · agora" : ""}
                  </Text>
                );
              })}
            </View>

            {aba === "movimento" && movimento?.indice === "embarquesPorViagem" && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 10,
                  marginLeft: LARGURA_EIXO,
                }}
              >
                {FAIXAS_MOVIMENTO.map(({ faixa, rotulo }) => (
                  <View
                    key={faixa}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <View
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 5,
                        backgroundColor: corFaixa(faixa).fill,
                        opacity: corFaixa(faixa).fillOpacity,
                        borderWidth: 1,
                        borderColor: corFaixa(faixa).stroke,
                      }}
                    />
                    <Text
                      style={{ fontSize: 11, color: cores.textoSecundario }}
                    >
                      {rotulo}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                lineHeight: 15,
                marginTop: 6,
                color: cores.textoSecundario,
              }}
            >
              {aba === "frequencia"
                ? "Toque numa hora para trocar o resumo."
                : !movimento
                  ? "Ainda medindo os embarques Jaé."
                  : movimento.escopo === "estacao"
                    ? "Embarques da catraca · toque numa hora."
                    : movimento.indice === "embarquesPorViagem"
                      ? `Faixa dos embarques Jaé ${escopoMovimento} · toque numa hora.`
                      : "Embarques Jaé por hora, sem faixa ainda · toque numa hora."}
            </Text>
          </>
        )}
      </View>
      )}
    </View>
  );
}
