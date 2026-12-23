import { api } from "./api";
import type { TipoDiaFrequencia } from "./frequencia";
import {
  deveBuscarLotacaoJae,
  LOTACAO_JAE_ENABLED,
  normalizarPerfilLotacaoJae,
  type PerfilLotacaoJae,
} from "./lotacaoJae";

// Leitura publica do perfil de lotacao inferida do Jae da linha
// aberta e, no BRT, da estacao selecionada. A resposta traz os
// tres tipos de dia em tiposDia; o tipo pedido so seleciona a fatia
// dela na normalizacao, igual a frequencia. Fora de onibus/BRT ou
// com a flag desligada nao chama o endpoint; 404 (backend ainda
// sem a base do Jae), erro de rede ou resposta fora do contrato viram
// null e a secao some, sem erro e sem quebrar o grafico de frequencia.
async function buscarUmaVez(
  padraoVersaoId: string,
  paradaId: string | null | undefined,
  tipoDia: TipoDiaFrequencia,
  signal?: AbortSignal,
): Promise<PerfilLotacaoJae | null> {
  try {
    const response = await api.get<unknown>(
      `/jae/perfil-lotacao/por-padrao-versao/${encodeURIComponent(padraoVersaoId)}`,
      { signal, params: paradaId ? { paradaId } : undefined },
    );
    if (!response.ok || !response.data) return null;
    return normalizarPerfilLotacaoJae(response.data, tipoDia);
  } catch {
    return null;
  }
}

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
  const perfil = await buscarUmaVez(padraoVersaoId, paradaId, tipoDia, signal);
  if (perfil || modal !== "brt" || !paradaId) return perfil;
  // No BRT a parada selecionada pode nao ocorrer no padrao do
  // sentido aberto (a plataforma do outro sentido e outra parada)
  // ou a estacao nao casar com uma unica do Jae: o backend responde
  // 404 e aquele sentido ficava so com a frequencia. Sem a parada,
  // ele responde o perfil da linha, que a tela rotula como linha.
  return buscarUmaVez(padraoVersaoId, null, tipoDia, signal);
}
