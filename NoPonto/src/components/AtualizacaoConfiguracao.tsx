import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { compararVersoes, type VersaoAppInfo } from '../services/avisos';
import { buscarVersaoApp, versaoAtualApp } from '../services/avisosApi';
import { extrairAtualizacaoApk } from '../services/atualizacaoApk';
import { atualizacaoInternaDisponivel } from '../services/atualizacaoApp';
import { FluxoAtualizacao } from './AtualizacaoApp';
import { mostrarToast } from './ui/ToastAcao';

// Card "Atualizacao do app" em Configuracoes: mostra a versao instalada e
// permite verificar manualmente, sem esperar o aviso da abertura. No canal
// dev nao ha verificacao: a atualizacao dele e o APK dev.
export function AtualizacaoConfiguracao() {
  const { cores, temaAtual } = useTema();
  const [verificando, setVerificando] = useState(false);
  const [anunciada, setAnunciada] = useState<VersaoAppInfo | null>(null);
  const [verificado, setVerificado] = useState(false);
  const versaoAtual = versaoAtualApp();
  const producao = atualizacaoInternaDisponivel();
  const atualizacao = anunciada ? extrairAtualizacaoApk(anunciada) : null;
  const temNova =
    !!anunciada?.versaoRecente && compararVersoes(versaoAtual, anunciada.versaoRecente) < 0;

  const verificar = async () => {
    setVerificando(true);
    const info = await buscarVersaoApp();
    setVerificando(false);
    if (!info) {
      mostrarToast({
        tipo: 'erro',
        titulo: 'Não foi possível verificar',
        descricao: 'Confira a conexão e tente de novo.',
      });
      return;
    }
    setAnunciada(info);
    setVerificado(true);
    if (!info.versaoRecente || compararVersoes(versaoAtual, info.versaoRecente) >= 0) {
      mostrarToast({
        tipo: 'sucesso',
        titulo: 'Você já está na versão mais recente',
        descricao: `NoPonto ${versaoAtual}.`,
      });
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: cores.fundoCard, borderColor: cores.bordaSuave },
      ]}
    >
      <View style={styles.cabecalho}>
        <View style={styles.icone}>
          <RefreshCw size={23} color={temaAtual === 'escuro' ? '#FFC107' : '#916500'} />
        </View>
        <View style={styles.textos}>
          <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Atualização do app</Text>
          <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
            {producao
              ? `Versão instalada: ${versaoAtual}.`
              : `Versão instalada: ${versaoAtual} (canal de desenvolvimento). A atualização dentro do app é só do canal de produção; aqui vale o APK dev.`}
          </Text>
        </View>
      </View>

      {producao && temNova && atualizacao && (
        <>
          <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
            A versão {anunciada?.versaoRecente} já está disponível.
          </Text>
          <FluxoAtualizacao atualizacao={atualizacao} variante="configuracao" />
        </>
      )}

      {producao && temNova && !atualizacao && (
        <>
          <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
            A versão {anunciada?.versaoRecente} já está disponível no site.
          </Text>
          {!!anunciada?.urlAtualizacao && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Atualizar agora pelo site"
              onPress={() =>
                void Linking.openURL(anunciada.urlAtualizacao as string).catch(() =>
                  mostrarToast({
                    tipo: 'erro',
                    titulo: 'Não foi possível abrir o site',
                    descricao: 'Tente novamente em instantes.',
                  }),
                )
              }
              style={({ pressed }) => [styles.botao, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.textoBotao}>Atualizar agora</Text>
            </Pressable>
          )}
        </>
      )}

      {producao && !temNova && (
        <>
          {verificado && (
            <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
              Você já está na versão mais recente.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Verificar atualização"
            accessibilityState={{ disabled: verificando, busy: verificando }}
            disabled={verificando}
            onPress={() => void verificar()}
            style={({ pressed }) => [
              styles.botao,
              { opacity: verificando ? 0.6 : pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={styles.textoBotao}>
              {verificando ? 'Verificando...' : 'Verificar atualização'}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 24,
    padding: 16,
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  cabecalho: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icone: { padding: 12, borderRadius: 14, backgroundColor: '#FFC10720' },
  textos: { flex: 1, gap: 4 },
  titulo: { fontSize: 17, fontWeight: '700' },
  descricao: { fontSize: 14, lineHeight: 20 },
  botao: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFC107',
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  textoBotao: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
});
