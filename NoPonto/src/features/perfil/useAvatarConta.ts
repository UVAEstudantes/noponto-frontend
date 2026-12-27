import { useEffect, useRef, useState } from "react";
import { lerSessaoGuardada } from "@/src/services/contaSessaoAparelho";
import {
  perfilPublicoApi,
  type AvatarOpcao,
  type AvatarTipo,
} from "@/src/services/perfilPublico";
import {
  assinarMudancaAvatarConta,
  assinarMudancaSessaoConta,
} from "./sessaoContaEventos";

// Avatar da conta para o icone Perfil da barra inferior, no
// estilo Instagram: com conta e avatar carregado, a foto (ou as
// iniciais na cor escolhida) substitui o icone generico.
//
// Onde o avatar mora hoje: no servidor, no perfil da conta
// (GET /conta/perfil-publico, o mesmo que Editar perfil le e
// salva). A sessao guardada no aparelho (SecureStore) so tem
// login/token/nome de exibicao, sem avatar, e nao ha cache local
// dele -- entao aqui a leitura e: sessao guardada -> perfil no
// servidor. Sem conta, sem conexao ou com a sessao recusada, o
// resultado e null e a barra volta para o icone padrao, sem erro
// na tela. Nada e gravado neste aparelho por este hook.
//
// Rele ao entrar/sair da conta e ao salvar o avatar em Editar
// perfil (avisos locais de sessaoContaEventos), para a barra
// acompanhar sem reabrir o app.

export type AvatarConta = {
  nome: string;
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
};

export function useAvatarConta(): AvatarConta | null {
  const [avatar, setAvatar] = useState<AvatarConta | null>(null);
  const leitura = useRef(0);

  useEffect(() => {
    let ativo = true;
    const carregar = () => {
      const minhaLeitura = ++leitura.current;
      void (async () => {
        try {
          const sessao = await lerSessaoGuardada();
          if (!sessao) {
            if (ativo && leitura.current === minhaLeitura) setAvatar(null);
            return;
          }
          const perfil = await perfilPublicoApi.obter(sessao.token);
          if (!ativo || leitura.current !== minhaLeitura) return;
          setAvatar({
            nome: perfil.nomePerfil || perfil.nomeExibicao || "voce",
            avatarTipo: perfil.avatarTipo,
            avatarCor: perfil.avatarCor,
            avatarOpcao: perfil.avatarOpcao,
          });
        } catch {
          // Sem conexao ou sessao recusada: icone padrao, sem
          // travar a barra nem mostrar erro por um enfeite.
          if (ativo && leitura.current === minhaLeitura) setAvatar(null);
        }
      })();
    };
    carregar();
    const cancelarSessao = assinarMudancaSessaoConta(carregar);
    const cancelarAvatar = assinarMudancaAvatarConta(carregar);
    return () => {
      ativo = false;
      cancelarSessao();
      cancelarAvatar();
    };
  }, []);

  return avatar;
}
