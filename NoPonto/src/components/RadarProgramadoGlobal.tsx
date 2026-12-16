import React, { useEffect, useState, type ComponentType } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Hospedeiro global da lista do Radar Programado. Toast e push pedem a tela
// sem depender de uma parada aberta; o pedido pendente e entregue ao montar.
export function RadarProgramadoGlobal({ ready }: { ready: boolean }) {
  const [Tela, definirTela] = useState<ComponentType<{
    mostrarEntrada: boolean;
    atenderAbertura: boolean;
  }> | null>(null);

  useEffect(() => {
    if (!ready || Platform.OS !== 'android'
      || Constants.expoConfig?.extra?.radarRemoteEnabled !== true) return;
    let ativo = true;
    void import('./mapaComponents/radarProgramado')
      .then(modulo => { if (ativo) definirTela(() => modulo.default); })
      .catch(() => {});
    return () => { ativo = false; };
  }, [ready]);

  if (!Tela) return null;
  return <Tela mostrarEntrada={false} atenderAbertura />;
}
