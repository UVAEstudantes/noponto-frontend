import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Annoyed, Bug, Check, ChevronDown, CircleHelp, Flag, Frown, HelpCircle, Laugh, Lightbulb, MapPin, Meh, MessageCircle, Send, ShieldCheck, Smile, Star } from 'lucide-react-native';
import BotaoFechar from './ui/BotaoFechar';
import PressablePadrao from './ui/PressablePadrao';
import Interruptor from './ui/Interruptor';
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

function Chips<T extends string>({
  opcoes, valor, aoEscolher, cores, rotuloGrupo,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor?: T;
  aoEscolher: (valor: T) => void;
  cores: ReturnType<typeof useTema>['cores'];
  rotuloGrupo: string;
}) {
  return (
    <View style={styles.chips} accessibilityLabel={rotuloGrupo}>
      {opcoes.map(opcao => {
        const selecionado = valor === opcao.valor;
        return (
          <PressablePadrao
            key={opcao.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: selecionado }}
            accessibilityLabel={opcao.rotulo}
            onPress={() => { hapticTick(); aoEscolher(opcao.valor); }}
            style={({ pressed }) => [styles.chip, {
              backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
              borderColor: selecionado ? cores.fundoPrimario : cores.borda,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            }]}
          >
            <Text style={[styles.textoChip, {
              color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
            }]}>
              {opcao.rotulo}
            </Text>
          </PressablePadrao>
        );
      })}
    </View>
  );
}

