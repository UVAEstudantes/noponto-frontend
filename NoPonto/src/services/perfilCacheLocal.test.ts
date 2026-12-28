import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAVE_PERFIL_CACHE,
  lerPerfilCacheLocal,
  limparPerfilCacheLocal,
  perfilParaCache,
  salvarPerfilCacheLocal,
} from "./perfilCacheLocal";
import type { PerfilPublicoConta } from "./perfilPublico";

const DONO = "a".repeat(64);
const OUTRO_DONO = "b".repeat(64);

const perfilServidor: PerfilPublicoConta = {
  nomePerfil: "guilherme",
  nomeExibicao: "Guilherme",
  trocaNomeObrigatoria: true,
  publico: true,
  mostrarFavoritosPublico: true,
  instagram: "guilherme.rio",
  avatarTipo: "opcao",
  avatarCor: "#315AA0",
  avatarOpcao: "barca",
  banner: "baia",
  corBanner: "dourado",
};

function storageMemoria() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: async (k: string) => map.get(k) ?? null,
      setItem: async (k: string, v: string) => { map.set(k, v); },
      removeItem: async (k: string) => { map.delete(k); },
    },
  };
}

test("cache de perfil: whitelist sem Instagram nem campo sensível", async () => {
  const { map, storage } = storageMemoria();
  // Mesmo que o objeto traga campos extras, só a whitelist grava.
  const comExtras = {
    ...perfilServidor,
    token: "segredo",
    nick: "login-privado",
    senha: "segredo",
  } as PerfilPublicoConta;
  await salvarPerfilCacheLocal(storage, DONO, comExtras, 1234);
  const bruto = map.get(CHAVE_PERFIL_CACHE) ?? "";
  for (const proibido of ["segredo", "login-privado", "guilherme.rio", "trocaNomeObrigatoria"]) {
    assert.ok(!bruto.includes(proibido), `cache não pode conter ${proibido}`);
  }
  const lido = await lerPerfilCacheLocal(storage, DONO);
  assert.deepEqual(lido, perfilParaCache(perfilServidor));
  assert.equal(lido?.instagram, "");
  assert.equal(lido?.nomePerfil, "guilherme");
});

test("cache de perfil: outra conta não lê e o cache é apagado", async () => {
  const { map, storage } = storageMemoria();
  await salvarPerfilCacheLocal(storage, DONO, perfilServidor);
  assert.equal(await lerPerfilCacheLocal(storage, OUTRO_DONO), null);
  assert.equal(map.size, 0);
  assert.equal(await lerPerfilCacheLocal(storage, DONO), null);
});

test("cache de perfil: corrompido ou inválido é descartado; limpar apaga", async () => {
  const { map, storage } = storageMemoria();
  map.set(CHAVE_PERFIL_CACHE, "{quebrado");
  assert.equal(await lerPerfilCacheLocal(storage, DONO), null);
  assert.equal(map.size, 0);

  // Público sem nome de perfil não é perfil válido: não grava.
  await salvarPerfilCacheLocal(storage, DONO, { ...perfilServidor, nomePerfil: "" });
  assert.equal(map.size, 0);

  await salvarPerfilCacheLocal(storage, DONO, perfilServidor);
  assert.ok(await lerPerfilCacheLocal(storage, DONO));
  await limparPerfilCacheLocal(storage);
  assert.equal(await lerPerfilCacheLocal(storage, DONO), null);

  // Dono fora do formato (ex.: login em texto curto) não grava nem lê.
  await salvarPerfilCacheLocal(storage, "guilherme", perfilServidor);
  assert.equal(map.size, 0);
  assert.equal(await lerPerfilCacheLocal(storage, "guilherme"), null);
});
