import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Check, ChevronLeft, Lock, Star, Trophy } from "lucide-react-native";
import {
  BotaoDemo,
  useMovimentoReduzido,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { alturaTotalNavBar } from "../../constants/navegacao";
import {
  familiaDoTrofeu,
  progressoNivel,
  trofeuPorId,
  trofeus,
  xpDosConquistados,
  type FamiliaConquistas,
  type Trofeu,
} from "./catalogoConquistas";
import {
  assinarEstadoConquistas,
  carregarEstadoConquistas,
  estadoConquistasAtual,
  salvarEstadoConquistas,
  MAX_DESTAQUE,
  type EstadoConquistas,
} from "./estadoConquistas";
import { reconciliarConquistas } from "./acoesConquistas";
import { InsigniaArte } from "./ResumoConquistas";

type Aba = "conquistados" | "proximos" | "ocultos";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "conquistados", rotulo: "Conquistados" },
  { id: "proximos", rotulo: "Próximos" },
  { id: "ocultos", rotulo: "Ocultos" },
];

// Um item da grade: troféu solto ou família (escada/coleção/
// feriado) num card só, sem listar os degraus como cards separados.
type ItemGrade = {
  chave: string;
  trofeu?: Trofeu;
  familia?: FamiliaConquistas;
};

