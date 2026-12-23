import * as Updates from 'expo-updates';

// Atualizacao rapida (OTA): troca so o JavaScript e os assets dentro
// do APK ja instalado, pelo canal embutido no build. Mudanca nativa
// continua exigindo APK novo pelo fluxo de AtualizacaoApp.
export function otaDisponivel(): boolean {
  return Updates.isEnabled && !__DEV__;
}

export async function verificarOta(): Promise<boolean> {
  if (!otaDisponivel()) return false;
  const resultado = await Updates.checkForUpdateAsync();
  return resultado.isAvailable;
}

export async function baixarOta(): Promise<boolean> {
  const resultado = await Updates.fetchUpdateAsync();
  return resultado.isNew;
}

export async function reiniciarComOta(): Promise<void> {
  await Updates.reloadAsync();
}
