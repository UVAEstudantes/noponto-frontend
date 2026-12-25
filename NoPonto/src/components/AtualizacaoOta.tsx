import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, RefreshCw, Zap } from 'lucide-react-native';
import PressablePadrao from './ui/PressablePadrao';
import { useTema } from '../hooks/useTema';
import {
  baixarOta,
  carregarUpdates,
  identidadeOta,
  otaDisponivel,
  reiniciarComOta,
  verificarOta,
} from '../services/atualizacaoOta';
import { mostrarToast } from './ui/ToastAcao';

type Fase = 'ocioso' | 'verificando' | 'baixando' | 'reiniciando';
type ResultadoVerificacao = 'disponivel' | 'sem-novidade' | 'erro';

// Baixa o pacote OTA mostrando progresso e reinicia com confirmacao
// visual. Falha nao troca nada: o app segue na versao atual.
function useFluxoOta() {
  // So monta com OTA disponivel (guard nos componentes abaixo),
  // entao o modulo nativo existe aqui.
  const { downloadProgress } = carregarUpdates()!.useUpdates();
  const [fase, setFase] = useState<Fase>('ocioso');
  const [erro, setErro] = useState<string | null>(null);
  const ocupado = useRef(false);

  const baixarEAplicar = useCallback(async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    setErro(null);
    setFase('baixando');
    try {
      const novo = await baixarOta();
      if (!novo) {
        setFase('ocioso');
        mostrarToast({
          tipo: 'sucesso',
          titulo: 'Você já está na versão mais recente',
        });
        return;
      }
      setFase('reiniciando');
      // Pausa curta para a confirmacao ser vista antes do reinicio.
      await new Promise((resolve) => setTimeout(resolve, 1100));
      await reiniciarComOta();
    } catch {
      setFase('ocioso');
      setErro('Não foi possível baixar a atualização. Confira a conexão e tente de novo.');
      mostrarToast({
        tipo: 'erro',
        titulo: 'Falha na atualização',
        descricao: 'Confira a conexão e tente de novo.',
      });
    } finally {
      ocupado.current = false;
    }
  }, []);

  const verificar = useCallback(async (): Promise<ResultadoVerificacao> => {
    if (ocupado.current) return 'erro';
    ocupado.current = true;
    setErro(null);
    setFase('verificando');
    try {
      return (await verificarOta()) ? 'disponivel' : 'sem-novidade';
    } catch (e) {
      // Canal ainda nao publicado no Expo responde 404 e nao e falha
      // de conexao: nomear a causa evita culpar a rede do usuario.
      const semCanal = String(e).toLowerCase().includes('channel');
      setErro(semCanal
        ? 'Atualização rápida ainda não publicada para este canal.'
        : 'Não foi possível verificar. Confira a conexão e tente de novo.');
      return 'erro';
    } finally {
      ocupado.current = false;
      setFase((atual) => (atual === 'verificando' ? 'ocioso' : atual));
    }
  }, []);

  return { fase, erro, progresso: downloadProgress ?? 0, baixarEAplicar, verificar };
}

function BarraProgresso({ progresso, reiniciando }: { progresso: number; reiniciando: boolean }) {
  const { cores } = useTema();
  const percentual = reiniciando ? 100 : Math.min(100, Math.round(progresso * 100));
  return (
    <View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percentual }}
        style={[styles.trilha, { backgroundColor: cores.fundoSecundario }]}
      >
        <View style={[styles.barra, { width: `${percentual}%` }]} />
      </View>
      <Text style={[styles.progressoTexto, { color: cores.textoSecundario }]}>
        {reiniciando ? 'Atualizado. Reiniciando o app...' : `Baixando atualização... ${percentual}%`}
      </Text>
    </View>
  );
}

// Aviso na abertura: verifica uma vez depois que a tela inicial sai
// e oferece atualizar sem baixar APK. Recusar nao bloqueia nada; a
// verificacao manual fica em Configuracoes.
export function AtualizacaoOtaHost({ ready }: { ready: boolean }) {
  if (!otaDisponivel()) return null;
  return <AtualizacaoOtaHostInterno ready={ready} />;
}

