import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { MessageSquareWarning } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';

// Botao fixo de reporte, alinhado a pilha de botoes circulares do mapa
// (localizacao/onibus) no lado direito, acima deles e mais discreto.
export function BotaoReporteFlutuante() {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        hitSlop={8}
        onPress={() => setAberto(true)}
        style={({ pressed }) => [
          styles.botao,
          {
            right: Math.max(insets.right, 16),
            // Acima da pilha de localizacao/onibus e da barra inferior.
            bottom: insets.bottom + 196,
            backgroundColor: cores.fundoCard,
            borderColor: cores.bordaSuave,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <MessageSquareWarning size={20} color={cores.iconePrimario} strokeWidth={2} />
      </Pressable>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" />
    </>
  );
}

const styles = StyleSheet.create({
  botao: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
});
