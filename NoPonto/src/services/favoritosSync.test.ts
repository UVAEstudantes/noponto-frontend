import test from "node:test";
import assert from "node:assert/strict";
import { ErroConta, type FavoritosContaResposta } from "./contaApi";
import { criarColecaoFavoritos, type LinhaFavorita } from "./favoritos";
import {
  criarSincronizadorFavoritos,
  reconciliarFavoritos,
} from "./favoritosSync";

const fav = (codigo: string): LinhaFavorita => ({
  linhaId: `onibus:${codigo}`,
  codigo,
  nome: codigo,
  modal: "onibus",
  adicionadaEm: "2026-12-25T12:00:00Z",
});
const codigos = (linhas: readonly LinhaFavorita[]) =>
  linhas.map((linha) => linha.codigo).sort();

function montar(opcoes: {
  localInicial?: LinhaFavorita[];
  servidorInicial?: FavoritosContaResposta;
  syncPersistido?: string | null;
}) {
  const dados = new Map<string, string>();
  if (opcoes.localInicial) {
    dados.set("@linhasFavoritas", JSON.stringify(opcoes.localInicial));
  }
  if (opcoes.syncPersistido) {
    dados.set("@favoritosSyncConta.v1", opcoes.syncPersistido);
  }
  const storage = {
    getItem: async (chave: string) => dados.get(chave) ?? null,
    setItem: async (chave: string, valor: string) => {
      dados.set(chave, valor);
    },
  };
  const colecao = criarColecaoFavoritos(storage);
  let servidor: FavoritosContaResposta = opcoes.servidorInicial ?? {
    versao: 0,
    favoritos: [],
  };
  let online = true;
  const envios: { versaoBase: number; codigos: string[]; unir?: boolean }[] =
    [];
  const api = {
    obterFavoritos: async () => {
      if (!online) throw new ErroConta("sem conexão", { codigo: "sem_conexao" });
      return { versao: servidor.versao, favoritos: [...servidor.favoritos] };
    },
    enviarFavoritos: async (
      _token: string,
      versaoBase: number,
      favoritos: readonly LinhaFavorita[],
      unir?: boolean,
    ) => {
      if (!online) throw new ErroConta("sem conexão", { codigo: "sem_conexao" });
      envios.push({ versaoBase, codigos: codigos(favoritos), unir });
      if (versaoBase !== servidor.versao) {
        throw new ErroConta("versão desatualizada", {
          status: 409,
          codigo: "versao_desatualizada",
          favoritosAtuais: {
            versao: servidor.versao,
            favoritos: [...servidor.favoritos],
          },
        });
      }
      servidor = { versao: servidor.versao + 1, favoritos: [...favoritos] };
      return { versao: servidor.versao, favoritos: [...servidor.favoritos] };
    },
  };
  const sync = criarSincronizadorFavoritos({
    api,
    colecao,
    storage,
    atrasoEnvioMs: 0,
    atrasoRetryMs: 60_000,
  });
  return {
    dados,
    colecao,
    sync,
    envios,
    servidor: () => servidor,
    mudarServidor: (proximo: FavoritosContaResposta) => {
      servidor = proximo;
    },
    setOnline: (valor: boolean) => {
      online = valor;
    },
  };
}

const persistido = (
  donoNick: string,
  versao: number,
  base: LinhaFavorita[],
  pendente = false,
) => JSON.stringify({ donoNick, versao, base, pendente });

test("reconciliação em três vias não ressuscita removido", () => {
  const base = [fav("838"), fav("855")];
  // Local removeu 838 e adicionou 884; servidor removeu 855.
  const resultado = reconciliarFavoritos(
    base,
    [fav("855"), fav("884")],
    [fav("838")],
  );
  assert.deepEqual(codigos(resultado), ["884"]);
});

test("primeiro login une favoritos locais e do servidor", async () => {
  const cenario = montar({
    localInicial: [fav("838")],
    servidorInicial: { versao: 2, favoritos: [fav("855")] },
  });
  await cenario.sync.conectar("token", "ana");
  assert.deepEqual(codigos(cenario.servidor().favoritos), ["838", "855"]);
  assert.deepEqual(codigos(cenario.colecao.getSnapshot().linhas), [
    "838",
    "855",
  ]);
  assert.equal(cenario.envios[0]?.unir, true);
  assert.equal(cenario.sync.getEstado().status, "sincronizado");
});

test("trocar de conta não mistura a lista da conta anterior", async () => {
  const cenario = montar({
    localInicial: [fav("838")],
    servidorInicial: { versao: 1, favoritos: [fav("67")] },
    syncPersistido: persistido("ana", 3, [fav("838")]),
  });
  await cenario.sync.conectar("token", "bruno");
  assert.deepEqual(codigos(cenario.colecao.getSnapshot().linhas), ["67"]);
  assert.deepEqual(cenario.envios, []);
});

test("favoritar logado sincroniza e 409 reconcilia sem ressuscitar", async () => {
  const cenario = montar({
    localInicial: [fav("838"), fav("855")],
    servidorInicial: { versao: 1, favoritos: [fav("838"), fav("855")] },
    syncPersistido: persistido("ana", 1, [fav("838"), fav("855")]),
  });
  await cenario.sync.conectar("token", "ana");
  // Outro aparelho removeu 855 e a versão avançou.
  cenario.mudarServidor({ versao: 2, favoritos: [fav("838")] });
  // Aqui a pessoa adiciona 884; o envio com versão velha toma 409 e
  // a reconciliação mantém 884 sem trazer 855 de volta.
  cenario.colecao.alternar(fav("884"));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(codigos(cenario.servidor().favoritos), ["838", "884"]);
  assert.deepEqual(codigos(cenario.colecao.getSnapshot().linhas), [
    "838",
    "884",
  ]);
});

test("offline guarda fila persistida e envia ao reconectar", async () => {
  const cenario = montar({
    localInicial: [fav("838")],
    servidorInicial: { versao: 1, favoritos: [fav("838")] },
    syncPersistido: persistido("ana", 1, [fav("838")]),
  });
  await cenario.sync.conectar("token", "ana");
  cenario.setOnline(false);
  cenario.colecao.alternar(fav("855"));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(cenario.sync.getEstado().status, "pendente");
  const guardado = JSON.parse(cenario.dados.get("@favoritosSyncConta.v1")!);
  assert.equal(guardado.pendente, true);
  assert.equal(guardado.donoNick, "ana");

  cenario.setOnline(true);
  await cenario.sync.sincronizarAgora();
  assert.deepEqual(codigos(cenario.servidor().favoritos), ["838", "855"]);
  assert.equal(cenario.sync.getEstado().status, "sincronizado");
});

test("sair mantém favoritos locais e dono; voltar na mesma conta reconcilia", async () => {
  const cenario = montar({
    localInicial: [fav("838")],
    servidorInicial: { versao: 1, favoritos: [fav("838")] },
    syncPersistido: persistido("ana", 1, [fav("838")]),
  });
  await cenario.sync.conectar("token", "ana");
  cenario.sync.desconectar();
  assert.deepEqual(codigos(cenario.colecao.getSnapshot().linhas), ["838"]);
  // Sem conta, adicionou 884; ao voltar na mesma conta, sobe.
  cenario.colecao.alternar(fav("884"));
  await cenario.sync.conectar("token", "ana");
  assert.deepEqual(codigos(cenario.servidor().favoritos), ["838", "884"]);
});
