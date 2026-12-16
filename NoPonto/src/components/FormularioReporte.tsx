import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, X } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { LIMITE_TITULO_REPORTE, LIMITE_TEXTO_REPORTE, TIPOS_REPORTE, validarReporte, type TipoReporte } from '../services/reportes';
import { enviarReporte } from '../services/reportesApi';

type Estado = 'editando' | 'enviando' | 'sucesso' | 'erro';

// Formulario de reporte: tipo, titulo e descricao, sem dado pessoal.
export function FormularioReporte({
  visivel,
  aoFechar,
  contexto = 'configuracoes',
}: {
  visivel: boolean;
  aoFechar: () => void;
  contexto?: string;
}) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const { height: alturaJanela } = useWindowDimensions();
  // Altura inicial fixa: recalcular com o teclado aberto oscila no Android.
  const alturaMaxima = useRef(Math.round(alturaJanela * 0.92)).current;
  const [tecladoY, setTecladoY] = useState<number | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const mostrar = Keyboard.addListener('keyboardDidShow', e =>
      setTecladoY(e.endCoordinates.screenY),
    );
    const ocultar = Keyboard.addListener('keyboardDidHide', () => setTecladoY(null));
    return () => { mostrar.remove(); ocultar.remove(); };
  }, []);
  // Mesmo padrao do PainelDemo: no Android o Modal nao redimensiona sozinho.
  const alturaComTeclado =
    tecladoY === null ? undefined : Math.max(220, tecladoY - insets.top);
  const [tipo, setTipo] = useState<TipoReporte>('problema');
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<Estado>('editando');
  const [erro, setErro] = useState('');

  const fechar = () => {
    if (estado === 'enviando') return;
    setTipo('problema');
    setTitulo('');
    setTexto('');
    setEstado('editando');
    setErro('');
    aoFechar();
  };

  const enviar = async () => {
    const validacao = validarReporte({ tipo, titulo, texto });
    if (!validacao.valido) {
      setEstado('erro');
      setErro(validacao.erro);
      return;
    }
    setEstado('enviando');
    setErro('');
    const resultado = await enviarReporte({ tipo, titulo, texto, contexto });
    if (resultado.ok) {
      setEstado('sucesso');
    } else {
      setEstado('erro');
      setErro(resultado.erro);
    }
  };

  return (
    <Modal visible={visivel} transparent animationType="slide" statusBarTranslucent onRequestClose={fechar}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.fundo, alturaComTeclado !== undefined && { height: alturaComTeclado, flex: 0 }]}
      >
        <View
          accessibilityViewIsModal
          style={[styles.cartao, { backgroundColor: cores.fundoCard, borderColor: cores.borda, maxHeight: alturaMaxima }]}
        >
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.conteudo}>
          <View style={styles.cabecalho}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Falar com o NoPonto</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar formulario"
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
                Reporte enviado. Obrigado por avisar!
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
                Conte pra gente. A versao do app vai junto automaticamente, sem dado pessoal.
              </Text>
              <View style={styles.tipos}>
                {TIPOS_REPORTE.map(opcao => {
                  const selecionado = tipo === opcao.valor;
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
              </View>
              <TextInput
                accessibilityLabel="Titulo do reporte"
                value={titulo}
                onChangeText={setTitulo}
                placeholder="Titulo curto"
                placeholderTextColor={cores.textoSecundario}
                maxLength={LIMITE_TITULO_REPORTE}
                editable={estado !== 'enviando'}
                style={[
                  styles.campoTitulo,
                  { color: cores.textoPrimario, borderColor: cores.borda, backgroundColor: cores.fundoPainel },
                ]}
              />
              <TextInput
                accessibilityLabel="Descricao do problema"
                value={texto}
                onChangeText={setTexto}
                placeholder="Descreva com detalhes: o que aconteceu, onde e quando"
                placeholderTextColor={cores.textoSecundario}
                multiline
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
                disabled={estado === 'enviando'}
                onPress={() => void enviar()}
                style={[
                  styles.botaoEnviar,
                  { backgroundColor: cores.fundoPrimario, opacity: estado === 'enviando' ? 0.6 : 1 },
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
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  cartao: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    flexShrink: 1,
  },
  conteudo: { padding: 20, gap: 12 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 18, fontWeight: '700' },
  fechar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  descricao: { fontSize: 14, lineHeight: 19 },
  campoTexto: {
    minHeight: 110,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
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
