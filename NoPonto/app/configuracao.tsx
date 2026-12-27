import { alturaTotalNavBar } from "@/src/constants/navegacao";
import { GatewayFooter } from "../src/components/GatewayStatus";
import { useTutorial } from "@/src/components/tutorial/TutorialProvider";
import { useTema } from "@/src/hooks/useTema";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";
import CheckSelecao from "@/src/components/ui/CheckSelecao";
import Interruptor from "@/src/components/ui/Interruptor";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import {
  reconciliarConquistas,
  registrarAcaoConquista,
} from "@/src/features/conquistas/acoesConquistas";
import {
  CartaoNoPontoCompartilhavel,
  compartilharNoPonto,
  PreviaCartaoNoPonto,
} from "@/src/features/perfil/compartilharPerfil";
import {
  ControlePuxarParaAtualizar,
  usePuxarParaAtualizar,
} from "@/src/components/ui/PuxarParaAtualizar";
import { avisarMudancaSessaoConta } from "@/src/features/perfil/sessaoContaEventos";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import {
  ArrowRight,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Copyright,
  ExternalLink,
  Hand,
  Keyboard,
  Map as MapIcon,
  MapPin,
  MessageSquareWarning,
  Monitor,
  Moon,
  Palette,
  Radar,
  Share2,
  Sparkles,
  Sun,
  Type,
  Volume2,
} from "lucide-react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import IndicadoresConfiguracao from "@/src/components/indicadoresConfiguracao";
import ContaPerfil from "@/src/features/perfil/ContaPerfil";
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

// Botao "?" de ajuda, mesmo desenho do card de chegada e da
// frequencia: icone discreto ao lado do titulo que abre a explicacao
// longa, para a tela ficar so com titulo e apoio curtissimo.
function BotaoAjuda({
  cores,
  rotulo,
  aberto,
  onAlternar,
}: {
  cores: Cores;
  rotulo: string;
  aberto: boolean;
  onAlternar: () => void;
}) {
  return (
    <PressablePadrao
      semEscala
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ expanded: aberto }}
      onPress={onAlternar}
      hitSlop={10}
      style={{
        width: 32,
        height: 32,
        marginLeft: -4,
        marginTop: -5,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <CircleHelp
        size={17}
        color={aberto ? cores.textoDestaque : cores.textoSecundario}
      />
    </PressablePadrao>
  );
}

// Caixa da explicacao aberta pelo "?": mesmo fundo e texto dos demais
// cards de ajuda do app, alinhada a esquerda do conteudo do cartao e
// ocupando a largura util, sem indentar apos o icone.
function CaixaAjuda({
  cores,
  children,
}: {
  cores: Cores;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        marginTop: 10,
        padding: 12,
        borderRadius: 12,
        backgroundColor: cores.fundoSecundario,
      }}
    >
      <Text
        style={{ fontSize: 12, lineHeight: 17, color: cores.textoPrimario }}
      >
        {children}
      </Text>
    </View>
  );
}

// Linha de preferencia: icone em selo, titulo e descricao, com o
// controle logo abaixo ou a direita (acessorio). O divisor separa da
// linha anterior sem desenhar borda em volta de cada uma. Com ajuda, a
// explicacao longa fica atras do "?" ao lado do titulo.
function Linha({
  cores,
  Icone: IconeLinha,
  titulo,
  descricao,
  ajuda,
  acessorio,
  divisor = false,
  children,
}: {
  cores: Cores;
  Icone: Icone;
  titulo: string;
  descricao?: string;
  ajuda?: { rotulo: string; texto: string };
  acessorio?: ReactNode;
  divisor?: boolean;
  children?: ReactNode;
}) {
  const [ajudaAberta, setAjudaAberta] = useState(false);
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
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <Text
              style={{
                color: cores.textoPrimario,
                fontSize: 16,
                lineHeight: 21,
                fontWeight: "700",
                flexShrink: 1,
              }}
            >
              {titulo}
            </Text>
            {ajuda ? (
              <BotaoAjuda
                cores={cores}
                rotulo={ajuda.rotulo}
                aberto={ajudaAberta}
                onAlternar={() => setAjudaAberta(!ajudaAberta)}
              />
            ) : null}
          </View>
          {descricao ? (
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
          ) : null}
        </View>
        {acessorio}
      </View>
      {ajuda && ajudaAberta ? (
        <CaixaAjuda cores={cores}>{ajuda.texto}</CaixaAjuda>
      ) : null}
      {children}
    </View>
  );
}

