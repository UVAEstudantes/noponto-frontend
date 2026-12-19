import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';

// Pre-carga das programacoes e do componente do Radar. A tela vive
// embutida em Rotinas e so importa no primeiro foco se ninguem aquecer
// antes; aqui o modulo e o cache local sao preparados depois da
// abertura, com prazo garantido e novas tentativas em falha, para a
// primeira entrada em Rotinas ja mostrar a lista. A atualizacao de
// dados respeita o frescor do cache e nao bloqueia a abertura.
export function RadarProgramadoGlobal({ ready, mapaPronto = false }: {
  ready: boolean;
  mapaPronto?: boolean;
}) {
  useEffect(() => {
    if (!ready || Platform.OS !== 'android'
      || Constants.expoConfig?.extra?.radarRemoteEnabled !== true) return;
    let cancelado = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tentativas = 0;

    const precarregar = async () => {
      const [tela, dados] = await Promise.allSettled([
        import('../services/radarProgramadoTela')
          .then(modulo => modulo.carregarTelaRadarProgramado()),
        import('../services/radarProgramacoesPreload')
          .then(modulo => modulo.atualizarProgramacoesRadar()),
      ]);
      if (cancelado) return;
      if (tela.status === 'fulfilled' && dados.status === 'fulfilled') return;
      // Falha de rede ou de importacao nao pode deixar a pre-carga
      // morta ate o usuario abrir Rotinas: tenta de novo com espera
      // crescente, sem insistir para sempre em segundo plano.
      tentativas += 1;
      if (tentativas > 4) return;
      timer = setTimeout(() => { void precarregar(); }, tentativas * 15000);
    };

    timer = setTimeout(() => { void precarregar(); }, mapaPronto ? 1200 : 6000);
    const assinatura = AppState.addEventListener('change', estado => {
      if (estado !== 'active' || cancelado) return;
      tentativas = 0;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void precarregar(); }, 1200);
    });
    return () => {
      cancelado = true;
      assinatura.remove();
      if (timer) clearTimeout(timer);
    };
  }, [ready, mapaPronto]);

  return null;
}
