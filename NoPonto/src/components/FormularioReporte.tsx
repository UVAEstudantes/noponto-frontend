import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bug, CheckCircle2, ChevronDown, ChevronUp, CircleHelp, Flag, HelpCircle, Lightbulb, MessageCircle, Star } from 'lucide-react-native';
import BotaoFechar from './ui/BotaoFechar';
import Interruptor from './ui/Interruptor';
import { MeusReportes } from './MeusReportes';
import { useTema } from '../hooks/useTema';
import {
  LIMITE_TITULO_REPORTE, LIMITE_TEXTO_REPORTE, OPCOES_FREQUENCIA, OPCOES_IMPACTO,
  OPCOES_QUANDO, categoriasDoTipo, gerarTituloReporte, pedeDetalhesOcorrencia,
  pedeNota, validarReporte,
  type ContextoEstruturadoReporte, type FrequenciaReporte, type ImpactoReporte,
  type QuandoReporte, type TipoReporte,
} from '../services/reportes';
import { ErroLimiteReporte, guardarReportePendente, textoAguardarReporte } from '../services/reportesApi';
import { usePathname } from 'expo-router';
import { funcionalidadeDaRota, obterEventosDiagnostico } from '../services/diagnostico';
import { versaoAtualApp } from '../services/avisosApi';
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
const TIPOS_INICIAIS: { valor: TipoReporte; rotulo: string; Icone: typeof Bug }[] = [
  { valor: 'problema', rotulo: 'Problema', Icone: Bug },
  { valor: 'pergunta', rotulo: 'Pergunta', Icone: HelpCircle },
  { valor: 'linha_faltando', rotulo: 'Linha ou parada faltando', Icone: Flag },
  { valor: 'sugestao', rotulo: 'Sugestão', Icone: Lightbulb },
];

