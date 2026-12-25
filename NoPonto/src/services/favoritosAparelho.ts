import AsyncStorage from "@react-native-async-storage/async-storage";
import { contaApi } from "./contaApi";
import { lerSessaoGuardada } from "./contaSessaoAparelho";
import { criarColecaoFavoritos } from "./favoritos";
import { criarSincronizadorFavoritos } from "./favoritosSync";

// Coleção única de favoritos do aparelho e o sincronizador dela com a
// conta. A tela de favoritos, o mapa e o Perfil leem daqui.
export const colecaoFavoritos = criarColecaoFavoritos(AsyncStorage);

export const sincronizadorFavoritos = criarSincronizadorFavoritos({
  api: contaApi,
  colecao: colecaoFavoritos,
  storage: AsyncStorage,
});

let iniciado = false;

// Na abertura do app: se já existe sessão guardada, retoma a
// sincronização (inclusive a fila pendente de uma sessão offline)
// sem esperar a pessoa abrir o Perfil. Sem sessão, nada acontece e
// os favoritos continuam só locais.
export async function iniciarSincronizacaoFavoritos(): Promise<void> {
  if (iniciado) return;
  iniciado = true;
  const sessao = await lerSessaoGuardada().catch(() => null);
  if (!sessao) return;
  await sincronizadorFavoritos.conectar(sessao.token, sessao.nick);
}
