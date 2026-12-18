import React, { useEffect, useState, type ComponentType } from 'react';
import { InteractionManager, Platform } from 'react-native';
import Constants from 'expo-constants';

// Hospedeiro global da lista do Radar Programado. Toast e push pedem a tela
// sem depender de uma parada aberta; o pedido pendente e entregue ao montar.
export function RadarProgramadoGlobal({ ready, mapaPronto = false }: {
  ready: boolean;
  mapaPronto?: boolean;
}) {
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

  // Pre-carga ociosa: depois da abertura e do mapa pronto, sem competir
  // com linhas/itinerarios urgentes, busca as programacoes e grava o
  // cache local. Abrir a lista depois e instantaneo; se o mapa demorar,
  // um prazo maior garante a pre-carga mesmo assim. Falha aqui e
  // silenciosa: a abertura da lista tenta de novo e mostra o erro la.
  useEffect(() => {
    if (!ready || Platform.OS !== 'android'
      || Constants.expoConfig?.extra?.radarRemoteEnabled !== true) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tarefa = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        void import('../services/radarProgramacoesPreload')
          .then(modulo => modulo.atualizarProgramacoesRadar())
          .catch(() => {});
      }, mapaPronto ? 1200 : 6000);
    });
    return () => { tarefa.cancel(); if (timer) clearTimeout(timer); };
  }, [ready, mapaPronto]);

  if (!Tela) return null;
  return <Tela mostrarEntrada={false} atenderAbertura />;
}
