import {
  interpretarPerfilPublicoConta,
  validarPerfilPublico,
  type PerfilPublicoConta,
} from "./perfilPublico";

// Cache local do próprio perfil para a tela Perfil (e o avatar da
// barra inferior) abrir na hora, sem esperar restaurar a sessão e
// buscar o perfil no servidor: mostra o cache e atualiza em
// segundo plano (stale-while-revalidate).
//
// Sem dado sensível, por whitelist campo a campo: só o que já
// aparece para outras pessoas ou no próprio card — nome de perfil,
// nome de exibição, chaves público/favoritos, avatar e banner/cor.
// Fora do cache, sempre: token, login (nick), senha, código de
// segurança, e-mail e Instagram (este só aparece com perfil
// público e volta do servidor; no cache ele fica vazio). O dono do
// cache é um hash do login calculado no aparelho
// (perfilCacheAparelho), nunca o login em si: trocar de conta ou
// sair não mostra o perfil da conta anterior.
export const CHAVE_PERFIL_CACHE = "@noponto/perfil-cache-v1";

type StoragePerfilCache = {
  getItem: (chave: string) => Promise<string | null>;
  setItem: (chave: string, valor: string) => Promise<void>;
  removeItem: (chave: string) => Promise<void>;
};

// Whitelist explícita: campo novo no perfil do servidor não entra
// no aparelho sem passar por aqui.
export function perfilParaCache(perfil: PerfilPublicoConta): PerfilPublicoConta {
  return {
    nomePerfil: perfil.nomePerfil,
    nomeExibicao: perfil.nomeExibicao,
    publico: perfil.publico,
    mostrarFavoritosPublico: perfil.mostrarFavoritosPublico,
    instagram: "",
    avatarTipo: perfil.avatarTipo,
    avatarCor: perfil.avatarCor,
    avatarOpcao: perfil.avatarOpcao,
    banner: perfil.banner,
    corBanner: perfil.corBanner,
  };
}

function donoValido(dono: unknown): dono is string {
  return typeof dono === "string" && dono.length >= 16 && dono.length <= 128;
}

// Leitura tolerante: cache corrompido, inválido ou de outra conta
// é apagado e vale o caminho de sempre (skeleton até o servidor).
export async function lerPerfilCacheLocal(
  storage: StoragePerfilCache,
  dono: string,
): Promise<PerfilPublicoConta | null> {
  if (!donoValido(dono)) return null;
  try {
    const bruto = await storage.getItem(CHAVE_PERFIL_CACHE);
    if (!bruto) return null;
    let valor: unknown = null;
    try { valor = JSON.parse(bruto); } catch { /* descartado abaixo */ }
    const registro = valor && typeof valor === "object" && !Array.isArray(valor)
      ? (valor as { dono?: unknown; salvoEm?: unknown; perfil?: unknown })
      : null;
    if (!registro || registro.dono !== dono
      || typeof registro.salvoEm !== "number" || !Number.isFinite(registro.salvoEm)
      || !registro.perfil || typeof registro.perfil !== "object") {
      await storage.removeItem(CHAVE_PERFIL_CACHE).catch(() => {});
      return null;
    }
    const perfil = perfilParaCache(interpretarPerfilPublicoConta(registro.perfil));
    if (validarPerfilPublico(perfil)) {
      await storage.removeItem(CHAVE_PERFIL_CACHE).catch(() => {});
      return null;
    }
    return perfil;
  } catch {
    return null;
  }
}

export async function salvarPerfilCacheLocal(
  storage: StoragePerfilCache,
  dono: string,
  perfil: PerfilPublicoConta,
  agora: number = Date.now(),
): Promise<void> {
  if (!donoValido(dono)) return;
  const paraCache = perfilParaCache(perfil);
  if (validarPerfilPublico(paraCache)) return;
  try {
    const bruto = JSON.stringify({ dono, salvoEm: agora, perfil: paraCache });
    if (bruto.length > 4000) return;
    await storage.setItem(CHAVE_PERFIL_CACHE, bruto);
  } catch { /* Cache é opcional; o servidor continua sendo a fonte. */ }
}

export async function limparPerfilCacheLocal(
  storage: StoragePerfilCache,
): Promise<void> {
  await storage.removeItem(CHAVE_PERFIL_CACHE).catch(() => {});
}
