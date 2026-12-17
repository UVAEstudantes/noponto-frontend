import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";
import { criarColecaoFavoritos } from "../services/favoritos";
import { mostrarToast } from "../components/ui/ToastAcao";

const colecao = criarColecaoFavoritos(AsyncStorage);

export function useFavoritos() {
  const snapshot = useSyncExternalStore(colecao.subscribe, colecao.getSnapshot, colecao.getSnapshot);
  useEffect(() => { void colecao.hidratar(); }, []);
  // Remocao reversivel: toast com Desfazer por alguns segundos.
  const removerComDesfazer = (linhaId: string) => {
    const indice = snapshot.linhas.findIndex((linha) => linha.linhaId === linhaId);
    const linha = snapshot.linhas[indice];
    colecao.remover(linhaId);
    if (!linha) return;
    mostrarToast({
      titulo: `Favorita removida: ${linha.codigo || linha.nome}`,
      acaoRotulo: "Desfazer",
      onAcao: () => colecao.restaurar(linha, indice),
    });
  };
  return { ...snapshot, alternar: colecao.alternar, remover: colecao.remover,
    removerComDesfazer, tentarNovamente: colecao.tentarNovamente };
}