const MENSAGEM_SUCESSO: Record<TipoReporte, string> = {
  problema: 'Obrigado pelo relato! Vamos verificar o que aconteceu.',
  pergunta: 'Pergunta enviada! A resposta aparece em Meus reportes.',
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
          <Pressable
            key={opcao.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: selecionado }}
            accessibilityLabel={opcao.rotulo}
            onPress={() => aoEscolher(opcao.valor)}
            style={[styles.chip, {
              backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
              borderColor: selecionado ? cores.fundoPrimario : cores.borda,
            }]}
          >
            <Text style={[styles.textoChip, {
              color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
            }]}>
              {opcao.rotulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Formulario guiado: tipo, categoria em chips e so as perguntas que
// fazem sentido para aquele tipo. Titulo opcional, gerado da categoria
// e do contexto. Sem dado pessoal; contexto e diagnostico vao com
// previa e interruptor.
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
  const [previaAberta, setPreviaAberta] = useState(false);
  const [logAberto, setLogAberto] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [meusAberto, setMeusAberto] = useState(false);
  const [estado, setEstado] = useState<Estado>('editando');
  const [jaGuardado, setJaGuardado] = useState(false);
  useEffect(() => {
    if (!visivel) return;
    setTipo(tipoInicial); setTitulo(tituloInicial); setTexto('');
    setCategoria(categoriaInicial);
    setQuando(undefined); setFrequencia(undefined); setImpacto(undefined);
    setNota(undefined); setLinhaInformada('');
    setIncluirDiagnostico(true); setPreviaAberta(false); setLogAberto(false);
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

  const eventosLog = useMemo(
    () => (logAberto ? obterEventosDiagnostico().slice(-40) : []),
    [logAberto],
  );
  const linhasPrevia = [
    `Versão do app: ${versaoAtualApp()}`,
    contextoCompleto.linhaCodigo
      ? `Linha: ${contextoCompleto.linhaCodigo}${contextoCompleto.linhaNome ? ` · ${contextoCompleto.linhaNome}` : ''}`
      : null,
    contextoCompleto.paradaNome ? `Parada: ${contextoCompleto.paradaNome}` : null,
    contextoCompleto.sentido ? `Sentido: ${contextoCompleto.sentido}` : null,
    contextoCompleto.modal ? `Transporte: ${contextoCompleto.modal}` : null,
    'Aparelho, rede, bateria e registro técnico recente do app (sem sua localização, sem o que você digitou em buscas).',
  ].filter(Boolean) as string[];

  const enviar = async () => {
    if (guardando.current) return;
    const validacao = validarReporte({
      tipo, titulo, texto, categoria, quando, frequencia, impacto, nota,
    });
    if (!validacao.valido) {
      setEstado('erro');
      setErro(validacao.erro);
      return;
    }
    guardando.current = true;
    setErro('');
    try {
      const { duplicado } = await guardarReportePendente({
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
      });
      setJaGuardado(duplicado);
      setEstado('sucesso');
    } catch (e) {
      setEstado('erro');
      setErro(e instanceof ErroLimiteReporte
        ? `Você enviou vários reportes em pouco tempo. Aguarde ${textoAguardarReporte(e.aguardarMs)} e tente de novo — seu texto continua aqui.`
        : 'Não foi possível guardar seu reporte neste aparelho. Tente enviar de novo.');
    } finally {
      guardando.current = false;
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
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Falar com o NoPonto</Text>
            <BotaoFechar rotulo="Fechar formulário" onPress={fechar} />
          </View>

          {estado === 'sucesso' ? (
            <View style={styles.sucesso}>
              <CheckCircle2 size={40} color="#2E7D32" strokeWidth={2} />
              <Text style={[styles.mensagemSucesso, { color: cores.textoPrimario }]}>
                {MENSAGEM_SUCESSO[tipo]}
              </Text>
              <Text style={[styles.descricao, { color: cores.textoSecundario, textAlign: 'center' }]}>
                {jaGuardado
                  ? 'Esse reporte já estava guardado neste aparelho e segue para envio automático, sem duplicar.'
                  : 'Seu reporte já está guardado e é enviado automaticamente. Se a conexão falhar, tentamos de novo sem você precisar fazer nada. O estado e a resposta ficam em Meus reportes.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setMeusAberto(true)}
                style={[styles.botaoEnviar, { backgroundColor: cores.fundoPrimario, alignSelf: 'stretch' }]}
              >
                <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Ver meus reportes</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={fechar}
                style={styles.botaoDescartar}
              >
                <Text style={[styles.textoDescartar, { color: cores.textoPrimario }]}>Fechar</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                O que você quer contar pra gente?
              </Text>
              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportHow'} style={styles.tipos}>
                {TIPOS_INICIAIS.map(opcao => {
                  const selecionado = tipo === opcao.valor;
                  const Icone = opcao.Icone;
                  return (
                    <Pressable
                      key={opcao.valor}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: selecionado }}
                      accessibilityLabel={opcao.rotulo}
                      onPress={() => { setTipo(opcao.valor); setCategoria(undefined); }}
                      style={[styles.tipoCard, {
                        backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
                        borderColor: selecionado ? cores.fundoPrimario : cores.borda,
                      }]}
                    >
                      <Icone size={17} color={selecionado ? cores.textoSobrePrimario : cores.textoSecundario} strokeWidth={2} />
                      <Text style={[styles.textoTipo, {
                        color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario,
                      }]}>
                        {opcao.rotulo}
                      </Text>
                    </Pressable>
                  );
                })}
              </TutorialTarget>
              <Pressable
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
              </Pressable>

              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportFields'} reveal clipRef={rolagem} style={{ gap: 10 }}>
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
                    placeholder="Ex.: 838, sentido Recreio, na Estrada do Rio Grande"
                    placeholderTextColor={cores.textoSecundario}
                    maxLength={80}
                    style={[styles.campoTitulo, {
                      color: cores.textoPrimario, borderColor: cores.borda,
                      backgroundColor: cores.fundoPainel,
                    }]}
                  />
                </>
              )}

              {pedeDetalhesOcorrencia(tipo) && (
                <>
                  {rotulo('Quando aconteceu?')}
                  <Chips opcoes={OPCOES_QUANDO} valor={quando} aoEscolher={setQuando} cores={cores} rotuloGrupo="Quando aconteceu" />
                  {rotulo('Acontece com que frequência?')}
                  <Chips opcoes={OPCOES_FREQUENCIA} valor={frequencia} aoEscolher={setFrequencia} cores={cores} rotuloGrupo="Frequência" />
                  {rotulo('Quanto isso atrapalha?')}
                  <Chips opcoes={OPCOES_IMPACTO} valor={impacto} aoEscolher={setImpacto} cores={cores} rotuloGrupo="Impacto" />
                </>
              )}

              {pedeNota(tipo) && (
                <>
                  {rotulo('Nota para o app (opcional)')}
                  <View style={styles.notas}>
                    {[1, 2, 3, 4, 5].map(valor => (
                      <Pressable
                        key={valor}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: nota === valor }}
                        accessibilityLabel={`Nota ${valor} de 5`}
                        onPress={() => setNota(nota === valor ? undefined : valor)}
                        style={styles.notaBotao}
                      >
                        <Star
                          size={28}
                          color={cores.textoDestaque}
                          fill={nota !== undefined && valor <= nota ? cores.fundoPrimario : 'transparent'}
                          strokeWidth={2}
                        />
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <View style={styles.linhaRotulo}>
                {rotulo('Descrição')}
                <Text style={[styles.contador, { color: cores.textoSecundario }]}>
                  {texto.length}/{LIMITE_TEXTO_REPORTE}
                </Text>
              </View>
              <TextInput
                accessibilityLabel="Descrição do reporte"
                value={texto}
                onChangeText={setTexto}
                placeholder={categoriaAtual?.placeholder
                  ?? 'Conte com suas palavras. Quanto mais detalhe, melhor.'}
                placeholderTextColor={cores.textoSecundario}
                multiline
                onFocus={() => setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 80)}
                maxLength={LIMITE_TEXTO_REPORTE}
                style={[styles.campoTexto, {
                  color: cores.textoPrimario, borderColor: cores.borda,
                  backgroundColor: cores.fundoPainel,
                }]}
              />

              <View style={styles.linhaRotulo}>
                {rotulo('Título (opcional)')}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ajuda sobre o título"
                  onPress={() => setAjudaAberta(!ajudaAberta)}
                  hitSlop={8}
                  style={styles.botaoAjuda}
                >
                  <CircleHelp size={17} color={ajudaAberta ? cores.textoDestaque : cores.textoSecundario} />
                </Pressable>
              </View>
              {ajudaAberta && (
                <Text style={[styles.ajuda, { color: cores.textoSecundario }]}>
                  Sem título, a gente monta um da categoria e do contexto: “{tituloGerado}”.
                </Text>
              )}
              <TextInput
                accessibilityLabel="Título do reporte (opcional)"
                value={titulo}
                onChangeText={setTitulo}
                placeholder={tituloGerado}
                placeholderTextColor={cores.textoSecundario}
                maxLength={LIMITE_TITULO_REPORTE}
                style={[styles.campoTitulo, {
                  color: cores.textoPrimario, borderColor: cores.borda,
                  backgroundColor: cores.fundoPainel,
                }]}
              />

              <View style={[styles.previa, { borderColor: cores.bordaSuave, backgroundColor: cores.fundoPainel }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: previaAberta }}
                  onPress={() => setPreviaAberta(!previaAberta)}
                  style={styles.previaCabecalho}
                >
                  <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 14, fontWeight: '700' }}>
                    O que vai junto
                  </Text>
                  {previaAberta
                    ? <ChevronUp size={17} color={cores.textoSecundario} />
                    : <ChevronDown size={17} color={cores.textoSecundario} />}
                </Pressable>
                {previaAberta && (
                  <View style={{ gap: 8, marginTop: 6 }}>
                    {linhasPrevia.map(linha => (
                      <Text key={linha} style={{ color: cores.textoSecundario, fontSize: 13, lineHeight: 18 }}>
                        • {linha}
                      </Text>
                    ))}
                    <View style={styles.linhaInterruptor}>
                      <Text style={{ flex: 1, color: cores.textoPrimario, fontSize: 14, fontWeight: '600' }}>
                        Incluir contexto e diagnóstico
                      </Text>
                      <Interruptor
                        valor={incluirDiagnostico}
                        rotulo="Incluir contexto e diagnóstico"
                        compacto
                        onAlternar={setIncluirDiagnostico}
                      />
                    </View>
                    {incluirDiagnostico && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: logAberto }}
                        onPress={() => setLogAberto(!logAberto)}
                        style={styles.verLog}
                      >
                        <Text style={{ color: cores.textoDestaque, fontSize: 13, fontWeight: '700' }}>
                          {logAberto ? 'Esconder registro técnico' : 'Ver registro técnico que vai junto'}
                        </Text>
                      </Pressable>
                    )}
                    {incluirDiagnostico && logAberto && (
                      <View style={[styles.log, { backgroundColor: cores.fundoSecundario }]}>
                        {eventosLog.length === 0 ? (
                          <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
                            Nenhum registro ainda nesta sessão.
                          </Text>
                        ) : eventosLog.map((evento, indice) => (
                          <Text key={`${evento.em}-${indice}`} style={{ color: cores.textoSecundario, fontSize: 11, lineHeight: 15 }}>
                            {evento.em.slice(11, 19)} [{evento.categoria}] {evento.mensagem}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </View>

              {estado === 'erro' && !!erro && (
                <Text accessibilityLiveRegion="polite" style={styles.erro}>{erro}</Text>
              )}
              {!!textoFaltando && (
                <Text accessibilityLiveRegion="polite" style={[styles.faltando, { color: cores.textoSecundario }]}>
                  {textoFaltando}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar reporte"
                accessibilityHint={textoFaltando || undefined}
                disabled={!podeEnviar}
                accessibilityState={{ disabled: !podeEnviar }}
                onPress={() => void enviar()}
                style={[styles.botaoEnviar, {
                  backgroundColor: cores.fundoPrimario, opacity: podeEnviar ? 1 : 0.45,
                }]}
              >
                <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Enviar</Text>
              </Pressable>
              {temTexto && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Descartar rascunho do reporte"
                  onPress={() => setConfirmandoDescarte(true)}
                  style={styles.botaoDescartar}
                >
                  <Text style={[styles.textoDescartar, { color: cores.perigo }]}>Descartar rascunho</Text>
                </Pressable>
              )}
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
      <MeusReportes visivel={meusAberto} aoFechar={() => setMeusAberto(false)} />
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
  conteudo: { padding: 22, gap: 10 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 18, fontWeight: '700' },
  descricao: { fontSize: 14, lineHeight: 19 },
  campoTexto: {
    minHeight: 110, borderWidth: 1, borderRadius: 14, padding: 12,
    fontSize: 15, textAlignVertical: 'top',
  },
  rotulo: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  linhaRotulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  contador: { fontSize: 12 },
  botaoAjuda: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  ajuda: { fontSize: 12, lineHeight: 16 },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipoCard: {
    flexBasis: '47%', flexGrow: 1, minHeight: 52, borderWidth: 1, borderRadius: 14,
    paddingHorizontal: 12, flexDirection: 'row', gap: 8, alignItems: 'center',
  },
  textoTipo: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  outroDiscreto: {
    flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-start',
    minHeight: 36, paddingHorizontal: 4,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  textoChip: { fontSize: 13, fontWeight: '600' },
  notas: { flexDirection: 'row', gap: 4 },
  notaBotao: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  campoTitulo: {
    minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, fontSize: 15,
  },
  previa: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, marginTop: 6 },
  previaCabecalho: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  linhaInterruptor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  verLog: { minHeight: 40, justifyContent: 'center' },
  log: { borderRadius: 10, padding: 10, gap: 3 },
  erro: { color: '#BF4545', fontSize: 13, lineHeight: 17 },
  botaoEnviar: {
    minHeight: 50, borderRadius: 14, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 24,
  },
  textoBotao: { fontSize: 15, fontWeight: '700' },
  faltando: { fontSize: 12, lineHeight: 16 },
  botaoDescartar: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textoDescartar: { fontSize: 13, fontWeight: '700' },
  sucesso: { alignItems: 'center', gap: 14, paddingVertical: 12 },
  mensagemSucesso: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
