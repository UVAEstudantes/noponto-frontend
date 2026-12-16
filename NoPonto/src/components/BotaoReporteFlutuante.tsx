import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { MessageSquareWarning } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';

// Botao de reporte no mesmo padrao circular da pilha de controles do mapa.
export function BotaoReporteFlutuante() {
  const { cores } = useTema();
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
            backgroundColor: cores.fundoPainel,
            borderColor: cores.borda,
            shadowColor: cores.sombra,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <MessageSquareWarning size={22} color={cores.iconePrimario} strokeWidth={2} />
      </Pressable>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" />
    </>
  );
}

const styles = StyleSheet.create({
  botao: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});
