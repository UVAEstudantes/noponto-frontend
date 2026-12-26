import { useEffect, useSyncExternalStore } from "react";
import { colecaoFavoritos as colecao } from "../services/favoritosAparelho";
import { mostrarToast } from "../components/ui/ToastAcao";
import { apresentarIdentidadeLinha } from "../services/searchPresentation";
import { registrarAcaoConquista } from "../features/conquistas/acoesConquistas";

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
      titulo: `Favorita removida: ${apresentarIdentidadeLinha(linha).titulo}`,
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
      void registrarAcaoConquista({ tipo: "favoritar" });
      mostrarToast({
        tipo: "sucesso",
        titulo: `Favorita adicionada: ${apresentarIdentidadeLinha(identidade).titulo}`,
      });
    }
  };
  return { ...snapshot, alternar, remover: colecao.remover,
    removerComDesfazer, tentarNovamente: colecao.tentarNovamente };
}
