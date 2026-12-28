// Atualizacao rapida (OTA): troca so o JavaScript e os assets dentro
// do APK ja instalado, pelo canal embutido no build. Mudanca nativa
// continua exigindo APK novo pelo fluxo de AtualizacaoApp.
//
// O modulo expo-updates so existe em binario gerado depois dele entrar
// no projeto. Import estatico quebra na abertura qualquer dev client
// antigo (Cannot find native module 'ExpoUpdates'), entao o modulo e
// carregado sob demanda e a ausencia dele apenas desliga o OTA.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registrarEventoDiagnostico } from './diagnostico';

type ModuloUpdates = typeof import('expo-updates');

let modulo: ModuloUpdates | null | undefined;

export function carregarUpdates(): ModuloUpdates | null {
  if (modulo === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      modulo = require('expo-updates') as ModuloUpdates;
    } catch {
      modulo = null;
    }
  }
  return modulo;
}

export function otaDisponivel(): boolean {
  const updates = carregarUpdates();
  return !!updates && updates.isEnabled && !__DEV__;
}

export type IdentidadeOta = {
  canal: string | null;
  runtimeVersion: string | null;
  updateId: string | null;
  embutido: boolean;
};

// Identidade que o binario realmente usa para pedir update. A versao
// exibida no app vem do JavaScript e muda com OTA; canal e runtime
// sao do APK instalado e nao mudam quando um pacote novo entra.
export function identidadeOta(): IdentidadeOta | null {
  const updates = carregarUpdates();
  if (!updates) return null;
  return {
    canal: updates.channel ?? null,
    runtimeVersion: updates.runtimeVersion ?? null,
    updateId: updates.updateId ?? null,
    embutido: updates.isEmbeddedLaunch,
  };
}

export async function verificarOta(): Promise<boolean> {
  const updates = carregarUpdates();
  if (!updates || !otaDisponivel()) return false;
  const resultado = await updates.checkForUpdateAsync();
  registrarEventoDiagnostico(
    resultado.isAvailable ? 'ota disponivel' : 'ota sem novidade', 'ota');
  return resultado.isAvailable;
}

export async function baixarOta(): Promise<boolean> {
  const updates = carregarUpdates();
  if (!updates) return false;
  const resultado = await updates.fetchUpdateAsync();
  registrarEventoDiagnostico(
    resultado.isNew ? 'ota baixado' : 'ota ja era o atual', 'ota');
  return resultado.isNew;
}

export async function reiniciarComOta(): Promise<void> {
  const updates = carregarUpdates();
  if (!updates) return;
  registrarEventoDiagnostico('ota reiniciando com pacote novo', 'ota');
  await updates.reloadAsync();
}

const CHAVE_OTA_AUTOMATICA = '@noponto/ota-automatica-v1';
const CHAVE_OTA_PENDENTE_TOAST = '@noponto/ota-atualizou-toast-v1';

export async function otaAutomaticaAtiva(): Promise<boolean> {
  return (await AsyncStorage.getItem(CHAVE_OTA_AUTOMATICA).catch(() => null)) === '1';
}
export async function salvarOtaAutomatica(ativa: boolean): Promise<void> {
  await AsyncStorage.setItem(CHAVE_OTA_AUTOMATICA, ativa ? '1' : '0').catch(() => {});
}
export async function marcarOtaAtualizou(): Promise<void> {
  await AsyncStorage.setItem(CHAVE_OTA_PENDENTE_TOAST, '1').catch(() => {});
}
export async function consumirToastOtaAtualizou(): Promise<boolean> {
  const valor = await AsyncStorage.getItem(CHAVE_OTA_PENDENTE_TOAST).catch(() => null);
  if (valor !== '1') return false;
  await AsyncStorage.removeItem(CHAVE_OTA_PENDENTE_TOAST).catch(() => {});
  return true;
}