function AtualizacaoOtaHostInterno({ ready }: { ready: boolean }) {
  const { cores } = useTema();
  const { fase, progresso, baixarEAplicar, verificar } = useFluxoOta();
  const verificou = useRef(false);
  const escala = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (!ready || verificou.current || !otaDisponivel()) return;
    verificou.current = true;
    void verificar().then((resultado) => {
      if (resultado !== 'disponivel') return;
      mostrarToast({
        titulo: 'Atualização disponível',
        descricao: 'Atualiza dentro do app, sem baixar APK novo.',
        acaoRotulo: 'Atualizar',
        onAcao: () => void baixarEAplicar(),
        acaoSecundariaRotulo: 'Depois',
        onAcaoSecundaria: () => {},
        duracaoMs: 15000,
      });
    });
  }, [ready, verificar, baixarEAplicar]);

  useEffect(() => {
    if (fase !== 'reiniciando') return;
    Animated.spring(escala, { toValue: 1, useNativeDriver: true, bounciness: 10 }).start();
  }, [fase, escala]);

  if (fase !== 'baixando' && fase !== 'reiniciando') return null;
  return (
    <Modal transparent animationType="fade" visible>
      <View style={styles.fundo}>
        <View style={[styles.cartao, { backgroundColor: cores.fundoCard, borderColor: cores.bordaSuave }]}>
          {fase === 'reiniciando' ? (
            <Animated.View style={{ transform: [{ scale: escala }] }}>
              <CheckCircle2 size={44} color={cores.sucesso} />
            </Animated.View>
          ) : (
            <RefreshCw size={36} color="#FFC107" />
          )}
          <Text style={[styles.titulo, { color: cores.textoPrimario }]}>
            {fase === 'reiniciando' ? 'Atualizado' : 'Atualizando o NoPonto'}
          </Text>
          <BarraProgresso progresso={progresso} reiniciando={fase === 'reiniciando'} />
        </View>
      </View>
    </Modal>
  );
}

// Botao manual dentro do card de atualizacao em Configuracoes.
export function AtualizacaoOtaConfiguracao() {
  if (!otaDisponivel()) return null;
  return <AtualizacaoOtaConfiguracaoInterno />;
}

function AtualizacaoOtaConfiguracaoInterno() {
  const { cores } = useTema();
  const { fase, erro, progresso, baixarEAplicar, verificar } = useFluxoOta();
  const identidade = identidadeOta();

  const aoVerificar = async () => {
    const resultado = await verificar();
    if (resultado === 'disponivel') {
      await baixarEAplicar();
    } else if (resultado === 'sem-novidade') {
      mostrarToast({ tipo: 'sucesso', titulo: 'Nenhuma atualização rápida disponível' });
    }
    // Erro ja aparece no card; nao vira "nenhuma atualizacao".
  };
  const ocupado = fase !== 'ocioso';

  return (
    <View style={styles.config}>
      <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
        Correções de tela e comportamento chegam por atualização rápida, sem baixar APK novo.
      </Text>
      {!!identidade && (
        <Text style={[styles.identidade, { color: cores.textoSecundario }]}>
          Canal {identidade.canal ?? 'sem canal'} · Runtime {identidade.runtimeVersion ?? 'sem runtime'}
          {' · '}{identidade.embutido ? 'pacote do APK' : 'pacote OTA'}
          {identidade.updateId ? ` ${identidade.updateId.slice(0, 8)}` : ''}
        </Text>
      )}
      {(fase === 'baixando' || fase === 'reiniciando') && (
        <BarraProgresso progresso={progresso} reiniciando={fase === 'reiniciando'} />
      )}
      {!!erro && <Text style={[styles.erro, { color: cores.perigo }]}>{erro}</Text>}
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel="Verificar atualização rápida"
        accessibilityState={{ disabled: ocupado, busy: ocupado }}
        disabled={ocupado}
        onPress={() => void aoVerificar()}
        style={[styles.botao, { backgroundColor: cores.fundoPrimario, opacity: ocupado ? 0.85 : 1 }]}
      >
        {ocupado ? (
          <ActivityIndicator size="small" color={cores.textoSobrePrimario} />
        ) : (
          <Zap size={18} color={cores.textoSobrePrimario} />
        )}
        <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>
          {fase === 'verificando'
            ? 'Verificando...'
            : fase === 'baixando'
              ? 'Baixando...'
              : fase === 'reiniciando'
                ? 'Reiniciando...'
                : 'Verificar atualização rápida'}
        </Text>
      </PressablePadrao>
    </View>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  cartao: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    gap: 16,
    alignItems: 'center',
  },
  titulo: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  descricao: { fontSize: 14, lineHeight: 20 },
  identidade: { fontSize: 12, lineHeight: 16 },
  erro: { fontSize: 14, lineHeight: 20 },
  config: { gap: 12 },
  trilha: { height: 8, borderRadius: 999, overflow: 'hidden', alignSelf: 'stretch' },
  barra: { height: '100%', borderRadius: 999, backgroundColor: '#FFC107' },
  progressoTexto: { fontSize: 13, marginTop: 8, textAlign: 'center' },
  botao: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  textoBotao: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
});

