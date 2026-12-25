import React, { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Annoyed, Bell, BookOpen, Bug, Bus, Check, ChevronDown, CircleHelp, Clock, Flag, Frown, HelpCircle, Laugh, Lightbulb, Map as MapIcon, MapPin, Meh, MessageCircle, Palette, Route, Send, ShieldCheck, Smile, Sparkles, Star, Ticket, TrainFront, Wrench, Zap } from 'lucide-react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import Reanimated, {
  cancelAnimation, Easing as EasingReanimated, interpolate, runOnJS,
  useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import BotaoFechar from './ui/BotaoFechar';
import PressablePadrao from './ui/PressablePadrao';
import Interruptor from './ui/Interruptor';
import TextoDeslizante from './ui/TextoDeslizante';
import { useMovimentoReduzido } from './demo/InterfaceDemo';
import { useTema } from '../hooks/useTema';
import { hapticConfirmacao, hapticEncaixe, hapticTick } from '../utils/haptics';
import {
  LIMITE_TEXTO_REPORTE, OPCOES_FREQUENCIA, OPCOES_IMPACTO,
  OPCOES_QUANDO, categoriasDoTipo, gerarTituloReporte, pedeDetalhesOcorrencia,
  pedeNota, validarReporte,
  type ContextoEstruturadoReporte, type FrequenciaReporte, type ImpactoReporte,
  type QuandoReporte, type TipoReporte,
} from '../services/reportes';
import { ErroLimiteReporte, guardarReportePendente, textoAguardarReporte } from '../services/reportesApi';
import { usePathname } from 'expo-router';
import { funcionalidadeDaRota } from '../services/diagnostico';
import TutorialTarget from './tutorial/TutorialTarget';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Confirmacao from './Confirmacao';
import { useTutorial } from './tutorial/TutorialProvider';
import { chapter7ModalHost } from './tutorial/tutorialSteps';

type Estado = 'editando' | 'sucesso' | 'erro';

const CHAVE_RASCUNHO = '@rascunhoReporte';
interface RascunhoReporte {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  categoria?: string;
  quando?: QuandoReporte;
  frequencia?: FrequenciaReporte;
  impacto?: ImpactoReporte;
  nota?: number;
  linhaInformada?: string;
}

// Escolha inicial: quatro caminhos claros. "Outro" fica discreto no fim,
// para nao competir com o que a pessoa veio fazer.
const TIPOS_INICIAIS: { valor: TipoReporte; rotulo: string; subtitulo: string; Icone: typeof Bug }[] = [
  { valor: 'problema', rotulo: 'Problema', subtitulo: 'Algo não funcionou', Icone: Bug },
  { valor: 'pergunta', rotulo: 'Pergunta', subtitulo: 'Tire uma dúvida', Icone: HelpCircle },
  { valor: 'linha_faltando', rotulo: 'Linha ou parada faltando', subtitulo: 'Não achei no app', Icone: Flag },
  { valor: 'sugestao', rotulo: 'Sugestão', subtitulo: 'Uma ideia pra melhorar', Icone: Lightbulb },
];

const MENSAGEM_SUCESSO: Record<TipoReporte, string> = {
  problema: 'Obrigado pelo relato! Vamos verificar o que aconteceu.',
  pergunta: 'Pergunta enviada! Se tiver resposta, ela chega por notificação.',
  linha_faltando: 'Obrigado por avisar! Vamos conferir essa linha ou parada.',
  sugestao: 'Obrigado pela ideia! Vamos considerar ela com carinho.',
  outro: 'Obrigado pela mensagem!',
};

// Icone de cada categoria: a grade se le pelo desenho antes do texto.
const ICONES_CATEGORIA: Record<string, typeof Clock> = {
  horario_eta: Clock,
  veiculo_nao_passou: Bus,
  parada_linha_errada: MapPin,
  tarifa_pagamento: Ticket,
  radar_notificacao: Bell,
  mapa: MapIcon,
  travou_fechou: Zap,
  como_usar: BookOpen,
  linha_horario: Route,
  pagamento: Ticket,
  linha: Route,
  parada: MapPin,
  modal: TrainFront,
  melhoria: Wrench,
  nova_funcao: Sparkles,
  visual: Palette,
  outro: CircleHelp,
};

// Categoria em grade de tiles com icone, no mesmo desenho dos cards de
// tipo: selecionado acende no amarelo com selo de check, os demais
// ficam quietos. Nada de balao solto na tela.
function TileCategoria({ rotulo, valor, selecionado, aoEscolher, cores }: {
  rotulo: string;
  valor: string;
  selecionado: boolean;
  aoEscolher: () => void;
  cores: ReturnType<typeof useTema>['cores'];
}) {
  const Icone = ICONES_CATEGORIA[valor] ?? CircleHelp;
  // Sem animacao de entrada: tile aparece pronto ao trocar de tipo.
  // A entrada escalonada piscava porque o movimento reduzido resolve
  // async em cada tile e reiniciava a animacao em tempos diferentes.
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1 }}>
      <PressablePadrao
        accessibilityRole="radio"
        accessibilityState={{ selected: selecionado }}
        accessibilityLabel={rotulo}
        onPress={() => { hapticTick(); aoEscolher(); }}
        style={({ pressed }) => [styles.tileCategoria, {
          backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
          borderColor: selecionado ? cores.fundoPrimario : cores.borda,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        }]}
      >
        <View style={[styles.iconeCategoria, {
          backgroundColor: selecionado ? 'rgba(0,0,0,0.10)' : cores.fundoCard,
        }]}>
          <Icone size={17} color={selecionado ? cores.textoSobrePrimario : cores.textoDestaque} strokeWidth={2} />
        </View>
        <Text
          numberOfLines={2}
          style={[styles.textoCategoria, {
            color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
          }]}
        >
          {rotulo}
        </Text>
        {selecionado && (
          <View style={styles.seloCategoria}>
            <Check size={11} color={cores.fundoPrimario} strokeWidth={3.5} />
          </View>
        )}
      </PressablePadrao>
    </View>
  );
}

function GradeCategorias({ opcoes, valor, aoEscolher, cores, rotuloGrupo }: {
  opcoes: { valor: string; rotulo: string }[];
  valor?: string;
  aoEscolher: (valor: string) => void;
  cores: ReturnType<typeof useTema>['cores'];
  rotuloGrupo: string;
}) {
  return (
    <View style={styles.gradeCategorias} accessibilityLabel={rotuloGrupo}>
      {opcoes.map(opcao => (
        <TileCategoria
          key={opcao.valor}
          rotulo={opcao.rotulo}
          valor={opcao.valor}
          selecionado={valor === opcao.valor}
          aoEscolher={() => aoEscolher(opcao.valor)}
          cores={cores}
        />
      ))}
    </View>
  );
}

