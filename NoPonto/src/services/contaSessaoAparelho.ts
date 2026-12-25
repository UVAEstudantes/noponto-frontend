import * as SecureStore from "expo-secure-store";
import { contaApi } from "./contaApi";
import { criarContaSessao } from "./contaSessao";
import { obterInstalacaoId } from "./instalacaoId";

// Token e nick ficam juntos no armazenamento seguro do aparelho. A
// sessão não migra para outro celular por backup: entrar de novo é o
// caminho, como em qualquer conta.
const CHAVE_SESSAO_CONTA = "noponto.conta.sessao.v1";
const OPCOES_SESSAO = {
  keychainService: "noponto.conta.v1",
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const contaSessaoAparelho = criarContaSessao({
  api: contaApi,
  armazenamento: {
    ler: () => SecureStore.getItemAsync(CHAVE_SESSAO_CONTA, OPCOES_SESSAO),
    gravar: (valor) =>
      SecureStore.setItemAsync(CHAVE_SESSAO_CONTA, valor, OPCOES_SESSAO),
    apagar: () =>
      SecureStore.deleteItemAsync(CHAVE_SESSAO_CONTA, OPCOES_SESSAO),
  },
  obterInstalacaoId,
});
