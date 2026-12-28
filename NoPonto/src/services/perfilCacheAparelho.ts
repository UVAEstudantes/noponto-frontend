import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { normalizarNick } from "./contaValidacao";
import {
  lerPerfilCacheLocal,
  limparPerfilCacheLocal,
  salvarPerfilCacheLocal,
} from "./perfilCacheLocal";
import type { PerfilPublicoConta } from "./perfilPublico";

// Ligação do cache de perfil com o aparelho, no padrão de
// favoritosAparelho: a regra pura fica em perfilCacheLocal e aqui
// entram AsyncStorage e o hash do dono. O login nunca é gravado
// neste cache — só o SHA-256 dele com prefixo próprio, para
// reconhecer a mesma conta sem guardar o nick em texto.
async function donoDoPerfil(nick: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `noponto-perfil-cache-v1:${normalizarNick(nick)}`,
  );
}

export async function lerPerfilCacheDoAparelho(
  nick: string,
): Promise<PerfilPublicoConta | null> {
  try {
    return await lerPerfilCacheLocal(AsyncStorage, await donoDoPerfil(nick));
  } catch {
    return null;
  }
}

export async function salvarPerfilCacheDoAparelho(
  nick: string,
  perfil: PerfilPublicoConta,
): Promise<void> {
  try {
    await salvarPerfilCacheLocal(AsyncStorage, await donoDoPerfil(nick), perfil);
  } catch { /* Cache é opcional; o servidor continua sendo a fonte. */ }
}

export async function limparPerfilCacheDoAparelho(): Promise<void> {
  await limparPerfilCacheLocal(AsyncStorage);
}
