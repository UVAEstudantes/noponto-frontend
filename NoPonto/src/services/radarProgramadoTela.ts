import type { ComponentType, ReactNode, RefObject } from 'react';
import type { ScrollView } from 'react-native';

export type TelaRadarProgramado = ComponentType<{
  ativo: boolean;
  cabecalho: ReactNode;
  rodape: ReactNode;
  rolagemRef: RefObject<ScrollView | null>;
}>;

// Carregador unico da tela embutida em Rotinas: a pre-carga da abertura
// importa o componente e a primeira visita reaproveita o mesmo modulo,
// sem skeleton so para baixar o codigo da tela. Falha nao fica gravada:
// a proxima tentativa importa de novo.
export function criarCarregadorTelaRadarProgramado(
  importar: () => Promise<{ default: TelaRadarProgramado }>,
) {
  let componente: TelaRadarProgramado | null = null;
  let promessa: Promise<TelaRadarProgramado> | null = null;
  return {
    precarregada: () => componente,
    carregar: () => {
      if (componente) return Promise.resolve(componente);
      promessa ??= importar()
        .then(modulo => {
          componente = modulo.default;
          return componente;
        })
        .catch(erro => {
          promessa = null;
          throw erro;
        });
      return promessa;
    },
  };
}

const carregador = criarCarregadorTelaRadarProgramado(
  () => import('../components/mapaComponents/radarProgramado'),
);

export const telaRadarProgramadoPrecarregada = carregador.precarregada;
export const carregarTelaRadarProgramado = carregador.carregar;
