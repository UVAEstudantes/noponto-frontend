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
      tipo: "neutro",
      titulo: `Favorita removida: ${linha.codigo || linha.nome}`,
      acaoRotulo: "Desfazer",
      onAcao: () => colecao.restaurar(linha, indice),
    });
  };
  const alternar = (identidade: Parameters<typeof colecao.alternar>[0]) => {
    if (snapshot.linhas.some((linha) => linha.linhaId === identidade.linhaId)) {
      removerComDesfazer(identidade.linhaId);
      return;
    }
    colecao.alternar(identidade);
    if (snapshot.status === "pronto") {
      mostrarToast({
        tipo: "sucesso",
        titulo: `Favorita adicionada: ${identidade.codigo || identidade.nome}`,
      });
    }
  };
  return { ...snapshot, alternar, remover: colecao.remover,
    removerComDesfazer, tentarNovamente: colecao.tentarNovamente };
}
