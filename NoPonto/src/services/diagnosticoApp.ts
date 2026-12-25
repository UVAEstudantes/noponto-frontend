import { Dimensions, PixelRatio, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  definirPersistenciaDiagnostico,
  mapearBateria,
  mapearPermissaoNotificacao,
  mapearTipoRede,
  obterEventosDiagnostico,
  obterFluxoLogsDiagnostico,
  registrarErroDiagnostico,
  registrarEventoDiagnostico,
  restaurarEventosDiagnostico,
  type EventoDiagnostico,
} from './diagnostico';
import type { DiagnosticoV2Reporte } from './reportes';
import { carregarUpdates } from './atualizacaoOta';
import { gateway } from './gateway';

const CHAVE_LOG_DIAGNOSTICO = '@noponto/log-diagnostico-v1';

// Gravacao agrupada: evento em rajada (API, SignalR) nao vira uma
// escrita no AsyncStorage por evento.
let timerGravacao: ReturnType<typeof setTimeout> | null = null;
let pendenteGravacao: EventoDiagnostico[] | null = null;
function agendarGravacaoLog(eventos: EventoDiagnostico[]): void {
  pendenteGravacao = eventos;
  if (timerGravacao) return;
  timerGravacao = setTimeout(() => {
    timerGravacao = null;
    const lista = pendenteGravacao;
    pendenteGravacao = null;
    if (lista)
      void AsyncStorage.setItem(CHAVE_LOG_DIAGNOSTICO, JSON.stringify(lista)).catch(() => {});
  }, 1500);
}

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
  definirPersistenciaDiagnostico(agendarGravacaoLog);
  // Restaura o anel da sessao anterior: erro fatal e o caminho ate ele
  // sobrevivem a fechar o app e vao no proximo reporte.
  void AsyncStorage.getItem(CHAVE_LOG_DIAGNOSTICO)
    .then(bruto => { if (bruto) restaurarEventosDiagnostico(JSON.parse(bruto)); })
    .catch(() => {});
  try {
    const globais = globalThis as typeof globalThis & {
      ErrorUtils?: {
        getGlobalHandler?: () => ((erro: unknown, fatal?: boolean) => void) | undefined;
        setGlobalHandler?: (tratador: (erro: unknown, fatal?: boolean) => void) => void;
      };
    };
    const anterior = globais.ErrorUtils?.getGlobalHandler?.();
    globais.ErrorUtils?.setGlobalHandler?.((erro, fatal) => {
      registrarErroDiagnostico(erro, fatal ? 'erro fatal' : 'erro');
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


// Identidade da build e saude das fontes no momento do reporte.
// Cada campo falha isolado e apenas e omitido.
export async function coletarDiagnosticoV2(): Promise<DiagnosticoV2Reporte> {
  const diagnostico: DiagnosticoV2Reporte = { versao: 2 };
  try {
    const runtime = Constants.expoConfig?.runtimeVersion;
    if (typeof runtime === 'string' && runtime) diagnostico.runtimeVersion = runtime;
    const build = Constants.nativeBuildVersion;
    if (build) diagnostico.buildNativo = String(build);
  } catch { /* segue sem */ }
  try {
    // Carregamento seguro: binario antigo sem expo-updates so omite.
    const updates = carregarUpdates();
    if (updates) {
      if (updates.channel) diagnostico.canalOta = updates.channel;
      if (updates.updateId) diagnostico.updateIdOta = updates.updateId;
      // A runtime do binario vence a do JavaScript: depois de um OTA,
      // o app.config.js ja traz a runtime nova, mas quem pede update
      // continua sendo o APK instalado, com a runtime dele.
      if (updates.runtimeVersion)
        diagnostico.runtimeVersion = updates.runtimeVersion;
    }
  } catch { /* segue sem */ }
  try {
    const dispositivo = await import('expo-device');
    if (dispositivo.manufacturer) diagnostico.fabricante = dispositivo.manufacturer;
    if (Platform.OS === 'android' && typeof dispositivo.platformApiLevel === 'number')
      diagnostico.apiAndroid = dispositivo.platformApiLevel;
  } catch { /* segue sem */ }
  try {
    // So o estado da permissao, nunca a posicao.
    const localizacao = await import('expo-location');
    const permissao = await localizacao.getForegroundPermissionsAsync();
    diagnostico.permissaoLocalizacao = permissao.granted
      ? 'concedida'
      : permissao.status === 'undetermined' ? 'nao_solicitada' : 'negada';
  } catch { /* segue sem */ }
  try {
    const fontes = gateway.snapshot().sources;
    diagnostico.fontes = { sppo: fontes.sppo, brt: fontes.brt };
  } catch { /* segue sem */ }
  diagnostico.log = obterEventosDiagnostico().map(e => ({
    em: e.em, categoria: e.categoria, mensagem: e.mensagem,
  }));
  return diagnostico;
}
