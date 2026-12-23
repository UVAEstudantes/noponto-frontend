import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { Activity, CircleHelp } from "lucide-react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTema } from "@/src/hooks/useTema";
import {
  formatarIntervalo,
  horaDaFrequencia,
  intervaloDaHora,
  pontosGraficoFrequencia,
  rotuloHora,
  textoDestaqueFrequencia,
  tipoDiaDeHoje,
  TIPOS_DIA_FREQUENCIA,
  type FrequenciaPorPadraoVersao,
  type TipoDiaFrequencia,
} from "@/src/services/frequencia";
import { buscarFrequenciaPorPadraoVersao } from "@/src/services/frequenciaApi";
import {
  deveBuscarLotacaoJae,
  horaLotacao,
  LOTACAO_JAE_ENABLED,
  pontosGraficoLotacao,
  rotuloNivel,
  textoLotacaoHora,
  type NivelLotacao,
  type PerfilLotacaoJae,
} from "@/src/services/lotacaoJae";
import { buscarPerfilLotacaoJae } from "@/src/services/lotacaoJaeApi";

const ALTURA_FREQUENCIA = 72;
const ALTURA_LOTACAO = 44;

// Abaixo da tarifa, perto dos pontos de interesse. A pergunta que o
// card responde: de quanto em quanto tempo esta linha costuma passar
// neste sentido, agora e ao longo do dia? A resposta vem das viagens
// reais medidas; sem base, o card diz que ainda esta medindo em vez
// de inventar um numero. O topo e resumo de relance (intervalo,
// faixa e nivel de lotacao da hora); embarques, passagens, base e
// datas sao detalhe e ficam na ajuda do ?. Frequencia e lotacao tem
// graficos separados empilhados, cada um com seu rotulo, porque as
// duas series sobrepostas na mesma curva se confundiam: viagens por
// hora e embarques por viagem nao dividem unidade nem escala. A
// lotacao tipica e inferida dos embarques Jae da linha e, no BRT,
// da estacao: pagamento mede embarque, nao ocupacao, e a serie some
// sem o perfil do backend.
export default function FrequenciaMovimento({
  padraoVersaoId,
  modal,
  paradaId,
  paradaNome,
}: {
  padraoVersaoId: string;
  modal?: string | null;
  paradaId?: string | null;
  paradaNome?: string | null;
}) {
  const { cores } = useTema();
  const agora = useMemo(() => new Date(), []);
  const tipoDiaHoje = tipoDiaDeHoje(agora);
  const horaAtual = agora.getHours();
  const [tipoDia, setTipoDia] = useState<TipoDiaFrequencia>(tipoDiaHoje);
  const [horaSelecionada, setHoraSelecionada] = useState(horaAtual);
  const [ajudaAberta, setAjudaAberta] = useState(false);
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

  // Lotacao Jae segue o mesmo cache por tipo de dia da frequencia.
  // Fora do BRT ou sem estacao nem busca; null e "sem perfil", e a
  // serie some sem mexer no grafico de frequencia.
  const elegivelLotacao = deveBuscarLotacaoJae(
    LOTACAO_JAE_ENABLED,
    modal,
    padraoVersaoId,
    paradaId,
  );
  const [lotacaoPorTipoDia, setLotacaoPorTipoDia] = useState<
    Partial<Record<TipoDiaFrequencia, PerfilLotacaoJae | null>>
  >({});
  const lotacaoBuscadosRef = useRef(new Set<TipoDiaFrequencia>());

  useEffect(() => {
    const buscados = lotacaoBuscadosRef.current;
    if (!elegivelLotacao || buscados.has(tipoDia)) return;
    buscados.add(tipoDia);
    const controller = new AbortController();
    let cancelado = false;
    let concluido = false;
    buscarPerfilLotacaoJae(modal, padraoVersaoId, paradaId, tipoDia, controller.signal)
      .then((resposta) => {
        concluido = true;
        if (!cancelado) {
          setLotacaoPorTipoDia((atual) => ({ ...atual, [tipoDia]: resposta }));
        }
      })
      .catch(() => {
        concluido = true;
        if (!cancelado) {
          setLotacaoPorTipoDia((atual) => ({ ...atual, [tipoDia]: null }));
        }
      });
    return () => {
      cancelado = true;
      controller.abort();
      if (!concluido) buscados.delete(tipoDia);
    };
  }, [elegivelLotacao, modal, padraoVersaoId, paradaId, tipoDia]);

  const frequencia = porTipoDia[tipoDia];
  const lotacao = elegivelLotacao ? lotacaoPorTipoDia[tipoDia] : null;
  // No BRT o skeleton espera as duas series, para a curva de lotacao
  // nao entrar empurrando o card depois; fora dele, so a frequencia.
  const carregando =
    frequencia === undefined || (elegivelLotacao && lotacao === undefined);
  const itemSelecionado = horaDaFrequencia(frequencia ?? null, horaSelecionada);
  const destaque = textoDestaqueFrequencia({
    tipoDia,
    tipoDiaHoje,
    horaSelecionada,
    horaAtual,
    item: itemSelecionado,
  });
  const grafico = useMemo(
    () =>
      frequencia
        ? pontosGraficoFrequencia(frequencia.horas, larguraGrafico, ALTURA_FREQUENCIA)
        : { pontos: [], caminhoArea: "", caminhoLinha: "" },
    [frequencia, larguraGrafico],
  );
  const graficoLotacao = useMemo(
    () =>
      lotacao
        ? pontosGraficoLotacao(lotacao.horas, larguraGrafico, ALTURA_LOTACAO)
        : { pontos: [], caminhoLinha: "" },
    [lotacao, larguraGrafico],
  );
  const pontoSelecionado = grafico.pontos.find(
    (ponto) => ponto.hora === horaSelecionada,
  );
  const colunaGrafico = larguraGrafico / 24;
  const xSelecionado = colunaGrafico * (horaSelecionada + 0.5);
  const itemLotacaoSelecionado = horaLotacao(lotacao ?? null, horaSelecionada);
  const textoLotacao = textoLotacaoHora(
    itemLotacaoSelecionado,
    lotacao?.escopo ?? "linha",
  );
  const corNivel = (nivel: NivelLotacao | null) =>
    nivel === "cheio"
      ? cores.perigo
      : nivel === "movimentado"
        ? cores.textoDestaque
        : nivel === "moderado"
          ? cores.iconePrimario
          : nivel === "tranquilo"
            ? cores.sucesso
            : cores.textoSecundario;
  // Resumo da lotacao no topo: nivel e onde ele vale, numa frase
  // curta. Embarques e base sao detalhe da ajuda.
  const escopoLotacao =
    lotacao?.escopo === "estacao"
      ? paradaNome
        ? `em ${paradaNome}`
        : "nesta estação"
      : "nesta linha";
  const resumoLotacao =
    textoLotacao && itemLotacaoSelecionado
      ? itemLotacaoSelecionado.nivel
        ? `${rotuloNivel(itemLotacaoSelecionado.nivel)} ${escopoLotacao}`
        : `Embarques típicos ${escopoLotacao}`
      : null;
  const textoBaseJae = lotacao?.baseAte
    ? ` Base de embarques até ${lotacao.baseAte.slice(8, 10)}/${lotacao.baseAte.slice(5, 7)}.`
    : "";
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
        <Text
          style={{ fontSize: 16, fontWeight: "700", color: cores.textoPrimario }}
        >
          Frequência e movimento
        </Text>
        <PressablePadrao
          onPress={() => setAjudaAberta(!ajudaAberta)}
          accessibilityRole="button"
          accessibilityLabel="Como a frequência é medida"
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
          <Text
            style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}
          >
            É o ritmo real desta linha neste sentido, medido das viagens que
            passaram. Toque numa hora dos gráficos para ver o resumo dela no
            topo. A faixa usual é onde a maioria dos intervalos caiu, então um
            ônibus pode demorar mais ou menos que o número principal.
            {lotacao
              ? ` As barras de baixo são a lotação típica inferida dos embarques pagos no Jaé ${escopoLotacao}: é tendência de horário, não a ocupação do veículo agora. O perfil da linha soma os dois sentidos.`
              : ""}
          </Text>
          {!carregando && (frequencia || lotacao) && (
            <Text
              style={{
                fontSize: 12,
                lineHeight: 17,
                marginTop: 8,
                color: cores.textoSecundario,
              }}
            >
              {frequencia
                ? `Às ${rotuloHora(horaSelecionada)}: ${destaque.detalhe || "ainda medindo neste horário"}. Viagens por hora neste sentido, medido das viagens reais${textoAtualizado}.`
                : "Frequência deste sentido ainda medindo."}
              {textoLotacao
                ? ` ${textoLotacao.titulo} ${escopoLotacao}${textoLotacao.detalhe ? `: ${textoLotacao.detalhe}` : ""}.${textoBaseJae}`
                : ""}
            </Text>
          )}
        </Animated.View>
      )}

      {/* Margem lateral da tela (20) no card; os chips vivem dentro do
          padding dele, sem encostar na ponta da tela. */}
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
          // Skeleton no formato do conteudo final: destaque, grafico e
          // legenda reservam a mesma altura, entao nada abaixo se move
          // quando a resposta chega.
          <View
            accessibilityLabel="Carregando frequência e movimento"
            accessibilityState={{ busy: true }}
          >
            <Skeleton style={{ width: "62%", height: 19, borderRadius: 6 }} />
            <Skeleton
              style={{ width: "84%", height: 13, borderRadius: 5, marginTop: 7 }}
            />
            <Skeleton
              style={{
                width: "100%",
                height:
                  ALTURA_FREQUENCIA +
                  (elegivelLotacao ? ALTURA_LOTACAO + 34 : 18),
                borderRadius: 12,
                marginTop: 14,
              }}
            />
            <Skeleton
              style={{ width: "48%", height: 11, borderRadius: 5, marginTop: 10 }}
            />
          </View>
        ) : frequencia === null && !lotacao ? (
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
            <Text
              accessibilityLiveRegion="polite"
              style={{
                fontSize: 16,
                lineHeight: 21,
                fontWeight: "700",
                color: cores.textoPrimario,
              }}
            >
              {frequencia
                ? destaque.titulo
                : (resumoLotacao ?? textoLotacao?.titulo)}
            </Text>
            {/* Resumo da hora numa linha so: faixa usual e nivel de
                lotacao. O resto (viagens, passagens, embarques,
                base) fica na ajuda do ?. */}
            {frequencia && (destaque.faixa || resumoLotacao) && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  alignItems: "center",
                  columnGap: 8,
                  rowGap: 2,
                  marginTop: 3,
                }}
              >
                {frequencia && destaque.faixa && (
                  <Text
                    style={{
                      fontSize: 12,
                      lineHeight: 17,
                      color: cores.textoSecundario,
                    }}
                  >
                    {destaque.faixa}
                  </Text>
                )}
                {frequencia && destaque.faixa && resumoLotacao && (
                  <Text
                    style={{ fontSize: 12, color: cores.textoSecundario }}
                  >
                    ·
                  </Text>
                )}
                {resumoLotacao && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <View
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 5,
                        backgroundColor: corNivel(
                          itemLotacaoSelecionado?.nivel ?? null,
                        ),
                      }}
                    />
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{
                        fontSize: 12,
                        lineHeight: 17,
                        fontWeight: "700",
                        color: cores.textoPrimario,
                      }}
                    >
                      {resumoLotacao}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View
              style={{ marginTop: 12 }}
              onLayout={(evento) =>
                setLarguraGrafico(evento.nativeEvent.layout.width)
              }
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  marginBottom: 4,
                  color: cores.textoSecundario,
                }}
              >
                {frequencia
                  ? "Viagens por hora"
                  : "Viagens por hora · ainda medindo neste sentido"}
              </Text>
              {frequencia && larguraGrafico > 0 && (
                <Svg width={larguraGrafico} height={ALTURA_FREQUENCIA}>
                  {grafico.caminhoArea !== "" && (
                    <Path
                      d={grafico.caminhoArea}
                      fill={cores.fundoPrimario}
                      fillOpacity={0.28}
                    />
                  )}
                  {grafico.caminhoLinha !== "" && (
                    <Path
                      d={grafico.caminhoLinha}
                      fill="none"
                      stroke={cores.textoDestaque}
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                  <Line
                    x1={xSelecionado}
                    y1={0}
                    x2={xSelecionado}
                    y2={ALTURA_FREQUENCIA}
                    stroke={cores.textoSecundario}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    opacity={0.55}
                  />
                  {pontoSelecionado && (
                    <Circle
                      cx={pontoSelecionado.x}
                      cy={pontoSelecionado.y}
                      r={5}
                      fill={cores.fundoPrimario}
                      stroke={cores.fundoCard}
                      strokeWidth={2}
                    />
                  )}
                </Svg>
              )}
              {lotacao && (
                <>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      marginTop: 10,
                      marginBottom: 4,
                      color: cores.textoSecundario,
                    }}
                  >
                    {lotacao.escopo === "estacao"
                      ? `Lotação típica ${escopoLotacao} · Jaé`
                      : "Lotação típica da linha · Jaé"}
                  </Text>
                  {larguraGrafico > 0 && (
                    <Svg width={larguraGrafico} height={ALTURA_LOTACAO}>
                      {graficoLotacao.pontos.map((ponto) => (
                        <Rect
                          key={`lotacao-${ponto.hora}`}
                          x={ponto.x - colunaGrafico / 2 + 1}
                          y={ponto.y}
                          width={Math.max(colunaGrafico - 2, 2)}
                          height={Math.max(ALTURA_LOTACAO - ponto.y, 2)}
                          rx={2}
                          fill={corNivel(ponto.nivel)}
                          opacity={ponto.hora === horaSelecionada ? 1 : 0.7}
                        />
                      ))}
                      <Line
                        x1={xSelecionado}
                        y1={0}
                        x2={xSelecionado}
                        y2={ALTURA_LOTACAO}
                        stroke={cores.textoSecundario}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                        opacity={0.55}
                      />
                    </Svg>
                  )}
                </>
              )}
              {/* Uma coluna tocavel por hora do dia sobre os dois
                  graficos: tocar escolhe a hora do resumo. */}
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
                  const itemLotacao = horaLotacao(lotacao ?? null, hora);
                  const intervalo = item ? intervaloDaHora(item) : null;
                  const selecionada = hora === horaSelecionada;
                  return (
                    <PressablePadrao
                      key={hora}
                      onPress={() => setHoraSelecionada(hora)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: selecionada }}
                      accessibilityLabel={[
                        intervalo !== null
                          ? `${rotuloHora(hora)}, a cada cerca de ${formatarIntervalo(intervalo)}`
                          : `${rotuloHora(hora)}, ainda medindo`,
                        itemLotacao?.nivel
                          ? `lotação típica: ${rotuloNivel(itemLotacao.nivel).toLowerCase()}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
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
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 6,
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
          </>
        )}
      </View>
    </View>
  );
}
