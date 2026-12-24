import { alturaTotalNavBar } from "@/src/constants/navegacao";
import { GatewayFooter } from "../src/components/GatewayStatus";
import { useTutorial } from "@/src/components/tutorial/TutorialProvider";
import { useTema } from "@/src/hooks/useTema";
import React, { useEffect, useState, type ReactNode } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import Interruptor from "@/src/components/ui/Interruptor";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Hand,
  Keyboard,
  Map as MapIcon,
  MessageSquareWarning,
  Monitor,
  Moon,
  Palette,
  Radar,
  Sparkles,
  Sun,
  Volume2,
} from "lucide-react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import IndicadoresConfiguracao from "@/src/components/indicadoresConfiguracao";
import { AtualizacaoConfiguracao } from "@/src/components/AtualizacaoConfiguracao";
import { FormularioReporte } from "@/src/components/FormularioReporte";
import {
  carregarModoTecladoPesquisa,
  salvarModoTecladoPesquisa,
  carregarPreferenciasMapa,
  salvarPreferenciasMapa,
  type ModoTecladoPesquisa,
} from "@/src/services/storage";
import {
  PREFERENCIAS_MAPA_PADRAO,
  type PreferenciasMapa,
} from "@/src/constants/estilosMapa";

type Cores = ReturnType<typeof useTema>["cores"];
type Icone = React.ComponentType<{ size?: number; color?: string }>;

// Cabecalho de secao: rotulo curto em caixa alta e uma linha dizendo o
// que a secao resolve. Mesmo desenho nas quatro secoes da tela.
function TituloSecao({
  cores,
  titulo,
  descricao,
}: {
  cores: Cores;
  titulo: string;
  descricao: string;
}) {
  return (
    <View style={{ marginTop: 28, marginBottom: 10, paddingHorizontal: 2 }}>
      <Text
        accessibilityRole="header"
        style={{
          color: cores.textoDestaque,
          fontSize: 13,
          fontWeight: "800",
          letterSpacing: 1.4,
          textTransform: "uppercase",
        }}
      >
        {titulo}
      </Text>
      <Text
        style={{
          marginTop: 3,
          color: cores.textoSecundario,
          fontSize: 13,
          lineHeight: 18,
        }}
      >
        {descricao}
      </Text>
    </View>
  );
}

