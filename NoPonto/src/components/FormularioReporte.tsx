import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bug, CheckCircle2, Lightbulb, MessageCircle, X } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { LIMITE_TITULO_REPORTE, LIMITE_TEXTO_REPORTE, TIPOS_REPORTE, validarReporte, type TipoReporte } from '../services/reportes';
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
interface RascunhoReporte { tipo: TipoReporte; titulo: string; texto: string }

const ICONES_TIPO = { problema: Bug, sugestao: Lightbulb, outro: MessageCircle } as const;

// Agradecimento final conforme o tipo enviado.
const MENSAGEM_SUCESSO: Record<TipoReporte, string> = {
  problema: 'Obrigado pelo relato! Vamos verificar o que aconteceu.',
  sugestao: 'Obrigado pela ideia! Vamos considerar ela com carinho.',
  outro: 'Obrigado pela mensagem!',
};

// Formulário de reporte: tipo, título e descrição, sem dado pessoal.
export function FormularioReporte({
  visivel,
  aoFechar,
  contexto = 'configuracoes',
  tipoInicial = 'problema',
  tituloInicial = '',
  cartaoTutorial,
}: {
  visivel: boolean;
  aoFechar: () => void;
  contexto?: string;
  // Card do tutorial renderizado dentro do modal nos passos de reporte.
  // Vem por prop para nao criar ciclo de import com o TutorialOverlay,
  // que tambem abre este formulario.
  cartaoTutorial?: React.ReactNode;
  // Preenchimento inicial opcional, usado pelo tutorial para pedir opiniao
  // sobre uma tela ja como sugestao de melhoria.
  tipoInicial?: TipoReporte;
  tituloInicial?: string;
}) {
  const { cores, temaAtual } = useTema();
  const rotaAtual = usePathname();
  const tutorial = useTutorial();
  const insets = useSafeAreaInsets();
  const rolagem = useRef<ScrollView>(null);
  // Altura do fundo sem teclado, medida uma vez: base fixa para ancorar no teclado.
  const alturaFundo = useRef(0);
  const [recuoTeclado, setRecuoTeclado] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Mesmo padrão do PainelDemo: o Modal Android não redimensiona sozinho.
    // O recuo sai do screenY sem descontar insets, senão sobra vão sobre o teclado.
    const mostrar = Keyboard.addListener('keyboardDidShow', e => {
      if (alturaFundo.current > 0)
        setRecuoTeclado(Math.max(0, alturaFundo.current - e.endCoordinates.screenY));
    });
    const ocultar = Keyboard.addListener('keyboardDidHide', () => setRecuoTeclado(0));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);
  const [tipo, setTipo] = useState<TipoReporte>(tipoInicial);
  const [titulo, setTitulo] = useState(tituloInicial);
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<Estado>('editando');
  const [jaGuardado, setJaGuardado] = useState(false);
  useEffect(() => {
    if (!visivel) return;
    setTipo(tipoInicial); setTitulo(tituloInicial); setTexto('');
    // Prefill do tutorial manda; sem ele, o rascunho guardado volta.
    if (tituloInicial) return;
    let ativo = true;
    void AsyncStorage.getItem(CHAVE_RASCUNHO).then((raw) => {
      if (!ativo || !raw) return;
      try {
        const rascunho = JSON.parse(raw) as RascunhoReporte;
        if (TIPOS_REPORTE.some((opcao) => opcao.valor === rascunho.tipo)) setTipo(rascunho.tipo);
        if (typeof rascunho.titulo === 'string') setTitulo(rascunho.titulo);
        if (typeof rascunho.texto === 'string') setTexto(rascunho.texto);
      } catch { /* rascunho ilegivel e ignorado */ }
    }).catch(() => {});
    return () => { ativo = false; };
  }, [visivel, tipoInicial, tituloInicial]);
  const [erro, setErro] = useState('');
  // Tutorial capitulo 7: com o formulario aberto nos passos de reporte, o
  // card guia de dentro do modal em vez de ficar coberto por ele. Vale
  // para qualquer instancia (bandeira, recuperacao do card); o formulario
  // de opiniao das Rotinas/Perfil nao entra, pois o passo e outro.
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
  // Sair dos passos de reporte fecha o formulario que o tutorial abriu.
  useEffect(() => {
    if (!hospedandoTutorial.current || tutorialReporte) return;
    hospedandoTutorial.current = false;
    tutorial.setChapter7Host('root');
    aoFecharRef.current();
    // tutorial.step nas dependencias: sair dos passos de reporte fecha o
    // formulario em qualquer troca de passo, nao so na virada do host.
  }, [tutorialReporte, tutorial.step, tutorial.setChapter7Host]);

  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const temTexto = titulo.trim().length > 0 || texto.trim().length > 0;
  const fechar = () => {
    // Fechar nao descarta: o rascunho fica guardado e volta ao reabrir.
    // Depois do envio com sucesso nao ha rascunho para guardar.
    if (estado === 'sucesso' || !temTexto) {
      void AsyncStorage.removeItem(CHAVE_RASCUNHO).catch(() => {});
    } else {
      const rascunho: RascunhoReporte = { tipo, titulo, texto };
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
    setErro('');
    setConfirmandoDescarte(false);
    aoFechar();
  };

  const podeEnviar = validarReporte({ tipo, titulo, texto }).valido;
  const faltando = [
    ...(titulo.trim() ? [] : ['um título']),
    ...(texto.trim() ? [] : ['a descrição']),
  ];
  const textoFaltando = faltando.length
    ? `Para enviar, falta ${faltando.join(' e ')}.`
    : '';
  // Trava so contra toque duplo enquanto guarda no aparelho; sem load
  // na tela, porque a rede nao faz parte da confirmacao.
  const guardando = useRef(false);

  // Agradecimento imediato: o reporte fica guardado no aparelho e o
  // envio roda em segundo plano, com novas tentativas automaticas. Se
  // nem guardar der, o formulario continua preenchido com o erro.
  const enviar = async () => {
    if (guardando.current) return;
    const validacao = validarReporte({ tipo, titulo, texto });
    if (!validacao.valido) {
      setEstado('erro');
      setErro(validacao.erro);
      return;
    }
    guardando.current = true;
    setErro('');
    try {
      const { duplicado } = await guardarReportePendente({ tipo, titulo, texto, contexto, tema: temaAtual, ultimaFuncionalidade: funcionalidadeDaRota(rotaAtual) });
      setJaGuardado(duplicado);
      setEstado('sucesso');
    } catch (e) {
      setEstado('erro');
      // Limite do cliente: o texto continua no formulario para enviar
      // depois da espera, sem perder o que foi escrito.
      setErro(e instanceof ErroLimiteReporte
        ? `Você enviou vários reportes em pouco tempo. Aguarde ${textoAguardarReporte(e.aguardarMs)} e tente de novo — seu texto continua aqui.`
        : 'Não foi possível guardar seu reporte neste aparelho. Tente enviar de novo.');
    } finally {
      guardando.current = false;
    }
  };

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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar formulário"
              hitSlop={8}
              onPress={fechar}
              style={[styles.fechar, { backgroundColor: cores.fundoSecundario }]}
            >
              <X size={18} color={cores.textoSecundario} strokeWidth={2} />
            </Pressable>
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
                  : 'Seu reporte já está guardado e é enviado automaticamente. Se a conexão falhar, tentamos de novo sem você precisar fazer nada.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={fechar}
                style={[styles.botaoEnviar, { backgroundColor: cores.fundoPrimario }]}
              >
                <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Fechar</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                Conte pra gente. A versão do app vai junto automaticamente, sem dado pessoal.
              </Text>
              <Text style={[styles.rotulo, { color: cores.textoPrimario }]}>Tipo</Text>
              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportHow'} style={styles.tipos}>
                {TIPOS_REPORTE.map(opcao => {
                  const selecionado = tipo === opcao.valor;
                  const Icone = ICONES_TIPO[opcao.valor];
                  return (
                    <Pressable
                      key={opcao.valor}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: selecionado }}
                      accessibilityLabel={opcao.rotulo}
                      onPress={() => setTipo(opcao.valor)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selecionado ? cores.fundoPrimario : cores.fundoSecundario,
                          borderColor: selecionado ? cores.fundoPrimario : cores.borda,
                        },
                      ]}
                    >
                      <Icone
                        size={15}
                        color={selecionado ? cores.textoSobrePrimario : cores.textoSecundario}
                        strokeWidth={2}
                      />
                      <Text
                        style={[
                          styles.textoChip,
                          { color: selecionado ? cores.textoSobrePrimario : cores.textoPrimario },
                        ]}
                      >
                        {opcao.rotulo}
                      </Text>
                    </Pressable>
                  );
                })}
              </TutorialTarget>
              <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportFields'} reveal clipRef={rolagem} style={{ gap: 10 }}>
              <Text style={[styles.rotulo, { color: cores.textoPrimario }]}>Título</Text>
              <TextInput
                accessibilityLabel="Título do reporte"
                value={titulo}
                onChangeText={setTitulo}
                placeholder="Resumo em poucas palavras"
                placeholderTextColor={cores.textoSecundario}
                maxLength={LIMITE_TITULO_REPORTE}
                style={[
                  styles.campoTitulo,
                  { color: cores.textoPrimario, borderColor: cores.borda, backgroundColor: cores.fundoPainel },
                ]}
              />
              <View style={styles.linhaRotulo}>
                <Text style={[styles.rotulo, { color: cores.textoPrimario }]}>Descrição</Text>
                <Text style={[styles.contador, { color: cores.textoSecundario }]}>
                  {texto.length}/{LIMITE_TEXTO_REPORTE}
                </Text>
              </View>
              <TextInput
                accessibilityLabel="Descrição do reporte"
                value={texto}
                onChangeText={setTexto}
                placeholder="O que aconteceu, onde e quando? Quanto mais detalhe, melhor."
                placeholderTextColor={cores.textoSecundario}
                multiline
                onFocus={() => setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 80)}
                maxLength={LIMITE_TEXTO_REPORTE}
                style={[
                  styles.campoTexto,
                  { color: cores.textoPrimario, borderColor: cores.borda, backgroundColor: cores.fundoPainel },
                ]}
              />
              {estado === 'erro' && !!erro && (
                <Text accessibilityLiveRegion="polite" style={styles.erro}>
                  {erro}
                </Text>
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
                style={[
                  styles.botaoEnviar,
                  { backgroundColor: cores.fundoPrimario, opacity: podeEnviar ? 1 : 0.45 },
                ]}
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
        descricao="O título e a descrição escritos serão apagados. Fechar sem descartar guarda o rascunho para continuar depois."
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
  fundo: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  cartao: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '94%',
    flexShrink: 1,
    overflow: 'hidden',
  },
  conteudo: { padding: 22, gap: 10 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 18, fontWeight: '700' },
  fechar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  descricao: { fontSize: 14, lineHeight: 19 },
  campoTexto: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  rotulo: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  linhaRotulo: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  contador: { fontSize: 12 },
  tipos: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoChip: { fontSize: 13, fontWeight: '600' },
  campoTitulo: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  erro: { color: '#BF4545', fontSize: 13, lineHeight: 17 },
  botaoEnviar: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  textoBotao: { fontSize: 15, fontWeight: '700' },
  faltando: { fontSize: 12, lineHeight: 16 },
  botaoDescartar: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textoDescartar: { fontSize: 13, fontWeight: '700' },
  sucesso: { alignItems: 'center', gap: 14, paddingVertical: 12 },
  mensagemSucesso: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
