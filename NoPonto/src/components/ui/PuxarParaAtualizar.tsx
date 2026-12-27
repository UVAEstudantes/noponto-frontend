import React, { useCallback, useRef, useState } from "react";
import { RefreshControl } from "react-native";
import { useTema } from "@/src/hooks/useTema";

// Puxar para atualizar padrao do app (Perfil, Configuracoes, Linhas
// e Rotinas): mesmo desenho do RefreshControl da folha da parada,
// com as cores do tema atual nos dois temas. O hook segura o
// estado de "atualizando" e ignora um segundo puxao enquanto o
// primeiro ainda esta rodando, para nao disparar a mesma leitura
// duas vezes.
export function usePuxarParaAtualizar(
  atualizar: () => Promise<unknown> | unknown,
): { atualizando: boolean; aoPuxar: () => void } {
  const [atualizando, setAtualizando] = useState(false);
  const emAndamento = useRef(false);
  const atualizarRef = useRef(atualizar);
  atualizarRef.current = atualizar;
  const aoPuxar = useCallback(() => {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setAtualizando(true);
    void (async () => {
      try {
        await atualizarRef.current();
      } catch {
        // Quem atualiza trata o proprio erro na tela; aqui so o
        // indicador precisa parar.
      } finally {
        emAndamento.current = false;
        setAtualizando(false);
      }
    })();
  }, []);
  return { atualizando, aoPuxar };
}

export function ControlePuxarParaAtualizar({
  atualizando,
  aoPuxar,
}: {
  atualizando: boolean;
  aoPuxar: () => void;
}) {
  const { cores } = useTema();
  return (
    <RefreshControl
      refreshing={atualizando}
      onRefresh={aoPuxar}
      tintColor={cores.iconePrimario}
      colors={[cores.iconePrimario]}
      progressBackgroundColor={cores.fundoCard}
    />
  );
}
