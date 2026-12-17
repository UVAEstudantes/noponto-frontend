import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bug, CheckCircle2, Lightbulb, MessageCircle, X } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { LIMITE_TITULO_REPORTE, LIMITE_TEXTO_REPORTE, TIPOS_REPORTE, validarReporte, type TipoReporte } from '../services/reportes';
import { enviarReporte } from '../services/reportesApi';
import { usePathname } from 'expo-router';
import { funcionalidadeDaRota } from '../services/diagnostico';
import TutorialTarget from './tutorial/TutorialTarget';
import { useTutorial } from './tutorial/TutorialProvider';

type Estado = 'editando' | 'enviando' | 'sucesso' | 'erro';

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
}: {
  visivel: boolean;
  aoFechar: () => void;
  contexto?: string;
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
  useEffect(() => {
    if (visivel) { setTipo(tipoInicial); setTitulo(tituloInicial); }
  }, [visivel, tipoInicial, tituloInicial]);
  const [erro, setErro] = useState('');

  const fechar = () => {
    if (estado === 'enviando') return;
    setTipo(tipoInicial);
    setTitulo(tituloInicial);
    setTexto('');
    setEstado('editando');
    setErro('');
    aoFechar();
  };

  const podeEnviar = validarReporte({ tipo, titulo, texto }).valido && estado !== 'enviando';

  const enviar = async () => {
    const validacao = validarReporte({ tipo, titulo, texto });
    if (!validacao.valido) {
      setEstado('erro');
      setErro(validacao.erro);
      return;
    }
    setEstado('enviando');
    setErro('');
    const resultado = await enviarReporte({ tipo, titulo, texto, contexto, tema: temaAtual, ultimaFuncionalidade: funcionalidadeDaRota(rotaAtual) });
    if (resultado.ok) {
      setEstado('sucesso');
    } else {
      setEstado('erro');
      setErro(resultado.erro);
    }
  };

  return (
    <Modal visible={visivel} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={fechar}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.raiz}>
      <View
        style={[styles.fundo, { paddingBottom: recuoTeclado }]}
        onLayout={e => { if (recuoTeclado === 0) alturaFundo.current = e.nativeEvent.layout.height; }}
      >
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
                      disabled={estado === 'enviando'}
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
              <Text style={[styles.rotulo, { color: cores.textoPrimario }]}>Título</Text>
              <TextInput
                accessibilityLabel="Título do reporte"
                value={titulo}
                onChangeText={setTitulo}
                placeholder="Resumo em poucas palavras"
                placeholderTextColor={cores.textoSecundario}
                maxLength={LIMITE_TITULO_REPORTE}
                editable={estado !== 'enviando'}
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
                editable={estado !== 'enviando'}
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar reporte"
                disabled={!podeEnviar}
                accessibilityState={{ disabled: !podeEnviar }}
                onPress={() => void enviar()}
                style={[
                  styles.botaoEnviar,
                  { backgroundColor: cores.fundoPrimario, opacity: podeEnviar ? 1 : 0.45 },
                ]}
              >
                {estado === 'enviando' ? (
                  <ActivityIndicator color={cores.textoSobrePrimario} />
                ) : (
                  <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Enviar</Text>
                )}
              </Pressable>
            </>
          )}
          </ScrollView>
        </View>
      </View>
      </KeyboardAvoidingView>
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
  contador: { fontSize: 11 },
  tipos: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minHeight: 40,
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
  sucesso: { alignItems: 'center', gap: 14, paddingVertical: 12 },
  mensagemSucesso: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
