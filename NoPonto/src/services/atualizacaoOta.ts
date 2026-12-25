// Atualizacao rapida (OTA): troca so o JavaScript e os assets dentro
// do APK ja instalado, pelo canal embutido no build. Mudanca nativa
// continua exigindo APK novo pelo fluxo de AtualizacaoApp.
//
// O modulo expo-updates so existe em binario gerado depois dele entrar
// no projeto. Import estatico quebra na abertura qualquer dev client
// antigo (Cannot find native module 'ExpoUpdates'), entao o modulo e
// carregado sob demanda e a ausencia dele apenas desliga o OTA.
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