// Escolha curta (quando, frequencia, impacto) em trilho segmentado: o
// amarelo desliza ate a opcao com mola contida, igual aos selects das
// configuracoes, sem check redundante.
function Segmentado<T extends string>({ opcoes, valor, aoEscolher, cores, rotuloGrupo }: {
  opcoes: { valor: T; rotulo: string }[];
  valor?: T;
  aoEscolher: (valor: T) => void;
  cores: ReturnType<typeof useTema>['cores'];
  rotuloGrupo: string;
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const [largura, setLargura] = useState(0);
  const indice = opcoes.findIndex(opcao => opcao.valor === valor);
  const larguraSegmento = largura > 0 ? (largura - 8) / opcoes.length : 0;
  const posicao = useRef(new Animated.Value(0)).current;
  const posicionado = useRef(false);
  useEffect(() => {
    if (indice < 0 || larguraSegmento === 0) return;
    const alvo = indice * larguraSegmento;
    if (!posicionado.current || movimentoReduzido) {
      posicao.setValue(alvo);
      posicionado.current = true;
      return;
    }
    Animated.spring(posicao, {
      toValue: alvo, damping: 20, stiffness: 260, mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [indice, larguraSegmento, movimentoReduzido, posicao]);
  return (
    <View
      accessibilityLabel={rotuloGrupo}
      onLayout={e => setLargura(e.nativeEvent.layout.width)}
      style={[styles.segmentado, { backgroundColor: cores.fundoSecundario }]}
    >
      {indice >= 0 && larguraSegmento > 0 && (
        <Animated.View style={[styles.segmentadoIndicador, {
          width: larguraSegmento, backgroundColor: cores.fundoPrimario,
          transform: [{ translateX: posicao }],
        }]} />
      )}
      {opcoes.map(opcao => {
        const selecionado = valor === opcao.valor;
        return (
          <PressablePadrao
            key={opcao.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: selecionado }}
            accessibilityLabel={opcao.rotulo}
            onPress={() => { hapticTick(); aoEscolher(opcao.valor); }}
            style={({ pressed }) => [styles.segmentadoOpcao, {
              transform: [{ scale: pressed ? 0.96 : 1 }],
            }]}
          >
            <Text
              numberOfLines={1}
              style={[styles.textoSegmentado, {
                color: selecionado ? cores.textoSobrePrimario : cores.textoSecundario,
                fontWeight: selecionado ? '800' : '600',
              }]}
            >
              {opcao.rotulo}
            </Text>
          </PressablePadrao>
        );
      })}
    </View>
  );
}

// Clima da nota dentro do card da nota, sem poluir o resto da folha e
// sem icone de biblioteca: lua, sol, nuvem e neblina sao desenho
// proprio em SVG. 1 noite de tempestade com lua cheia, 2 chuva com lua,
// 3 neblina sobre colinas ao amanhecer, 4 sol com confete em quantidade
// media e 5 dia perfeito com confete e fogos de artificio, inclusive
// tocando no ceu do card para soltar um onde tocou. A cena tem cor
// propria nos dois temas: nota 1 e noite mesmo no claro, nota 5 e dia
// mesmo no escuro. Com movimento reduzido fica a cena parada, sem
// particula, relampago nem fogo automatico.
const CENAS_NOTA: Record<number, {
  fundo: string; ceu: [string, string]; titulo: string; estrelaVazia: string;
  pilulaFundo: string; pilulaTexto: string; destaque: string;
}> = {
  1: {
    fundo: '#0B1226', ceu: ['#050A1E', '#1B2B52'], titulo: '#F8FAFC',
    estrelaVazia: 'rgba(226,232,240,0.55)',
    pilulaFundo: 'rgba(248,250,252,0.14)', pilulaTexto: '#F8FAFC', destaque: '#FACC15',
  },
  2: {
    fundo: '#3D4E63', ceu: ['#2B3D55', '#61778F'], titulo: '#F1F5F9',
    estrelaVazia: 'rgba(226,232,240,0.60)',
    pilulaFundo: 'rgba(255,255,255,0.14)', pilulaTexto: '#F1F5F9', destaque: '#7DD3FC',
  },
  3: {
    fundo: '#C7D2DE', ceu: ['#D9E4EE', '#F3E9D7'], titulo: '#334155',
    estrelaVazia: 'rgba(71,85,105,0.55)',
    pilulaFundo: 'rgba(255,255,255,0.55)', pilulaTexto: '#334155', destaque: '#64748B',
  },
  4: {
    fundo: '#FEF3C7', ceu: ['#FFF8E1', '#FDE9B8'], titulo: '#78350F',
    estrelaVazia: 'rgba(180,83,9,0.45)',
    pilulaFundo: 'rgba(255,255,255,0.60)', pilulaTexto: '#78350F', destaque: '#D97706',
  },
  5: {
    fundo: '#DBEAFE', ceu: ['#7CC4FA', '#E3F2FE'], titulo: '#1E3A8A',
    estrelaVazia: 'rgba(30,64,175,0.40)',
    pilulaFundo: 'rgba(255,255,255,0.65)', pilulaTexto: '#1E3A8A', destaque: '#2563EB',
  },
};

// Ceu em degrade ocupando o card inteiro, atras de todo o desenho.
const CeuNota = memo(function CeuNota({ cores }: { cores: [string, string] }) {
  return (
    <Svg
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      viewBox="0 0 400 170"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id="ceuNota" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={cores[0]} />
          <Stop offset="1" stopColor={cores[1]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="400" height="170" fill="url(#ceuNota)" />
    </Svg>
  );
});

// Lua cheia trabalhada: halo, disco com degrade, mares e crateras.
const LuaCheia = memo(function LuaCheia({ tamanho, id }: { tamanho: number; id: string }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 120 120">
      <Defs>
        <RadialGradient id={`haloLua${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FEF9C3" stopOpacity="0.45" />
          <Stop offset="0.55" stopColor="#FEF9C3" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#FEF9C3" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`discoLua${id}`} cx="38%" cy="34%" r="80%">
          <Stop offset="0" stopColor="#FFFBEB" />
          <Stop offset="0.55" stopColor="#FDE68A" />
          <Stop offset="1" stopColor="#E8B84B" />
        </RadialGradient>
      </Defs>
      <Circle cx="60" cy="60" r="58" fill={`url(#haloLua${id})`} />
      <Circle cx="60" cy="60" r="34" fill={`url(#discoLua${id})`} />
      <Ellipse cx="48" cy="48" rx="13" ry="10" fill="rgba(180,140,60,0.20)" />
      <Ellipse cx="72" cy="66" rx="15" ry="11" fill="rgba(180,140,60,0.16)" />
      <Ellipse cx="55" cy="78" rx="9" ry="7" fill="rgba(180,140,60,0.18)" />
      <Circle cx="76" cy="44" r="6" fill="rgba(160,120,45,0.22)" />
      <Circle cx="76" cy="44" r="6" fill="none" stroke="rgba(255,251,235,0.55)" strokeWidth="1.4" />
      <Circle cx="42" cy="66" r="4.5" fill="rgba(160,120,45,0.20)" />
      <Circle cx="64" cy="86" r="3.6" fill="rgba(160,120,45,0.20)" />
      <Circle cx="60" cy="60" r="34" fill="none" stroke="rgba(255,240,190,0.65)" strokeWidth="1.6" />
    </Svg>
  );
});

// Sol suave, o mesmo da nota 3: disco palido com halo largo dissolvido,
// sem raios nem contorno. Nas notas 4 e 5 ele so ganha um pouco de cor.
const SolSuave = memo(function SolSuave({ tamanho, forte = false }: { tamanho: number; forte?: boolean }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 160 160">
      <Defs>
        <RadialGradient id={forte ? 'haloSolForte' : 'haloSolSuave'} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#F7DFA7" stopOpacity={forte ? 0.95 : 0.8} />
          <Stop offset="0.45" stopColor="#F7DFA7" stopOpacity={forte ? 0.55 : 0.42} />
          <Stop offset="1" stopColor="#F7DFA7" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={forte ? 'discoSolForte' : 'discoSolSuave'} cx="42%" cy="38%" r="78%">
          <Stop offset="0" stopColor="#FFF3D0" />
          <Stop offset="0.6" stopColor={forte ? '#F6CF7D' : '#F3D492'} />
          <Stop offset="1" stopColor={forte ? '#EEBE5C' : '#EAC887'} />
        </RadialGradient>
      </Defs>
      <Circle cx="80" cy="80" r="78" fill={`url(#${forte ? 'haloSolForte' : 'haloSolSuave'})`} />
      <Circle cx="80" cy="80" r="34" fill={`url(#${forte ? 'discoSolForte' : 'discoSolSuave'})`} opacity="0.92" />
    </Svg>
  );
});

// Nuvem desenhada com volume: bojos de tamanhos diferentes sobre uma
// base larga, degrade do realce pra sombra e contorno suave embaixo,
// pra parecer nuvem de verdade e nao um balao chapado.
const NuvemDesenhada = memo(function NuvemDesenhada({ largura, cor, realce, sombra }: {
  largura: number; cor: string; realce: string; sombra: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={largura} height={largura * 0.55} viewBox="0 0 200 110">
      <Defs>
        <LinearGradient id={`nuvem${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={realce} />
          <Stop offset="0.45" stopColor={cor} />
          <Stop offset="1" stopColor={sombra} />
        </LinearGradient>
      </Defs>
      <Ellipse cx="102" cy="100" rx="72" ry="9" fill={sombra} opacity="0.55" />
      <G fill={`url(#nuvem${id})`}>
        <Ellipse cx="42" cy="78" rx="34" ry="22" />
        <Ellipse cx="74" cy="58" rx="40" ry="30" />
        <Ellipse cx="112" cy="44" rx="46" ry="36" />
        <Ellipse cx="150" cy="62" rx="38" ry="27" />
        <Ellipse cx="172" cy="80" rx="26" ry="18" />
        <Rect x="18" y="70" width="164" height="30" rx="15" />
      </G>
      <Ellipse cx="104" cy="34" rx="38" ry="15" fill={realce} opacity="0.75" />
      <Ellipse cx="66" cy="50" rx="22" ry="10" fill={realce} opacity="0.5" />
      <Ellipse cx="108" cy="94" rx="62" ry="8" fill={sombra} opacity="0.5" />
    </Svg>
  );
});

// Nuvem passando: ja nasce visivel dentro do card (fase inicial) e
// atravessa sem pausa entre uma volta e outra, cada camada numa
// altura, tamanho e ritmo, como ceu de verdade. Com movimento
// reduzido fica parada onde nasceu, ainda visivel.
//
// A travessia roda no Reanimated, mesmo motor dos fogos e da janela
// do ceu expandido. Com o Animated do React Native, dentro da janela
// expandida a nuvem voltava pra posicao inicial a cada fogo lancado
// (o pai re-renderiza e reaplica a janela), ficando indo e voltando
// sem parar; no card, sem janela em volta, nao acontecia.
const NuvemPassando = memo(function NuvemPassando({ topo, largura, duracao, fase = 0.4, cor, realce, sombra, opacidade = 1, alcance = 440, movimentoReduzido }: {
  topo: number; largura: number; duracao: number; fase?: number;
  cor: string; realce: string; sombra: string; opacidade?: number; alcance?: number;
  movimentoReduzido: boolean;
}) {
  const travessia = useSharedValue(fase);
  useEffect(() => {
    cancelAnimation(travessia);
    travessia.value = fase;
    if (movimentoReduzido) return;
    // Primeira volta parcial a partir da fase, depois voltas inteiras
    // em repeticao sem atraso e sem reverso: nunca fica um tempo sem
    // nuvem na tela e ela nunca anda pra tras.
    travessia.value = withSequence(
      withTiming(1, {
        duration: duracao * (1 - fase), easing: EasingReanimated.linear,
      }),
      withRepeat(
        withSequence(
          withTiming(0, { duration: 0 }),
          withTiming(1, { duration: duracao, easing: EasingReanimated.linear }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(travessia);
  }, [duracao, fase, movimentoReduzido, travessia]);
  const estiloTravessia = useAnimatedStyle(() => ({
    transform: [{
      translateX: interpolate(travessia.value, [0, 1], [-largura - 24, alcance]),
    }],
  }), [largura, alcance]);
  return (
    <Reanimated.View pointerEvents="none" style={[{
      position: 'absolute', top: topo, left: 0, opacity: opacidade,
    }, estiloTravessia]}>
      <NuvemDesenhada largura={largura} cor={cor} realce={realce} sombra={sombra} />
    </Reanimated.View>
  );
});

// Estrelas fixas do ceu da noite, posicoes desenhadas uma a uma.
const ESTRELAS_CEU: { x: string; y: number; r: number; o: number }[] = [
  { x: '6%', y: 16, r: 1.8, o: 0.9 }, { x: '16%', y: 44, r: 1.3, o: 0.6 },
  { x: '27%', y: 12, r: 1.5, o: 0.8 }, { x: '38%', y: 58, r: 1.2, o: 0.5 },
  { x: '48%', y: 22, r: 1.7, o: 0.85 }, { x: '58%', y: 70, r: 1.2, o: 0.45 },
  { x: '66%', y: 14, r: 1.4, o: 0.7 }, { x: '12%', y: 86, r: 1.3, o: 0.5 },
  { x: '88%', y: 96, r: 1.5, o: 0.6 }, { x: '94%', y: 30, r: 1.2, o: 0.55 },
];
const EstrelasCeu = memo(function EstrelasCeu() {
  return (
    <>
      {ESTRELAS_CEU.map((estrela, ordem) => (
        <View
          key={ordem}
          style={{
            position: 'absolute', left: estrela.x as never, top: estrela.y,
            width: estrela.r * 2, height: estrela.r * 2, borderRadius: estrela.r,
            backgroundColor: '#FEF9C3', opacity: estrela.o,
          }}
        />
      ))}
    </>
  );
});

const CORES_CONFETE = ['#F59E0B', '#38BDF8', '#34D399', '#F472B6', '#A78BFA', '#FB7185', '#FACC15'];

// Particula da cena: chuva nas notas 1 e 2, confete nas 4 e 5. Cada
// uma sorteia o proprio lugar, ritmo, balanco, giro, tamanho e forma
// ao montar, e ja nasce no meio da queda (fase inicial sorteada), pra
// cena nunca mostrar todas caindo no mesmo padrao nem em onda
// sincronizada. O atraso entra so na primeira volta: atraso dentro do
// loop fazia a particula sumir um tempo a cada ciclo, e era isso que
// apagava nuvem e confete da tela de tempos em tempos.
const ParticulaClima = memo(function ParticulaClima({ nota, quedaMaxima = 210 }: { nota: number; ordem?: number; quedaMaxima?: number }) {
  const desenho = useMemo(() => {
    const sorteio = (minimo: number, maximo: number) =>
      minimo + Math.random() * (maximo - minimo);
    const confete = nota >= 4;
    return {
      esquerda: `${sorteio(0, 98)}%` as const,
      // Ritmo continuo sorteado, nao um de poucos valores fixos: com
      // poucos ritmos possiveis o padrao repetido fica visivel.
      duracao: confete ? sorteio(2600, 5200) : sorteio(620, 1150),
      fase: Math.random(),
      balanco: confete ? sorteio(10, 34) * (Math.random() < 0.5 ? -1 : 1) : sorteio(2, 7),
      giro: sorteio(240, 720) * (Math.random() < 0.5 ? -1 : 1),
      largura: confete ? sorteio(5, 8.5) : 2,
      altura: confete ? sorteio(8, 14) : sorteio(11, 17),
      redondo: confete && Math.random() < 0.28,
      cor: CORES_CONFETE[Math.floor(Math.random() * CORES_CONFETE.length)],
      opacidadeMaxima: sorteio(0.75, 1),
    };
    // Sorteio uma vez por montagem: re-render nao reposiciona ninguem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Reanimated na thread de UI, um worklet so por particula: no
  // Animated do React Native cada particula tinha valor, ciclo e
  // cinco interpolacoes proprias, e com chuva/confete somados aos
  // fogos a cena inteira engasgava e sumia no aparelho. Memoizada,
  // toque repetido no formulario nao re-renderiza particula nenhuma.
  const progresso = useSharedValue(desenho.fase);
  useEffect(() => {
    // Primeira volta parcial a partir da fase sorteada, depois voltas
    // inteiras sem atraso nenhum entre elas.
    progresso.value = desenho.fase;
    progresso.value = withSequence(
      withTiming(1, {
        duration: desenho.duracao * (1 - desenho.fase),
        easing: EasingReanimated.linear,
      }),
      withRepeat(
        withSequence(
          withTiming(0, { duration: 0 }),
          withTiming(1, {
            duration: desenho.duracao, easing: EasingReanimated.linear,
          }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(progresso);
  }, [desenho, progresso]);
  const estilo = useAnimatedStyle(() => {
    const p = progresso.value;
    // Balanco lateral de ida e volta: confete nao cai em linha reta.
    const balanco = interpolate(
      p, [0, 0.25, 0.5, 0.75, 1],
      [0, desenho.balanco, 0, -desenho.balanco, 0],
    );
    return {
      opacity: interpolate(
        p, [0, 0.08, 0.88, 1],
        [0, desenho.opacidadeMaxima, desenho.opacidadeMaxima, 0],
      ),
      transform: [
        { translateY: interpolate(p, [0, 1], [-24, quedaMaxima]) },
        { translateX: balanco },
        { rotate: nota <= 2 ? '14deg' : `${p * desenho.giro}deg` },
        // Confete vira de lado como papel de verdade no ar.
        { scaleX: nota <= 2 ? 1 : interpolate(p, [0, 0.25, 0.5, 0.75, 1], [1, 0.25, 1, 0.25, 1]) },
      ],
    };
  }, [desenho, nota, quedaMaxima]);
  if (nota <= 2) {
    // Gota de chuva: risco curto inclinado descendo rapido.
    return (
      <Reanimated.View pointerEvents="none" style={[{
        position: 'absolute', top: 0, left: desenho.esquerda,
        width: desenho.largura, height: desenho.altura,
        borderRadius: 1, backgroundColor: 'rgba(186,230,253,0.65)',
      }, estilo]} />
    );
  }
  // Confete: pecinha colorida caindo, balancando e girando.
  return (
    <Reanimated.View pointerEvents="none" style={[{
      position: 'absolute', top: 0, left: desenho.esquerda,
      width: desenho.largura,
      height: desenho.redondo ? desenho.largura : desenho.altura,
      borderRadius: desenho.redondo ? desenho.largura / 2 : 2,
      backgroundColor: desenho.cor,
    }, estilo]} />
  );
});

// Fundo da nota 3: amanhecer palido, sol apagado atras da neblina e
// colinas em camadas no pe do card.
function FundoNeblina() {
  return (
    <Svg
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      viewBox="0 0 400 170"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id="ceuNeblina" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#D9E4EE" />
          <Stop offset="0.62" stopColor="#EDE7DA" />
          <Stop offset="1" stopColor="#F3E3C8" />
        </LinearGradient>
        <RadialGradient id="solNeblina" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#F7DFA7" stopOpacity="0.95" />
          <Stop offset="0.45" stopColor="#F7DFA7" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#F7DFA7" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="400" height="170" fill="url(#ceuNeblina)" />
      <Circle cx="322" cy="52" r="52" fill="url(#solNeblina)" />
      <Circle cx="322" cy="52" r="21" fill="#F3D492" opacity="0.85" />
      <Path
        d="M0,130 C70,106 140,124 210,114 C285,104 345,120 400,110 L400,170 L0,170 Z"
        fill="#9FB4C4" opacity="0.55"
      />
      <Path
        d="M0,148 C80,128 160,144 240,136 C315,129 360,140 400,134 L400,170 L0,170 Z"
        fill="#7E97AB" opacity="0.5"
      />
    </Svg>
  );
}

// Banco de neblina: elipses com borda dissolvida derivando devagar,
// cada camada num ritmo e numa altura, como neblina de verdade.
const BancoNeblina = memo(function BancoNeblina({ ordem, topo, largura, opacidade, movimentoReduzido }: {
  ordem: number; topo: number; largura: number; opacidade: number;
  movimentoReduzido: boolean;
}) {
  const deriva = useSharedValue(0);
  useEffect(() => {
    if (movimentoReduzido) return;
    deriva.value = withDelay(
      ordem * 700,
      withRepeat(
        withTiming(1, {
          duration: 6500 + ordem * 1400,
          easing: EasingReanimated.inOut(EasingReanimated.sin),
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(deriva);
  }, [ordem, movimentoReduzido, deriva]);
  const estilo = useAnimatedStyle(() => ({
    transform: [{
      translateX: interpolate(
        deriva.value, [0, 1], ordem % 2 ? [90, -30] : [-30, 90],
      ),
    }],
  }), [ordem]);
  return (
    <Reanimated.View style={[{
      position: 'absolute', top: topo, left: -60, opacity: opacidade,
    }, estilo]}>
      <Svg width={largura} height={largura * 0.22} viewBox="0 0 320 70">
        <Defs>
          <RadialGradient id={`bancoNeblina${ordem}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.85" />
            <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="90" cy="38" rx="88" ry="26" fill={`url(#bancoNeblina${ordem})`} />
        <Ellipse cx="190" cy="30" rx="104" ry="30" fill={`url(#bancoNeblina${ordem})`} />
        <Ellipse cx="268" cy="42" rx="72" ry="22" fill={`url(#bancoNeblina${ordem})`} />
      </Svg>
    </Reanimated.View>
  );
});

// Relampago da nota 1: clarao curto de vez em quando, sem piscar a tela.
const RelampagoNota = memo(function RelampagoNota() {
  const clarao = useSharedValue(0);
  useEffect(() => {
    clarao.value = withRepeat(
      withSequence(
        withDelay(2800, withTiming(0.32, { duration: 60 })),
        withTiming(0, { duration: 110 }),
        withDelay(140, withTiming(0.20, { duration: 50 })),
        withTiming(0, { duration: 160 }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(clarao);
  }, [clarao]);
  const estilo = useAnimatedStyle(() => ({ opacity: clarao.value }));
  return (
    <Reanimated.View style={[{
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: '#E0F2FE',
    }, estilo]} />
  );
});

// Formatos de fogo: os comuns (circulo, anel duplo, estrela) valem em
// qualquer lugar; gota da logo e veiculos so aparecem no ceu expandido,
// o easter egg de tocar rapido e sem parar na nota 5.
type FormatoFogo = 'circulo' | 'anel' | 'estrela' | 'gota' | 'onibus' | 'trem' | 'barca';
interface LancamentoFogo {
  id: number; x: number; y: number; cor: string; cor2: string;
  formato: FormatoFogo; escala: number;
}
const CORES_FOGOS = ['#F472B6', '#38BDF8', '#FACC15', '#34D399', '#A78BFA', '#FB923C'];
const FORMATOS_COMUNS: FormatoFogo[] = ['circulo', 'anel', 'estrela', 'circulo'];
const FORMATOS_EASTER_EGG: FormatoFogo[] = [
  'gota', 'onibus', 'circulo', 'trem', 'estrela', 'barca', 'anel',
];

// Pontos do contorno de cada formato, normalizados em -1..1: as faiscas
// voam do centro ate o ponto e o desenho aparece no estouro.
const PONTOS_FORMATO = new Map<FormatoFogo, { x: number; y: number }[]>();
function pontosDoFormato(formato: FormatoFogo): { x: number; y: number }[] {
  const guardado = PONTOS_FORMATO.get(formato);
  if (guardado) return guardado;
  const pontos = calcularPontosDoFormato(formato);
  PONTOS_FORMATO.set(formato, pontos);
  return pontos;
}

function calcularPontosDoFormato(formato: FormatoFogo): { x: number; y: number }[] {
  if (formato === 'estrela') {
    return Array.from({ length: 30 }, (_, ordem) => {
      const angulo = (ordem / 30) * Math.PI * 2 - Math.PI / 2;
      const raio = ordem % 6 === 0 ? 1 : ordem % 3 === 0 ? 0.45 : 0.72;
      return { x: Math.cos(angulo) * raio, y: Math.sin(angulo) * raio };
    });
  }
  if (formato === 'gota') {
    // Gota do marcador do app: redonda em cima, ponta embaixo.
    return Array.from({ length: 30 }, (_, ordem) => {
      const t = (ordem / 30) * Math.PI * 2;
      const aperto = 1 - 0.42 * Math.max(0, Math.sin(t));
      return { x: Math.cos(t) * 0.78 * aperto, y: Math.sin(t) * 0.92 - 0.08 };
    });
  }
  if (formato === 'onibus' || formato === 'trem') {
    // Frente do veiculo: caixa arredondada, parabrisa e rodas.
    const pontos: { x: number; y: number }[] = [];
    for (let ordem = 0; ordem < 22; ordem++) {
      const t = (ordem / 22) * Math.PI * 2;
      pontos.push({
        x: Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 0.55) * 0.85,
        y: Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 0.55) * 0.72 - 0.08,
      });
    }
    pontos.push(
      { x: -0.45, y: -0.34 }, { x: 0, y: -0.34 }, { x: 0.45, y: -0.34 },
      { x: -0.55, y: 0.82 }, { x: 0.55, y: 0.82 },
      ...(formato === 'trem'
        ? [{ x: -0.3, y: -1.02 }, { x: 0.3, y: -1.02 }, { x: 0, y: -0.82 }]
        : [{ x: -0.62, y: 0.34 }, { x: 0.62, y: 0.34 }]),
    );
    return pontos;
  }
  if (formato === 'barca') {
    // Casco em trapezio, cabine no meio e mastro.
    return [
      { x: -1, y: 0.42 }, { x: -0.72, y: 0.78 }, { x: 0.72, y: 0.78 },
      { x: 1, y: 0.42 }, { x: 0.55, y: 0.42 }, { x: -0.55, y: 0.42 },
      { x: -0.42, y: 0.42 }, { x: -0.42, y: -0.02 }, { x: 0.42, y: -0.02 },
      { x: 0.42, y: 0.42 }, { x: -0.2, y: -0.02 }, { x: 0.2, y: -0.02 },
      { x: 0, y: -0.02 }, { x: 0, y: -0.72 }, { x: 0.34, y: -0.46 },
      { x: 0, y: -0.46 }, { x: -0.85, y: 0.6 }, { x: 0.85, y: 0.6 },
      { x: -0.3, y: 0.6 }, { x: 0.3, y: 0.6 },
    ];
  }
  const total = formato === 'anel' ? 30 : 26;
  return Array.from({ length: total }, (_, ordem) => {
    const angulo = (ordem / total) * Math.PI * 2;
    const raio = formato === 'anel' && ordem % 2 ? 0.58 : 1;
    return { x: Math.cos(angulo) * raio, y: Math.sin(angulo) * raio };
  });
}

function novoFogo(id: number, x: number, y: number, easterEgg: boolean): LancamentoFogo {
  const formatos = easterEgg ? FORMATOS_EASTER_EGG : FORMATOS_COMUNS;
  return {
    id, x, y,
    cor: CORES_FOGOS[id % CORES_FOGOS.length],
    cor2: CORES_FOGOS[(id + 2) % CORES_FOGOS.length],
    formato: formatos[id % formatos.length],
    escala: easterEgg ? 1.25 : 1,
  };
}

// Fogo de artificio da nota 5, todo na thread de UI (Reanimated) e em
// tres camadas animadas so: foguete com rastro, clarao e estouro. A
// versao anterior era uma view animada por faisca (umas 40 por fogo);
// com varios fogos ao mesmo tempo eram centenas de views e worklets, o
// aparelho engasgava e o cenario inteiro (nuvens, confete) travava e
// sumia ate o estouro acabar. Agora o estouro e um desenho SVG unico
// que abre, cai com gravidade e apaga como um todo, e o rastro faz
// parte do desenho do foguete. Progresso unico 0..2 (0..1 subida,
// 1..2 estouro) numa sequencia so: clique novo nao re-renderiza nem
// reinicia os fogos que ja estao no ar.

// Foguete com rastro: cabeca brilhante e cauda de faiscas desenhadas
// atras, cintilando enquanto sobe em arco ate o ponto tocado.
function RastroFoguete({ progresso, fogo, alturaBase, desvio }: {
  progresso: SharedValue<number>;
  fogo: LancamentoFogo;
  alturaBase: number;
  desvio: number;
}) {
  const estilo = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progresso.value));
    const cintila = 0.82 + 0.18 * Math.sin(progresso.value * 52 + fogo.id * 1.7);
    return {
      opacity: progresso.value >= 1 ? 0 : cintila * Math.min(1, p * 8 + 0.25),
      transform: [
        { translateX: fogo.x + Math.sin(p * Math.PI) * desvio },
        { translateY: alturaBase - 10 - p * (alturaBase - 10 - fogo.y) },
        // Inclina um pouco na direcao do arco, como foguete de verdade.
        { rotate: `${Math.cos(p * Math.PI) * desvio * 0.55}deg` },
      ],
    };
  });
  return (
    <Reanimated.View
      pointerEvents="none"
      style={[{
        position: 'absolute', left: -13, top: -13, width: 26, height: 78,
      }, estilo]}
    >
      <Svg width={26} height={78} viewBox="-13 -13 26 78">
        <Defs>
          <LinearGradient id={`rastro${fogo.id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFF7D6" stopOpacity="0.95" />
            <Stop offset="0.35" stopColor={fogo.cor} stopOpacity="0.75" />
            <Stop offset="1" stopColor={fogo.cor2} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path
          d="M0,2 C3.4,16 2.6,34 0,58 C-2.6,34 -3.4,16 0,2 Z"
          fill={`url(#rastro${fogo.id})`}
        />
        <Circle cx="-4.5" cy="20" r="1.9" fill={fogo.cor2} opacity="0.85" />
        <Circle cx="4.8" cy="30" r="1.6" fill={fogo.cor} opacity="0.8" />
        <Circle cx="-3.6" cy="42" r="1.4" fill="#FFF7D6" opacity="0.7" />
        <Circle cx="3.2" cy="52" r="1.1" fill={fogo.cor2} opacity="0.55" />
        <Circle cx="0" cy="0" r="6.5" fill="#FFF7D6" stroke={fogo.cor} strokeWidth="3" />
      </Svg>
    </Reanimated.View>
  );
}

// Estouro: desenho unico com os riscos do formato (circulo, anel,
// estrela, gota, veiculos), que abre a partir do centro, segura o
// desenho um instante, cai com gravidade e apaga. Um SVG so no lugar
// de uma view por faisca.
function EstouroFogo({ progresso, fogo, alcance }: {
  progresso: SharedValue<number>;
  fogo: LancamentoFogo;
  alcance: number;
}) {
  const pontos = pontosDoFormato(fogo.formato);
  const estilo = useAnimatedStyle(() => {
    const e = Math.min(1, Math.max(0, progresso.value - 1));
    const abertura = 1 - Math.pow(1 - e, 3);
    // Cintila de leve no fim, como faisca apagando, sem piscar a cena.
    const cintila = e > 0.55 ? 0.88 + 0.12 * Math.sin(e * 42 + fogo.id) : 1;
    return {
      opacity: e <= 0 ? 0 : cintila * (e < 0.62 ? 1 : 1 - (e - 0.62) / 0.38),
      transform: [
        { translateX: fogo.x },
        { translateY: fogo.y + 46 * alcance * e * e },
        { scale: alcance * (0.12 + 0.88 * abertura) },
      ],
    };
  });
  return (
    <Reanimated.View
      pointerEvents="none"
      style={[{
        position: 'absolute', left: -72, top: -72, width: 144, height: 144,
      }, estilo]}
    >
      <Svg width={144} height={144} viewBox="-72 -72 144 144">
        {pontos.map((ponto, ordem) => {
          const cor = ordem % 3 === 0 ? fogo.cor2 : ordem % 3 === 1 ? fogo.cor : '#FFF7D6';
          // Risco alongado na direcao do voo, com pontinho brilhante na
          // ponta: e o risco, nao bolinha solta, que le como faisca.
          return (
            <React.Fragment key={ordem}>
              <Line
                x1={ponto.x * 34} y1={ponto.y * 34}
                x2={ponto.x * 56} y2={ponto.y * 56}
                stroke={cor} strokeWidth={3.4} strokeLinecap="round"
              />
              <Circle cx={ponto.x * 58} cy={ponto.y * 58} r={2.1} fill={cor} />
            </React.Fragment>
          );
        })}
        <Circle cx="0" cy="0" r="5" fill="#FFF7D6" opacity="0.9" />
      </Svg>
    </Reanimated.View>
  );
}

const FogoArtificio = memo(function FogoArtificio({ fogo, alturaBase, movimentoReduzido, aoTerminar }: {
  fogo: LancamentoFogo;
  alturaBase: number;
  movimentoReduzido: boolean;
  aoTerminar: (id: number) => void;
}) {
  const progresso = useSharedValue(movimentoReduzido ? 1 : 0);
  // Callback em ref: pai recriando a funcao a cada render nao pode
  // reiniciar a animacao dos fogos que ja estao no ar, senao cada
  // clique novo congela os anteriores e eles parecem andar em fila.
  const aoTerminarRef = useRef(aoTerminar);
  aoTerminarRef.current = aoTerminar;
  const distanciaSubida = Math.max(40, alturaBase - fogo.y);
  const desvio = (fogo.id % 5 - 2) * 7;
  const alcance = (movimentoReduzido ? 0.45 : 1) * fogo.escala;

  useEffect(() => {
    const terminar = (id: number) => aoTerminarRef.current(id);
    if (movimentoReduzido) {
      progresso.value = withTiming(2, {
        duration: 650, easing: EasingReanimated.out(EasingReanimated.quad),
      }, (concluiu) => { if (concluiu) runOnJS(terminar)(fogo.id); });
    } else {
      progresso.value = withSequence(
        withTiming(1, {
          duration: Math.max(400, Math.min(660, 330 + distanciaSubida * 0.48)),
          easing: EasingReanimated.out(EasingReanimated.cubic),
        }),
        withTiming(2, {
          duration: 900, easing: EasingReanimated.out(EasingReanimated.quad),
        }, (concluiu) => { if (concluiu) runOnJS(terminar)(fogo.id); }),
      );
    }
    return () => cancelAnimation(progresso);
    // Nasce, sobe, estoura e sai: nada aqui pode reiniciar no meio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const estiloLancamento = useAnimatedStyle(() => ({
    opacity: interpolate(progresso.value, [0, 0.16, 0.4, 1], [0.8, 0.45, 0, 0]),
    transform: [
      { translateX: fogo.x },
      { translateY: alturaBase - 6 },
      { scale: interpolate(progresso.value, [0, 0.4], [0.5, 2.1]) },
    ],
  }));
  const estiloClarao = useAnimatedStyle(() => {
    const e = Math.min(1, Math.max(0, progresso.value - 1));
    return {
      opacity: e <= 0
        ? 0
        : interpolate(e, [0, 0.18, 1], [0.5, 0.14, 0]),
      transform: [
        { translateX: fogo.x },
        { translateY: fogo.y },
        { scale: interpolate(e, [0, 1], [0.35, 1.9]) },
      ],
    };
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Reanimated.View
        pointerEvents="none"
        style={[{
          position: 'absolute', left: -16, top: -16, width: 32, height: 32,
          borderRadius: 16, backgroundColor: fogo.cor,
        }, estiloLancamento]}
      />
      {!movimentoReduzido && (
        <RastroFoguete
          progresso={progresso} fogo={fogo}
          alturaBase={alturaBase} desvio={desvio}
        />
      )}
      <Reanimated.View
        pointerEvents="none"
        style={[{
          position: 'absolute', left: -20, top: -20, width: 40, height: 40,
          borderRadius: 20, backgroundColor: fogo.cor,
        }, estiloClarao]}
      />
      <EstouroFogo progresso={progresso} fogo={fogo} alcance={alcance} />
    </View>
  );
});

const CenaClimaNota = memo(function CenaClimaNota({ nota, movimentoReduzido, semParticulas = false }: {
  nota: number;
  movimentoReduzido: boolean;
  // Ceu expandido aberto: a cena do card esta apagada atras da janela
  // e nao precisa animar particula nem relampago escondidos.
  semParticulas?: boolean;
}) {
  // Menos particulas que a primeira versao (22/14/12/18): o desenho
  // e o mesmo, mas cada view animada custa no aparelho fraco.
  const totalParticulas = semParticulas ? 0 : nota === 1 ? 16 : nota === 2 ? 11 : nota === 4 ? 10 : nota === 5 ? 14 : 0;
  return (
    <>
      {nota === 3 ? <FundoNeblina /> : <CeuNota cores={CENAS_NOTA[nota].ceu} />}
      {nota === 1 && (
        <>
          <EstrelasCeu />
          <View style={{ position: 'absolute', top: 2, right: 10 }}>
            <LuaCheia tamanho={72} id="tempestade" />
          </View>
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={14} largura={176} duracao={17000} fase={0.42}
            cor="#1E2A44" realce="rgba(148,163,184,0.22)" sombra="rgba(0,0,0,0.4)"
          />
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={56} largura={128} duracao={23000} fase={0.72}
            cor="#16213A" realce="rgba(148,163,184,0.16)" sombra="rgba(0,0,0,0.35)"
            opacidade={0.9}
          />
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={-8} largura={104} duracao={14000} fase={0.16}
            cor="#24334F" realce="rgba(148,163,184,0.26)" sombra="rgba(0,0,0,0.3)"
            opacidade={0.85}
          />
          {!movimentoReduzido && !semParticulas && <RelampagoNota />}
        </>
      )}
      {nota === 2 && (
        <>
          <View style={{ position: 'absolute', top: 4, right: 16 }}>
            <LuaCheia tamanho={60} id="chuva" />
          </View>
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={20} largura={158} duracao={20000} fase={0.38}
            cor="#54687F" realce="rgba(226,232,240,0.28)" sombra="rgba(15,23,42,0.35)"
          />
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={64} largura={112} duracao={27000} fase={0.68}
            cor="#485C72" realce="rgba(226,232,240,0.2)" sombra="rgba(15,23,42,0.3)"
            opacidade={0.9}
          />
        </>
      )}
      {nota === 3 && (
        <>
          <BancoNeblina ordem={0} topo={30} largura={360} opacidade={0.75} movimentoReduzido={movimentoReduzido} />
          <BancoNeblina ordem={1} topo={72} largura={420} opacidade={0.9} movimentoReduzido={movimentoReduzido} />
          <BancoNeblina ordem={2} topo={112} largura={380} opacidade={0.8} movimentoReduzido={movimentoReduzido} />
        </>
      )}
      {nota >= 4 && (
        <>
          <View style={{ position: 'absolute', top: -26, right: -14 }}>
            <SolSuave tamanho={nota === 5 ? 138 : 124} forte={nota === 5} />
          </View>
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={86} largura={132} duracao={24000} fase={0.55}
            cor="#FFFFFF" realce="#FFFFFF" sombra="rgba(125,211,252,0.45)"
            opacidade={0.9}
          />
          <NuvemPassando movimentoReduzido={movimentoReduzido}
            topo={18} largura={92} duracao={18000} fase={0.2}
            cor="#FFFFFF" realce="#FFFFFF" sombra="rgba(125,211,252,0.4)"
            opacidade={0.75}
          />
        </>
      )}
      {!movimentoReduzido && Array.from({ length: totalParticulas }, (_, ordem) => (
        <ParticulaClima key={`${nota}-${ordem}`} nota={nota} ordem={ordem} />
      ))}
    </>
  );
});

const ClimaNota = memo(function ClimaNota({ nota, fogos, alturaCard, movimentoReduzido, esmaecer, aoTerminarFogo }: {
  nota: number;
  fogos: LancamentoFogo[];
  alturaCard: number;
  movimentoReduzido: boolean;
  // Ceu expandido aberto: a cena do card apaga enquanto a janela do
  // ceu cresce a partir dele, pra nao existirem dois climas na tela.
  esmaecer?: boolean;
  aoTerminarFogo: (id: number) => void;
}) {
  const cena = CENAS_NOTA[nota];
  const presenca = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(presenca, {
      toValue: esmaecer ? 0 : 1, duration: 380, useNativeDriver: true,
    }).start();
  }, [presenca, esmaecer]);
  return (
    <View
      pointerEvents="none"
      style={[styles.climaNota, { backgroundColor: cena.fundo }]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { opacity: presenca }]}
      >
        <CenaClimaNota nota={nota} movimentoReduzido={movimentoReduzido} semParticulas={esmaecer} />
      </Animated.View>
      {nota === 5 && fogos.map(fogo => (
        <FogoArtificio
          key={fogo.id} fogo={fogo} alturaBase={alturaCard}
          movimentoReduzido={movimentoReduzido}
          aoTerminar={aoTerminarFogo}
        />
      ))}
      {nota === 5 && (
        <Text style={{
          position: 'absolute', right: 12, bottom: 8, fontSize: 10.5,
          fontWeight: '700', color: cena.titulo, opacity: 0.65,
        }}>
          Toque no céu pra soltar fogos
        </Text>
      )}
    </View>
  );
});

// Easter egg da nota 5: tocar rapido e sem parar no card expande o dia
// perfeito pra folha inteira. A expansao nasce do retangulo do card e
// abre ate preencher a folha, como uma janela que cresce: a cena ja
// esta no lugar final atras dela, entao nao existe um clima no card e
// outro na tela ao mesmo tempo. Toque em qualquer ponto da folha solta
// fogo ali, sem bloquear o formulario. Sai ao fechar, enviar,
// descartar ou sair da nota 5; abrir de novo volta ao normal.
interface RetanguloCeu { x: number; y: number; largura: number; altura: number }

const FundoCeuExpandido = memo(function FundoCeuExpandido({ alturaFolha, movimentoReduzido }: {
  alturaFolha: number;
  movimentoReduzido: boolean;
}) {
  return (
    <>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.48 }}>
          <CeuNota cores={CENAS_NOTA[5].ceu} />
        </View>
        <View style={{ position: 'absolute', top: -34, right: -20, opacity: 0.9 }}>
          <SolSuave tamanho={190} forte />
        </View>
        <NuvemPassando movimentoReduzido={movimentoReduzido}
          topo={54} largura={150} duracao={26000} fase={0.3}
          cor="#FFFFFF" realce="rgba(255,255,255,0.95)" sombra="rgba(125,211,252,0.35)"
          opacidade={0.85}
        />
        <NuvemPassando movimentoReduzido={movimentoReduzido}
          topo={190} largura={110} duracao={33000} fase={0.62}
          cor="#FFFFFF" realce="rgba(255,255,255,0.9)" sombra="rgba(125,211,252,0.3)"
          opacidade={0.7}
        />
        {!movimentoReduzido && Array.from({ length: 18 }, (_, ordem) => (
          <ParticulaClima
            key={ordem} nota={5} ordem={ordem}
            quedaMaxima={Math.max(320, alturaFolha)}
          />
        ))}
    </>
  );
});

function CeuExpandido({ larguraFolha, alturaFolha, origem, movimentoReduzido, lancadorRef, aoFechar }: {
  larguraFolha: number;
  alturaFolha: number;
  origem: RetanguloCeu | null;
  movimentoReduzido: boolean;
  lancadorRef: React.MutableRefObject<((x: number, y: number) => void) | null>;
  aoFechar: () => void;
}) {
  // Fogos da folha moram aqui dentro: lancar um nao re-renderiza o
  // formulario inteiro, que era o que segurava a thread JS e fazia o
  // foguete nascer congelado embaixo.
  const [fogos, setFogos] = useState<LancamentoFogo[]>([]);
  const proximoFogo = useRef(1000);
  const lancar = useCallback((x: number, y: number) => {
    const id = proximoFogo.current++;
    setFogos(atuais => [...atuais.slice(-11), novoFogo(id, x, y, true)]);
  }, []);
  useEffect(() => {
    lancadorRef.current = lancar;
    return () => { lancadorRef.current = null; };
  }, [lancar, lancadorRef]);
  useEffect(() => {
    if (movimentoReduzido) return;
    const automatico = () => lancar(
      larguraFolha * (0.12 + Math.random() * 0.76),
      alturaFolha * (0.1 + Math.random() * 0.42),
    );
    const primeiro = setTimeout(automatico, 500);
    const ciclo = setInterval(automatico, 1900);
    return () => { clearTimeout(primeiro); clearInterval(ciclo); };
    // tamanho entra so como referencia do sorteio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movimentoReduzido, lancar]);
  const terminarFogo = useCallback((id: number) =>
    setFogos(atuais => atuais.filter(fogo => fogo.id !== id)), []);

  const expansao = useSharedValue(0);
  const fechando = useRef(false);
  useEffect(() => {
    expansao.value = withTiming(1, {
      duration: movimentoReduzido ? 0 : 680,
      easing: EasingReanimated.inOut(EasingReanimated.cubic),
    });
  }, [expansao, movimentoReduzido]);
  const fecharAnimado = () => {
    if (fechando.current) return;
    fechando.current = true;
    expansao.value = withTiming(0, {
      duration: movimentoReduzido ? 0 : 440,
      easing: EasingReanimated.inOut(EasingReanimated.cubic),
    }, (concluiu) => { if (concluiu) runOnJS(aoFechar)(); });
  };

  const inicio = origem ?? { x: 0, y: 0, largura: larguraFolha, altura: alturaFolha };
  // Dependencias fechadas nos valores que a janela usa: lancar fogo
  // re-renderiza este componente, e sem isso os estilos animados eram
  // registrados de novo e reaplicados a cada fogo, fazendo a cena
  // (nuvens) pular de posicao sem parar no ceu expandido.
  const estiloJanela = useAnimatedStyle(() => ({
    left: interpolate(expansao.value, [0, 1], [inicio.x, 0]),
    top: interpolate(expansao.value, [0, 1], [inicio.y, 0]),
    width: interpolate(expansao.value, [0, 1], [inicio.largura, larguraFolha]),
    height: interpolate(expansao.value, [0, 1], [inicio.altura, alturaFolha]),
    borderRadius: interpolate(expansao.value, [0, 1], [18, 24]),
    opacity: interpolate(expansao.value, [0, 0.12, 1], [0.35, 1, 1]),
  }), [inicio.x, inicio.y, inicio.largura, inicio.altura, larguraFolha, alturaFolha]);
  // A cena fica parada no tamanho final e a janela recorta: conforme
  // ela cresce, o ceu aparece, sem esticar sol, nuvem ou confete.
  const estiloCena = useAnimatedStyle(() => ({
    transform: [
      { translateX: -interpolate(expansao.value, [0, 1], [inicio.x, 0]) },
      { translateY: -interpolate(expansao.value, [0, 1], [inicio.y, 0]) },
    ],
  }), [inicio.x, inicio.y]);
  const estiloSelo = useAnimatedStyle(() => ({
    opacity: interpolate(expansao.value, [0.55, 1], [0, 1]),
    transform: [{
      translateY: interpolate(expansao.value, [0.55, 1], [14, 0]),
    }],
  }), []);

  return (
    <>
    <Reanimated.View
      pointerEvents="none"
      style={[styles.ceuExpandido, estiloJanela]}
    >
      <Reanimated.View
        pointerEvents="none"
        style={[{
          position: 'absolute', left: 0, top: 0,
          width: larguraFolha, height: alturaFolha,
        }, estiloCena]}
      >
        <FundoCeuExpandido alturaFolha={alturaFolha} movimentoReduzido={movimentoReduzido} />
        {fogos.map(fogo => (
          <FogoArtificio
            key={fogo.id} fogo={fogo} alturaBase={alturaFolha}
            movimentoReduzido={movimentoReduzido}
            aoTerminar={terminarFogo}
          />
        ))}
      </Reanimated.View>
    </Reanimated.View>
      <Reanimated.View style={[styles.ceuExpandidoSelo, estiloSelo]}>
        <Text style={styles.ceuExpandidoTexto}>
          Céu inteiro desbloqueado · toque pra soltar fogos
        </Text>
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Voltar o clima pro card da nota"
          onPress={fecharAnimado}
          hitSlop={8}
          style={styles.ceuExpandidoFechar}
        >
          <Text style={styles.ceuExpandidoFecharTexto}>Voltar</Text>
        </PressablePadrao>
      </Reanimated.View>
    </>
  );
}

const REACOES_NOTA: { Icone: typeof Frown; frase: string }[] = [
  { Icone: Frown, frase: 'Poxa, foi mal' },
  { Icone: Annoyed, frase: 'Podia ser melhor' },
  { Icone: Meh, frase: 'Tá no caminho' },
  { Icone: Smile, frase: 'Que bom!' },
  { Icone: Laugh, frase: 'Amamos ouvir isso!' },
];

// Estrela da nota: cheia e amarelo puro, sem contorno de outra cor;
// vazia e so o contorno cinza. Ao escolher, as cheias pulam em cascata.
function EstrelaNota({ cheia, ordem, cores }: {
  cheia: boolean;
  ordem: number;
  cores: ReturnType<typeof useTema>['cores'];
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const escala = useRef(new Animated.Value(1)).current;
  const anterior = useRef(cheia);
  useEffect(() => {
    if (anterior.current === cheia) return;
    anterior.current = cheia;
    if (movimentoReduzido || !cheia) return;
    escala.setValue(0.6);
    Animated.spring(escala, {
      toValue: 1, damping: 9, stiffness: 260, delay: ordem * 55,
      useNativeDriver: true,
    }).start();
  }, [cheia, ordem, movimentoReduzido, escala]);
  return (
    <Animated.View style={{ transform: [{ scale: escala }] }}>
      <Star
        size={30}
        color={cheia ? cores.fundoPrimario : cores.iconeSecundario}
        fill={cheia ? cores.fundoPrimario : 'transparent'}
        strokeWidth={2}
      />
    </Animated.View>
  );
}

// Nota com reacao: o rosto acompanha a nota, do desapontado ao radiante,
// entrando com um pulo e leve giro a cada troca.
const NotaApp = memo(function NotaApp({ nota, aoEscolher, cores }: {
  nota?: number;
  aoEscolher: (nota?: number) => void;
  cores: ReturnType<typeof useTema>['cores'];
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const pulo = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (nota === undefined || movimentoReduzido) return;
    pulo.setValue(0.4);
    Animated.spring(pulo, {
      toValue: 1, damping: 8, stiffness: 240, useNativeDriver: true,
    }).start();
  }, [nota, movimentoReduzido, pulo]);
  const reacao = nota ? REACOES_NOTA[nota - 1] : null;
  const IconeReacao = reacao?.Icone ?? Meh;
  return (
    <View style={styles.notaLinha} pointerEvents="box-none">
      <View style={styles.notas} pointerEvents="box-none">
        {[1, 2, 3, 4, 5].map(valor => (
          <PressablePadrao
            key={valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: nota === valor }}
            accessibilityLabel={`Nota ${valor} de 5`}
            onPress={() => { hapticTick(); aoEscolher(nota === valor ? undefined : valor); }}
            style={({ pressed }) => [styles.notaBotao, { transform: [{ scale: pressed ? 1.15 : 1 }] }]}
          >
            <EstrelaNota cheia={nota !== undefined && valor <= nota} ordem={valor - 1} cores={cores} />
          </PressablePadrao>
        ))}
      </View>
      <View
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={[styles.reacaoNota, { backgroundColor: cores.fundoSecundario }]}
      >
        <Animated.View style={{
          transform: [
            { scale: pulo },
            { rotate: pulo.interpolate({ inputRange: [0.4, 1], outputRange: ['-18deg', '0deg'] }) },
          ],
        }}>
          <IconeReacao
            size={22}
            color={reacao ? cores.textoDestaque : cores.iconeSecundario}
            strokeWidth={2}
          />
        </Animated.View>
        <Text style={{ color: reacao ? cores.textoPrimario : cores.textoSecundario, fontSize: 12, fontWeight: '700' }}>
          {reacao?.frase ?? 'Toque pra avaliar'}
        </Text>
      </View>
    </View>
  );
});


// Coordenada do toque sem quebrar: em toques muito rapidos o evento
// pode chegar com nativeEvent nulo ou sem pageX/pageY (erro visto no
// aparelho). Sem coordenada valida, o toque e ignorado, nunca trava.
function coordenadaDoToque(evento: unknown): { pageX: number; pageY: number } | null {
  const nativo = (evento as { nativeEvent?: unknown } | null)?.nativeEvent as
    | { pageX?: unknown; pageY?: unknown; touches?: { pageX?: unknown; pageY?: unknown }[] }
    | null | undefined;
  const fonte = nativo && typeof nativo.pageX === 'number' ? nativo : nativo?.touches?.[0];
  if (!fonte || typeof fonte.pageX !== 'number' || typeof fonte.pageY !== 'number') return null;
  return { pageX: fonte.pageX, pageY: fonte.pageY };
}

// Formulario guiado e curto: tipo, categoria e descricao na frente;
// detalhes de ocorrencia recolhidos como opcionais. Titulo gerado da
// categoria e do contexto. Sem dado pessoal e sem log na tela: o
// diagnostico aparece em uma linha simples, com ajuda e interruptor.

// Card da nota: cena do clima atras, conteudo na frente. Na nota 5 o
// card inteiro e tocavel e solta um fogo onde tocou, quantas vezes
// quiser, alem dos fogos automaticos. Tocar rapido e sem parar abre o
// easter egg: o clima expande pra folha inteira (so na nota 5).
const TOQUES_EASTER_EGG = 9;
const JANELA_EASTER_EGG_MS = 2600;
function SecaoNota({ nota, aoEscolher, cores, climaExpandido, aoExpandirClima }: {
  nota?: number;
  aoEscolher: (nota?: number) => void;
  cores: ReturnType<typeof useTema>['cores'];
  climaExpandido: boolean;
  aoExpandirClima: (origemPagina: RetanguloCeu) => void;
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const [tamanho, setTamanho] = useState({ largura: 340, altura: 150 });
  const [fogos, setFogos] = useState<LancamentoFogo[]>([]);
  const proximoFogo = useRef(0);
  const cardRef = useRef<View>(null);
  const origemCard = useRef({ x: 0, y: 0 });
  const toquesRecentes = useRef<number[]>([]);

  const lancarFogo = (x: number, y: number) => {
    const id = proximoFogo.current++;
    setFogos(atuais => [...atuais.slice(-11), novoFogo(id, x, y, false)]);
  };

  // Toque em qualquer ponto do card solta fogo ali, sem bloquear as
  // estrelas: onTouchStart so observa, quem recebe o toque segue normal.
  const aoTocarCard = (evento: unknown) => {
    // Com o ceu expandido, quem solta o fogo e a folha: o toque no
    // card nao pode lancar dois fogos, um em cada camada.
    if (nota !== 5 || climaExpandido) return;
    const coordenada = coordenadaDoToque(evento);
    if (!coordenada) return;
    const { pageX, pageY } = coordenada;
    lancarFogo(
      Math.min(Math.max(pageX - origemCard.current.x, 8), tamanho.largura - 8),
      Math.min(Math.max(pageY - origemCard.current.y, 10), tamanho.altura - 14),
    );
    const agora = Date.now();
    toquesRecentes.current = [
      ...toquesRecentes.current.filter(toque => agora - toque < JANELA_EASTER_EGG_MS),
      agora,
    ];
    if (toquesRecentes.current.length >= TOQUES_EASTER_EGG) {
      toquesRecentes.current = [];
      hapticConfirmacao();
      // Mede o card agora: e desse retangulo que o ceu vai crescer.
      cardRef.current?.measureInWindow((x, y, largura, altura) =>
        aoExpandirClima({ x, y, largura, altura }));
    }
  };
  const terminarFogo = useCallback((id: number) =>
    setFogos(atuais => atuais.filter(fogo => fogo.id !== id)), []);
  const coresNota = useMemo(() => nota !== undefined ? {
    ...cores,
    iconeSecundario: CENAS_NOTA[nota].estrelaVazia,
    fundoSecundario: CENAS_NOTA[nota].pilulaFundo,
    textoPrimario: CENAS_NOTA[nota].pilulaTexto,
    textoSecundario: CENAS_NOTA[nota].pilulaTexto,
    textoDestaque: CENAS_NOTA[nota].destaque,
  } : cores, [cores, nota]);

  useEffect(() => {
    if (nota !== 5) { setFogos([]); toquesRecentes.current = []; return; }
    if (movimentoReduzido || climaExpandido) return;
    const automatico = () => lancarFogo(
      tamanho.largura * (0.18 + Math.random() * 0.64),
      tamanho.altura * (0.16 + Math.random() * 0.3),
    );
    const primeiro = setTimeout(automatico, 450);
    const ciclo = setInterval(automatico, 2100);
    return () => { clearTimeout(primeiro); clearInterval(ciclo); };
    // tamanho entra so como referencia do sorteio, sem reiniciar o ciclo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nota, movimentoReduzido, climaExpandido]);

  return (
    <View
      ref={cardRef}
      onTouchStart={aoTocarCard}
      style={[styles.secao, styles.secaoNota, {
        backgroundColor: cores.fundoPainel, borderColor: cores.bordaSuave,
      }]}
      onLayout={evento => {
        const { width, height } = evento.nativeEvent.layout;
        setTamanho(atual =>
          atual.largura === width && atual.altura === height
            ? atual
            : { largura: width, altura: height });
        cardRef.current?.measureInWindow((x, y) => { origemCard.current = { x, y }; });
      }}
    >
      {nota !== undefined && (
        <ClimaNota
          key={nota} nota={nota} fogos={fogos}
          alturaCard={tamanho.altura}
          movimentoReduzido={movimentoReduzido}
          esmaecer={climaExpandido}
          aoTerminarFogo={terminarFogo}
        />
      )}
      <View style={{ gap: 10, zIndex: 1 }} pointerEvents="box-none">
        <Text
          pointerEvents="none"
          style={[styles.rotulo, {
            color: nota !== undefined ? CENAS_NOTA[nota].titulo : cores.textoPrimario,
          }]}
        >
          Nota para o app (opcional)
        </Text>
        <NotaApp nota={nota} aoEscolher={aoEscolher} cores={coresNota} />
      </View>
    </View>
  );
}

export function FormularioReporte({
  visivel,
  aoFechar,
  contexto = 'configuracoes',
  contextoEstruturado,
  tipoInicial = 'problema',
  categoriaInicial,
  tituloInicial = '',
  cartaoTutorial,
}: {
  visivel: boolean;
  aoFechar: () => void;
  contexto?: string;
  contextoEstruturado?: ContextoEstruturadoReporte;
  cartaoTutorial?: React.ReactNode;
  tipoInicial?: TipoReporte;
  categoriaInicial?: string;
  tituloInicial?: string;
}) {
  const { cores, temaAtual } = useTema();
  const rotaAtual = usePathname();
  const tutorial = useTutorial();
  const insets = useSafeAreaInsets();
  const rolagem = useRef<ScrollView>(null);
  const campoTextoRef = useRef<TextInput>(null);
  const alturaFundo = useRef(0);
  const [recuoTeclado, setRecuoTeclado] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const mostrar = Keyboard.addListener('keyboardDidShow', e => {
      if (alturaFundo.current > 0)
        setRecuoTeclado(Math.max(0, alturaFundo.current - e.endCoordinates.screenY));
    });
    const ocultar = Keyboard.addListener('keyboardDidHide', () => setRecuoTeclado(0));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);
  const [tipo, setTipo] = useState<TipoReporte>(tipoInicial);
  const [categoria, setCategoria] = useState<string | undefined>(categoriaInicial);
  const [quando, setQuando] = useState<QuandoReporte | undefined>();
  const [frequencia, setFrequencia] = useState<FrequenciaReporte | undefined>();
  const [impacto, setImpacto] = useState<ImpactoReporte | undefined>();
  const [nota, setNota] = useState<number | undefined>();
  const [linhaInformada, setLinhaInformada] = useState('');
  const [titulo, setTitulo] = useState(tituloInicial);
  const [texto, setTexto] = useState('');
  const [incluirDiagnostico, setIncluirDiagnostico] = useState(true);
  const [detalhesAberto, setDetalhesAberto] = useState(false);
  const [diagnosticoAjudaAberta, setDiagnosticoAjudaAberta] = useState(false);
  const [estado, setEstado] = useState<Estado>('editando');
  // Easter egg do ceu expandido: nasce desligado a cada abertura e sai
  // ao fechar, enviar, descartar ou sair da nota 5.
  const [climaExpandido, setClimaExpandido] = useState(false);
  const [origemExpansao, setOrigemExpansao] = useState<RetanguloCeu | null>(null);
  const [tamanhoFolha, setTamanhoFolha] = useState({ largura: 380, altura: 700 });
  const folhaRef = useRef<View>(null);
  const origemFolha = useRef({ x: 0, y: 0 });
  // Lancador dos fogos da folha, registrado pelo ceu expandido: o
  // toque lanca direto nele, sem estado aqui, entao o formulario
  // inteiro nao re-renderiza a cada fogo.
  const lancadorFolhaRef = useRef<((x: number, y: number) => void) | null>(null);
  const movimentoReduzidoFolha = useMovimentoReduzido();
  useEffect(() => {
    if (nota !== 5 || !pedeNota(tipo) || estado === 'sucesso') {
      setClimaExpandido(false);
    }
  }, [nota, tipo, estado]);
  const aoTocarFolha = (evento: unknown) => {
    if (!climaExpandido || nota !== 5) return;
    const coordenada = coordenadaDoToque(evento);
    if (!coordenada) return;
    lancadorFolhaRef.current?.(
      Math.min(Math.max(coordenada.pageX - origemFolha.current.x, 10), tamanhoFolha.largura - 10),
      Math.min(Math.max(coordenada.pageY - origemFolha.current.y, 14), tamanhoFolha.altura - 20),
    );
  };
  const [jaGuardado, setJaGuardado] = useState(false);
  const guardandoPendente = useRef(false);
  useEffect(() => {
    if (!visivel) return;
    setTipo(tipoInicial); setTitulo(tituloInicial); setTexto('');
    setCategoria(categoriaInicial);
    setQuando(undefined); setFrequencia(undefined); setImpacto(undefined);
    setNota(undefined); setLinhaInformada('');
    setIncluirDiagnostico(true); setDetalhesAberto(false); setDiagnosticoAjudaAberta(false);
    setErro(''); setEstado('editando'); setClimaExpandido(false); setOrigemExpansao(null);
    if (tituloInicial) return;
    let ativo = true;
    void AsyncStorage.getItem(CHAVE_RASCUNHO).then((raw) => {
      if (!ativo || !raw) return;
      try {
        const rascunho = JSON.parse(raw) as RascunhoReporte;
        if (TIPOS_INICIAIS.some(opcao => opcao.valor === rascunho.tipo)
          || rascunho.tipo === 'outro') setTipo(rascunho.tipo);
        if (typeof rascunho.titulo === 'string') setTitulo(rascunho.titulo);
        if (typeof rascunho.texto === 'string') setTexto(rascunho.texto);
        if (typeof rascunho.categoria === 'string') setCategoria(rascunho.categoria);
        if (rascunho.quando) setQuando(rascunho.quando);
        if (rascunho.frequencia) setFrequencia(rascunho.frequencia);
        if (rascunho.impacto) setImpacto(rascunho.impacto);
        if (typeof rascunho.nota === 'number') setNota(rascunho.nota);
        if (typeof rascunho.linhaInformada === 'string') setLinhaInformada(rascunho.linhaInformada);
      } catch { /* rascunho ilegivel e ignorado */ }
    }).catch(() => {});
    return () => { ativo = false; };
  }, [visivel, tipoInicial, tituloInicial, categoriaInicial]);
  const [erro, setErro] = useState('');
  const tutorialReporte = chapter7ModalHost(tutorial.step) === 'report';
  const hospedandoTutorial = useRef(false);
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;
  useEffect(() => {
    if (!visivel || !tutorialReporte) return;
    hospedandoTutorial.current = true;
    tutorial.setChapter7Host('report');
  }, [visivel, tutorialReporte, tutorial.setChapter7Host]);
  useEffect(() => {
    if (visivel || !hospedandoTutorial.current) return;
    hospedandoTutorial.current = false;
    tutorial.setChapter7Host('root');
  }, [visivel, tutorial.setChapter7Host]);
  useEffect(() => {
    if (!hospedandoTutorial.current || tutorialReporte) return;
    hospedandoTutorial.current = false;
    tutorial.setChapter7Host('root');
    aoFecharRef.current();
  }, [tutorialReporte, tutorial.step, tutorial.setChapter7Host]);

  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const temTexto = titulo.trim().length > 0 || texto.trim().length > 0
    || linhaInformada.trim().length > 0;
  // Depois de enviar (ou descartar), texto e escolhas voltam ao
  // inicio: reabrir nao pode trazer o relato anterior de volta.
  const resetarFormulario = () => {
    setTipo(tipoInicial);
    setCategoria(categoriaInicial);
    setQuando(undefined); setFrequencia(undefined); setImpacto(undefined);
    setNota(undefined); setLinhaInformada('');
    setTitulo(tituloInicial); setTexto('');
    setIncluirDiagnostico(true);
    setDetalhesAberto(false); setDiagnosticoAjudaAberta(false);
    setEstado('editando'); setErro(''); setJaGuardado(false);
    setClimaExpandido(false); setOrigemExpansao(null);
  };
  const fechar = () => {
    if (estado === 'sucesso' || !temTexto) {
      // Enviado nao vira rascunho, mesmo fechando com o guardar ainda
      // em segundo plano: o relato ja foi aceito.
      void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
      resetarFormulario();
    } else {
      const rascunho: RascunhoReporte = {
        tipo, titulo, texto, categoria, quando, frequencia, impacto, nota, linhaInformada,
      };
      void AsyncStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(rascunho)).catch(() => {});
      setEstado('editando');
      setClimaExpandido(false);
      setOrigemExpansao(null);
      setJaGuardado(false);
      setErro('');
    }
    aoFechar();
  };
  const descartar = () => {
    void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    resetarFormulario();
    setConfirmandoDescarte(false);
    aoFechar();
  };

  const categorias = categoriasDoTipo(tipo);
  const categoriaAtual = categorias.find(c => c.valor === categoria);
  const contextoCompleto: ContextoEstruturadoReporte = {
    origem: contexto,
    ...contextoEstruturado,
  };
  const tituloGerado = gerarTituloReporte({
    tipo, categoria, contextoEstruturado: contextoCompleto, linhaInformada,
  });
  const podeEnviar = validarReporte({
    tipo, titulo, texto, categoria, quando, frequencia, impacto, nota,
  }).valido;
  const textoFaltando = texto.trim() ? '' : 'Para enviar, falta a descrição.';

  // Contexto que a pessoa reconhece de relance, sem lista tecnica.
  const contextoRotulo = [
    contextoCompleto.linhaCodigo ? `Linha ${contextoCompleto.linhaCodigo}` : null,
    contextoCompleto.paradaNome ?? null,
    contextoCompleto.sentido ? `sentido ${contextoCompleto.sentido}` : null,
  ].filter(Boolean).join(' · ');

  // Sucesso entra com um respiro, nao um corte seco.
  const escalaSucesso = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    if (estado !== 'sucesso') return;
    hapticConfirmacao();
    escalaSucesso.setValue(0.6);
    Animated.spring(escalaSucesso, {
      toValue: 1, damping: 12, stiffness: 220, useNativeDriver: true,
    }).start();
  }, [estado, escalaSucesso]);

  // Tremida curta no campo/botao: o toque sempre tem resposta, mesmo
  // quando falta descricao ou o envio falha.
  const tremida = useRef(new Animated.Value(0)).current;
  const tremer = () => {
    hapticEncaixe();
    tremida.setValue(0);
    Animated.sequence([1, -1, 0.7, -0.7, 0].map(alvo => Animated.timing(tremida, {
      toValue: alvo, duration: 55, useNativeDriver: true,
    }))).start();
  };
  const estiloTremida = {
    transform: [{ translateX: tremida.interpolate({ inputRange: [-1, 1], outputRange: [-7, 7] }) }],
  };

  // Envio otimista, sem load: valido, aprova na hora e mostra o
  // sucesso; guardar roda em segundo plano e so a falha avisa,
  // voltando pro formulario com o texto intacto pra tentar de novo.
  const enviar = () => {
    if (guardandoPendente.current) return;
    const validacao = validarReporte({
      tipo, titulo, texto, categoria, quando, frequencia, impacto, nota,
    });
    if (!validacao.valido) {
      // Botao nunca fica morto: avisa o que falta, treme e leva o foco
      // direto pra descricao.
      setEstado('erro');
      setErro(texto.trim() ? validacao.erro : 'Falta a descrição: conte pra gente o que aconteceu.');
      tremer();
      campoTextoRef.current?.focus();
      rolagem.current?.scrollToEnd({ animated: true });
      return;
    }
    guardandoPendente.current = true;
    setErro('');
    setJaGuardado(false);
    setEstado('sucesso');
    void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    void guardarReportePendente({
      tipo,
      titulo: titulo.trim() || tituloGerado,
      texto,
      contexto,
      tema: temaAtual,
      ultimaFuncionalidade: funcionalidadeDaRota(rotaAtual),
      categoria,
      quando: pedeDetalhesOcorrencia(tipo) ? quando : undefined,
      frequencia: pedeDetalhesOcorrencia(tipo) ? frequencia : undefined,
      impacto: pedeDetalhesOcorrencia(tipo) ? impacto : undefined,
      nota: pedeNota(tipo) ? nota : undefined,
      linhaInformada: linhaInformada.trim() || undefined,
      incluirDiagnostico,
      contextoEstruturado: incluirDiagnostico
        ? {
            ...contextoCompleto,
            // Linha informada a mao vira contexto estruturado, nao
            // so titulo: e o dado que a triagem filtra.
            ...(linhaInformada.trim() && !contextoCompleto.linhaCodigo
              ? { linhaCodigo: linhaInformada.trim().slice(0, 30) } : {}),
          }
        : undefined,
    }).then(({ duplicado }) => {
      guardandoPendente.current = false;
      setJaGuardado(duplicado);
      void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    }).catch((e) => {
      guardandoPendente.current = false;
      tremer();
      setEstado('erro');
      setErro(e instanceof ErroLimiteReporte
        ? `Você enviou vários reportes em pouco tempo. Aguarde ${textoAguardarReporte(e.aguardarMs)} e tente de novo — seu texto continua aqui.`
        : 'Não foi possível guardar seu reporte neste aparelho. Tente enviar de novo.');
    });
  };

  const rotulo = (textoRotulo: string) => (
    <Text style={[styles.rotulo, { color: cores.textoPrimario }]}>{textoRotulo}</Text>
  );

  return (
    <Modal visible={visivel} transparent animationType={tutorialReporte ? 'none' : 'slide'} statusBarTranslucent navigationBarTranslucent onRequestClose={fechar}>
      <StatusBar barStyle={temaAtual === 'escuro' ? 'light-content' : 'dark-content'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.raiz}>
      <View
        style={[styles.fundo, { paddingBottom: recuoTeclado }]}
        onLayout={e => { if (recuoTeclado === 0) alturaFundo.current = e.nativeEvent.layout.height; }}
      >
        {visivel && tutorialReporte && cartaoTutorial && <View style={{ paddingHorizontal: 14, paddingTop: insets.top + 8, paddingBottom: 8, flexShrink: 1 }}>
          {cartaoTutorial}
        </View>}
        <View
          ref={folhaRef}
          accessibilityViewIsModal
          onTouchStart={aoTocarFolha}
          onLayout={evento => {
            const { width, height } = evento.nativeEvent.layout;
            setTamanhoFolha(atual =>
              atual.largura === width && atual.altura === height
                ? atual
                : { largura: width, altura: height });
            folhaRef.current?.measureInWindow((x, y) => { origemFolha.current = { x, y }; });
          }}
          style={[styles.cartao, { backgroundColor: cores.fundoCard, borderColor: cores.borda }]}
        >
          <ScrollView
            ref={rolagem}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.conteudo, { paddingBottom: recuoTeclado > 0 ? 16 : Math.max(28, insets.bottom + 16) }]}
          >
          <View style={styles.cabecalho}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Falar com o NoPonto</Text>
              {estado !== 'sucesso' && (
                <Text style={[styles.subtituloCabecalho, { color: cores.textoSecundario }]}>
                  Conte pra gente, leva menos de um minuto.
                </Text>
              )}
            </View>
            <BotaoFechar rotulo="Fechar formulário" onPress={fechar} />
          </View>

          {estado === 'sucesso' ? (
            <View style={styles.sucesso}>
              <Animated.View style={[styles.seloSucesso, {
                backgroundColor: cores.fundoPrimario,
                transform: [{ scale: escalaSucesso }],
              }]}>
                <Check size={30} color={cores.textoSobrePrimario} strokeWidth={3} />
              </Animated.View>
              <Text style={[styles.mensagemSucesso, { color: cores.textoPrimario }]}>
                {MENSAGEM_SUCESSO[tipo]}
              </Text>
              <Text style={[styles.descricao, { color: cores.textoSecundario, textAlign: 'center' }]}>
                {jaGuardado
                  ? 'Esse reporte já estava guardado neste aparelho e segue para envio automático, sem duplicar.'
                  : 'Já está guardado e é enviado automaticamente. Se a conexão falhar, tentamos de novo sem você precisar fazer nada.'}
              </Text>
              <PressablePadrao
                accessibilityRole="button"
                onPress={fechar}
                style={({ pressed }) => [styles.botaoEnviar, {
                  backgroundColor: cores.fundoPrimario, alignSelf: 'stretch',
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                }]}
              >
                <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Fechar</Text>
              </PressablePadrao>
            </View>
          ) : (
            <>
              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportHow'} style={styles.tipos}>
                {TIPOS_INICIAIS.map(opcao => {
                  const selecionado = tipo === opcao.valor;
                  const Icone = opcao.Icone;
                  return (
                    <PressablePadrao
                      key={opcao.valor}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: selecionado }}
                      accessibilityLabel={opcao.rotulo}
                      onPress={() => { hapticTick(); setTipo(opcao.valor); setCategoria(undefined); }}
                      style={({ pressed }) => [styles.tipoCard, {
                        backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
                        borderColor: selecionado ? cores.fundoPrimario : cores.borda,
                        transform: [{ scale: pressed ? 0.97 : 1 }],
                      }]}
                    >
                      <View style={[styles.iconeTipo, {
                        backgroundColor: selecionado ? 'rgba(0,0,0,0.10)' : cores.fundoCard,
                      }]}>
                        <Icone size={18} color={selecionado ? cores.textoSobrePrimario : cores.textoDestaque} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.textoTipo, {
                          color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
                        }]}>
                          {opcao.rotulo}
                        </Text>
                        <TextoDeslizante
                          texto={opcao.subtitulo}
                          style={[styles.subtituloTipo, {
                            color: selecionado ? cores.textoSobrePrimario : cores.textoSecundario,
                            opacity: selecionado ? 0.75 : 1,
                          }]}
                        />
                      </View>
                    </PressablePadrao>
                  );
                })}
              </TutorialTarget>
              <PressablePadrao
                accessibilityRole="radio"
                accessibilityState={{ selected: tipo === 'outro' }}
                accessibilityLabel="Outro assunto"
                onPress={() => { setTipo('outro'); setCategoria('outro'); }}
                style={styles.outroDiscreto}
              >
                <MessageCircle size={14} color={cores.textoSecundario} />
                <Text style={{ color: cores.textoSecundario, fontSize: 13, fontWeight: tipo === 'outro' ? '800' : '600' }}>
                  Outro assunto
                </Text>
              </PressablePadrao>

              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportFields'} reveal clipRef={rolagem}>
              <View style={{ gap: 10 }}>
              {!!contextoRotulo && (
                <View style={[styles.contextoChip, { backgroundColor: cores.fundoSecundario }]}>
                  <MapPin size={14} color={cores.textoDestaque} />
                  <TextoDeslizante
                    texto={`Sobre: ${contextoRotulo}`}
                    style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: '600' }}
                  />
                </View>
              )}
              <View style={[styles.secao, { backgroundColor: cores.fundoPainel, borderColor: cores.bordaSuave }]}>
              {rotulo(tipo === 'linha_faltando' ? 'O que está faltando?' : 'Sobre o quê?')}
              <GradeCategorias
                opcoes={categorias}
                valor={categoria}
                aoEscolher={setCategoria}
                cores={cores}
                rotuloGrupo="Categoria"
              />

              {tipo === 'linha_faltando' && (
                <>
                  {rotulo('Linha ou parada (se souber)')}
                  <TextInput
                    accessibilityLabel="Linha ou parada que falta"
                    value={linhaInformada}
                    onChangeText={setLinhaInformada}
                    placeholder="Ex.: 838, sentido Recreio"
                    placeholderTextColor={cores.textoSecundario}
                    maxLength={80}
                    style={[styles.campoTitulo, {
                      color: cores.textoPrimario, borderColor: cores.borda,
                      backgroundColor: cores.fundoPainel,
                    }]}
                  />
                </>
              )}
              </View>

              {pedeDetalhesOcorrencia(tipo) && (
                <View>
                  <PressablePadrao
                    accessibilityRole="button"
                    accessibilityState={{ expanded: detalhesAberto }}
                    accessibilityLabel="Detalhes opcionais do problema"
                    onPress={() => { hapticTick(); setDetalhesAberto(!detalhesAberto); }}
                    style={styles.detalhesCabecalho}
                  >
                    <Text style={{ flex: 1, color: cores.textoSecundario, fontSize: 13, fontWeight: '700' }}>
                      Detalhes opcionais
                      {(quando || frequencia || impacto) ? ' · preenchidos' : ''}
                    </Text>
                    <ChevronDown
                      size={16} color={cores.textoSecundario}
                      style={{ transform: [{ rotate: detalhesAberto ? '180deg' : '0deg' }] }}
                    />
                  </PressablePadrao>
                  {detalhesAberto && (
                    <View style={{ gap: 10, paddingTop: 4 }}>
                      {rotulo('Quando aconteceu?')}
                      <Segmentado opcoes={OPCOES_QUANDO} valor={quando} aoEscolher={setQuando} cores={cores} rotuloGrupo="Quando aconteceu" />
                      {rotulo('Acontece com que frequência?')}
                      <Segmentado opcoes={OPCOES_FREQUENCIA} valor={frequencia} aoEscolher={setFrequencia} cores={cores} rotuloGrupo="Frequência" />
                      {rotulo('Quanto isso atrapalha?')}
                      <Segmentado opcoes={OPCOES_IMPACTO} valor={impacto} aoEscolher={setImpacto} cores={cores} rotuloGrupo="Impacto" />
                    </View>
                  )}
                </View>
              )}

              {pedeNota(tipo) && (
                <SecaoNota
                  nota={nota} aoEscolher={setNota} cores={cores}
                  climaExpandido={climaExpandido}
                  aoExpandirClima={(origemPagina) => {
                    setOrigemExpansao({
                      x: origemPagina.x - origemFolha.current.x,
                      y: origemPagina.y - origemFolha.current.y,
                      largura: origemPagina.largura,
                      altura: origemPagina.altura,
                    });
                    setClimaExpandido(true);
                  }}
                />
              )}

              <View style={styles.linhaRotulo}>
                {rotulo('Conte pra gente')}
                {texto.length > LIMITE_TEXTO_REPORTE - 200 && (
                  <Text style={[styles.contador, { color: cores.textoSecundario }]}>
                    {texto.length}/{LIMITE_TEXTO_REPORTE}
                  </Text>
                )}
              </View>
              <Animated.View style={estiloTremida}>
              <TextInput
                ref={campoTextoRef}
                accessibilityLabel="Descrição do reporte"
                value={texto}
                onChangeText={valor => { setTexto(valor); if (estado === 'erro') { setEstado('editando'); setErro(''); } }}
                placeholder={categoriaAtual?.placeholder
                  ?? 'Conte com suas palavras. Quanto mais detalhe, melhor.'}
                placeholderTextColor={cores.textoSecundario}
                multiline
                onFocus={() => setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 80)}
                maxLength={LIMITE_TEXTO_REPORTE}
                style={[styles.campoTexto, {
                  color: cores.textoPrimario,
                  borderColor: estado === 'erro' && !texto.trim() ? cores.perigo : cores.borda,
                  borderWidth: estado === 'erro' && !texto.trim() ? 1.5 : 1,
                  backgroundColor: cores.fundoPainel,
                }]}
              />
              </Animated.View>

              <View style={styles.diagnosticoLinha}>
                <ShieldCheck size={16} color={cores.textoSecundario} />
                <Text style={{ flex: 1, color: cores.textoSecundario, fontSize: 12, lineHeight: 16 }}>
                  {incluirDiagnostico
                    ? 'Junto vai só o básico do aparelho: versão, bateria e conexão.'
                    : 'Nada do aparelho vai junto deste reporte.'}
                </Text>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Sobre as informações do aparelho"
                  accessibilityState={{ expanded: diagnosticoAjudaAberta }}
                  onPress={() => setDiagnosticoAjudaAberta(!diagnosticoAjudaAberta)}
                  hitSlop={8}
                  style={styles.botaoAjuda}
                >
                  <CircleHelp size={17} color={diagnosticoAjudaAberta ? cores.textoDestaque : cores.textoSecundario} />
                </PressablePadrao>
              </View>
              {diagnosticoAjudaAberta && (
                <View style={[styles.diagnosticoAjuda, { backgroundColor: cores.fundoPainel }]}>
                  <Text style={{ color: cores.textoSecundario, fontSize: 12, lineHeight: 17 }}>
                    Pra entender o problema mais rápido, recebemos junto a versão do app,
                    o modelo do aparelho, a bateria, a conexão e um registro técnico recente
                    do app. Sem sua localização e sem o que você digitou em buscas.
                  </Text>
                  <View style={styles.linhaInterruptor}>
                    <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 13, fontWeight: '600' }}>
                      Incluir essas informações
                    </Text>
                    <Interruptor
                      valor={incluirDiagnostico}
                      rotulo="Incluir informações do aparelho"
                      compacto
                      onAlternar={setIncluirDiagnostico}
                    />
                  </View>
                </View>
              )}

              {estado === 'erro' && !!erro && (
                <View accessibilityLiveRegion="assertive" style={styles.caixaErro}>
                  <Text style={styles.erro}>{erro}</Text>
                </View>
              )}
              <Animated.View style={estiloTremida}>
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel="Enviar reporte"
                accessibilityHint={textoFaltando || undefined}
                onPress={enviar}
                style={({ pressed }) => [styles.botaoEnviar, {
                  backgroundColor: cores.fundoPrimario,
                  opacity: podeEnviar ? 1 : 0.55,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                }]}
              >
                <Send size={17} color={cores.textoSobrePrimario} strokeWidth={2.2} />
                <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Enviar</Text>
              </PressablePadrao>
              </Animated.View>
              {temTexto && (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Descartar rascunho do reporte"
                  onPress={() => setConfirmandoDescarte(true)}
                  style={styles.botaoDescartar}
                >
                  <Text style={[styles.textoDescartar, { color: cores.perigo }]}>Descartar rascunho</Text>
                </PressablePadrao>
              )}
              </View>
              </TutorialTarget>
            </>
          )}
          </ScrollView>
          {climaExpandido && nota === 5 && estado !== 'sucesso' && (
            <CeuExpandido
              larguraFolha={tamanhoFolha.largura}
              alturaFolha={tamanhoFolha.altura}
              origem={origemExpansao}
              movimentoReduzido={movimentoReduzidoFolha}
              lancadorRef={lancadorFolhaRef}
              aoFechar={() => setClimaExpandido(false)}
            />
          )}
        </View>
      </View>
      </KeyboardAvoidingView>
      <Confirmacao
        visivel={confirmandoDescarte}
        titulo="Descartar rascunho?"
        descricao="O que você escreveu será apagado. Fechar sem descartar guarda o rascunho para continuar depois."
        variante="destrutiva"
        confirmarTexto="Descartar"
        cancelarTexto="Continuar editando"
        onCancelar={() => setConfirmandoDescarte(false)}
        onConfirmar={descartar}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  fundo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  cartao: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1,
    borderBottomWidth: 0, maxHeight: '94%', flexShrink: 1, overflow: 'hidden',
  },
  conteudo: { padding: 22, gap: 12 },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  titulo: { fontSize: 20, fontWeight: '800' },
  subtituloCabecalho: { fontSize: 13, lineHeight: 17, marginTop: 2 },
  descricao: { fontSize: 14, lineHeight: 19 },
  campoTexto: {
    minHeight: 104, borderWidth: 1, borderRadius: 16, padding: 14,
    fontSize: 15, textAlignVertical: 'top',
  },
  rotulo: { fontSize: 13, fontWeight: '700' },
  linhaRotulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contador: { fontSize: 12 },
  botaoAjuda: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipoCard: {
    flexBasis: '47%', flexGrow: 1, minHeight: 64, borderWidth: 1, borderRadius: 16,
    paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', gap: 10, alignItems: 'center',
  },
  iconeTipo: {
    width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  textoTipo: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  subtituloTipo: { fontSize: 11, lineHeight: 14, marginTop: 1 },
  contextoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999,
    paddingHorizontal: 12, minHeight: 36, alignSelf: 'flex-start', maxWidth: '100%',
  },
  detalhesCabecalho: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  diagnosticoLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  diagnosticoAjuda: { borderRadius: 14, padding: 12, gap: 10 },
  outroDiscreto: {
    flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start',
    minHeight: 36, paddingHorizontal: 4,
  },
  secao: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 },
  gradeCategorias: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tileCategoria: {
    minHeight: 62, borderWidth: 1, borderRadius: 16, paddingHorizontal: 11,
    paddingVertical: 10, flexDirection: 'row', gap: 9, alignItems: 'center',
  },
  iconeCategoria: {
    width: 34, height: 34, borderRadius: 11, alignItems: 'center',
    justifyContent: 'center', flexShrink: 0,
  },
  textoCategoria: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 16, fontWeight: '700' },
  seloCategoria: {
    position: 'absolute', top: 7, right: 7, width: 18, height: 18,
    borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center', justifyContent: 'center',
  },
  segmentado: {
    flexDirection: 'row', borderRadius: 14, padding: 4, position: 'relative',
  },
  segmentadoIndicador: {
    position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 10,
  },
  segmentadoOpcao: {
    flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  textoSegmentado: { fontSize: 12.5 },
  secaoNota: { position: 'relative', overflow: 'hidden' },
  climaNota: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 18, overflow: 'hidden',
  },
  ceuExpandido: {
    position: 'absolute', zIndex: 3, overflow: 'hidden',
  },
  ceuExpandidoSelo: {
    position: 'absolute', bottom: 16, alignSelf: 'center', zIndex: 4,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(30,58,138,0.82)', borderRadius: 999,
    paddingLeft: 14, paddingRight: 6, paddingVertical: 6,
  },
  ceuExpandidoTexto: { color: '#EFF6FF', fontSize: 12, fontWeight: '700' },
  ceuExpandidoFechar: {
    backgroundColor: '#FACC15', borderRadius: 999,
    paddingHorizontal: 12, minHeight: 30, justifyContent: 'center',
  },
  ceuExpandidoFecharTexto: { color: '#422006', fontSize: 12, fontWeight: '800' },
  notaLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  notas: { flexDirection: 'row', gap: 2 },
  notaBotao: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  reacaoNota: {
    flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999,
    paddingHorizontal: 12, minHeight: 40,
  },
  campoTitulo: {
    minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15,
  },
  linhaInterruptor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  caixaErro: {
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11,
    backgroundColor: 'rgba(239,68,68,.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,.35)',
  },
  erro: { color: '#BF4545', fontSize: 13, lineHeight: 17, fontWeight: '600' },
  botaoEnviar: {
    minHeight: 54, borderRadius: 16, alignItems: 'center', flexDirection: 'row', gap: 8,
    justifyContent: 'center', paddingHorizontal: 24, marginTop: 4,
  },
  textoBotao: { fontSize: 15, fontWeight: '700' },
  botaoDescartar: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textoDescartar: { fontSize: 13, fontWeight: '700' },
  sucesso: { alignItems: 'center', gap: 14, paddingVertical: 16 },
  seloSucesso: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  mensagemSucesso: { fontSize: 16, fontWeight: '700', textAlign: 'center', lineHeight: 21 },
});
