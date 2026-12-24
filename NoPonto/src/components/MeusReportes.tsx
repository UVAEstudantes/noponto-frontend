import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, MessageCircle, RefreshCw } from 'lucide-react-native';
import BotaoFechar from './ui/BotaoFechar';
import { useTema } from '../hooks/useTema';
import {
  buscarMeusReportes, complementarReporte, lerReportesPendentes,
  tambemAconteceuComigo, type MeuReporte,
} from '../services/reportesApi';
import { rotuloCategoria, TIPOS_REPORTE, type TipoReporte } from '../services/reportes';

const ROTULO_ESTADO: Record<string, string> = {
  novo: 'Recebido',
  lido: 'Lido pela equipe',
  respondido: 'Respondido',
  resolvido: 'Resolvido',
};

function rotuloTipo(tipo?: string): string {
  return TIPOS_REPORTE.find(t => t.valor === tipo)?.rotulo ?? 'Reporte';
}

function dataCurta(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return undefined;
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    + ' ' + data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// Meus reportes: estado e resposta sem depender do push, com
// complemento em fila e "tambem aconteceu comigo". Abre na hora com o
// que ja se sabe (pendentes locais) e busca o servidor sem bloquear.
export function MeusReportes({
  visivel, aoFechar,
}: {
  visivel: boolean;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [reportes, setReportes] = useState<MeuReporte[] | null>(null);
  const [pendentes, setPendentes] = useState(0);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [complemento, setComplemento] = useState('');
  const [aviso, setAviso] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    const [fila, resultado] = await Promise.all([
      lerReportesPendentes().catch(() => []),
      buscarMeusReportes(),
    ]);
    setPendentes(fila.length);
    if (resultado.ok) setReportes(resultado.reportes);
    else { setErro(resultado.erro); setReportes(prev => prev ?? []); }
    setCarregando(false);
  }, []);

  useEffect(() => {
    if (visivel) void carregar();
  }, [visivel, carregar]);

  const enviarComplemento = async (reporteId: string) => {
    const resultado = await complementarReporte(reporteId, complemento);
    if (!resultado.ok) { setAviso(resultado.erro); return; }
    setComplemento('');
    setAviso(resultado.enviado
      ? 'Complemento enviado.'
      : 'Complemento guardado: sai automaticamente quando houver conexão.');
    if (resultado.enviado) void carregar();
  };

  const marcarTambem = async (reporteId: string) => {
    const resultado = await tambemAconteceuComigo(reporteId);
    if (resultado.ok) {
      setMarcados(prev => new Set(prev).add(reporteId));
      setAviso('Registrado. Obrigado por avisar.');
    } else {
      setAviso(resultado.erro ?? 'Não foi possível registrar agora.');
    }
  };

  return (
    <Modal visible={visivel} transparent animationType="slide" statusBarTranslucent onRequestClose={aoFechar}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.raiz}>
        <View style={styles.fundo}>
          <View
            accessibilityViewIsModal
            style={[styles.cartao, { backgroundColor: cores.fundoCard, borderColor: cores.borda }]}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.conteudo, { paddingBottom: Math.max(28, insets.bottom + 16) }]}
            >
              <View style={styles.cabecalho}>
                <Text style={[styles.titulo, { color: cores.textoPrimario }]}>Meus reportes</Text>
                <BotaoFechar rotulo="Fechar meus reportes" onPress={aoFechar} />
              </View>
              {pendentes > 0 && (
                <Text style={[styles.descricao, { color: cores.textoSecundario }]}>
                  {pendentes === 1
                    ? '1 reporte ainda está guardado neste aparelho, aguardando envio.'
                    : `${pendentes} reportes ainda estão guardados neste aparelho, aguardando envio.`}
                </Text>
              )}
              {!!aviso && (
                <Text accessibilityLiveRegion="polite" style={[styles.aviso, { color: cores.textoDestaque }]}>
                  {aviso}
                </Text>
              )}
              {carregando && reportes === null ? (
                <View style={styles.estado} accessibilityLabel="Carregando seus reportes">
                  <ActivityIndicator color={cores.textoDestaque} />
                  <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>
                    Buscando seus reportes…
                  </Text>
                </View>
              ) : erro && (!reportes || reportes.length === 0) ? (
                <View style={styles.estado}>
                  <Text style={[styles.descricao, { color: cores.textoSecundario, textAlign: 'center' }]}>
                    {erro}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void carregar()}
                    style={[styles.botaoSecundario, { borderColor: cores.borda }]}
                  >
                    <RefreshCw size={15} color={cores.textoPrimario} />
                    <Text style={{ color: cores.textoPrimario, fontWeight: '700', fontSize: 14 }}>
                      Tentar de novo
                    </Text>
                  </Pressable>
                </View>
              ) : !reportes || reportes.length === 0 ? (
                <View style={styles.estado}>
                  <MessageCircle size={34} color={cores.textoSecundario} />
                  <Text style={[styles.descricao, { color: cores.textoSecundario, textAlign: 'center' }]}>
                    Você ainda não enviou nenhum reporte. Quando enviar, ele
                    aparece aqui com o estado e a resposta.
                  </Text>
                </View>
              ) : (
                reportes.map(reporte => {
                  const aberto = abertoId === reporte.id;
                  const categoria = reporte.tipo
                    ? rotuloCategoria(reporte.tipo as TipoReporte, reporte.categoria)
                    : undefined;
                  return (
                    <View
                      key={reporte.id}
                      style={[styles.item, { borderColor: cores.bordaSuave, backgroundColor: cores.fundoPainel }]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: aberto }}
                        onPress={() => { setAbertoId(aberto ? null : reporte.id); setAviso(''); }}
                        style={styles.itemCabecalho}
                      >
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text numberOfLines={2} style={{ color: cores.textoPrimario, fontSize: 15, fontWeight: '700' }}>
                            {reporte.titulo || rotuloTipo(reporte.tipo)}
                          </Text>
                          <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
                            {[rotuloTipo(reporte.tipo), categoria, dataCurta(reporte.criadoEm)]
                              .filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                        <View style={[styles.selo, { backgroundColor: cores.fundoPrimarioSuave }]}>
                          <Text style={{ color: cores.textoSobrePrimario, fontSize: 11, fontWeight: '800' }}>
                            {ROTULO_ESTADO[reporte.estado ?? ''] ?? 'Recebido'}
                          </Text>
                        </View>
                      </Pressable>
                      {aberto && (
                        <View style={{ gap: 10, marginTop: 10 }}>
                          {!!reporte.texto && (
                            <Text style={[styles.descricao, { color: cores.textoPrimario }]}>
                              {reporte.texto}
                            </Text>
                          )}
                          {!!reporte.resposta && (
                            <View style={[styles.resposta, { backgroundColor: cores.fundoSecundario }]}>
                              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                <CheckCircle2 size={15} color={cores.textoDestaque} />
                                <Text style={{ color: cores.textoPrimario, fontSize: 13, fontWeight: '700' }}>
                                  Resposta do NoPonto
                                  {dataCurta(reporte.respondidoEm) ? ` · ${dataCurta(reporte.respondidoEm)}` : ''}
                                </Text>
                              </View>
                              <Text style={[styles.descricao, { color: cores.textoPrimario }]}>
                                {reporte.resposta}
                              </Text>
                            </View>
                          )}
                          {(reporte.mensagens ?? []).map((mensagem, indice) => (
                            <Text key={mensagem.id ?? indice} style={[styles.descricao, { color: cores.textoSecundario }]}>
                              {mensagem.autor === 'admin' ? 'NoPonto: ' : 'Você: '}
                              {mensagem.texto}
                            </Text>
                          ))}
                          <TextInput
                            accessibilityLabel="Complementar este reporte"
                            value={complemento}
                            onChangeText={setComplemento}
                            placeholder="Complementar com mais detalhe…"
                            placeholderTextColor={cores.textoSecundario}
                            multiline
                            maxLength={1000}
                            style={[styles.campo, {
                              color: cores.textoPrimario, borderColor: cores.borda,
                              backgroundColor: cores.fundoCard,
                            }]}
                          />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                              accessibilityRole="button"
                              disabled={!complemento.trim()}
                              onPress={() => void enviarComplemento(reporte.id)}
                              style={[styles.botaoEnviar, {
                                backgroundColor: cores.fundoPrimario,
                                opacity: complemento.trim() ? 1 : 0.45,
                              }]}
                            >
                              <Text style={{ color: cores.textoSobrePrimario, fontWeight: '700', fontSize: 14 }}>
                                Enviar complemento
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              disabled={marcados.has(reporte.id)}
                              onPress={() => void marcarTambem(reporte.id)}
                              style={[styles.botaoSecundario, {
                                borderColor: cores.borda,
                                opacity: marcados.has(reporte.id) ? 0.5 : 1,
                              }]}
                            >
                              <Text style={{ color: cores.textoPrimario, fontWeight: '700', fontSize: 13 }}>
                                {marcados.has(reporte.id) ? 'Registrado' : 'Também aconteceu comigo'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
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
  fundo: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  cartao: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1,
    borderBottomWidth: 0, maxHeight: '94%', flexShrink: 1, overflow: 'hidden',
  },
  conteudo: { padding: 22, gap: 10 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontSize: 18, fontWeight: '700' },
  descricao: { fontSize: 14, lineHeight: 19 },
  aviso: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  estado: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  item: { borderWidth: 1, borderRadius: 16, padding: 14 },
  itemCabecalho: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  selo: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  resposta: { borderRadius: 12, padding: 12, gap: 6 },
  campo: {
    minHeight: 64, borderWidth: 1, borderRadius: 14, padding: 12,
    fontSize: 15, textAlignVertical: 'top',
  },
  botaoEnviar: {
    flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 14,
  },
  botaoSecundario: {
    minHeight: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 14, flexDirection: 'row', gap: 7,
  },
});
