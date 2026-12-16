import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { MessageSquareWarning } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';

// Botao de reporte da pilha de controles do mapa, acima da localizacao.
// Fixo e no mesmo padrao visual dos demais botoes da pilha.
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
            opacity: pressed ? 0.8 : 1,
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
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
});
