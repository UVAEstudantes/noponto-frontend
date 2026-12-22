import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Dimensions, Easing, Linking, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Download, Megaphone, TriangleAlert } from 'lucide-react-native';
import { deveFecharArrasto } from './ui/toastLogica';
import BotaoFechar from './ui/BotaoFechar';
import { Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import { useMovimentoReduzido } from './demo/InterfaceDemo';
import { mesclarDecisaoAvisos, type DecisaoExibicao, type ItemExibicao } from '../services/avisos';
import { buscarDecisaoAvisos, dispensarAviso } from '../services/avisosApi';
import { atualizacaoInternaDisponivel } from '../services/atualizacaoApp';
import { FluxoAtualizacao } from './AtualizacaoApp';

// Mostra avisos do servidor e o aviso de atualizacao ao abrir o app.
// Segue o padrao visual do HealthToast; bloqueante cobre a tela toda.
export function AvisosApp({ ready }: { ready: boolean }) {
  const { cores, temaAtual } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const destaque = temaAtual === 'escuro' ? '#FFC107' : '#906800';
  const insets = useSafeAreaInsets();
  const [decisao, setDecisao] = useState<DecisaoExibicao | null>(null);
  const [indice, setIndice] = useState(0);
  // Download/instalacao em andamento segura o aviso na tela.
  const [fluxoAtualizacaoAtivo, setFluxoAtualizacaoAtivo] = useState(false);
  const progresso = useRef(new Animated.Value(0)).current;
  const barra = useRef(new Animated.Value(1)).current;
  const arrastoX = useRef(new Animated.Value(0)).current;
  const decisaoRef = useRef<DecisaoExibicao | null>(null);
  const indiceRef = useRef(0);
  decisaoRef.current = decisao;
  indiceRef.current = indice;

  const itemAtual = decisao && !decisao.bloqueante ? decisao.fila[indice] : undefined;
  const chaveAtual = itemAtual?.chave ?? null;

  const dispensarComAnimacao = (item: ItemExibicao) => {
    void dispensarAviso(item.chave);
    Animated.timing(progresso, {
      toValue: 0,
      duration: movimentoReduzido ? 0 : 240,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setIndice(atual => atual + 1);
    });
  };

  // Toast some sozinho apos 15s, contando como visto. A chave do item e a
  // dependencia: rebusca que so acrescenta aviso a fila nao reinicia o
  // prazo nem a animacao do toast que ja esta na tela.
  useEffect(() => {
    if (!itemAtual || fluxoAtualizacaoAtivo) return;
    barra.setValue(1);
    const animacaoBarra = Animated.timing(barra, {
      toValue: 0, duration: 15000, easing: Easing.linear, useNativeDriver: true,
    });
    animacaoBarra.start();
    const temporizador = setTimeout(() => dispensarComAnimacao(itemAtual), 15000);
    return () => { clearTimeout(temporizador); animacaoBarra.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveAtual, fluxoAtualizacaoAtivo]);

  useEffect(() => {
    if (!chaveAtual) return;
    progresso.setValue(0);
    arrastoX.setValue(0);
    const animacao = Animated.timing(progresso, {
      toValue: 1,
      duration: movimentoReduzido ? 0 : 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacao.start();
    return () => animacao.stop();
  }, [chaveAtual, progresso, movimentoReduzido]);

  // Busca na abertura e rebusca com o app aberto: aviso que comeca a valer
  // as 14:30 (ou push recebido) aparece na hora, sem fechar e reabrir.
  // Falha de rede mantem a decisao atual.
  useEffect(() => {
    if (!ready) return;
    let ativo = true;
    const buscar = () => {
      void buscarDecisaoAvisos().then(resultado => {
        if (!ativo || !resultado) return;
        const mesclada = mesclarDecisaoAvisos(decisaoRef.current, indiceRef.current, resultado);
        setDecisao(mesclada.decisao);
        setIndice(mesclada.indice);
      });
    };
    buscar();
    const assinaturaApp = AppState.addEventListener('change', estado => {
      if (estado === 'active') buscar();
    });
    const assinaturaPush = Notifications.addNotificationReceivedListener(notificacao => {
      const modo = notificacao.request.content.data?.mode;
      if (modo === 'aviso' || modo === 'atualizacao') buscar();
    });
    return () => {
      ativo = false;
      assinaturaApp.remove();
      assinaturaPush.remove();
    };
  }, [ready]);

  const dispensarRef = useRef(dispensarComAnimacao);
  dispensarRef.current = dispensarComAnimacao;
  const itemRef = useRef(itemAtual);
  itemRef.current = itemAtual;
  const fluxoRef = useRef(fluxoAtualizacaoAtivo);
  fluxoRef.current = fluxoAtualizacaoAtivo;
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, gesto) =>
      !fluxoRef.current && Math.abs(gesto.dx) > 12 && Math.abs(gesto.dx) > Math.abs(gesto.dy) * 1.4,
    onPanResponderMove: (_e, gesto) => arrastoX.setValue(gesto.dx),
    onPanResponderRelease: (_e, gesto) => {
      const item = itemRef.current;
      if (item && deveFecharArrasto(gesto.dx, gesto.vx)) {
        Animated.timing(arrastoX, {
          toValue: (gesto.dx >= 0 ? 1 : -1) * Dimensions.get('window').width,
          duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true,
        }).start(() => dispensarRef.current(item));
      } else {
        Animated.spring(arrastoX, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
      }
    },
    onPanResponderTerminate: () => Animated.spring(arrastoX, { toValue: 0, useNativeDriver: true }).start(),
  })).current;

  if (!decisao) return null;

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
          {item.atualizacao && atualizacaoInternaDisponivel() ? (
            <FluxoAtualizacao atualizacao={item.atualizacao} variante="bloqueio" />
          ) : (
            !!item.url && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Atualizar o app"
                onPress={() => abrirUrl(item)}
                style={({ pressed }) => [styles.botaoAcao, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.textoBotaoAcao}>Atualizar agora</Text>
              </Pressable>
            )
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
      {/* Posicao pelo conteiner, nao por left/right/alignSelf no card: com
          maxWidth, aquela combinacao podia colapsar o card no canto
          superior esquerdo ao reabrir. Largura cheia ate o teto, centrada. */}
      <View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFill,
          {
            zIndex: 999,
            elevation: 23,
            paddingTop: insets.top + 12,
            paddingHorizontal: 16,
          },
        ]}
      >
        <Animated.View
          key={item.chave}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              backgroundColor: cores.fundoCard,
              borderColor: cores.bordaSuave,
              opacity: progresso,
              transform: [
                { translateY: progresso.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
                { translateX: arrastoX },
              ],
            },
          ]}
        >
        <View style={styles.conteudo}>
          <View style={[styles.icone, { backgroundColor: '#FFC10718' }]}>
            {item.atualizacao ? <Download size={23} color={destaque} strokeWidth={2} /> : <Megaphone size={23} color={destaque} strokeWidth={2} />}
          </View>
          <View style={styles.textos}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>{item.titulo}</Text>
            {!!item.mensagem && (
              <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                {item.mensagem}
              </Text>
            )}
            {item.atualizacao && atualizacaoInternaDisponivel() ? (
              <FluxoAtualizacao
                atualizacao={item.atualizacao}
                aoMudarAtividade={setFluxoAtualizacaoAtivo}
              />
            ) : (
              !!item.url && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Abrir link do aviso"
                  onPress={() => abrirUrl(item)}
                  hitSlop={4}
                >
                  <Text style={[styles.link, { color: destaque }]}>Abrir</Text>
                </Pressable>
              )
            )}
          </View>
          <BotaoFechar rotulo="Fechar aviso" onPress={dispensar} tamanho={44} />
        </View>
        {!fluxoAtualizacaoAtivo && (
          <View style={[styles.trilhaBarra, { backgroundColor: cores.bordaSuave }]}>
            <Animated.View style={[styles.barra, { backgroundColor: destaque, transform: [{ scaleX: barra }] }]} />
          </View>
        )}
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 7,
  },
  conteudo: {
    padding: 14,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icone: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, flexShrink: 1, minWidth: 120, gap: 4 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  descricao: { fontSize: 12, lineHeight: 17 },
  link: { fontSize: 13, fontWeight: '700' },
  trilhaBarra: { position: 'absolute', left: 14, right: 14, bottom: 6, height: 3, borderRadius: 2, overflow: 'hidden' },
  barra: { height: '100%', borderRadius: 2, transformOrigin: 'left' },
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
