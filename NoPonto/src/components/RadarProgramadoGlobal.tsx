import { useEffect } from 'react';
import { InteractionManager, Platform } from 'react-native';
import Constants from 'expo-constants';

// Pre-carga ociosa das programacoes do Radar. A tela em si vive embutida
// em Rotinas; aqui so o cache local e aquecido depois da abertura e do
// mapa pronto, sem competir com linhas/itinerarios urgentes, para a
// lista abrir instantanea. Se o mapa demorar, um prazo maior garante a
// pre-carga mesmo assim. Falha aqui e silenciosa: a tela tenta de novo
// ao focar e mostra o erro la.
export function RadarProgramadoGlobal({ ready, mapaPronto = false }: {
  ready: boolean;
  mapaPronto?: boolean;
}) {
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

  return null;
}
