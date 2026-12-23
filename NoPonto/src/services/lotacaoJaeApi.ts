import { api } from "./api";
import type { TipoDiaFrequencia } from "./frequencia";
import {
  deveBuscarLotacaoJae,
  LOTACAO_JAE_ENABLED,
  normalizarPerfilLotacaoJae,
  type PerfilLotacaoJae,
} from "./lotacaoJae";

// Leitura publica do perfil de lotacao inferida do Jae para a estacao
// BRT selecionada, no sentido da linha aberta. A resposta traz os
// tres tipos de dia em tiposDia; o tipo pedido so seleciona a fatia
// dela na normalizacao, igual a frequencia. Fora do BRT, sem estacao
// ou com a flag desligada nao chama o endpoint; 404 (backend ainda
// sem a base do Jae), erro de rede ou resposta fora do contrato viram
// null e a secao some, sem erro e sem quebrar o grafico de frequencia.
export async function buscarPerfilLotacaoJae(
  modal: string | null | undefined,
  padraoVersaoId: string,
  paradaId: string | null | undefined,
  tipoDia: TipoDiaFrequencia,
  signal?: AbortSignal,
): Promise<PerfilLotacaoJae | null> {
  if (!deveBuscarLotacaoJae(LOTACAO_JAE_ENABLED, modal, padraoVersaoId, paradaId)) {
    return null;
  }
  try {
    const response = await api.get<unknown>(
      `/jae/perfil-lotacao/por-padrao-versao/${encodeURIComponent(padraoVersaoId)}`,
      { signal, params: { paradaId: paradaId as string } },
    );
    if (!response.ok || !response.data) return null;
    return normalizarPerfilLotacaoJae(response.data, tipoDia);
  } catch {
    return null;
  }
}
