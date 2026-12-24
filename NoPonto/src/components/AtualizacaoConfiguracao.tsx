import React, { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, CheckCircle2, Download, RefreshCw } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { compararVersoes, type VersaoAppInfo } from '../services/avisos';
import { buscarVersaoApp, versaoAtualApp } from '../services/avisosApi';
import { extrairAtualizacaoApk } from '../services/atualizacaoApk';
import { atualizacaoInternaDisponivel } from '../services/atualizacaoApp';
import { FluxoAtualizacao } from './AtualizacaoApp';
import { AtualizacaoOtaConfiguracao } from './AtualizacaoOta';
import { mostrarToast } from './ui/ToastAcao';
import PressablePadrao from './ui/PressablePadrao';

// Card "Atualizacao do app" em Configuracoes: mostra a versao instalada e
// permite verificar manualmente, sem esperar o aviso da abertura. No canal
// dev nao ha verificacao: a atualizacao dele e o APK dev.
export function AtualizacaoConfiguracao() {
  const { cores, temaAtual } = useTema();
  const [verificando, setVerificando] = useState(false);
  const [anunciada, setAnunciada] = useState<VersaoAppInfo | null>(null);
  const [verificado, setVerificado] = useState(false);
  const [ultimaVerificacao, setUltimaVerificacao] = useState<Date | null>(null);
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
    setUltimaVerificacao(new Date());
    if (info.versaoRecente && compararVersoes(versaoAtual, info.versaoRecente) < 0) {
      mostrarToast({
        titulo: 'Atualização disponível',
        descricao: `NoPonto ${info.versaoRecente} já pode ser instalado.`,
        duracaoMs: 8000,
      });
    }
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
          <View style={styles.tituloLinha}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Atualização do app</Text>
            <View style={[styles.pill, { backgroundColor: temNova ? '#FFC107' : cores.fundoSecundario }]}>
              {temNova ? <Download size={11} color="#1A1A1A" /> : <CheckCircle2 size={11} color={cores.textoSecundario} />}
              <Text style={[styles.pillTexto, { color: temNova ? '#1A1A1A' : cores.textoSecundario }]}>
                {temNova ? 'Nova versão' : producao ? 'Atualizado' : 'Dev'}
              </Text>
            </View>
          </View>
          <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
            {producao
              ? `Versão instalada: ${versaoAtual}.`
              : `Versão instalada: ${versaoAtual} (canal de desenvolvimento). A atualização dentro do app é só do canal de produção; aqui vale o APK dev.`}
          </Text>
        </View>
      </View>

      {producao && <AtualizacaoOtaConfiguracao />}

      {producao && temNova && atualizacao && (
        <>
          <View style={[styles.versoes, { backgroundColor: cores.fundoSecundario }]}>
            <Text style={[styles.versaoTexto, { color: cores.textoSecundario }]}>{versaoAtual}</Text>
            <ArrowRight size={14} color={cores.textoDestaque} />
            <Text style={[styles.versaoNova, { color: cores.textoPrimario }]}>{anunciada?.versaoRecente}</Text>
          </View>
          <FluxoAtualizacao atualizacao={atualizacao} variante="configuracao" />
        </>
      )}

      {producao && temNova && !atualizacao && (
        <>
          <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
            A versão {anunciada?.versaoRecente} já está disponível no site.
          </Text>
          {!!anunciada?.urlAtualizacao && (
            <PressablePadrao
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
              style={[styles.botao, { backgroundColor: cores.fundoPrimario }]}
            >
              <Download size={18} color={cores.textoSobrePrimario} />
              <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Atualizar agora</Text>
            </PressablePadrao>
          )}
        </>
      )}

      {producao && !temNova && (
        <>
          {verificado && (
            <View style={[styles.status, { backgroundColor: cores.fundoSecundario }]}>
              <CheckCircle2 size={16} color={temaAtual === 'escuro' ? '#4ADE80' : '#15803D'} />
              <Text style={[styles.statusTexto, { color: cores.textoPrimario }]}>
                Você já está na versão mais recente.
                {ultimaVerificacao ? ` Verificado às ${ultimaVerificacao.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : ''}
              </Text>
            </View>
          )}
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Verificar atualização"
            accessibilityState={{ disabled: verificando, busy: verificando }}
            disabled={verificando}
            onPress={() => void verificar()}
            style={[
              styles.botaoSecundario,
              {
                backgroundColor: cores.fundoSecundario,
                borderColor: cores.borda,
                opacity: verificando ? 0.85 : 1,
              },
            ]}
          >
            {verificando ? (
              <ActivityIndicator size="small" color={cores.textoPrimario} />
            ) : (
              <Download size={18} color={cores.textoPrimario} />
            )}
            <Text style={[styles.textoBotao, { color: cores.textoPrimario }]}>
              {verificando ? 'Verificando...' : 'Verificar nova versão (APK)'}
            </Text>
          </PressablePadrao>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Sem margem propria: quem posiciona o card e a secao em Configuracoes.
  card: {
    padding: 16,
    gap: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  cabecalho: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#FFC10720' },
  textos: { flex: 1, gap: 4 },
  titulo: { fontSize: 17, fontWeight: '700' },
  descricao: { fontSize: 14, lineHeight: 20 },
  tituloLinha: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillTexto: { fontSize: 11, fontWeight: '800' },
  versoes: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  versaoTexto: { fontSize: 13, fontWeight: '600' },
  versaoNova: { fontSize: 13, fontWeight: '800' },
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
  botaoSecundario: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  textoBotao: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
});

