import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { TriangleAlert, X } from 'lucide-react-native';
import { Portal } from 'react-native-paper';
import { mostrarToast } from './ui/ToastAcao';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import {
  assinarFilaReportes,
  descartarReporteGuardado,
  lerReportesPendentes,
  processarReportesPendentes,
  tentarReportePendenteDeNovo,
  type ItemFilaReporte,
} from '../services/reportesApi';

// Processa a fila de reportes guardados e avisa quando um envio falha
// de vez ou ja falhou varias vezes. O reporte continua guardado no
// aparelho ate enviar ou o usuario descartar. Padrao visual do
// HealthToast, ancorado embaixo para nao disputar com os avisos do topo.
export function ReportesPendentes({ ready }: { ready: boolean }) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [pendentes, setPendentes] = useState<ItemFilaReporte[]>([]);
  // Dispensar o aviso vale so para esta sessao: reabrir o app mostra de
  // novo enquanto o reporte nao tiver sido enviado nem descartado.
  const [dispensados, setDispensados] = useState<ReadonlySet<string>>(new Set());
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ready) return;
    let ativo = true;
    const atualizar = () => {
      void lerReportesPendentes().then(fila => { if (ativo) setPendentes(fila); });
    };
    const processar = () => { void processarReportesPendentes(); };
    atualizar();
    processar();
    const cancelarAssinatura = assinarFilaReportes(atualizar);
    const assinaturaApp = AppState.addEventListener('change', estado => {
      if (estado === 'active') processar();
    });
    return () => {
      ativo = false;
      cancelarAssinatura();
      assinaturaApp.remove();
    };
  }, [ready]);

  // Agenda a proxima tentativa vencida enquanto o app estiver aberto.
  useEffect(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    const proxima = pendentes
      .filter(item => !item.falhaDefinitiva)
      .reduce<number | null>(
        (menor, item) => menor === null ? item.proximaTentativaEm : Math.min(menor, item.proximaTentativaEm),
        null,
      );
    if (proxima === null) return;
    const espera = Math.max(0, proxima - Date.now());
    temporizador.current = setTimeout(() => { void processarReportesPendentes(); }, espera);
    return () => { if (temporizador.current) clearTimeout(temporizador.current); };
  }, [pendentes]);

  const item = pendentes.find(
    pendente => !dispensados.has(pendente.id)
      && (pendente.falhaDefinitiva || pendente.aguardandoLimite || pendente.tentativas >= 3),
  );
  if (!item) return null;

  const dispensar = () => setDispensados(atual => new Set(atual).add(item.id));

  return (
    <Portal>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 998, elevation: 23 }]}>
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.cartao, {
            bottom: insets.bottom + 96,
            left: Math.max(insets.left, 16),
            right: Math.max(insets.right, 16),
            backgroundColor: cores.fundoCard,
            borderColor: cores.bordaSuave,
          }]}
        >
          <View style={styles.linha}>
            <TriangleAlert size={22} color={cores.perigo} />
            <View style={styles.textos}>
              <Text style={[styles.titulo, { color: cores.textoPrimario }]}>
                {item.falhaDefinitiva
                  ? 'Não conseguimos enviar seu reporte'
                  : item.aguardandoLimite
                    ? 'Envio do reporte em pausa'
                    : 'Seu reporte ainda não foi enviado'}
              </Text>
              <Text numberOfLines={2} style={[styles.descricao, { color: cores.textoSecundario }]}>
                “{item.entrada.titulo}” continua guardado neste aparelho.
                {item.falhaDefinitiva
                  ? ' Você pode tentar de novo ou descartar.'
                  : item.aguardandoLimite
                    ? ' O servidor pediu uma pausa porque foram vários envios em pouco tempo. Tentamos de novo automaticamente.'
                    : ' Vamos continuar tentando automaticamente.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar aviso de reporte pendente"
              hitSlop={6}
              onPress={dispensar}
              style={[styles.fechar, { backgroundColor: cores.fundoSecundario }]}
            >
              <X size={18} color={cores.textoSecundario} />
            </Pressable>
          </View>
          <View style={styles.acoes}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tentar enviar o reporte de novo"
              onPress={() => { dispensar(); void tentarReportePendenteDeNovo(item.id); }}
              style={[styles.botao, { backgroundColor: cores.fundoPrimario }]}
            >
              <Text style={[styles.textoBotao, { color: cores.textoSobrePrimario }]}>Tentar de novo</Text>
            </Pressable>
            {!!(item.falhaDefinitiva || item.aguardandoLimite) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Descartar o reporte guardado"
                onPress={() => { void descartarReporteGuardado(item.id).then(() => mostrarToast({ tipo: 'neutro', titulo: 'Reporte descartado' })); }}
                style={[styles.botao, { backgroundColor: cores.fundoSecundario }]}
              >
                <Text style={[styles.textoBotao, { color: cores.perigo }]}>Descartar</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  cartao: {
    position: 'absolute',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 7,
  },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  textos: { flex: 1, gap: 4 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  descricao: { fontSize: 12, lineHeight: 17 },
  fechar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  acoes: { flexDirection: 'row', gap: 8 },
  botao: {
    minHeight: 42,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBotao: { fontSize: 13, fontWeight: '700' },
});