// Cartao agrupado da secao: as linhas vivem dentro dele, separadas por
// divisores finos, em vez de um cartao solto para cada preferencia.
function Cartao({ cores, children }: { cores: Cores; children: ReactNode }) {
  return (
    <View
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
        backgroundColor: cores.fundoCard,
        paddingHorizontal: 16,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}

// Linha de preferencia: icone em selo, titulo e descricao, com o
// controle logo abaixo ou a direita (acessorio). O divisor separa da
// linha anterior sem desenhar borda em volta de cada uma.
function Linha({
  cores,
  Icone: IconeLinha,
  titulo,
  descricao,
  acessorio,
  divisor = false,
  children,
}: {
  cores: Cores;
  Icone: Icone;
  titulo: string;
  descricao: string;
  acessorio?: ReactNode;
  divisor?: boolean;
  children?: ReactNode;
}) {
  return (
    <View
      style={{
        paddingVertical: 16,
        borderTopWidth: divisor ? 1 : 0,
        borderTopColor: cores.bordaSuave,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: cores.fundoPrimarioSuave,
            flexShrink: 0,
          }}
        >
          <IconeLinha size={20} color={cores.textoDestaque} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              color: cores.textoPrimario,
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            {titulo}
          </Text>
          <Text
            style={{
              marginTop: 2,
              color: cores.textoSecundario,
              fontSize: 13,
              lineHeight: 18,
            }}
          >
            {descricao}
          </Text>
        </View>
        {acessorio}
      </View>
      {children}
    </View>
  );
}

// Controle segmentado unico da tela: trilho cinza do tema, opcao ativa
// no amarelo da marca com check. Serve para tema, lateralidade,
// teclado e estilo do mapa sem cada um desenhar o seu.
function ControleSegmentado<T extends string>({
  cores,
  opcoes,
  valor,
  rotulo,
  altura = 48,
  comIcone = false,
  onEscolher,
}: {
  cores: Cores;
  opcoes: readonly { id: T; titulo: string; Icone?: Icone }[];
  valor: T;
  rotulo: (titulo: string) => string;
  altura?: number;
  comIcone?: boolean;
  onEscolher: (id: T) => void;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        marginTop: 14,
        flexDirection: "row",
        gap: 4,
        padding: 4,
        borderRadius: 16,
        backgroundColor: cores.fundoSecundario,
      }}
    >
      {opcoes.map((opcao) => {
        const selecionado = valor === opcao.id;
        const IconeOpcao = opcao.Icone;
        return (
          <PressablePadrao
            key={opcao.id}
            accessibilityRole="radio"
            accessibilityLabel={rotulo(opcao.titulo)}
            accessibilityState={{ selected: selecionado }}
            onPress={() => onEscolher(opcao.id)}
            style={{
              flex: 1,
              minHeight: altura,
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              paddingVertical: 8,
              paddingHorizontal: 6,
              borderRadius: 12,
              backgroundColor: selecionado
                ? cores.fundoPrimario
                : "transparent",
            }}
          >
            {selecionado && (
              <View
                pointerEvents="none"
                style={{ position: "absolute", top: 6, right: 6 }}
              >
                <Check size={14} color={cores.textoSobrePrimario} />
              </View>
            )}
            {comIcone && IconeOpcao ? (
              <IconeOpcao
                size={20}
                color={
                  selecionado ? cores.textoSobrePrimario : cores.iconeSecundario
                }
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                color: selecionado
                  ? cores.textoSobrePrimario
                  : cores.textoSecundario,
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              {opcao.titulo}
            </Text>
          </PressablePadrao>
        );
      })}
    </View>
  );
}

// Legenda curta embaixo de um controle, dizendo o efeito da escolha
// atual em linguagem direta.
function Legenda({ cores, children }: { cores: Cores; children: ReactNode }) {
  return (
    <Text
      style={{
        marginTop: 10,
        color: cores.textoSecundario,
        fontSize: 13,
        lineHeight: 18,
      }}
    >
      {children}
    </Text>
  );
}

const erroSalvar = () =>
  mostrarToast({
    tipo: "erro",
    titulo: "Não foi possível salvar",
    descricao: "Tente novamente.",
  });

const Configuracao = () => {
  const tutorial = useTutorial();
  const insets = useSafeAreaInsets();
  const [tutorialAberto, setTutorialAberto] = useState(false);
  const [reporteAberto, setReporteAberto] = useState(false);
  const [modoTeclado, setModoTeclado] =
    useState<ModoTecladoPesquisa>("noponto");
  useEffect(() => {
    carregarModoTecladoPesquisa().then(setModoTeclado);
  }, []);
  const [preferenciasMapa, setPreferenciasMapa] =
    useState<PreferenciasMapa>(PREFERENCIAS_MAPA_PADRAO);
  useEffect(() => {
    carregarPreferenciasMapa().then(setPreferenciasMapa);
  }, []);
  const atualizarMapa = (mudanca: Partial<PreferenciasMapa>) => {
    const proximas = { ...preferenciasMapa, ...mudanca };
    setPreferenciasMapa(proximas);
    void salvarPreferenciasMapa(proximas).catch(erroSalvar);
  };
  const escolherTeclado = (modo: ModoTecladoPesquisa) => {
    setModoTeclado(modo);
    void salvarModoTecladoPesquisa(modo).catch(erroSalvar);
  };
  const {
    temaAtual,
    preferenciaTema,
    definirPreferenciaTema,
    preferenciaLateralidade,
    definirPreferenciaLateralidade,
    cores,
    animacaoAbertura,
    carregandoAbertura,
    salvandoAbertura,
    definirAnimacaoAbertura,
  } = useTema();

  const resumoTemaAtual =
    temaAtual === "escuro" ? "modo escuro ativo" : "modo claro ativo";

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: alturaTotalNavBar(insets.bottom) + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text
          accessibilityRole="header"
          style={{
            color: cores.textoPrimario,
            fontSize: 30,
            fontWeight: "800",
          }}
        >
          Configurações
        </Text>
        <Text
          style={{
            marginTop: 4,
            color: cores.textoSecundario,
            fontSize: 15,
            lineHeight: 21,
          }}
        >
          Tema, mapa, ajuda e atualizações em um só lugar.
        </Text>

        <TituloSecao
          cores={cores}
          titulo="Aparência"
          descricao="Como o app se apresenta e responde ao seu uso."
        />
        <Cartao cores={cores}>
          <Linha
            cores={cores}
            Icone={Palette}
            titulo="Tema"
            descricao="Escolha como o app define o tema."
          >
            <ControleSegmentado
              cores={cores}
              altura={64}
              comIcone
              valor={preferenciaTema}
              rotulo={(titulo) => `Tema ${titulo.toLowerCase()}`}
              opcoes={[
                { id: "sistema", titulo: "Sistema", Icone: Monitor },
                { id: "claro", titulo: "Claro", Icone: Sun },
                { id: "escuro", titulo: "Escuro", Icone: Moon },
              ]}
              onEscolher={(id) => {
                void definirPreferenciaTema(id).catch(erroSalvar);
              }}
            />
            <Legenda cores={cores}>
              {preferenciaTema === "sistema"
                ? `Seguindo o sistema: ${resumoTemaAtual}.`
                : `Tema manual: ${resumoTemaAtual}.`}
            </Legenda>
          </Linha>

          <Linha
            cores={cores}
            divisor
            Icone={Hand}
            titulo="Lateralidade"
            descricao="Define o lado dos controles do mapa."
          >
            <ControleSegmentado
              cores={cores}
              valor={preferenciaLateralidade}
              rotulo={(titulo) =>
                `Usar controles no lado ${titulo.toLowerCase()}`
              }
              opcoes={[
                { id: "canhoto", titulo: "Canhoto" },
                { id: "destro", titulo: "Destro" },
              ]}
              onEscolher={(id) => {
                void definirPreferenciaLateralidade(id).catch(erroSalvar);
              }}
            />
          </Linha>

          <Linha
            cores={cores}
            divisor
            Icone={Keyboard}
            titulo="Teclado de pesquisa"
            descricao="Escolha como digitar nas buscas do mapa."
          >
            <ControleSegmentado
              cores={cores}
              valor={modoTeclado}
              rotulo={(titulo) => `Teclado de pesquisa: ${titulo}`}
              opcoes={[
                { id: "noponto", titulo: "NoPonto" },
                { id: "sistema", titulo: "Do sistema" },
              ]}
              onEscolher={escolherTeclado}
            />
            <Legenda cores={cores}>
              {modoTeclado === "noponto"
                ? "Teclas integradas à busca, sem abrir o teclado do aparelho."
                : "Usa o teclado instalado no aparelho, como Gboard ou SwiftKey."}
            </Legenda>
          </Linha>

          <Linha
            cores={cores}
            divisor
            Icone={Sparkles}
            titulo="Animação de abertura"
            descricao="Exibir animação ao iniciar o aplicativo. Válido na próxima inicialização."
            acessorio={
              <Interruptor
                compacto
                valor={animacaoAbertura}
                desabilitado={carregandoAbertura || salvandoAbertura}
                rotulo="Animação de abertura"
                dica="Exibir animação ao iniciar o aplicativo. Válido na próxima inicialização."
                onAlternar={(ativada) => {
                  void definirAnimacaoAbertura(ativada)
                    .then(() => {
                      mostrarToast({
                        tipo: ativada ? "sucesso" : "neutro",
                        titulo: ativada
                          ? "Animação de abertura ativada"
                          : "Animação de abertura desativada",
                        descricao: "Vale na próxima abertura do app.",
                      });
                    })
                    .catch((error) => {
                      console.warn(
                        "Erro ao salvar animação de abertura:",
                        error,
                      );
                      mostrarToast({
                        tipo: "erro",
                        titulo: "Não foi possível salvar",
                        descricao: "Tente alterar a opção novamente.",
                      });
                    });
                }}
              />
            }
          />
        </Cartao>

        <TituloSecao
          cores={cores}
          titulo="Mapa"
          descricao="Estilo, camadas e veículos, aplicados na hora."
        />
        <Cartao cores={cores}>
          <Linha
            cores={cores}
            Icone={MapIcon}
            titulo="Estilo do mapa"
            descricao="Estilo e camadas do mapa, aplicados na hora."
          >
            <ControleSegmentado
              cores={cores}
              valor={preferenciasMapa.estilo}
              rotulo={(titulo) => `Estilo do mapa: ${titulo}`}
              opcoes={[
                { id: "padrao", titulo: "Padrão" },
                { id: "minimalista", titulo: "Minimalista" },
              ]}
              onEscolher={(estilo) => atualizarMapa({ estilo })}
            />
            <Legenda cores={cores}>
              {preferenciasMapa.estilo === "minimalista"
                ? "Claro mais limpo, com menos cor. No tema escuro o mapa continua o mesmo."
                : "Claro colorido, como hoje. No tema escuro o mapa continua o mesmo."}
            </Legenda>
          </Linha>

          {(
            [
              {
                chave: "rotulos",
                titulo: "Nomes de ruas e bairros",
                descricao: "Rótulos do mapa nos dois temas.",
              },
              {
                chave: "pontosInteresse",
                titulo: "Pontos de interesse",
                descricao: "Lugares como parques, escolas e hospitais.",
              },
            ] as const
          ).map((item) => (
            <PressablePadrao
              key={item.chave}
              accessibilityRole="switch"
              accessibilityLabel={item.titulo}
              accessibilityState={{ checked: preferenciasMapa[item.chave] }}
              onPress={() =>
                atualizarMapa({ [item.chave]: !preferenciasMapa[item.chave] })
              }
              semEscala
              style={{
                minHeight: 64,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: 1,
                borderTopColor: cores.bordaSuave,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{
                    color: cores.textoPrimario,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  {item.titulo}
                </Text>
                <Text
                  style={{
                    marginTop: 2,
                    color: cores.textoSecundario,
                    fontSize: 13,
                    lineHeight: 18,
                  }}
                >
                  {item.descricao}
                </Text>
              </View>
              <Interruptor
                somenteVisual
                compacto
                valor={preferenciasMapa[item.chave]}
                rotulo={item.titulo}
              />
            </PressablePadrao>
          ))}

          <View
            style={{
              paddingVertical: 16,
              borderTopWidth: 1,
              borderTopColor: cores.bordaSuave,
            }}
          >
            <Text
              style={{
                color: cores.textoPrimario,
                fontSize: 15,
                fontWeight: "700",
              }}
            >
              Créditos do mapa
            </Text>
            <Text
              style={{
                marginTop: 3,
                color: cores.textoSecundario,
                fontSize: 13,
                lineHeight: 18,
              }}
            >
              Mapa base da CARTO sobre dados do OpenStreetMap. A linha curta
              na parte inferior do mapa é exigida pelos termos da CARTO.
            </Text>
            {(
              [
                {
                  titulo: "© OpenStreetMap contributors",
                  descricao: "Dados sob a Open Database License (ODbL).",
                  url: "https://www.openstreetmap.org/copyright",
                  rotulo: "Abrir créditos e licença do OpenStreetMap",
                },
                {
                  titulo: "© CARTO",
                  descricao: "Estilos Voyager, Positron e Dark Matter.",
                  url: "https://carto.com/attribution/",
                  rotulo: "Abrir créditos da CARTO",
                },
              ] as const
            ).map((credito) => (
              <PressablePadrao
                key={credito.url}
                accessibilityRole="link"
                accessibilityLabel={credito.rotulo}
                semEscala
                onPress={() => {
                  void Linking.openURL(credito.url).catch(() =>
                    mostrarToast({
                      tipo: "erro",
                      titulo: "Não foi possível abrir o link",
                      descricao: "Tente novamente em instantes.",
                    }),
                  );
                }}
                style={{
                  minHeight: 52,
                  marginTop: 6,
                  paddingVertical: 8,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      color: cores.textoPrimario,
                      fontSize: 14,
                      fontWeight: "600",
                      textDecorationLine: "underline",
                    }}
                  >
                    {credito.titulo}
                  </Text>
                  <Text
                    style={{
                      marginTop: 1,
                      color: cores.textoSecundario,
                      fontSize: 13,
                      lineHeight: 18,
                    }}
                  >
                    {credito.descricao}
                  </Text>
                </View>
                <ArrowRight size={16} color={cores.iconeSecundario} />
              </PressablePadrao>
            ))}
          </View>
        </Cartao>
        <IndicadoresConfiguracao />

        <TituloSecao
          cores={cores}
          titulo="Ajuda"
          descricao="Aprenda a aproveitar o NoPonto e fale com a gente."
        />
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Primeiros passos, etapas do tutorial"
          accessibilityState={{ expanded: tutorialAberto }}
          onPress={() => setTutorialAberto(!tutorialAberto)}
          semEscala
          style={{
            padding: 16,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoCard,
          }}
        >
          <View
            style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: cores.fundoPrimarioSuave,
                flexShrink: 0,
              }}
            >
              <BookOpen size={22} color={cores.textoDestaque} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 16,
                  fontWeight: "700",
                }}
              >
                Primeiros passos
              </Text>
              <Text
                style={{
                  color: cores.textoSecundario,
                  fontSize: 13,
                  lineHeight: 18,
                }}
              >
                Conheça a busca, o mapa e os recursos do NoPonto.
              </Text>
              <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
                Sete capítulos · no seu ritmo
              </Text>
            </View>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: cores.fundoSecundario,
                flexShrink: 0,
              }}
            >
              {tutorialAberto ? (
                <ChevronUp size={18} color={cores.iconeSecundario} />
              ) : (
                <ChevronDown size={18} color={cores.iconeSecundario} />
              )}
            </View>
          </View>
        </PressablePadrao>
        {tutorialAberto && (
          <View style={{ marginTop: 8, gap: 8 }}>
            {(
              [
                { id: 1, title: "Buscar e visualizar linhas" },
                { id: 2, title: "Veículos em tempo real" },
                { id: 3, title: "Paradas, estações e terminais" },
                { id: 4, title: "Suas linhas, do seu jeito" },
                { id: 5, title: "Radar de Espera, notificações e voz" },
                { id: 6, title: "Conhecendo outros transportes" },
                {
                  id: 7,
                  title: "Radar Programado, feedback, Rotinas e Perfil",
                },
              ] as const
            ).map((chapter) => (
              <PressablePadrao
                key={chapter.id}
                accessibilityRole="button"
                onPress={() => tutorial.replay(chapter.id)}
                semEscala
                style={{
                  minHeight: 54,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: cores.bordaSuave,
                  backgroundColor: cores.fundoCard,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: cores.fundoSecundario,
                    flexShrink: 0,
                  }}
                >
                  <Text
                    style={{
                      color: cores.textoPrimario,
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                  >
                    {chapter.id}
                  </Text>
                </View>
                <Text
                  style={{
                    color: cores.textoPrimario,
                    fontSize: 14,
                    lineHeight: 19,
                    flex: 1,
                  }}
                >
                  {chapter.title}
                </Text>
                <ArrowRight size={16} color={cores.textoSecundario} />
              </PressablePadrao>
            ))}
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(
                [
                  { id: "5A", title: "Radar", Icon: Radar },
                  { id: "5B", title: "Notificações", Icon: Bell },
                  { id: "5C", title: "Voz", Icon: Volume2 },
                ] as const
              ).map(({ id, title, Icon }) => (
                <PressablePadrao
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={`Tutorial: ${title}`}
                  onPress={() => tutorial.replay(5, id)}
                  style={{
                    flex: 1,
                    minHeight: 56,
                    paddingVertical: 10,
                    paddingHorizontal: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: cores.bordaSuave,
                    backgroundColor: cores.fundoCard,
                  }}
                >
                  <Icon size={18} color={cores.iconeSecundario} />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: cores.textoPrimario,
                      fontSize: 12,
                      fontWeight: "600",
                    }}
                  >
                    {title}
                  </Text>
                </PressablePadrao>
              ))}
            </View>
          </View>
        )}
        <PressablePadrao
          accessibilityRole="button"
          onPress={() => tutorial.replay()}
          style={{
            marginTop: 10,
            minHeight: 52,
            paddingHorizontal: 16,
            paddingVertical: 12,
            gap: 8,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 16,
            backgroundColor: cores.fundoPrimario,
          }}
        >
          <Text
            style={{
              color: cores.textoSobrePrimario,
              fontSize: 15,
              fontWeight: "800",
            }}
          >
            Assistir tutorial completo
          </Text>
          <ArrowRight size={17} color={cores.textoSobrePrimario} />
        </PressablePadrao>
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Reportar problema"
          onPress={() => setReporteAberto(true)}
          semEscala
          style={{
            marginTop: 10,
            padding: 16,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoCard,
          }}
        >
          <View
            style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: cores.fundoPrimarioSuave,
                flexShrink: 0,
              }}
            >
              <MessageSquareWarning size={22} color={cores.textoDestaque} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 16,
                  fontWeight: "700",
                }}
              >
                Reportar problema
              </Text>
              <Text
                style={{
                  color: cores.textoSecundario,
                  fontSize: 13,
                  lineHeight: 18,
                }}
              >
                Algo não funcionou? Conte pra gente direto pelo app.
              </Text>
            </View>
            <ArrowRight size={18} color={cores.iconeSecundario} />
          </View>
        </PressablePadrao>

        <TituloSecao
          cores={cores}
          titulo="Atualização e sobre"
          descricao="Versão instalada, novidades e créditos do NoPonto."
        />
        <AtualizacaoConfiguracao />
        <GatewayFooter />
        <FormularioReporte
          visivel={reporteAberto}
          aoFechar={() => setReporteAberto(false)}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

export default Configuracao;
