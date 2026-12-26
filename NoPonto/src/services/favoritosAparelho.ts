import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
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

// Fila pendente ou erro não espera só o timer de retry: voltar ao
// primeiro plano ou a rede voltar retoma a sincronização na hora.
// Sem sessão conectada o estado é "desconectado" e nada acontece.
function retomarSePreciso() {
  const { status } = sincronizadorFavoritos.getEstado();
  if (status === "pendente" || status === "erro") {
    void sincronizadorFavoritos.sincronizarAgora();
  }
}

function registrarRetomada() {
  AppState.addEventListener("change", (valor) => {
    if (valor === "active") retomarSePreciso();
  });
  void import("expo-network")
    .then((network) => {
      network.addNetworkStateListener((valor) => {
        if (valor.isConnected && valor.isInternetReachable !== false) {
          retomarSePreciso();
        }
      });
    })
    .catch(() => {});
}

// Na abertura do app: se já existe sessão guardada, retoma a
// sincronização (inclusive a fila pendente de uma sessão offline)
// sem esperar a pessoa abrir o Perfil. Sem sessão, nada acontece e
// os favoritos continuam só locais.
export async function iniciarSincronizacaoFavoritos(): Promise<void> {
  if (iniciado) return;
  iniciado = true;
  registrarRetomada();
  const sessao = await lerSessaoGuardada().catch(() => null);
  if (!sessao) return;
  await sincronizadorFavoritos.conectar(sessao.token, sessao.nick);
}
