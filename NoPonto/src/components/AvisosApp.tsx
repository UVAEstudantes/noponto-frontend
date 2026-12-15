import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Megaphone, TriangleAlert, X } from 'lucide-react-native';
import { Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import type { DecisaoExibicao, ItemExibicao } from '../services/avisos';
import { buscarDecisaoAvisos, dispensarAviso, registrarDispositivoAvisos } from '../services/avisosApi';

// Mostra avisos do servidor e o aviso de atualizacao ao abrir o app.
// Segue o padrao visual do HealthToast; bloqueante cobre a tela toda.
export function AvisosApp({ ready }: { ready: boolean }) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [decisao, setDecisao] = useState<DecisaoExibicao | null>(null);
  const [indice, setIndice] = useState(0);
  const progresso = useRef(new Animated.Value(0)).current;

  // Toast some sozinho apos 15s, contando como visto.
  useEffect(() => {
    const item = decisao?.fila[indice];
    if (!item || decisao?.bloqueante) return;
    const temporizador = setTimeout(() => dispensarComAnimacao(item), 15000);
    return () => clearTimeout(temporizador);
  }, [decisao, indice]);

  useEffect(() => {
    if (!decisao?.fila[indice] || decisao?.bloqueante) return;
    progresso.setValue(0);
    Animated.timing(progresso, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [decisao, indice, progresso]);

  useEffect(() => {
    if (!ready) return;
    let ativo = true;
    void registrarDispositivoAvisos();
    void buscarDecisaoAvisos().then(resultado => {
      if (ativo) setDecisao(resultado);
    });
    return () => {
      ativo = false;
    };
  }, [ready]);

  if (!decisao) return null;

  const dispensarComAnimacao = (item: ItemExibicao) => {
    void dispensarAviso(item.chave);
    Animated.timing(progresso, {
      toValue: 0,
      duration: 240,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setIndice(atual => atual + 1);
    });
  };

  const abrirUrl = (item: ItemExibicao) => {
    if (item.url) void Linking.openURL(item.url).catch(() => {});
  };

  if (decisao.bloqueante) {
    const item = decisao.bloqueante;
    return (
      <Portal>
        <View
          style={[StyleSheet.absoluteFill, styles.bloqueio, { backgroundColor: cores.fundoApp }]}
          accessibilityRole="alert"
        >
          <TriangleAlert size={44} color="#BF4545" strokeWidth={2} />
          <Text style={[styles.tituloBloqueio, { color: cores.textoPrimario }]}>{item.titulo}</Text>
          <Text style={[styles.mensagemBloqueio, { color: cores.textoSecundario }]}>
            {item.mensagem}
          </Text>
          {!!item.url && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Atualizar o app"
              onPress={() => abrirUrl(item)}
              style={({ pressed }) => [styles.botaoAcao, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.textoBotaoAcao}>Atualizar agora</Text>
            </Pressable>
          )}
        </View>
      </Portal>
    );
  }

  const item = decisao.fila[indice];
  if (!item) return null;

  const dispensar = () => dispensarComAnimacao(item);

  return (
    <Portal>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 999, elevation: 23 }]}>
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              top: insets.top + 12,
              left: Math.max(insets.left, 16),
              right: Math.max(insets.right, 16),
              backgroundColor: cores.fundoCard,
              borderColor: cores.bordaSuave,
              opacity: progresso,
              transform: [
                { translateY: progresso.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
              ],
            },
          ]}
        >
          <View style={[styles.icone, { backgroundColor: '#FFC10718' }]}>
            <Megaphone size={23} color="#906800" strokeWidth={2} />
          </View>
          <View style={styles.textos}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>{item.titulo}</Text>
            {!!item.mensagem && (
              <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                {item.mensagem}
              </Text>
            )}
            {!!item.url && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Abrir link do aviso"
                onPress={() => abrirUrl(item)}
                hitSlop={4}
              >
                <Text style={styles.link}>Abrir</Text>
              </Pressable>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar aviso"
            hitSlop={4}
            onPress={dispensar}
            style={({ pressed }) => [
              styles.fechar,
              { backgroundColor: cores.fundoSecundario, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <X size={18} color={cores.textoSecundario} strokeWidth={2} />
          </Pressable>
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 560,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 7,
  },
  icone: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, gap: 4 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  descricao: { fontSize: 12, lineHeight: 17 },
  link: { fontSize: 13, fontWeight: '700', color: '#906800' },
  fechar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bloqueio: {
    zIndex: 1001,
    elevation: 25,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 16,
  },
  tituloBloqueio: { fontSize: 20, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  mensagemBloqueio: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  botaoAcao: {
    backgroundColor: '#FFC107',
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  textoBotaoAcao: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
});
