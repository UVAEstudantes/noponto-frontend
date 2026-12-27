import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BlurView } from "expo-blur";
import { Check, ChevronLeft, Lock, Star, Trophy, X } from "lucide-react-native";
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
import {
  InsigniaArte,
  useSincronizacaoConquistas,
} from "./ResumoConquistas";
import {
  carregarRaridadesConquistas,
  sincronizarConquistasConta,
} from "./sincronizarConquistas";
import { textoRaridade } from "@/src/services/conquistasConta";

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
// Na grade ela nao e interativa (interativa=false): o toque no card
// abre o modal de detalhes, onde a insignia volta a girar.
function Insignia({
  trofeu,
  conquistado,
  tamanho = 92,
  interativa = true,
  raridadeTexto = "raridade ainda medindo",
}: {
  trofeu: Trofeu;
  conquistado: boolean;
  tamanho?: number;
  interativa?: boolean;
  // Raridade real do servidor quando ja mede; antes disso, o
  // "ainda medindo" honesto.
  raridadeTexto?: string;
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

  const faces = (
    <>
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
        // Verso proporcional ao tamanho da insignia: nas pequenas
        // (52 dp dos degraus de familia) a fonte fixa de antes
        // estourava o quadrado e quebrava XP e raridade. XP fica
        // numa linha encolhendo se precisar; a raridade quebra em
        // ate duas linhas curtas, sem sair do verso.
        <View
          style={{
            width: tamanho * 0.92,
            height: tamanho * 0.92,
            borderRadius: Math.max(10, tamanho * 0.2),
            borderWidth: tamanho < 70 ? 2 : 3,
            borderColor: "#FFC107",
            backgroundColor: cores.fundoCard,
            alignItems: "center",
            justifyContent: "center",
            padding: Math.max(3, tamanho * 0.06),
            gap: 2,
          }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{
              color: cores.textoPrimario,
              fontSize: Math.min(17, Math.max(9, tamanho * 0.17)),
              lineHeight: Math.min(21, Math.max(11, tamanho * 0.21)),
              fontWeight: "800",
              textAlign: "center",
              alignSelf: "stretch",
            }}
          >
            {trofeu.oculto && !conquistado ? "??? XP" : `${trofeu.xp} XP`}
          </Text>
          <Text
            numberOfLines={2}
            style={{
              color: cores.textoSecundario,
              fontSize: Math.min(11, Math.max(7.5, tamanho * 0.11)),
              lineHeight: Math.min(14, Math.max(9.5, tamanho * 0.14)),
              textAlign: "center",
              alignSelf: "stretch",
            }}
          >
            {raridadeTexto}
          </Text>
        </View>,
        costas,
      )}
    </>
  );

  if (!interativa) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: tamanho, height: tamanho }}
      >
        {faces}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nomeVisivel}. Toque para girar a insígnia.`}
      onPress={alternar}
      style={{ width: tamanho, height: tamanho }}
    >
      {faces}
    </Pressable>
  );
}

export default function ConquistasTela() {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const reduzido = useMovimentoReduzido();
  const insets = useSafeAreaInsets();
  const [estado, setEstado] = useState<EstadoConquistas>(
    estadoConquistasAtual,
  );
  const [aba, setAba] = useState<Aba>("conquistados");
  // Item aberto no modal de detalhes (null = fechado). Guarda o item,
  // nao so a chave: o conteudo e recalculado do estado a cada render,
  // entao destaque/progresso atualizam dentro do modal aberto.
  const [selecionado, setSelecionado] = useState<ItemGrade | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const sincronizacao = useSincronizacaoConquistas();
  const raridadeDe = useCallback(
    (id: string) => textoRaridade(sincronizacao.raridadePorId[id]),
    [sincronizacao.raridadePorId],
  );

  useEffect(() => {
    let ativo = true;
    const atualizar = () => {
      if (ativo) setEstado(estadoConquistasAtual());
    };
    const desassinar = assinarEstadoConquistas(atualizar);
    // Abrir as conquistas reconhece o que ja e verdade neste
    // aparelho (conta logada, favorita, Radar ativo); o resto entra
    // sozinho quando a acao real acontece, sem registro manual.
    void reconciliarConquistas()
      .then(() => sincronizarConquistasConta())
      .then(atualizar);
    void carregarEstadoConquistas().then(atualizar);
    // Raridade do catalogo inteiro (publica, sem login): tambem
    // nas ainda nao desbloqueadas. Falha mantem "ainda medindo".
    void carregarRaridadesConquistas();
    return () => {
      ativo = false;
      desassinar();
    };
  }, []);

  const persistir = useCallback((novo: EstadoConquistas) => {
    setEstado(novo);
    // Mudar o destaque salva aqui e sincroniza com a conta; sem
    // conta ou offline, a escolha fica local e vai na proxima
    // sincronizacao (ela difere da base confirmada).
    void salvarEstadoConquistas(novo)
      .then(() => sincronizarConquistasConta())
      .catch(() => setAviso("Não deu para salvar neste aparelho."));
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

  // Card da grade: so insignia e nome, altura fixa igual para todos
  // (insignia 92 + nome em ate 2 linhas + padding/gap do card). Nada
  // de XP, progresso ou texto longo aqui: isso vive no modal, entao
  // nome grande nao estica mais o card nem quebra a linha.
  // Tocar no card inteiro abre os detalhes por cima da tela.
  const ALTURA_CARD_GRADE = 172;
  const renderCard = (item: ItemGrade) => {
    const familia = item.familia;
    const resumo = familia ? resumoFamilia(familia) : null;
    const trofeu = familia ? resumo!.representante : item.trofeu!;
    const nome = familia ? familia.nome : trofeu.nome;
    const conquistado = familia
      ? resumo!.conquistados.length > 0
      : conquistadosSet.has(trofeu.id);
    const oculto = !conquistado && !!(familia ? familia.oculto : trofeu.oculto);
    const rotuloAcessivel = familia
      ? `${nome}. ${resumo!.nivelTexto}. Toque para ver os detalhes.`
      : oculto
        ? `${nome}. Troféu oculto. Toque para ver os detalhes.`
        : `${nome}. ${conquistado ? "Conquistado" : "Ainda não conquistado"}, ${trofeu.xp} XP. Toque para ver os detalhes.`;
    return (
      <Pressable
        key={item.chave}
        accessibilityRole="button"
        accessibilityLabel={rotuloAcessivel}
        android_ripple={{ color: "rgba(127,127,127,.18)" }}
        onPress={() => {
          setAviso(null);
          setSelecionado(item);
        }}
        style={[
          card,
          {
            flex: 1,
            height: ALTURA_CARD_GRADE,
            alignItems: "center",
            justifyContent: "flex-start",
          },
        ]}
      >
        <Insignia trofeu={trofeu} conquistado={conquistado} interativa={false} />
        <Text
          numberOfLines={2}
          style={[
            texto,
            {
              fontWeight: "800",
              textAlign: "center",
              fontSize: 14,
              lineHeight: 18,
              minHeight: 36,
              alignSelf: "stretch",
            },
          ]}
        >
          {nome}
        </Text>
      </Pressable>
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

  // Conteudo completo do modal de detalhes: tudo que saiu da grade
  // (nivel, barra, quanto falta, degraus/anos, XP, descricao, como
  // pegar e destaque) mora aqui, sem apertar os cards da lista.
  // O titulo e o botao fechar ficam no cabecalho fixo do modal.
  const renderConteudoModal = (item: ItemGrade) => {
    if (item.familia) {
      const familia = item.familia;
      const resumo = resumoFamilia(familia);
      const feriadoOculto =
        familia.tipo === "feriado" && resumo.conquistados.length === 0;
      return (
        <>
          <View style={{ alignItems: "center", gap: 6 }}>
            <Insignia
              trofeu={resumo.representante}
              conquistado={resumo.conquistados.length > 0}
              tamanho={110}
              raridadeTexto={raridadeDe(resumo.representante.id)}
            />
            <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
              Toque na insígnia para girar e ver XP e raridade.
            </Text>
          </View>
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
          {resumo.conquistados.length > 0 ? (
            <Text style={secundario}>
              {resumo.xpConquistado} XP já conquistados aqui
            </Text>
          ) : null}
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
                  <Insignia
                    trofeu={degrau.trofeu}
                    conquistado
                    tamanho={52}
                    raridadeTexto={raridadeDe(degrau.trofeu.id)}
                  />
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
                    raridadeTexto={raridadeDe(degrau.trofeu.id)}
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
        </>
      );
    }

    const trofeu = item.trofeu!;
    const conquistado = conquistadosSet.has(trofeu.id);
    const oculto = trofeu.oculto && !conquistado;
    return (
      <>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Insignia
            trofeu={trofeu}
            conquistado={conquistado}
            tamanho={110}
            raridadeTexto={raridadeDe(trofeu.id)}
          />
          <Text style={[secundario, { fontSize: 12, textAlign: "center" }]}>
            Toque na insígnia para girar e ver XP e raridade.
          </Text>
        </View>
        <Text style={[secundario, { textAlign: "center" }]}>
          {oculto
            ? "Troféu oculto · ??? XP"
            : `${trofeu.xp} XP · ${raridadeDe(trofeu.id)}${conquistado ? " · conquistado" : ""}`}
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
      </>
    );
  };

  // Linhas de dois cards basicos; o detalhe nao entra mais na lista,
  // abre por cima no modal, entao a grade nunca muda de altura.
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
              {sincronizacao.status === "sincronizado"
                ? "Troféus, XP, nível e destaque guardados na sua conta."
                : sincronizacao.status === "sincronizando"
                  ? "Sincronizando troféus e XP com a sua conta…"
                  : sincronizacao.status === "sem-conta"
                    ? "Troféus e XP salvos neste aparelho. Entre na conta para guardar na conta e levar para outro aparelho."
                    : "Troféus e XP salvos neste aparelho; a sincronização com a conta tenta de novo ao abrir o Perfil ou ganhar uma conquista."}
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
                    <Insignia
                      trofeu={trofeu}
                      conquistado
                      raridadeTexto={raridadeDe(trofeu.id)}
                    />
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
            Toque numa insígnia do destaque para girar. Na grade, toque
            num card para ver os detalhes e colocar no destaque, até{" "}
            {MAX_DESTAQUE}.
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
                  setSelecionado(null);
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

        {aviso && !selecionado ? (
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
              <View
                key={indice}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "stretch",
                }}
              >
                {linha.map((item) => renderCard(item))}
                {linha.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>
        )}

      </ScrollView>

      {/* Detalhes por cima da tela: fundo desfocado e escurecido, card
          central rolavel. Fecha tocando fora, no X ou no voltar do
          Android (onRequestClose). */}
      <Modal
        visible={selecionado !== null}
        transparent
        animationType={reduzido ? "none" : "fade"}
        statusBarTranslucent
        onRequestClose={() => setSelecionado(null)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            paddingHorizontal: 18,
            paddingTop: insets.top + 18,
            paddingBottom: insets.bottom + 18,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar detalhes"
            onPress={() => setSelecionado(null)}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          >
            <BlurView
              intensity={escuro ? 40 : 55}
              tint={escuro ? "dark" : "light"}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            />
            {/* Fallback/ reforco: mesmo onde o blur nao pega (Android
                antigo), o fundo fica escurecido e sem foco. */}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: escuro
                  ? "rgba(0,0,0,.55)"
                  : "rgba(0,0,0,.38)",
              }}
            />
          </Pressable>

          {selecionado ? (
            <View
              accessibilityViewIsModal
              style={{
                width: "100%",
                maxWidth: 520,
                alignSelf: "center",
                maxHeight: "100%",
                backgroundColor: cores.fundoPainel,
                borderRadius: 24,
                borderWidth: 2,
                borderColor: "#FFC107",
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingLeft: 18,
                  paddingRight: 6,
                  paddingVertical: 8,
                  borderBottomWidth: 1,
                  borderColor: cores.bordaSuave,
                }}
              >
                <Text
                  accessibilityRole="header"
                  numberOfLines={2}
                  style={[
                    texto,
                    { fontSize: 19, fontWeight: "800", flex: 1, lineHeight: 24 },
                  ]}
                >
                  {selecionado.familia
                    ? selecionado.familia.nome
                    : selecionado.trofeu!.nome}
                </Text>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Fechar detalhes"
                  onPress={() => setSelecionado(null)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 999,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: cores.fundoSecundario,
                  }}
                >
                  <X size={22} color={cores.textoPrimario} />
                </PressablePadrao>
              </View>
              <ScrollView
                style={{ flexShrink: 1 }}
                contentContainerStyle={{ padding: 18, gap: 12 }}
              >
                {aviso ? (
                  <Text accessibilityLiveRegion="polite" style={secundario}>
                    {aviso}
                  </Text>
                ) : null}
                {renderConteudoModal(selecionado)}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}