// Controle segmentado unico da tela: trilho cinza do tema e a selecao
// indicada so pelo fundo amarelo da marca, sem check. Serve para tema,
// lateralidade e teclado sem cada um desenhar o seu; o estilo do mapa
// usa previa. O amarelo e um indicador absoluto atras das opcoes que
// desliza ate a escolhida com spring leve; o trilho recorta o excesso
// (overflow hidden) e a posicao e limitada as bordas, entao o efeito
// elastico nunca sai do componente.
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
  const movimentoReduzido = useMovimentoReduzido();
  const [larguraTrilho, setLarguraTrilho] = useState(0);
  const quantidade = opcoes.length;
  // Padding de 4 e gap de 4 entre opcoes, iguais ao desenho do trilho.
  const larguraOpcao =
    larguraTrilho > 0
      ? (larguraTrilho - 8 - 4 * (quantidade - 1)) / quantidade
      : 0;
  const indiceSelecionado = Math.max(
    0,
    opcoes.findIndex((opcao) => opcao.id === valor),
  );
  const destino = 4 + indiceSelecionado * (larguraOpcao + 4);
  const posicaoIndicador = useSharedValue(0);
  const indicadorPosicionado = useRef(false);

  useEffect(() => {
    if (larguraOpcao <= 0) return;
    // Primeira medida e movimento reduzido: posiciona direto, sem
    // deslizar a partir da borda ao abrir a tela.
    if (!indicadorPosicionado.current || movimentoReduzido) {
      indicadorPosicionado.current = true;
      posicaoIndicador.value = destino;
      return;
    }
    posicaoIndicador.value = withSpring(destino, {
      damping: 14,
      stiffness: 200,
      mass: 0.5,
    });
  }, [destino, larguraOpcao, movimentoReduzido, posicaoIndicador]);

  const estiloIndicador = useAnimatedStyle(
    () => ({
      transform: [
        {
          // Overshoot contido: o indicador para na borda interna do
          // trilho em vez de passar dela.
          translateX: Math.min(
            Math.max(posicaoIndicador.value, 4),
            Math.max(4, larguraTrilho - 4 - larguraOpcao),
          ),
        },
      ],
    }),
    [larguraTrilho, larguraOpcao],
  );

  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(evento) =>
        setLarguraTrilho(evento.nativeEvent.layout.width)
      }
      style={{
        marginTop: 14,
        flexDirection: "row",
        gap: 4,
        padding: 4,
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: cores.fundoSecundario,
      }}
    >
      {larguraOpcao > 0 ? (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[
            {
              position: "absolute",
              top: 4,
              bottom: 4,
              left: 0,
              width: larguraOpcao,
              borderRadius: 12,
              backgroundColor: cores.fundoPrimario,
            },
            estiloIndicador,
          ]}
        />
      ) : null}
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
              // Fundo transparente: quem pinta a selecao e o indicador
              // amarelo atras das opcoes.
              backgroundColor: "transparent",
            }}
          >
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

