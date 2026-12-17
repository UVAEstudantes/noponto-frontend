import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { BellRing, Check, X } from 'lucide-react-native';
import { Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import { useMovimentoReduzido } from './demo/InterfaceDemo';
import type { RadarProgramacao } from '../services/radarProgramacoes';
import {
  CHAVE_APRESENTADAS_AVISO_PREVIO,
  ROTULO_ANTECIPAR_AVISO_PREVIO,
  ROTULO_SILENCIAR_AVISO_PREVIO,
  assinarOcorrenciaAntecipada,
  assinarOcorrenciaSilenciada,
  assinarProgramacoesAlteradas,
  interpretarApresentadas,
  notificarOcorrenciaAntecipada,
  notificarOcorrenciaSilenciada,
  proximoInstanteAvisoPrevio,
  selecionarAvisoPrevio,
  solicitarAberturaRadarProgramado,
  textoAvisoPrevio,
  type AvisoPrevio,
} from '../services/radarAvisoPrevio';

// Toast de aviso previo do Radar Programado, 30 minutos antes da ocorrencia.
// Com o app fechado quem avisa e o push do backend; aqui e so app aberto.
// Segue o padrao visual do toast de AvisosApp.
const CHAVE_AVISADAS = '@noponto/radar-aviso-previo-avisadas';
// Teto do timer de seguranca: mudanca feita fora deste aparelho (ou push
// perdido) atrasa o toast no maximo isso. Criacao/edicao aqui e o push
// recebido reavaliam na hora, sem esperar este timer.
const RECHEQUE_MAXIMO_MS = 5 * 60_000;

export function AvisoPrevioRadar({ ready }: { ready: boolean }) {
  const { cores, temaAtual } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const destaque = temaAtual === 'escuro' ? '#FFC107' : '#906800';
  const insets = useSafeAreaInsets();
  const [aviso, definirAviso] = useState<AvisoPrevio | null>(null);
  const [erroAcao, definirErroAcao] = useState('');
  const [silenciando, definirSilenciando] = useState(false);
  const [antecipando, definirAntecipando] = useState(false);
  const [feedback, definirFeedback] = useState('');
  const [agora, definirAgora] = useState(() => Date.now());
  const jaAvisadas = useRef<Set<string>>(new Set());
  // Ack de apresentacao: notificacao ja postada ou toast ja mostrado
  // nao apresenta de novo ao reabrir o app dentro da janela.
  const apresentadas = useRef<Set<string>>(new Set());
  const avisoVisivel = useRef<AvisoPrevio | null>(null);
  const avisadasCarregadas = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avaliarRef = useRef<() => Promise<void>>(async () => {});
  const avaliacaoAtual = useRef(0);
  const progresso = useRef(new Animated.Value(0)).current;

  // Toque no toast ou no push pede a tela ao hospedeiro global, que abre a
  // lista por cima da tela atual sem depender de uma parada aberta.
  useEffect(() => {
    if (!ready || Platform.OS !== 'android'
      || Constants.expoConfig?.extra?.radarRemoteEnabled !== true) return;
    let ativo = true;

    const agendar = (atrasoMs: number) => {
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => { void avaliarRef.current(); }, atrasoMs);
    };

    const carregarAvisadas = async () => {
      if (avisadasCarregadas.current) return;
      avisadasCarregadas.current = true;
      try {
        const [salvo, salvoApresentadas] = await Promise.all([
          AsyncStorage.getItem(CHAVE_AVISADAS),
          AsyncStorage.getItem(CHAVE_APRESENTADAS_AVISO_PREVIO),
        ]);
        const chaves = salvo ? JSON.parse(salvo) as string[] : [];
        const agora = Date.now();
        apresentadas.current = interpretarApresentadas(salvoApresentadas, agora);
        // Descarta ocorrencias que ja comecaram para a lista nao crescer.
        jaAvisadas.current = new Set(chaves.filter(chave => {
          const inicio = Date.parse(chave.split('|')[1] ?? '');
          return Number.isFinite(inicio) && inicio > agora;
        }));
      } catch { /* sem persistencia, o aviso pode repetir ao reabrir */ }
    };

    const avaliar = async () => {
      if (!ativo) return;
      // Avaliacoes concorrentes (timer, AppState, alteracao, push): so a
      // mais recente define o toast e o proximo timer. Sem isso, uma
      // avaliacao antiga terminando depois reagendava a partir da lista
      // velha e apagava o timer certo.
      const avaliacao = ++avaliacaoAtual.current;
      const vigente = () => ativo && avaliacao === avaliacaoAtual.current;
      try {
        await carregarAvisadas();
        // Ack do nativo entra a cada avaliacao: a notificacao pode ter
        // sido postada com o app em segundo plano e o retorno para
        // primeiro plano e justamente quando o toast duplicaria.
        try {
          const { requireNativeModule } = await import('expo-modules-core');
          const nativo = requireNativeModule<{
            obterAvisosApresentados?: () => Promise<string>;
          }>('RadarNativeNotification');
          const doNativo = interpretarApresentadas(
            await nativo.obterAvisosApresentados?.(), Date.now());
          doNativo.forEach(chave => apresentadas.current.add(chave));
        } catch { /* build sem o modulo: vale o ack local */ }
        if (!vigente()) return;
        const { radarRemotoAndroid } = await import('../services/radarRemotoAndroid');
        const lista = await radarRemotoAndroid.listarProgramacoesExistentes<RadarProgramacao[]>();
        if (!vigente()) return;
        if (!lista) { agendar(RECHEQUE_MAXIMO_MS); return; }
        const agora = Date.now();
        // Dispensadas e apresentadas bloqueiam nova apresentacao, menos
        // a do toast que ja esta na tela: ele fica ate o inicio.
        const bloqueadas = new Set([...jaAvisadas.current, ...apresentadas.current]);
        if (avisoVisivel.current) bloqueadas.delete(avisoVisivel.current.chave);
        const atual = selecionarAvisoPrevio(lista, agora, bloqueadas);
        definirAviso(anterior => (anterior?.chave === atual?.chave ? anterior : atual));
        if (atual) {
          // Mantem o toast ate o inicio e reavalia para o proximo aviso.
          agendar(Math.max(1000, Date.parse(atual.inicioUtc) - agora));
          return;
        }
        const proximo = proximoInstanteAvisoPrevio(lista, agora, bloqueadas);
        const atraso = proximo === null
          ? RECHEQUE_MAXIMO_MS
          : Math.min(Math.max(proximo - agora, 1000), RECHEQUE_MAXIMO_MS);
        agendar(atraso);
      } catch {
        if (vigente()) agendar(RECHEQUE_MAXIMO_MS);
      }
    };
    avaliarRef.current = avaliar;
    void avaliar();

    const assinatura = AppState.addEventListener('change', estado => {
      if (estado === 'active') void avaliar();
    });
    // Programacao criada/editada/pausada/excluida, ocorrencia silenciada e
    // push de aviso previo recebido com o app aberto reavaliam na hora: o
    // banner do push e suprimido em primeiro plano, entao o toast e quem
    // precisa aparecer nesse instante.
    const cancelarAlteradas = assinarProgramacoesAlteradas(() => void avaliar());
    const cancelarSilencio = assinarOcorrenciaSilenciada(() => void avaliar());
    const cancelarAntecipacao = assinarOcorrenciaAntecipada(() => void avaliar());
    return () => {
      ativo = false;
      assinatura.remove();
      cancelarAlteradas();
      cancelarSilencio();
      cancelarAntecipacao();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [ready]);

  useEffect(() => { avisoVisivel.current = aviso; }, [aviso]);

  // Toast na tela e apresentacao: ack imediato para reabrir o app nao
  // mostrar o mesmo aviso outra vez.
  useEffect(() => {
    if (!aviso || apresentadas.current.has(aviso.chave)) return;
    apresentadas.current.add(aviso.chave);
    void AsyncStorage.setItem(
      CHAVE_APRESENTADAS_AVISO_PREVIO, JSON.stringify([...apresentadas.current]),
    ).catch(() => {});
  }, [aviso?.chave]);

  // Atualiza a contagem enquanto o toast fica visivel.
  useEffect(() => {
    if (!aviso) return;
    definirAgora(Date.now());
    const intervalo = setInterval(() => definirAgora(Date.now()), 15_000);
    return () => clearInterval(intervalo);
  }, [aviso?.chave]);

  // Entrada animada a cada aviso novo, igual ao toast de AvisosApp. A chave
  // no efeito reinicia a animacao ao reabrir e ao trocar de ocorrencia.
  const chaveVisivel = aviso?.chave ?? (feedback ? 'feedback' : null);
  useEffect(() => {
    if (!chaveVisivel) return;
    progresso.setValue(0);
    const animacao = Animated.timing(progresso, {
      toValue: 1,
      duration: movimentoReduzido ? 0 : 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacao.start();
    return () => animacao.stop();
  }, [chaveVisivel, progresso, movimentoReduzido]);

  const marcarAvisada = (chave: string) => {
    jaAvisadas.current.add(chave);
    void AsyncStorage.setItem(CHAVE_AVISADAS, JSON.stringify([...jaAvisadas.current])).catch(() => {});
  };

  const dispensar = () => {
    if (!aviso) return;
    marcarAvisada(aviso.chave);
    definirAviso(null);
    definirErroAcao('');
    void avaliarRef.current();
  };

  const abrir = () => {
    if (!aviso) return;
    const programacaoId = aviso.programacaoId;
    marcarAvisada(aviso.chave);
    definirAviso(null);
    definirErroAcao('');
    solicitarAberturaRadarProgramado(programacaoId);
  };

  const silenciar = async () => {
    if (!aviso || silenciando || antecipando) return;
    definirSilenciando(true);
    definirErroAcao('');
    try {
      const { radarRemotoAndroid } = await import('../services/radarRemotoAndroid');
      const resultado = await radarRemotoAndroid.pularOcorrenciaProgramacao(
        aviso.programacaoId,
        aviso.inicioUtc,
      );
      if (!resultado.pulada) {
        definirErroAcao('Essa ocorrência já passou ou mudou, então nada foi silenciado.');
        return;
      }
      marcarAvisada(aviso.chave);
      definirAviso(null);
      notificarOcorrenciaSilenciada(aviso.programacaoId);
      definirFeedback('Programação silenciada dessa vez.');
      setTimeout(() => definirFeedback(''), 4000);
      void avaliarRef.current();
    } catch {
      definirErroAcao('Não foi possível silenciar. Confira a conexão e tente de novo.');
    } finally {
      definirSilenciando(false);
    }
  };

  // Antecipar ativa o radar agora, so nesta ocorrencia (1 hora mais o
  // extra ate o fim normal). Sucesso vira confirmacao e o toast some;
  // falha mantem o toast com os botoes para tentar de novo, igual ao
  // silenciar.
  const antecipar = async () => {
    if (!aviso || antecipando || silenciando) return;
    definirAntecipando(true);
    definirErroAcao('');
    try {
      const { radarRemotoAndroid } = await import('../services/radarRemotoAndroid');
      const resultado = await radarRemotoAndroid.anteciparOcorrenciaProgramacao(
        aviso.programacaoId,
        aviso.inicioUtc,
      );
      if (!resultado.antecipada) {
        // Status explicito do backend: sessao_ja_ativa nao e falha de
        // conexao, e a ocorrencia segue no horario normal; o toast fica
        // com os botoes, inclusive para silenciar dessa vez.
        definirErroAcao(resultado.status === 'sessao_ja_ativa'
          ? 'Já tem um radar ativo agora, então essa ocorrência não foi antecipada. Ela segue no horário normal.'
          : resultado.status === 'pulada'
            ? 'Essa ocorrência foi silenciada, então nada foi antecipado.'
            : 'Essa ocorrência já passou ou mudou, então nada foi antecipado.');
        return;
      }
      marcarAvisada(aviso.chave);
      definirAviso(null);
      notificarOcorrenciaAntecipada(aviso.programacaoId);
      definirFeedback('Radar antecipado: já está acompanhando.');
      setTimeout(() => definirFeedback(''), 4000);
      void avaliarRef.current();
    } catch {
      definirErroAcao('Não foi possível antecipar. Confira a conexão e tente de novo.');
    } finally {
      definirAntecipando(false);
    }
  };

  if (!aviso && !feedback) return null;

  const minutos = aviso
    ? Math.max(1, Math.ceil((Date.parse(aviso.inicioUtc) - agora) / 60_000))
    : 0;
  const texto = aviso ? textoAvisoPrevio(aviso.nome, aviso.horaLocal, minutos) : null;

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
            zIndex: 998,
            elevation: 22,
            paddingTop: insets.top + 12,
            paddingHorizontal: 16,
          },
        ]}
      >
        <Animated.View
          key={chaveVisivel ?? 'toast'}
          style={[
            styles.card,
            {
              backgroundColor: cores.fundoCard,
              borderColor: cores.bordaSuave,
              opacity: progresso,
              transform: [
                { translateY: progresso.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
              ],
            },
          ]}
        >
        {/* Tocar no toast abre a lista, igual ao toque na notificacao: as
            acoes escritas sao Antecipar e Silenciar dessa vez, sem botao
            Abrir. */}
        <Pressable
          accessibilityLiveRegion="polite"
          accessibilityRole={aviso ? 'button' : 'alert'}
          accessibilityLabel={texto ? `Abrir Radar Programado: ${texto.titulo}` : undefined}
          disabled={!aviso}
          onPress={abrir}
          style={styles.conteudo}
        >
          <View style={[styles.icone, { backgroundColor: '#FFC10718' }]}>
            {feedback
              ? <Check size={23} color={destaque} strokeWidth={2} />
              : <BellRing size={23} color={destaque} strokeWidth={2} />}
          </View>
          <View style={styles.textos}>
            {feedback ? (
              <Text style={[styles.titulo, { color: cores.textoPrimario }]}>{feedback}</Text>
            ) : aviso && texto && (
              <>
                <Text style={[styles.titulo, { color: cores.textoPrimario }]}>
                  {texto.titulo}
                </Text>
                <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                  {texto.descricao}
                </Text>
                {!!erroAcao && (
                  <Text style={[styles.descricao, { color: cores.perigo }]}>{erroAcao}</Text>
                )}
                <View style={styles.acoes}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Antecipar essa ocorrência do Radar Programado"
                    disabled={antecipando || silenciando}
                    onPress={() => void antecipar()}
                    hitSlop={4}
                    style={({ pressed }) => ({ opacity: pressed || antecipando || silenciando ? 0.6 : 1 })}
                  >
                    <Text style={[styles.link, { color: destaque }]}>{antecipando ? 'Antecipando…' : ROTULO_ANTECIPAR_AVISO_PREVIO}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Silenciar essa ocorrência do Radar Programado"
                    disabled={silenciando || antecipando}
                    onPress={() => void silenciar()}
                    hitSlop={4}
                    style={({ pressed }) => ({ opacity: pressed || silenciando || antecipando ? 0.6 : 1 })}
                  >
                    <Text style={[styles.link, { color: destaque }]}>{silenciando ? 'Silenciando…' : ROTULO_SILENCIAR_AVISO_PREVIO}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </Pressable>
          {!!aviso && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar aviso do Radar Programado"
              hitSlop={4}
              onPress={dispensar}
              style={({ pressed }) => [
                styles.fechar,
                { backgroundColor: cores.fundoSecundario, opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <X size={18} color={cores.textoSecundario} strokeWidth={2} />
            </Pressable>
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
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  conteudo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icone: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, flexShrink: 1, minWidth: 120, gap: 4 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  descricao: { fontSize: 12, lineHeight: 17 },
  acoes: { flexDirection: 'row', gap: 18, marginTop: 4 },
  link: { fontSize: 13, fontWeight: '700' },
  fechar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
