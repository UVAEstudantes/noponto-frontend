import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CheckCircle2, X } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { LIMITE_TEXTO_REPORTE, validarReporte } from '../services/reportes';
import { enviarReporte } from '../services/reportesApi';

type Estado = 'editando' | 'enviando' | 'sucesso' | 'erro';

// Formulario simples de reporte de problema, aberto das configuracoes.
export function FormularioReporte({
  visivel,
  aoFechar,
}: {
  visivel: boolean;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const [texto, setTexto] = useState('');
  const [contato, setContato] = useState('');
  const [estado, setEstado] = useState<Estado>('editando');
  const [erro, setErro] = useState('');

  const fechar = () => {
    if (estado === 'enviando') return;
    setTexto('');
    setContato('');
    setEstado('editando');
    setErro('');
    aoFechar();
  };

  const enviar = async () => {
    const validacao = validarReporte(texto, contato);
    if (!validacao.valido) {
      setEstado('erro');
      setErro(validacao.erro);
      return;
    }
    setEstado('enviando');
    setErro('');
    const resultado = await enviarReporte({ texto, contato, contexto: 'configuracoes' });
    if (resultado.ok) {
      setEstado('sucesso');
    } else {
      setEstado('erro');
      setErro(resultado.erro);
    }
  };

  return (
    <Modal visible={visivel} transparent animationType="slide" onRequestClose={fechar}>
      <View style={styles.fundo}>
        <View
          accessibilityViewIsModal
          style={[styles.cartao, { backgroundColor: cores.fundoCard, borderColor: cores.borda }]}
        >
          <View style={styles.cabecalho}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Reportar problema</Text>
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
                Conte o que aconteceu. A versao do app vai junto automaticamente.
              </Text>
              <TextInput
                accessibilityLabel="Descricao do problema"
                value={texto}
                onChangeText={setTexto}
                placeholder="Ex.: a linha 855 nao aparece no mapa"
                placeholderTextColor={cores.textoSecundario}
                multiline
                maxLength={LIMITE_TEXTO_REPORTE}
                editable={estado !== 'enviando'}
                style={[
                  styles.campoTexto,
                  { color: cores.textoPrimario, borderColor: cores.borda, backgroundColor: cores.fundoPainel },
                ]}
              />
              <TextInput
                accessibilityLabel="Contato opcional"
                value={contato}
                onChangeText={setContato}
                placeholder="Contato para retorno (opcional)"
                placeholderTextColor={cores.textoSecundario}
                autoCapitalize="none"
                editable={estado !== 'enviando'}
                style={[
                  styles.campoContato,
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
        </View>
      </View>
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
    padding: 20,
    gap: 12,
  },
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
  campoContato: {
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
