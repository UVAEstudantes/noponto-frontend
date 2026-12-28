import React, { useEffect, useRef, useState } from "react";
import { Animated, Dimensions, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { Portal } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, Check, Info } from "lucide-react-native";
import BotaoFechar from "./BotaoFechar";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";
import { deveFecharArrasto, duracaoToastMs } from "./toastLogica";
import { encaixeCirculoMoldura } from "@/src/features/perfil/geometriaMoldura";
import { useGeometriaPadraoPrateleira } from "@/src/features/prateleira/prateleiraAparelho";

export interface ToastAcaoDados {
  // Verde so para sucesso, neutro para desativar/remover/descartar e
  // vermelho so para erro, como no toast do Radar Programado.
  tipo?: "sucesso" | "neutro" | "erro";
  titulo: string;
  descricao?: string;
  acaoRotulo?: string;
  onAcao?: () => void;
  acaoSecundariaRotulo?: string;
  onAcaoSecundaria?: () => void;
  duracaoMs?: number;
  // Insignia a esquerda do texto (celebracao de conquista):
  // imagem circular da arte + contorno pin da raridade por cima,
  // nas mesmas proporcoes do InsigniaArte. Sem isto, o toast usa
  // o icone de tipo de sempre.
  imagemEsquerdaUri?: string;
  // Arte vinda da prateleira do site (geometria v6): entra na
  // mesma caixa do contorno, sem zoom nem recorte, igual a grade.
  imagemEsquerdaSincronizada?: boolean;
  contornoEsquerdaUri?: string;
}

// Fila de um toast so: o novo substitui o anterior, como os demais
// avisos do app. O host fica montado no layout raiz.
type Ouvinte = (toast: ToastAcaoDados & { id: number }) => void;
const ouvintes = new Set<Ouvinte>();
let sequencia = 0;

export function mostrarToast(dados: ToastAcaoDados) {
  sequencia += 1;
  const toast = { ...dados, id: sequencia };
  ouvintes.forEach((ouvinte) => ouvinte(toast));
}

