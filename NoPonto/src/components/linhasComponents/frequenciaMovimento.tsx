import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { Activity, CircleHelp } from "lucide-react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { useTema } from "@/src/hooks/useTema";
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
  barrasGraficoLotacao,
  deveBuscarLotacaoJae,
  fraseNivelLotacao,
  horaLotacao,
  LOTACAO_JAE_ENABLED,
  rotuloNivel,
  textoLotacaoHora,
  type NivelLotacao,
  type PerfilLotacaoJae,
} from "@/src/services/lotacaoJae";
import { buscarPerfilLotacaoJae } from "@/src/services/lotacaoJaeApi";

const ALTURA_GRAFICO = 96;

type AbaGrafico = "frequencia" | "lotacao";

const ABAS_GRAFICO: { aba: AbaGrafico; rotulo: string }[] = [
  { aba: "frequencia", rotulo: "Frequência" },
  { aba: "lotacao", rotulo: "Lotação" },
];

// Abaixo da tarifa, perto dos pontos de interesse. Quem abre a linha
// quer ler de relance, no topo: neste sentido e neste horario, a
// cada quantos minutos costuma passar e costuma estar cheia,
// moderada ou tranquila. O grafico e apoio e mostra um dado por
// vez, nas abas Frequencia e Lotacao, em barras simples: viagens
// por hora numa, nivel de lotacao na outra, sem misturar escalas.
// A frequencia medida e do sentido inteiro (ainda nao ha medida so
// da parada selecionada) e o texto diz isso. A lotacao tipica e
// inferida dos embarques Jae da linha e, no BRT, da estacao;
// pagamento mede embarque, nao ocupacao. Embarques, viagens,
// passagens, base e datas sao detalhe e ficam na ajuda do ?. Sem
// base, o card diz que ainda esta medindo ou que nao ha dado, em
// vez de inventar um numero.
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
  const [aba, setAba] = useState<AbaGrafico>("frequencia");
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
  // Fora de onibus/BRT nem busca; null e "sem perfil", e a aba de
  // lotacao mostra o sem dado honesto sem mexer na frequencia.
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
  // O skeleton espera as duas series, para o resumo de lotacao nao
  // entrar empurrando o card depois; fora de onibus/BRT, so a
  // frequencia.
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
  const barrasFrequencia = useMemo(
    () =>
      frequencia
        ? barrasGraficoFrequencia(frequencia.horas, larguraGrafico, ALTURA_GRAFICO)
        : [],
    [frequencia, larguraGrafico],
  );
  const barrasLotacao = useMemo(
    () =>
      lotacao
        ? barrasGraficoLotacao(lotacao.horas, larguraGrafico, ALTURA_GRAFICO)
        : [],
    [lotacao, larguraGrafico],
  );
  const colunaGrafico = larguraGrafico / 24;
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
  // curta. O perfil da linha soma os dois sentidos no backend, entao
  // o rotulo e "nesta linha"; no BRT com estacao casada, a estacao.
  // Sem nivel na hora, o resumo diz que nao ha dado em vez de sumir.
  const escopoLotacao =
    lotacao?.escopo === "estacao"
      ? paradaNome
        ? `em ${paradaNome}`
        : "nesta estação"
      : "nesta linha";
  const fraseNivel = itemLotacaoSelecionado?.nivel
    ? fraseNivelLotacao(itemLotacaoSelecionado.nivel)
    : null;
  const resumoLotacao = fraseNivel
    ? `${fraseNivel.charAt(0).toUpperCase()}${fraseNivel.slice(1)} ${escopoLotacao}`
    : textoLotacao
      ? `Embarques típicos ${escopoLotacao}`
      : elegivelLotacao
        ? "Sem dado de lotação neste horário"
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
  const semDadoAba =
    aba === "frequencia"
      ? !frequencia
        ? "Ainda medindo a frequência neste sentido."
        : null
      : barrasLotacao.length === 0
        ? elegivelLotacao
          ? "Sem dado de lotação para esta linha neste tipo de dia."
          : "Sem dado de lotação para este modal ainda."
        : null;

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
          accessibilityLabel="Como a frequência e a lotação são medidas"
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
            O resumo no topo é deste sentido e da hora escolhida; toque numa
            hora do gráfico para trocar. A frequência é o ritmo real das
            viagens neste sentido inteiro, ainda sem medida só da parada
            selecionada. A faixa usual é onde a maioria dos intervalos caiu,
            então um ônibus pode demorar mais ou menos que o número principal.
            {lotacao
              ? ` Na aba Lotação, altura e cor da barra são o nível típico inferido dos embarques pagos no Jaé ${escopoLotacao}: é tendência de horário, não a ocupação do veículo agora.${lotacao.escopo === "linha" ? " O perfil da linha soma os dois sentidos." : ""}`
              : elegivelLotacao
                ? " Sem perfil de embarques do Jaé para esta linha, a lotação fica sem dado em vez de estimada."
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
          // Skeleton no formato do conteudo final: resumo, abas,
          // grafico e eixo reservam a mesma altura, entao nada
          // abaixo se move quando a resposta chega.
          <View
            accessibilityLabel="Carregando frequência e movimento"
            accessibilityState={{ busy: true }}
          >
            <Skeleton style={{ width: "72%", height: 19, borderRadius: 6 }} />
            <Skeleton
              style={{ width: "56%", height: 13, borderRadius: 5, marginTop: 7 }}
            />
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
            {/* Resumo rapido no topo, antes de qualquer grafico:
                intervalo neste sentido e nivel de lotacao da hora.
                Faixa usual acompanha; o resto fica na ajuda do ?. */}
            <Text
              accessibilityLiveRegion="polite"
              style={{
                fontSize: 17,
                lineHeight: 22,
                fontWeight: "700",
                color: cores.textoPrimario,
              }}
            >
              {frequencia
                ? destaque.titulo
                : (resumoLotacao ?? "Ainda medindo neste sentido")}
            </Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                columnGap: 8,
                rowGap: 2,
                marginTop: 3,
                minHeight: 17,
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
                <Text style={{ fontSize: 12, color: cores.textoSecundario }}>
                  ·
                </Text>
              )}
              {/* Sem frequencia o titulo ja e o resumo da lotacao;
                  repetir na linha de baixo seria eco. */}
              {frequencia && resumoLotacao && (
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

            {/* Um dado por vez: a aba troca o grafico inteiro, sem
                sobrepor frequencia e lotacao na mesma escala. */}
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

            <View
              style={{ marginTop: 12, height: ALTURA_GRAFICO }}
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
                      : barrasLotacao.map((barra) => (
                          <Rect
                            key={`lotacao-${barra.hora}`}
                            x={barra.x - colunaGrafico / 2 + 1}
                            y={barra.y}
                            width={Math.max(colunaGrafico - 2, 2)}
                            height={Math.max(ALTURA_GRAFICO - barra.y, 2)}
                            rx={2}
                            fill={corNivel(barra.nivel)}
                            opacity={barra.hora === horaSelecionada ? 1 : 0.6}
                          />
                        ))}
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
                    const itemLotacao = horaLotacao(lotacao ?? null, hora);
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
                            : itemLotacao?.nivel
                              ? `${rotuloHora(hora)}, lotação típica: ${rotuloNivel(itemLotacao.nivel).toLowerCase()} ${escopoLotacao}`
                              : `${rotuloHora(hora)}, sem dado de lotação`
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

            <Text
              style={{
                fontSize: 11,
                lineHeight: 15,
                marginTop: 6,
                color: cores.textoSecundario,
              }}
            >
              {aba === "frequencia"
                ? "Viagens por hora neste sentido · toque numa hora"
                : lotacao
                  ? `Nível típico ${escopoLotacao} · embarques Jaé · toque numa hora`
                  : "Lotação típica inferida dos embarques Jaé"}
            </Text>
          </>
        )}
      </View>
    </View>
  );
}
