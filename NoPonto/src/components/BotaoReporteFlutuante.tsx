import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Flag } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';

// Botao de reporte no mesmo padrao circular da pilha de controles do mapa.
export function BotaoReporteFlutuante() {
  const { cores } = useTema();
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  return (
    <View style={styles.envoltorio}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        hitSlop={8}
        onPress={() => setAberto(true)}
        style={({ pressed }) => [
          styles.botao,
          {
            backgroundColor: cores.fundoPrimario,
            borderColor: cores.fundoPrimario,
            shadowColor: cores.sombra,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Flag size={22} color={cores.textoSobrePrimario} strokeWidth={2} />
      </Pressable>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" />
    </View>
  );
}

const styles = StyleSheet.create({
  envoltorio: {
    width: 48,
    height: 48,
  },
  botao: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
});