// Toast proprio no lugar do Alert do sistema, com acao opcional
// (ex. Desfazer) e o mesmo visual do HealthToast.
export function ToastAcaoHost() {
  const { cores } = useTema();
  const geometria = useGeometriaPadraoPrateleira();
  const insets = useSafeAreaInsets();
  const movimentoReduzido = useMovimentoReduzido();
  const [toast, setToast] = useState<(ToastAcaoDados & { id: number }) | null>(null);
  const progresso = useRef(new Animated.Value(0)).current;
  const barra = useRef(new Animated.Value(1)).current;
  const arrastoX = useRef(new Animated.Value(0)).current;
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    const ouvinte: Ouvinte = (novo) => setToast(novo);
    ouvintes.add(ouvinte);
    return () => { ouvintes.delete(ouvinte); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    progresso.setValue(0);
    arrastoX.setValue(0);
    barra.setValue(1);
    const duracao = duracaoToastMs(toast);
    const animacao = Animated.timing(progresso, {
      toValue: 1,
      duration: movimentoReduzido ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacao.start();
    // Barra descendo: mostra quanto falta para o toast sumir sozinho.
    const animacaoBarra = Animated.timing(barra, {
      toValue: 0,
      duration: duracao,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animacaoBarra.start();
    temporizador.current = setTimeout(
      () => setToast((atual) => (atual?.id === toast.id ? null : atual)),
      duracao,
    );
    return () => {
      animacao.stop();
      animacaoBarra.stop();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [toast, progresso, barra, arrastoX, movimentoReduzido]);

  // Arrastar para o lado fecha, igual notificacao. So captura gesto
  // horizontal claro, para nao roubar toque dos botoes.
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, gesto) =>
        Math.abs(gesto.dx) > 12 && Math.abs(gesto.dx) > Math.abs(gesto.dy) * 1.4,
      onPanResponderMove: (_e, gesto) => arrastoX.setValue(gesto.dx),
      onPanResponderRelease: (_e, gesto) => {
        if (deveFecharArrasto(gesto.dx, gesto.vx)) {
          const destino = (gesto.dx >= 0 ? 1 : -1) * Dimensions.get("window").width;
          Animated.timing(arrastoX, {
            toValue: destino,
            duration: movimentoReduzidoRef.current ? 0 : 180,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }).start(() => setToast(null));
        } else {
          Animated.spring(arrastoX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(arrastoX, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;
  const movimentoReduzidoRef = useRef(movimentoReduzido);
  movimentoReduzidoRef.current = movimentoReduzido;

  if (!toast) return null;
  const fechar = () => setToast(null);
  return (
    <Portal>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 1100, elevation: 26 }]}>
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          {...panResponder.panHandlers}
          style={[styles.cartao, {
            top: insets.top + 12,
            left: Math.max(insets.left, 16),
            right: Math.max(insets.right, 16),
            backgroundColor: cores.fundoCard,
            borderColor: cores.bordaSuave,
            opacity: progresso,
            transform: [
              { translateY: progresso.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
              { translateX: arrastoX },
            ],
          }]}
        >
          {toast.imagemEsquerdaUri ? (
            <View style={styles.insignia}>
              {(() => {
                const encaixe = encaixeCirculoMoldura(
                  56,
                  !!toast.imagemEsquerdaSincronizada,
                  geometria,
                );
                // Site: mesma caixa do contorno (56), sem recorte.
                // Reserva: disco visivel recortado, centrado.
                return (
                  <View
                    style={{
                      position: "absolute",
                      width: encaixe.ladoImagem,
                      height: encaixe.ladoImagem,
                      left: encaixe.esquerda,
                      top: encaixe.topo,
                      borderRadius: encaixe.semRecorte
                        ? 0
                        : encaixe.diametro / 2,
                      overflow: encaixe.semRecorte ? "visible" : "hidden",
                    }}
                  >
                    <Image
                      source={{ uri: toast.imagemEsquerdaUri }}
                      accessibilityIgnoresInvertColors
                      accessible={false}
                      style={{
                        position: "absolute",
                        width: encaixe.ladoImagem,
                        height: encaixe.ladoImagem,
                        left: 0,
                        top: 0,
                      }}
                      resizeMode="cover"
                    />
                  </View>
                );
              })()}
              {toast.contornoEsquerdaUri ? (
                <Image
                  source={{ uri: toast.contornoEsquerdaUri }}
                  accessibilityIgnoresInvertColors
                  accessible={false}
                  style={styles.insigniaContorno}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          ) : toast.tipo ? (
            <View style={[styles.iconeTipo, {
              backgroundColor: toast.tipo === "sucesso" ? cores.sucesso
                : toast.tipo === "erro" ? cores.perigo : cores.fundoSecundario,
            }]}>
              {toast.tipo === "sucesso"
                ? <Check size={17} strokeWidth={3} color="#FFFFFF" />
                : toast.tipo === "erro"
                ? <AlertCircle size={17} color="#FFFFFF" />
                : <Info size={17} color={cores.textoSecundario} />}
            </View>
          ) : null}
          <View style={styles.textos}>
            <Text style={[styles.titulo, { color: cores.textoPrimario }]}>{toast.titulo}</Text>
            {toast.descricao ? (
              <Text style={[styles.descricao, { color: cores.textoSecundario }]}>{toast.descricao}</Text>
            ) : null}
          </View>
          {toast.acaoSecundariaRotulo && toast.onAcaoSecundaria ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={toast.acaoSecundariaRotulo}
              onPress={() => { fechar(); toast.onAcaoSecundaria?.(); }}
              style={({ pressed }) => [styles.acao, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.acaoTexto, { color: cores.textoSecundario }]}>{toast.acaoSecundariaRotulo}</Text>
            </Pressable>
          ) : null}
          {toast.acaoRotulo && toast.onAcao ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={toast.acaoRotulo}
              onPress={() => { fechar(); toast.onAcao?.(); }}
              style={({ pressed }) => [styles.acao, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.acaoTexto, { color: cores.textoDestaque }]}>{toast.acaoRotulo}</Text>
            </Pressable>
          ) : null}
          <BotaoFechar rotulo="Fechar aviso" onPress={fechar} tamanho={44} />
          <View style={[styles.trilhaBarra, { backgroundColor: cores.bordaSuave }]}>
            <Animated.View
              style={[styles.barra, {
                backgroundColor: toast.tipo === "erro" ? cores.perigo
                  : toast.tipo === "sucesso" ? cores.sucesso : cores.fundoPrimario,
                transform: [{ scaleX: barra }],
              }]}
            />
          </View>
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  cartao: {
    position: "absolute", alignSelf: "center", maxWidth: 560, borderRadius: 18, borderWidth: 1,
    padding: 14, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.13, shadowRadius: 12, elevation: 7,
  },
  textos: { flex: 1, gap: 4 },
  iconeTipo: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  insignia: { width: 56, height: 56, flexShrink: 0 },
  // Geometria v6 (geometriaMoldura): disco/abertura de 450/768
  // da caixa de 56, centro em 0,5/0,5, igual a grade.
  insigniaContorno: { position: "absolute", width: 56, height: 56 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: "700" },
  descricao: { fontSize: 12, lineHeight: 17 },
  acao: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  acaoTexto: { fontSize: 14, fontWeight: "800" },
  trilhaBarra: {
    position: "absolute", left: 14, right: 14, bottom: 6, height: 3,
    borderRadius: 2, overflow: "hidden",
  },
  barra: { height: "100%", borderRadius: 2, transformOrigin: "left" },
});