// Insignia em formato pin: tocar gira e mostra o verso com XP e
// raridade. Sem imagem no catalogo, entra a silhueta do pin.
function Insignia({
  trofeu,
  conquistado,
  tamanho = 92,
}: {
  trofeu: Trofeu;
  conquistado: boolean;
  tamanho?: number;
}) {
  const { cores } = useVisualDemo();
  const reduzido = useMovimentoReduzido();
  const [verso, setVerso] = useState(false);
  const giro = useRef(new Animated.Value(0)).current;

  const alternar = useCallback(() => {
    const destino = verso ? 0 : 1;
    setVerso(!verso);
    if (reduzido) {
      giro.setValue(destino);
      return;
    }
    Animated.timing(giro, {
      toValue: destino,
      duration: 450,
      useNativeDriver: true,
    }).start();
  }, [giro, reduzido, verso]);

  const frente = giro.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ["0deg", "90deg", "180deg"],
  });
  const costas = giro.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ["180deg", "270deg", "360deg"],
  });
  const imagem = trofeu.imagem;
  const nomeVisivel =
    trofeu.nome;

  const face = (conteudo: React.ReactNode, rotacao: Animated.AnimatedInterpolation<string>) => (
    <Animated.View
      style={{
        position: "absolute",
        width: tamanho,
        height: tamanho,
        alignItems: "center",
        justifyContent: "center",
        backfaceVisibility: "hidden",
        transform: [{ perspective: 800 }, { rotateY: rotacao }],
      }}
    >
      {conteudo}
    </Animated.View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nomeVisivel}. Toque para girar a insígnia.`}
      onPress={alternar}
      style={{ width: tamanho, height: tamanho }}
    >
      {face(
        imagem ? (
          <InsigniaArte trofeu={trofeu} tamanho={tamanho} conquistado={conquistado} />
        ) : (
          <View
            style={{
              width: tamanho * 0.82,
              height: tamanho * 0.82,
              borderRadius: tamanho * 0.41,
              borderWidth: 5,
              borderColor: "#FFC107",
              backgroundColor: cores.fundoCard,
              alignItems: "center",
              justifyContent: "center",
              opacity: conquistado ? 1 : 0.55,
            }}
          >
            {trofeu.oculto && !conquistado ? (
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 22,
                  fontWeight: "800",
                }}
              >
                ???
              </Text>
            ) : (
              <Trophy size={34} color="#B48200" />
            )}
          </View>
        ),
        frente,
      )}
      {face(
        <View
          style={{
            width: tamanho * 0.92,
            height: tamanho * 0.92,
            borderRadius: 18,
            borderWidth: 3,
            borderColor: "#FFC107",
            backgroundColor: cores.fundoCard,
            alignItems: "center",
            justifyContent: "center",
            padding: 6,
            gap: 2,
          }}
        >
          <Text
            style={{
              color: cores.textoPrimario,
              fontSize: 15,
              fontWeight: "800",
              textAlign: "center",
            }}
          >
            {trofeu.xp} XP
          </Text>
          <Text
            style={{
              color: cores.textoSecundario,
              fontSize: 10,
              textAlign: "center",
            }}
          >
            raridade ainda medindo
          </Text>
        </View>,
        costas,
      )}
    </Pressable>
  );
}

export default function ConquistasTela() {
  const { cores, texto, secundario, card } = useVisualDemo();
  const insets = useSafeAreaInsets();
  const [estado, setEstado] = useState<EstadoConquistas>(
    estadoConquistasAtual,
  );
  const [aba, setAba] = useState<Aba>("conquistados");
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    const atualizar = () => {
      if (ativo) setEstado(estadoConquistasAtual());
    };
    const desassinar = assinarEstadoConquistas(atualizar);
    // Abrir as conquistas reconhece o que ja e verdade neste
    // aparelho (conta logada, favorita, Radar ativo); o resto entra
    // sozinho quando a acao real acontece, sem registro manual.
    void reconciliarConquistas().then(atualizar);
    void carregarEstadoConquistas().then(atualizar);
    return () => {
      ativo = false;
      desassinar();
    };
  }, []);

  const persistir = useCallback((novo: EstadoConquistas) => {
    setEstado(novo);
    void salvarEstadoConquistas(novo).catch(() =>
      setAviso("Não deu para salvar neste aparelho."),
    );
  }, []);

  const xp = xpDosConquistados(estado.conquistados);
  const nivel = progressoNivel(xp);
  const conquistadosSet = useMemo(
    () => new Set(estado.conquistados),
    [estado.conquistados],
  );

  // Contagem real da escada de avaliações (alvos diferentes que já
  // contaram, com o teto diário), guardada pelo registro de ações
  // nesta mesma chave. Sem ela, o "quanto falta" cairia na meta do
  // degrau atual e exageraria a distância até o próximo.
  const [contagemAvaliacoes, setContagemAvaliacoes] = useState<
    number | null
  >(null);
  useEffect(() => {
    let ativo = true;
    AsyncStorage.getItem("@noponto/conquistas-progresso-v1")
      .then((raw) => {
        if (!ativo || !raw) return;
        try {
          const progresso = JSON.parse(raw) as {
            avaliados?: Record<string, string>;
          };
          setContagemAvaliacoes(
            progresso.avaliados ? Object.keys(progresso.avaliados).length : 0,
          );
        } catch {
          // Progresso ilegível: fica o fallback pela meta conquistada.
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [estado.conquistados]);

  // Resumo de uma família para o card único: nível atual, progresso,
  // quanto falta, qual é o próximo degrau e se já acabou.
  const resumoFamilia = (familia: FamiliaConquistas) => {
    const degraus = familia.degraus
      .map((d) => ({ ...d, trofeu: trofeuPorId.get(d.trofeuId) }))
      .filter(
        (d): d is typeof d & { trofeu: Trofeu } => d.trofeu !== undefined,
      )
      .map((d) => ({ ...d, conquistado: conquistadosSet.has(d.trofeu.id) }));
    const conquistados = degraus.filter((d) => d.conquistado);
    const acabou = degraus.length > 0 && conquistados.length === degraus.length;
    const xpConquistado = conquistados.reduce((s, d) => s + d.trofeu.xp, 0);
    const base = { degraus, conquistados, acabou, xpConquistado };

    if (familia.tipo === "escada") {
      const atual = [...conquistados].pop() ?? null;
      const proximo = degraus.find((d) => !d.conquistado) ?? null;
      const contagem = Math.max(contagemAvaliacoes ?? 0, atual?.meta ?? 0);
      const falta = proximo
        ? Math.max(0, (proximo.meta ?? 0) - contagem)
        : 0;
      const metaAtual = atual?.meta ?? 0;
      const fracao = acabou
        ? 1
        : proximo
          ? Math.min(
              1,
              Math.max(
                0,
                (contagem - metaAtual) / ((proximo.meta ?? 1) - metaAtual),
              ),
            )
          : 1;
      return {
        ...base,
        atual,
        proximo,
        contagem,
        falta,
        fracao,
        representante: atual?.trofeu ?? proximo?.trofeu ?? degraus[0].trofeu,
        nivelTexto: atual
          ? `Nível atual: ${atual.trofeu.nome} · ${degraus.indexOf(atual) + 1} de ${degraus.length}`
          : `Ainda sem nível · 0 de ${degraus.length}`,
        progressoTexto: acabou
          ? "Escada completa. Não falta nada: você chegou ao último degrau."
          : falta > 0 && proximo
            ? falta === 1
              ? `Falta 1 avaliação em alvo diferente para ${proximo.trofeu.nome} (${proximo.meta}).`
              : `Faltam ${falta} ${familia.unidade} para ${proximo.trofeu.nome} (${proximo.meta}).`
            : `Meta de ${proximo?.trofeu.nome} já atingida.`,
      };
    }

    if (familia.tipo === "colecao") {
      // Coleção dos modais: o último degrau é o troféu de completar
      // todos; o progresso conta os modais já avaliados.
      const modais = degraus.slice(0, -1);
      const final = degraus[degraus.length - 1];
      const feitos = modais.filter((d) => d.conquistado).length;
      const falta = modais.length - feitos;
      return {
        ...base,
        atual: [...conquistados].pop() ?? null,
        proximo: acabou ? null : final,
        contagem: feitos,
        falta,
        fracao: modais.length ? feitos / modais.length : 1,
        representante: final.trofeu,
        nivelTexto: acabou
          ? `Completo · ${modais.length} de ${modais.length} modais`
          : `Nível atual: ${feitos} de ${modais.length} modais`,
        progressoTexto: acabou
          ? "Coleção completa. Não falta nada: os seis modais são seus."
          : falta > 0
            ? falta === 1
              ? `Falta 1 modal avaliado para ${final.trofeu.nome}.`
              : `Faltam ${falta} ${familia.unidade} para ${final.trofeu.nome}.`
            : `Meta de ${final.trofeu.nome} já atingida.`,
      };
    }

    // Feriado: anos dentro do mesmo card, sem entregar qual é.
    const feitos = conquistados.length;
    return {
      ...base,
      atual: [...conquistados].pop() ?? null,
      proximo: degraus.find((d) => !d.conquistado) ?? null,
      contagem: feitos,
      falta: degraus.length - feitos,
      fracao: degraus.length ? feitos / degraus.length : 1,
      representante: conquistados[0]?.trofeu ?? degraus[0].trofeu,
      nivelTexto: `${feitos} de ${degraus.length} anos conquistados`,
      progressoTexto: acabou
        ? "Coleção completa. Todos os anos são seus."
        : feitos > 0
          ? degraus.length - feitos === 1
          ? "Falta 1 ano para completar a coleção."
          : `Faltam ${degraus.length - feitos} anos para completar a coleção.`
          : "Troféu oculto · ??? XP",
    };
  };

  // Grade agrupada, na ordem do catálogo: a família entra uma vez,
  // na posição do primeiro degrau dela. Família em andamento aparece
  // em Conquistados (nível atual) e em Próximos (o que falta);
  // feriado sem nenhum ano fica só em Ocultos, com nome enigmático.
  const itens: ItemGrade[] = [];
  const familiasEmitidas = new Set<string>();
  for (const trofeu of trofeus) {
    const familia = familiaDoTrofeu.get(trofeu.id);
    if (familia) {
      if (familiasEmitidas.has(familia.id)) continue;
      familiasEmitidas.add(familia.id);
      const resumo = resumoFamilia(familia);
      const visivel =
        aba === "conquistados"
          ? resumo.conquistados.length > 0
          : aba === "ocultos"
            ? !!familia.oculto && resumo.conquistados.length === 0
            : !familia.oculto && !resumo.acabou;
      if (visivel) itens.push({ chave: familia.id, familia });
      continue;
    }
    const visivel =
      aba === "conquistados"
        ? conquistadosSet.has(trofeu.id)
        : aba === "ocultos"
          ? !!trofeu.oculto && !conquistadosSet.has(trofeu.id)
          : !trofeu.oculto && !conquistadosSet.has(trofeu.id);
    if (visivel) itens.push({ chave: trofeu.id, trofeu });
  }


  const alternarDestaque = (trofeu: Trofeu) => {
    if (estado.destaque.includes(trofeu.id)) {
      persistir({
        ...estado,
        destaque: estado.destaque.filter((id) => id !== trofeu.id),
      });
      return;
    }
    if (estado.destaque.length >= MAX_DESTAQUE) {
      setAviso(`Destaque cheio: são até ${MAX_DESTAQUE} troféus. Tire um antes.`);
      return;
    }
    persistir({ ...estado, destaque: [...estado.destaque, trofeu.id] });
  };

  const barraProgresso = (fracao: number, rotulo: string) => (
    <View
      accessibilityLabel={rotulo}
      style={{
        alignSelf: "stretch",
        height: 10,
        borderRadius: 999,
        backgroundColor: cores.fundoSecundario,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: "100%",
          width: `${Math.round(fracao * 100)}%`,
          backgroundColor: "#FFC107",
          borderRadius: 999,
        }}
      />
    </View>
  );

  const botaoDetalhes = (item: ItemGrade, expandido: boolean) => (
    <View style={{ marginTop: "auto", alignSelf: "stretch" }}>
      <BotaoDemo
        secundario
        onPress={() => setSelecionadoId(expandido ? null : item.chave)}
      >
        {expandido ? "Fechar detalhes" : "Detalhes"}
      </BotaoDemo>
    </View>
  );

  const estiloCardGrade = (expandido: boolean) => [
    card,
    {
      flex: 1,
      alignItems: "center" as const,
      borderColor: expandido ? "#FFC107" : cores.bordaSuave,
      borderWidth: expandido ? 2 : 1,
    },
  ];

  const renderCard = (item: ItemGrade) => {
    const expandido = selecionadoId === item.chave;
    if (item.familia) {
      const familia = item.familia;
      const resumo = resumoFamilia(familia);
      return (
        <View key={item.chave} style={estiloCardGrade(expandido)}>
          <Insignia
            trofeu={resumo.representante}
            conquistado={resumo.conquistados.length > 0}
          />
          <Text
            style={[texto, { fontWeight: "800", textAlign: "center", fontSize: 14 }]}
          >
            {familia.nome}
          </Text>
          <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
            {resumo.nivelTexto}
          </Text>
          {barraProgresso(
            resumo.fracao,
            `Progresso de ${familia.nome}: ${Math.round(resumo.fracao * 100)} por cento`,
          )}
          <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
            {resumo.progressoTexto}
          </Text>
          {resumo.conquistados.length > 0 ? (
            <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
              {resumo.xpConquistado} XP já conquistados aqui
            </Text>
          ) : null}
          {botaoDetalhes(item, expandido)}
        </View>
      );
    }
    const trofeu = item.trofeu!;
    const conquistado = conquistadosSet.has(trofeu.id);
    const oculto = trofeu.oculto && !conquistado;
    return (
      <View key={item.chave} style={estiloCardGrade(expandido)}>
        <Insignia trofeu={trofeu} conquistado={conquistado} />
        <Text
          style={[texto, { fontWeight: "800", textAlign: "center", fontSize: 14 }]}
        >
          {trofeu.nome}
        </Text>
        <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
          {oculto
            ? "Troféu oculto · ??? XP"
            : `${trofeu.xp} XP · raridade ainda medindo`}
        </Text>
        {botaoDetalhes(item, expandido)}
      </View>
    );
  };

  const botaoDestaque = (trofeu: Trofeu) => (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={
        estado.destaque.includes(trofeu.id)
          ? `Tirar ${trofeu.nome} do destaque`
          : `Colocar ${trofeu.nome} no destaque`
      }
      onPress={() => alternarDestaque(trofeu)}
      style={{
        minHeight: 40,
        paddingHorizontal: 12,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: cores.fundoSecundario,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
      }}
    >
      <Text style={{ color: cores.textoPrimario, fontWeight: "800", fontSize: 12 }}>
        {estado.destaque.includes(trofeu.id) ? "Tirar do destaque" : "Destaque"}
      </Text>
    </PressablePadrao>
  );

  // Detalhe em largura total, logo abaixo da linha de dois do card:
  // o par continua junto e nenhum card pequeno fica órfão na linha.
  const renderDetalhe = (item: ItemGrade) => {
    if (item.familia) {
      const familia = item.familia;
      const resumo = resumoFamilia(familia);
      const feriadoOculto =
        familia.tipo === "feriado" && resumo.conquistados.length === 0;
      return (
        <View
          key={`detalhe-${item.chave}`}
          style={[card, { borderColor: "#FFC107", borderWidth: 2, gap: 10 }]}
        >
          <Text style={[texto, { fontSize: 16, fontWeight: "800" }]}>
            {familia.nome}
          </Text>
          <Text style={[secundario, { lineHeight: 20 }]}>
            {feriadoOculto
              ? `${familia.descricao} Tem algo escondido aqui: o nome é só uma pista, o resto você descobre usando o app.`
              : familia.tipo === "feriado"
                ? resumo.representante.descricao
                : familia.descricao}
          </Text>
          <Text style={secundario}>{resumo.nivelTexto}</Text>
          {barraProgresso(
            resumo.fracao,
            `Progresso de ${familia.nome}: ${Math.round(resumo.fracao * 100)} por cento`,
          )}
          <Text style={secundario}>{resumo.progressoTexto}</Text>
          {familia.tipo === "escada" && !resumo.acabou ? (
            <Text style={secundario}>
              Progresso: {resumo.contagem}{" "}
              {resumo.contagem === 1
                ? "avaliação em alvo diferente"
                : familia.unidade}
              {resumo.proximo
                ? ` de ${resumo.proximo.meta} para ${resumo.proximo.trofeu.nome}.`
                : "."}
            </Text>
          ) : null}

          {familia.tipo === "feriado" ? (
            <>
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
              >
                {resumo.degraus.map((degrau) => (
                  <View
                    key={degrau.trofeu.id}
                    accessibilityLabel={
                      degrau.conquistado
                        ? `${degrau.rotulo} conquistado`
                        : `${degrau.rotulo} ainda bloqueado`
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: degrau.conquistado
                        ? "#FFC107"
                        : cores.bordaSuave,
                      backgroundColor: degrau.conquistado
                        ? cores.fundoSecundario
                        : "transparent",
                    }}
                  >
                    {degrau.conquistado ? (
                      <Check size={14} color={cores.textoPrimario} />
                    ) : (
                      <Lock size={14} color={cores.textoSecundario} />
                    )}
                    <Text
                      style={{
                        color: cores.textoPrimario,
                        fontWeight: "800",
                        fontSize: 12,
                      }}
                    >
                      {degrau.rotulo}
                    </Text>
                  </View>
                ))}
              </View>
              {resumo.conquistados.map((degrau) => (
                <View
                  key={degrau.trofeu.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <Insignia trofeu={degrau.trofeu} conquistado tamanho={52} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[texto, { fontWeight: "800", fontSize: 13 }]}>
                      {degrau.trofeu.nome}
                    </Text>
                    <Text style={[secundario, { fontSize: 12 }]}>
                      Conquistado · {degrau.trofeu.xp} XP
                    </Text>
                  </View>
                  {botaoDestaque(degrau.trofeu)}
                </View>
              ))}
            </>
          ) : (
            resumo.degraus.map((degrau) => {
              const ehProximo =
                !resumo.acabou && resumo.proximo?.trofeu.id === degrau.trofeu.id;
              return (
                <View
                  key={degrau.trofeu.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    opacity: degrau.conquistado || ehProximo ? 1 : 0.65,
                  }}
                >
                  <Insignia
                    trofeu={degrau.trofeu}
                    conquistado={degrau.conquistado}
                    tamanho={52}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[texto, { fontWeight: "800", fontSize: 13 }]}>
                      {degrau.trofeu.nome}
                    </Text>
                    <Text style={[secundario, { fontSize: 12 }]}>
                      {degrau.rotulo} ·{" "}
                      {degrau.conquistado
                        ? "conquistado"
                        : ehProximo
                          ? familia.tipo === "colecao"
                            ? "completa a coleção"
                            : "próximo degrau"
                          : familia.tipo === "colecao"
                            ? "falta este modal"
                            : "bloqueado"}{" "}
                      · {degrau.trofeu.xp} XP
                    </Text>
                  </View>
                  {degrau.conquistado ? (
                    botaoDestaque(degrau.trofeu)
                  ) : (
                    <Lock size={16} color={cores.textoSecundario} />
                  )}
                </View>
              );
            })
          )}
        </View>
      );
    }

    const trofeu = item.trofeu!;
    const conquistado = conquistadosSet.has(trofeu.id);
    const oculto = trofeu.oculto && !conquistado;
    return (
      <View
        key={`detalhe-${item.chave}`}
        style={[card, { borderColor: "#FFC107", borderWidth: 2, gap: 10 }]}
      >
        <Text style={[texto, { fontSize: 16, fontWeight: "800" }]}>
          {trofeu.nome}
        </Text>
        <Text style={[secundario, { lineHeight: 20 }]}>
          {oculto
            ? "Tem algo escondido aqui. O nome é só uma pista, o resto você descobre usando o app."
            : trofeu.descricao}
        </Text>
        {!oculto ? (
          <Text style={secundario}>Como pegar: {trofeu.comoPegar}</Text>
        ) : null}
        {conquistado ? (
          <BotaoDemo secundario onPress={() => alternarDestaque(trofeu)}>
            {estado.destaque.includes(trofeu.id)
              ? "Tirar do destaque"
              : `Colocar no destaque (${estado.destaque.length}/${MAX_DESTAQUE})`}
          </BotaoDemo>
        ) : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Lock size={16} color={cores.textoSecundario} />
            <Text style={secundario}>
              Desbloqueia sozinho ao fazer a ação no app.
            </Text>
          </View>
        )}
      </View>
    );
  };

  // Linhas de dois: o detalhe aberto ocupa a linha seguinte inteira,
  // logo abaixo do par, sem empurrar o vizinho para uma linha sozinho.
  const linhas: ItemGrade[][] = [];
  for (let i = 0; i < itens.length; i += 2) {
    linhas.push(itens.slice(i, i + 2));
  }

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
    >
      <ScrollView
        contentContainerStyle={{
          padding: 18,
          paddingBottom: alturaTotalNavBar(insets.bottom) + 24,
          gap: 18,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Voltar para o perfil"
            onPress={() => router.back()}
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: cores.fundoCard,
              borderWidth: 1,
              borderColor: cores.bordaSuave,
            }}
          >
            <ChevronLeft size={24} color={cores.textoPrimario} />
          </PressablePadrao>
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              style={[texto, { fontSize: 26, fontWeight: "800", lineHeight: 32 }]}
            >
              Conquistas
            </Text>
            <Text style={secundario}>
              Troféus e XP salvos neste aparelho, ainda sem servidor.
            </Text>
          </View>
        </View>

        <View style={card}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "baseline",
            }}
          >
            <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
              Nível {nivel.atual.nivel} · {nivel.atual.titulo}
            </Text>
            <Text style={[texto, { fontWeight: "800" }]}>{xp} XP</Text>
          </View>
          <View
            accessibilityLabel={`Progresso de XP: ${Math.round(nivel.fracao * 100)} por cento`}
            style={{
              height: 12,
              borderRadius: 999,
              backgroundColor: cores.fundoSecundario,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                height: "100%",
                width: `${Math.round(nivel.fracao * 100)}%`,
                backgroundColor: "#FFC107",
                borderRadius: 999,
              }}
            />
          </View>
          <Text style={secundario}>
            {nivel.proximo
              ? `Faltam ${nivel.proximo.xpMinimo - xp} XP para ${nivel.proximo.titulo}.`
              : "Nível máximo. A cidade inteira conhece você."}
          </Text>

          <Text style={[texto, { fontSize: 16, fontWeight: "800" }]}>
            Destaque do perfil
          </Text>
          <View style={{ flexDirection: "row", gap: 12 }}>
            {[0, 1, 2].map((i) => {
              const id = estado.destaque[i];
              const trofeu = trofeus.find((t) => t.id === id);
              return (
                <View
                  key={i}
                  style={{ alignItems: "center", gap: 4, flex: 1, minWidth: 0 }}
                >
                  {trofeu ? (
                    <Insignia trofeu={trofeu} conquistado />
                  ) : (
                    <View
                      accessibilityLabel={`Espaço ${i + 1} do destaque vazio`}
                      style={{
                        width: 92,
                        height: 92,
                                  borderWidth: 1,
                        borderStyle: "dashed",
                        borderColor: cores.borda,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Star size={24} color={cores.textoSecundario} />
                    </View>
                  )}
                  <Text
                    numberOfLines={2}
                    style={[
                      secundario,
                      {
                        fontSize: 11,
                        lineHeight: 14,
                        minHeight: 28,
                        textAlign: "center",
                        alignSelf: "stretch",
                      },
                    ]}
                  >
                    {trofeu ? trofeu.nome : "Escolher troféu"}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={secundario}>
            Toque numa insígnia para girar. Selecione um troféu conquistado
            para colocar no destaque, até {MAX_DESTAQUE}.
          </Text>
        </View>

        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: "row",
            backgroundColor: cores.fundoSecundario,
            borderRadius: 999,
            padding: 4,
          }}
        >
          {ABAS.map((a) => {
            const ativa = aba === a.id;
            return (
              <PressablePadrao
                key={a.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: ativa }}
                onPress={() => {
                  setAba(a.id);
                  setSelecionadoId(null);
                }}
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 999,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: ativa ? "#FFC107" : "transparent",
                }}
              >
                <Text
                  style={{
                    fontWeight: "800",
                    fontSize: 13,
                    color: ativa
                      ? cores.textoSobrePrimario
                      : cores.textoPrimario,
                  }}
                >
                  {a.rotulo}
                </Text>
              </PressablePadrao>
            );
          })}
        </View>

        {aviso ? (
          <Text accessibilityLiveRegion="polite" style={secundario}>
            {aviso}
          </Text>
        ) : null}

        {itens.length === 0 ? (
          <View style={card}>
            <Text style={secundario}>
              {aba === "conquistados"
                ? "Nenhum troféu ainda. Veja os próximos: eles entram sozinhos quando você faz a ação de verdade no app."
                : "Nada por aqui nesta aba."}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {linhas.map((linha, indice) => (
              <View key={indice} style={{ gap: 12 }}>
                <View
                  style={{
                    flexDirection: "row",
                    gap: 12,
                    alignItems: "stretch",
                  }}
                >
                  {linha.map((item) => renderCard(item))}
                  {linha.length === 1 ? <View style={{ flex: 1 }} /> : null}
                </View>
                {linha
                  .filter((item) => item.chave === selecionadoId)
                  .map((item) => renderDetalhe(item))}
              </View>
            ))}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}
