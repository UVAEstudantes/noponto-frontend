import { Dimensions, PixelRatio } from 'react-native';
import {
  mapearBateria,
  mapearPermissaoNotificacao,
  mapearTipoRede,
  obterFluxoLogsDiagnostico,
  registrarEventoDiagnostico,
} from './diagnostico';

export interface DiagnosticoReporte {
  tipoRede?: string;
  fluxoLogs?: string;
  permissaoNotificacao?: string;
  tema?: string;
  escalaFonte?: number;
  tamanhoTela?: string;
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
}

let capturaInstalada = false;

// Captura erros globais para o anel de diagnostico, encadeando o
// tratador anterior para nao mudar o comportamento do app.
export function instalarCapturaErrosDiagnostico(): void {
  if (capturaInstalada) return;
  capturaInstalada = true;
  try {
    const globais = globalThis as typeof globalThis & {
      ErrorUtils?: {
        getGlobalHandler?: () => ((erro: unknown, fatal?: boolean) => void) | undefined;
        setGlobalHandler?: (tratador: (erro: unknown, fatal?: boolean) => void) => void;
      };
    };
    const anterior = globais.ErrorUtils?.getGlobalHandler?.();
    globais.ErrorUtils?.setGlobalHandler?.((erro, fatal) => {
      const mensagem = erro instanceof Error ? erro.message : 'erro desconhecido';
      registrarEventoDiagnostico(`erro${fatal ? ' fatal' : ''}: ${mensagem}`);
      anterior?.(erro, fatal);
    });
  } catch {
    // Sem captura global, o anel segue com os eventos registrados.
  }
  registrarEventoDiagnostico('app iniciado');
}

// Coleta o pacote de diagnostico; cada campo falha de forma isolada
// e apenas e omitido, nunca bloqueando o envio do reporte.
export async function coletarDiagnosticoReporte(
  tema?: string,
): Promise<DiagnosticoReporte> {
  const diagnostico: DiagnosticoReporte = { tema };

  try {
    const rede = await import('expo-network');
    diagnostico.tipoRede = mapearTipoRede(await rede.getNetworkStateAsync());
  } catch {
    // Segue sem tipo de rede.
  }

  try {
    const notificacoes = await import('expo-notifications');
    diagnostico.permissaoNotificacao = mapearPermissaoNotificacao(
      await notificacoes.getPermissionsAsync(),
    );
  } catch {
    // Segue sem permissao de notificacao.
  }

  try {
    diagnostico.escalaFonte = PixelRatio.getFontScale();
    const { width, height } = Dimensions.get('window');
    diagnostico.tamanhoTela = `${Math.round(width)}x${Math.round(height)}`;
  } catch {
    // Segue sem escala de fonte e tamanho de tela.
  }

  try {
    const bateria = await import('expo-battery');
    const [nivel, estadoCarga, economiaAtiva] = await Promise.all([
      bateria.getBatteryLevelAsync().catch(() => null),
      bateria.getBatteryStateAsync().catch(() => null),
      bateria.isLowPowerModeEnabledAsync().catch(() => null),
    ]);
    Object.assign(diagnostico, mapearBateria({ nivel, estadoCarga, economiaAtiva }));
  } catch {
    // Segue sem bateria (build antigo sem o modulo, por exemplo).
  }

  diagnostico.fluxoLogs = obterFluxoLogsDiagnostico();
  return diagnostico;
}
