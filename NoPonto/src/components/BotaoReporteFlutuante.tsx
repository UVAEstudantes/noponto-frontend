import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Flag } from 'lucide-react-native';
import { FormularioReporte } from './FormularioReporte';

// Botao de reporte no mesmo padrao circular da pilha de controles do mapa.
// Estilo direto, igual ao botao de linhas do mapControls.
export function BotaoReporteFlutuante() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        hitSlop={8}
        onPress={() => setAberto(true)}
        style={{
          width: 48,
          height: 48,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FFC107',
          borderWidth: 1,
          borderColor: '#FFC107',
          shadowColor: '#000000',
          shadowOpacity: 0.2,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 5,
        }}
      >
        <Flag size={22} color="#1E1E1E" strokeWidth={2} />
      </Pressable>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" />
    </>
  );
}