// Texto de uma linha que nao cabe desliza devagar ate mostrar o resto,
// espera, volta e repete (marquee). Quem prefere menos movimento ve o
// texto parado, cortado com reticencias.
function TextoDeslizante({ texto, style }: {
  texto: string;
  style: React.ComponentProps<typeof Text>['style'];
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const [larguraCaixa, setLarguraCaixa] = useState(0);
  const [larguraTexto, setLarguraTexto] = useState(0);
  const deslocamento = useRef(new Animated.Value(0)).current;
  const excesso = larguraTexto - larguraCaixa;
  useEffect(() => {
    deslocamento.setValue(0);
    if (movimentoReduzido || excesso <= 4) return;
    const ida = Animated.timing(deslocamento, {
      toValue: -excesso, duration: Math.max(900, excesso * 30),
      delay: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
    });
    const volta = Animated.timing(deslocamento, {
      toValue: 0, duration: Math.max(700, excesso * 22),
      delay: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
    });
    const ciclo = Animated.loop(Animated.sequence([ida, volta]));
    ciclo.start();
    return () => ciclo.stop();
  }, [texto, excesso, movimentoReduzido, deslocamento]);
  return (
    <View
      style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}
      onLayout={e => setLarguraCaixa(e.nativeEvent.layout.width)}
    >
      <Animated.View style={{
        alignSelf: 'flex-start', flexShrink: 0,
        transform: [{ translateX: deslocamento }],
      }}>
        <Text
          numberOfLines={1}
          onLayout={e => setLarguraTexto(e.nativeEvent.layout.width)}
          style={style}
        >
          {texto}
        </Text>
      </Animated.View>
    </View>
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
function NotaApp({ nota, aoEscolher, cores }: {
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
    <View style={styles.notaLinha}>
      <View style={styles.notas}>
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
}

// Formulario guiado e curto: tipo, categoria e descricao na frente;
// detalhes de ocorrencia recolhidos como opcionais. Titulo gerado da
// categoria e do contexto. Sem dado pessoal e sem log na tela: o
// diagnostico aparece em uma linha simples, com ajuda e interruptor.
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
  const [jaGuardado, setJaGuardado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    if (!visivel) return;
    setTipo(tipoInicial); setTitulo(tituloInicial); setTexto('');
    setCategoria(categoriaInicial);
    setQuando(undefined); setFrequencia(undefined); setImpacto(undefined);
    setNota(undefined); setLinhaInformada('');
    setIncluirDiagnostico(true); setDetalhesAberto(false); setDiagnosticoAjudaAberta(false);
    setEnviando(false); setErro(''); setEstado('editando');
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
  const fechar = () => {
    if (estado === 'sucesso' || !temTexto) {
      void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    } else {
      const rascunho: RascunhoReporte = {
        tipo, titulo, texto, categoria, quando, frequencia, impacto, nota, linhaInformada,
      };
      void AsyncStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(rascunho)).catch(() => {});
    }
    setEstado('editando');
    setJaGuardado(false);
    setErro('');
    aoFechar();
  };
  const descartar = () => {
    void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    setTitulo(tituloInicial);
    setTexto('');
    setLinhaInformada('');
    setErro('');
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
  const guardando = useRef(false);

  // Contexto que a pessoa reconhece de relance, sem lista tecnica.
  const contextoRotulo = [
    contextoCompleto.linhaCodigo ? `Linha ${contextoCompleto.linhaCodigo}` : null,
    contextoCompleto.paradaNome ?? null,
    contextoCompleto.sentido ? `sentido ${contextoCompleto.sentido}` : null,
  ].filter(Boolean).join(' · ');

  // Troca de tipo anima a entrada das perguntas daquele caminho.
  const entradaTipo = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    entradaTipo.setValue(0);
    Animated.timing(entradaTipo, {
      toValue: 1, duration: 220, useNativeDriver: true,
    }).start();
  }, [tipo, entradaTipo]);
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

  const enviar = async () => {
    if (guardando.current) return;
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
    guardando.current = true;
    setEnviando(true);
    setEstado('editando');
    setErro('');
    hapticTick();
    try {
      // Carregando visivel por um instante minimo: guardar e local e
      // rapido demais pra pessoa perceber que o toque funcionou.
      const [{ duplicado }] = await Promise.all([
        guardarReportePendente({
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
        }),
        new Promise(resolve => setTimeout(resolve, 450)),
      ]);
      setJaGuardado(duplicado);
      setEstado('sucesso');
    } catch (e) {
      tremer();
      setEstado('erro');
      setErro(e instanceof ErroLimiteReporte
        ? `Você enviou vários reportes em pouco tempo. Aguarde ${textoAguardarReporte(e.aguardarMs)} e tente de novo — seu texto continua aqui.`
        : 'Não foi possível guardar seu reporte neste aparelho. Tente enviar de novo.');
    } finally {
      guardando.current = false;
      setEnviando(false);
    }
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
          accessibilityViewIsModal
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
              <Animated.View style={{
                gap: 10, opacity: entradaTipo,
                transform: [{ translateY: entradaTipo.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
              }}>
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
              <Chips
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
                      <Chips opcoes={OPCOES_QUANDO} valor={quando} aoEscolher={setQuando} cores={cores} rotuloGrupo="Quando aconteceu" />
                      {rotulo('Acontece com que frequência?')}
                      <Chips opcoes={OPCOES_FREQUENCIA} valor={frequencia} aoEscolher={setFrequencia} cores={cores} rotuloGrupo="Frequência" />
                      {rotulo('Quanto isso atrapalha?')}
                      <Chips opcoes={OPCOES_IMPACTO} valor={impacto} aoEscolher={setImpacto} cores={cores} rotuloGrupo="Impacto" />
                    </View>
                  )}
                </View>
              )}

              {pedeNota(tipo) && (
                <View style={[styles.secao, { backgroundColor: cores.fundoPainel, borderColor: cores.bordaSuave }]}>
                  {rotulo('Nota para o app (opcional)')}
                  <NotaApp nota={nota} aoEscolher={setNota} cores={cores} />
                </View>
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
                accessibilityLabel={enviando ? 'Enviando reporte' : 'Enviar reporte'}
                accessibilityHint={textoFaltando || undefined}
                disabled={enviando}
                accessibilityState={{ disabled: enviando, busy: enviando }}
                onPress={() => void enviar()}
                style={({ pressed }) => [styles.botaoEnviar, {
                  backgroundColor: cores.fundoPrimario,
                  opacity: enviando ? 0.75 : podeEnviar ? 1 : 0.55,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                }]}
              >
                {enviando ? (
                  <>
                    <ActivityIndicator size="small" color={cores.textoSobrePrimario} />
                    <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Enviando...</Text>
                  </>
                ) : (
                  <>
                    <Send size={17} color={cores.textoSobrePrimario} strokeWidth={2.2} />
                    <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Enviar</Text>
                  </>
                )}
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
              </Animated.View>
              </TutorialTarget>
            </>
          )}
          </ScrollView>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  textoChip: { fontSize: 13, fontWeight: '600' },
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
