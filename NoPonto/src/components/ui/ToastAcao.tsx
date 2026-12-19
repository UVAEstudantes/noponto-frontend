import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { Portal } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, Check, Info, X } from "lucide-react-native";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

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
  const insets = useSafeAreaInsets();
  const movimentoReduzido = useMovimentoReduzido();
  const [toast, setToast] = useState<(ToastAcaoDados & { id: number }) | null>(null);
  const progresso = useRef(new Animated.Value(0)).current;
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ouvinte: Ouvinte = (novo) => setToast(novo);
    ouvintes.add(ouvinte);
    return () => { ouvintes.delete(ouvinte); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    progresso.setValue(0);
    const animacao = Animated.timing(progresso, {
      toValue: 1,
      duration: movimentoReduzido ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacao.start();
    temporizador.current = setTimeout(
      () => setToast((atual) => (atual?.id === toast.id ? null : atual)),
      toast.duracaoMs ?? (toast.onAcao ? 6000
        : toast.tipo === "sucesso" || toast.tipo === "neutro" ? 3000 : 5000),
    );
    return () => {
      animacao.stop();
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, [toast, progresso, movimentoReduzido]);

  if (!toast) return null;
  const fechar = () => setToast(null);
  return (
    <Portal>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 1100, elevation: 26 }]}>
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.cartao, {
            top: insets.top + 12,
            left: Math.max(insets.left, 16),
            right: Math.max(insets.right, 16),
            backgroundColor: cores.fundoCard,
            borderColor: cores.bordaSuave,
            opacity: progresso,
            transform: [{ translateY: progresso.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
          }]}
        >
          {toast.tipo ? (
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar aviso"
            hitSlop={2}
            onPress={fechar}
            style={({ pressed }) => [styles.fechar, { backgroundColor: cores.fundoSecundario, opacity: pressed ? 0.6 : 1 }]}
          >
            <X size={18} color={cores.textoSecundario} strokeWidth={2} />
          </Pressable>
        </Animated.View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  cartao: {
    position: "absolute", alignSelf: "center", maxWidth: 560, borderRadius: 18, borderWidth: 1,
    padding: 14, flexDirection: "row", alignItems: "center", gap: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.13, shadowRadius: 12, elevation: 7,
  },
  textos: { flex: 1, gap: 4 },
  iconeTipo: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: "700" },
  descricao: { fontSize: 12, lineHeight: 17 },
  acao: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  acaoTexto: { fontSize: 14, fontWeight: "800" },
  fechar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
