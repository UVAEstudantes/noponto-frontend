import { useEffect, useRef, useState } from "react";
import { lerSessaoGuardada } from "@/src/services/contaSessaoAparelho";
import {
  lerPerfilCacheDoAparelho,
  limparPerfilCacheDoAparelho,
  salvarPerfilCacheDoAparelho,
} from "@/src/services/perfilCacheAparelho";
import {
  perfilPublicoApi,
  type AvatarOpcao,
  type AvatarTipo,
  type PerfilPublicoConta,
} from "@/src/services/perfilPublico";
import {
  assinarMudancaAvatarConta,
  assinarMudancaSessaoConta,
} from "./sessaoContaEventos";

// Avatar da conta para o icone Perfil da barra inferior, no
// estilo Instagram: com conta e avatar carregado, a foto (ou as
// iniciais na cor escolhida) substitui o icone generico.
//
// Cache local primeiro: o perfil guardado no aparelho (sem dado
// sensível, ver perfilCacheLocal) mostra o avatar na abertura e
// o GET /conta/perfil-publico confirma/atualiza em segundo
// plano, regravando o cache. Sem conta, o cache é apagado e a
// barra volta para o icone padrao; sem conexao, o avatar do
// cache fica, sem erro na tela.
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

function avatarDoPerfil(perfil: PerfilPublicoConta): AvatarConta {
  return {
    nome: perfil.nomePerfil || perfil.nomeExibicao || "voce",
    avatarTipo: perfil.avatarTipo,
    avatarCor: perfil.avatarCor,
    avatarOpcao: perfil.avatarOpcao,
  };
}

export function useAvatarConta(): AvatarConta | null {
  const [avatar, setAvatar] = useState<AvatarConta | null>(null);
  const leitura = useRef(0);

  useEffect(() => {
    let ativo = true;
    const carregar = () => {
      const minhaLeitura = ++leitura.current;
      const vigente = () => ativo && leitura.current === minhaLeitura;
      void (async () => {
        let mostrouCache = false;
        try {
          const sessao = await lerSessaoGuardada();
          if (!vigente()) return;
          if (!sessao) {
            void limparPerfilCacheDoAparelho();
            setAvatar(null);
            return;
          }
          const cache = await lerPerfilCacheDoAparelho(sessao.nick).catch(() => null);
          if (!vigente()) return;
          if (cache) {
            mostrouCache = true;
            setAvatar(avatarDoPerfil(cache));
          }
          const perfil = await perfilPublicoApi.obter(sessao.token);
          if (!vigente()) return;
          setAvatar(avatarDoPerfil(perfil));
          void salvarPerfilCacheDoAparelho(sessao.nick, perfil);
        } catch {
          // Sem conexao ou sessao recusada: mantem o avatar do
          // cache; sem cache, icone padrao, sem travar a barra
          // nem mostrar erro por um enfeite.
          if (vigente() && !mostrouCache) setAvatar(null);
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
