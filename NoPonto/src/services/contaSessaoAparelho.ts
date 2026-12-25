import * as SecureStore from "expo-secure-store";
import { contaApi } from "./contaApi";
import { criarContaSessao, type SessaoConta } from "./contaSessao";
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

// Leitura direta da sessão guardada, sem confirmar no servidor: a
// sincronização de favoritos usa isso na abertura e o próprio GET de
// favoritos valida o token.
export async function lerSessaoGuardada(): Promise<SessaoConta | null> {
  const bruto = await SecureStore.getItemAsync(
    CHAVE_SESSAO_CONTA,
    OPCOES_SESSAO,
  );
  if (!bruto) return null;
  try {
    const valor = JSON.parse(bruto) as Partial<SessaoConta>;
    if (
      typeof valor.nick !== "string" ||
      !valor.nick.trim() ||
      typeof valor.token !== "string" ||
      !valor.token
    ) {
      return null;
    }
    return { nick: valor.nick.trim(), token: valor.token };
  } catch {
    return null;
  }
}