// Miniatura do estilo do mapa desenhada em codigo, sem imagem externa:
// agua, parque, vias e rotulos simulados nas cores aproximadas dos
// tiles CARTO (Voyager colorido, Positron limpo). No tema escuro os
// dois estilos usam o mesmo Dark Matter, entao as previas sao iguais
// de proposito e a ajuda do "?" explica.
function PreviaEstiloMapa({
  cores,
  estilo,
  escuro,
}: {
  cores: Cores;
  estilo: PreferenciasMapa["estilo"];
  escuro: boolean;
}) {
  const paleta = escuro
    ? {
        fundo: "#26292D",
        quadra: "#2E3237",
        agua: "#1B2A35",
        parque: "#22352A",
        viaPrincipal: "#5C646E",
        viaSecundaria: "#3A3F45",
        rotulo: "#7A828C",
      }
    : estilo === "minimalista"
      ? {
          fundo: "#FAFAF8",
          quadra: "#F0F0EE",
          agua: "#D6E4EC",
          parque: "#E3EAE2",
          viaPrincipal: "#C9CDD2",
          viaSecundaria: "#E4E6E8",
          rotulo: "#B9BDC2",
        }
      : {
          fundo: "#F6F1E7",
          quadra: "#EDE3D0",
          agua: "#A3CDEE",
          parque: "#B9DFB2",
          viaPrincipal: "#F6A609",
          viaSecundaria: "#FFFFFF",
          rotulo: "#8A8D93",
        };
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        height: 76,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
        backgroundColor: paleta.fundo,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          position: "absolute",
          left: 6,
          top: 6,
          width: 40,
          height: 26,
          borderRadius: 6,
          backgroundColor: paleta.quadra,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: 8,
          bottom: 8,
          width: 38,
          height: 22,
          borderRadius: 9,
          backgroundColor: paleta.parque,
        }}
      />
      <View
        style={{
          position: "absolute",
          right: -18,
          top: -24,
          width: "54%",
          height: 66,
          borderRadius: 999,
          backgroundColor: paleta.agua,
          transform: [{ rotate: "-20deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          left: "40%",
          top: -12,
          width: 9,
          height: 110,
          backgroundColor: paleta.viaSecundaria,
          transform: [{ rotate: "18deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          left: -14,
          top: 36,
          width: "128%",
          height: 11,
          backgroundColor: paleta.viaPrincipal,
          transform: [{ rotate: "-14deg" }],
        }}
      />
      {(
        [
          { left: 10, top: 14, width: 24 },
          { left: 14, top: 52, width: 16 },
          { right: 12, bottom: 12, width: 26 },
        ] as const
      ).map((rotulo, indice) => (
        <View
          key={indice}
          style={{
            position: "absolute",
            height: 4,
            borderRadius: 2,
            backgroundColor: paleta.rotulo,
            opacity: 0.85,
            ...rotulo,
          }}
        />
      ))}
      <View
        style={{
          position: "absolute",
          left: "57%",
          top: 24,
          width: 15,
          height: 15,
          borderRadius: 8,
          borderWidth: 2,
          borderColor: "#FFFFFF",
          backgroundColor: cores.fundoPrimario,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 3,
            backgroundColor: cores.textoSobrePrimario,
          }}
        />
      </View>
    </View>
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

  // Compartilhar o NoPonto com imagem (logo oficial + link no
  // card), igual ao compartilhar perfil. O card em SVG fica
  // montado fora da tela para gerar o PNG na hora do toque.
  const svgCompartilharRef = useRef<any>(null);
  const [compartilhando, setCompartilhando] = useState(false);
  const [previaCompartilhar, setPreviaCompartilhar] = useState(false);
  const compartilharApp = async () => {
    if (compartilhando) return;
    setCompartilhando(true);
    try {
      const resultado = await compartilharNoPonto(svgCompartilharRef);
      if (resultado.compartilhado) {
        void registrarAcaoConquista({ tipo: "compartilhar" });
      }
      if (resultado.imagemFalhou && resultado.compartilhado) {
        mostrarToast({
          tipo: "neutro",
          titulo: "Compartilhado sem a imagem",
          descricao:
            "Neste aparelho foi só o texto com o link do NoPonto.",
        });
      }
    } catch {
      mostrarToast({
        tipo: "erro",
        titulo: "Não foi possível compartilhar",
        descricao: "Tente de novo em instantes.",
      });
    } finally {
      setCompartilhando(false);
    }
  };

  // Puxar para atualizar: relê as preferencias salvas, a sessao
  // da conta (pelo aviso que o card escuta) e as conquistas.
  const { atualizando, aoPuxar } = usePuxarParaAtualizar(async () => {
    avisarMudancaSessaoConta();
    const [teclado, mapa] = await Promise.all([
      carregarModoTecladoPesquisa().catch(() => null),
      carregarPreferenciasMapa().catch(() => null),
      reconciliarConquistas(),
    ]);
    if (teclado) setModoTeclado(teclado);
    if (mapa) setPreferenciasMapa(mapa);
  });

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: cores.fundoApp }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        refreshControl={
          <ControlePuxarParaAtualizar
            atualizando={atualizando}
            aoPuxar={aoPuxar}
          />
        }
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
            descricao="Aplicado na hora."
            ajuda={{
              rotulo: "Sobre o estilo do mapa",
              texto:
                "Padrão é o mapa claro colorido e Minimalista é o claro com menos cor. No tema escuro os dois usam o mesmo mapa escuro. A troca vale na hora, sem reiniciar o app.",
            }}
          >
            <View
              accessibilityRole="radiogroup"
              style={{ marginTop: 14, flexDirection: "row", gap: 10 }}
            >
              {(
                [
                  { id: "padrao", titulo: "Padrão", apoio: "Colorido" },
                  {
                    id: "minimalista",
                    titulo: "Minimalista",
                    apoio: "Limpo, pouca cor",
                  },
                ] as const
              ).map((opcao) => {
                const selecionado = preferenciasMapa.estilo === opcao.id;
                return (
                  <PressablePadrao
                    key={opcao.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Estilo do mapa: ${opcao.titulo}`}
                    accessibilityState={{ selected: selecionado }}
                    onPress={() => atualizarMapa({ estilo: opcao.id })}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: 10,
                      borderRadius: 16,
                      borderWidth: 2,
                      borderColor: selecionado
                        ? cores.fundoPrimario
                        : cores.bordaSuave,
                      backgroundColor: selecionado
                        ? cores.fundoSecundario
                        : cores.fundoPainel,
                    }}
                  >
                    <PreviaEstiloMapa
                      cores={cores}
                      estilo={opcao.id}
                      escuro={temaAtual === "escuro"}
                    />
                    <View
                      style={{
                        marginTop: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          color: cores.textoPrimario,
                          fontSize: 14,
                          fontWeight: "700",
                        }}
                      >
                        {opcao.titulo}
                      </Text>
                      <CheckSelecao
                        selecionado={selecionado}
                        tamanho={20}
                        mostrarVazio={false}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        marginTop: 1,
                        color: cores.textoSecundario,
                        fontSize: 12,
                      }}
                    >
                      {opcao.apoio}
                    </Text>
                  </PressablePadrao>
                );
              })}
            </View>
          </Linha>

          {(
            [
              {
                chave: "rotulos",
                Icone: Type,
                titulo: "Nomes de ruas e bairros",
                descricao: "Ruas e bairros no mapa.",
                ajuda: {
                  rotulo: "Sobre os nomes de ruas e bairros",
                  texto:
                    "Mostra os nomes das ruas e dos bairros sobre o mapa, nos dois temas. Desligar deixa o mapa mais limpo, sem esconder ruas, paradas e veículos.",
                },
              },
              {
                chave: "pontosInteresse",
                Icone: MapPin,
                titulo: "Pontos de interesse",
                descricao: "Parques, escolas e hospitais.",
                ajuda: {
                  rotulo: "Sobre os pontos de interesse",
                  texto:
                    "Mostra lugares do mapa base, como parques, escolas e hospitais. Desligar limpa o mapa sem afetar linhas, paradas e veículos.",
                },
              },
            ] as const
          ).map((item) => (
            <Linha
              key={item.chave}
              cores={cores}
              divisor
              Icone={item.Icone}
              titulo={item.titulo}
              descricao={item.descricao}
              ajuda={item.ajuda}
              acessorio={
                <Interruptor
                  compacto
                  valor={preferenciasMapa[item.chave]}
                  rotulo={item.titulo}
                  dica={item.descricao}
                  onAlternar={(valor) =>
                    atualizarMapa({ [item.chave]: valor })
                  }
                />
              }
            />
          ))}

          <Linha
            cores={cores}
            divisor
            Icone={Copyright}
            titulo="Créditos do mapa"
            ajuda={{
              rotulo: "Sobre os créditos do mapa",
              texto:
                "O mapa base é da CARTO sobre dados do OpenStreetMap. Os dados do OpenStreetMap usam a Open Database License (ODbL) e os estilos são Voyager, Positron e Dark Matter. A linha curta de créditos na parte inferior do mapa é exigida pelos termos da CARTO, por isso ela fica sempre visível.",
            }}
          >
            <View
              style={{
                marginTop: 12,
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {(
                [
                  {
                    titulo: "© OpenStreetMap contributors",
                    url: "https://www.openstreetmap.org/copyright",
                    rotulo: "Abrir créditos e licença do OpenStreetMap",
                  },
                  {
                    titulo: "© CARTO",
                    url: "https://carto.com/attribution/",
                    rotulo: "Abrir créditos da CARTO",
                  },
                ] as const
              ).map((credito) => (
                <PressablePadrao
                  // Remonta na troca de tema: o fundo do Pressable com
                  // ripple no Android nao acompanhava a troca e o chip
                  // ficava com o fundo do tema anterior (escuro no tema
                  // claro, texto ilegivel) ate a tela remontar.
                  key={`${credito.url}-${temaAtual}`}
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
                  style={{ borderRadius: 999 }}
                >
                  <View
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: cores.bordaSuave,
                      backgroundColor: cores.fundoSecundario,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: cores.textoPrimario,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {credito.titulo}
                    </Text>
                    <ExternalLink size={14} color={cores.iconeSecundario} />
                  </View>
                </PressablePadrao>
              ))}
            </View>
          </Linha>
        </Cartao>
        <IndicadoresConfiguracao />

        <TituloSecao
          cores={cores}
          titulo="Conta"
          descricao="Login, senha, código de segurança, sair e apagar. O perfil público ou privado fica na tela Perfil."
        />
        <ContaPerfil />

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
          accessibilityLabel="Falar com o NoPonto"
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
                Falar com o NoPonto
              </Text>
              <Text
                style={{
                  color: cores.textoSecundario,
                  fontSize: 13,
                  lineHeight: 18,
                }}
              >
                Problema, pergunta, linha faltando ou sugestão: conte direto pelo app.
              </Text>
            </View>
            <ArrowRight size={18} color={cores.iconeSecundario} />
          </View>
        </PressablePadrao>

        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Compartilhar o NoPonto"
          accessibilityHint="Compartilha a imagem do NoPonto, com a logo, QR code e o link no texto"
          accessibilityState={{ disabled: compartilhando }}
          disabled={compartilhando}
          onPress={() => setPreviaCompartilhar(true)}
          semEscala
          style={{
            marginTop: 10, padding: 16, borderRadius: 20, borderWidth: 1,
            borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard,
            opacity: compartilhando ? 0.65 : 1,
          }}
        >
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center",
              justifyContent: "center", backgroundColor: cores.fundoPrimarioSuave, flexShrink: 0 }}>
              {compartilhando ? (
                <ActivityIndicator size="small" color={cores.textoDestaque} />
              ) : (
                <Share2 size={22} color={cores.textoDestaque} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 16, fontWeight: "700" }}>
                Compartilhar o NoPonto
              </Text>
              <Text style={{ color: cores.textoSecundario, fontSize: 13, lineHeight: 18 }}>
                {compartilhando
                  ? "Gerando a imagem…"
                  : "Passa pra frente: imagem com a logo e QR code, e o link no texto, pra quem vive esperando no ponto."}
              </Text>
            </View>
            <ArrowRight size={18} color={cores.iconeSecundario} />
          </View>
        </PressablePadrao>
        {/* Card em SVG fora da tela, so para gerar o PNG do
            compartilhamento (ver compartilharPerfil.tsx). */}
        <CartaoNoPontoCompartilhavel
          dados={{
            escuro: temaAtual === "escuro",
            cores: {
              fundoCard: cores.fundoCard,
              textoPrimario: cores.textoPrimario,
              textoSecundario: cores.textoSecundario,
              bordaSuave: cores.bordaSuave,
              fundoInput: cores.fundoInput,
              textoDestaque: cores.textoDestaque,
            },
          }}
          svgRef={svgCompartilharRef}
        />

        <Modal transparent visible={previaCompartilhar} animationType="fade"
          onRequestClose={() => { if (!compartilhando) setPreviaCompartilhar(false); }}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,.55)", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
              accessibilityLabel="Fechar prévia" onPress={() => { if (!compartilhando) setPreviaCompartilhar(false); }} />
            <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 360, borderRadius: 24, padding: 16, gap: 14,
              backgroundColor: cores.fundoCard, borderWidth: 1, borderColor: cores.bordaSuave }}>
              <Text style={{ color: cores.textoPrimario, fontSize: 18, fontWeight: "800" }}>Compartilhar o NoPonto</Text>
              <View style={{ alignItems: "center" }}>
                <PreviaCartaoNoPonto largura={300} dados={{ escuro: temaAtual === "escuro", cores: {
                  fundoCard: cores.fundoCard, textoPrimario: cores.textoPrimario,
                  textoSecundario: cores.textoSecundario, bordaSuave: cores.bordaSuave,
                  fundoInput: cores.fundoInput, textoDestaque: cores.textoDestaque } }} />
              </View>
              <PressablePadrao accessibilityRole="button" disabled={compartilhando}
                onPress={() => void compartilharApp()}
                style={{ minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#FFC107" }}>
                <Text style={{ color: "#302600", fontSize: 16, fontWeight: "800" }}>
                  {compartilhando ? "Gerando imagem…" : "Compartilhar esta imagem"}
                </Text>
              </PressablePadrao>
              <PressablePadrao accessibilityRole="button" disabled={compartilhando}
                onPress={() => setPreviaCompartilhar(false)}
                style={{ minHeight: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundoSecundario }}>
                <Text style={{ color: cores.textoPrimario, fontSize: 15, fontWeight: "700" }}>Cancelar</Text>
              </PressablePadrao>
            </View>
          </View>
        </Modal>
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
          contexto="configuracoes"
          contextoEstruturado={{ origem: "configuracoes" }}
        />
      </ScrollView>
    </SafeAreaView>
  );
};

export default Configuracao;

export { FronteiraErroTela as ErrorBoundary } from "@/src/components/FronteiraErroTela";
