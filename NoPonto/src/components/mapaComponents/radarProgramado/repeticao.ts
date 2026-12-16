// Regras de repeticao da programacao, separadas da interface para reuso e teste.
// Dias seguem o padrao do backend: 0 = domingo ate 6 = sabado.
export const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export type PresetRepeticao = 'uma-vez' | 'diariamente' | 'seg-sex' | 'personalizado';

const DIAS_UTEIS = [1, 2, 3, 4, 5];
const TODOS_OS_DIAS = [0, 1, 2, 3, 4, 5, 6];

function mesmosDias(dias: readonly number[], esperado: readonly number[]) {
  const ordenados = [...dias].sort((a, b) => a - b);
  return ordenados.length === esperado.length && ordenados.every((dia, i) => dia === esperado[i]);
}

// Identifica o preset equivalente ao estado atual da programacao.
export function presetRepeticao(dias: readonly number[], dataLocal: string | null): PresetRepeticao {
  if (dataLocal) return 'uma-vez';
  if (mesmosDias(dias, TODOS_OS_DIAS)) return 'diariamente';
  if (mesmosDias(dias, DIAS_UTEIS)) return 'seg-sex';
  return 'personalizado';
}

// Dias aplicados ao escolher um preset semanal; null mantem a escolha manual.
export function diasDoPreset(preset: PresetRepeticao): number[] | null {
  if (preset === 'diariamente') return [...TODOS_OS_DIAS];
  if (preset === 'seg-sex') return [...DIAS_UTEIS];
  return null;
}

// Resumo curto da repeticao para exibicao na tela.
export function resumoRepeticao(dias: readonly number[], dataLocal: string | null): string {
  const preset = presetRepeticao(dias, dataLocal);
  if (preset === 'uma-vez') return `Uma vez · ${dataLocal!.split('-').reverse().join('/')}`;
  if (preset === 'diariamente') return 'Todos os dias';
  if (preset === 'seg-sex') return 'Seg. a Sex.';
  return [...dias].sort((a, b) => a - b).map((dia) => DIAS_SEMANA[dia]).join(' · ');
}
