import { api } from "./api";
import {
  deveBuscarFrequencia,
  FREQUENCIA_LINHA_ENABLED,
  normalizarFrequencia,
  type FrequenciaPorPadraoVersao,
  type TipoDiaFrequencia,
} from "./frequencia";

// Leitura publica da frequencia por versao do padrao. Com a flag do
// app desligada nao chama o endpoint; 404, erro de rede ou resposta
// fora do contrato viram null, que a tela mostra como "ainda
// medindo" sem erro e sem quebrar o resto da tela da linha.
export async function buscarFrequenciaPorPadraoVersao(
  padraoVersaoId: string,
  tipoDia: TipoDiaFrequencia,
  signal?: AbortSignal,
): Promise<FrequenciaPorPadraoVersao | null> {
  if (!deveBuscarFrequencia(FREQUENCIA_LINHA_ENABLED, padraoVersaoId)) {
    return null;
  }
  try {
    const response = await api.get<unknown>(
      `/frequencia/por-padrao-versao/${encodeURIComponent(padraoVersaoId)}`,
      { params: { tipoDia }, signal },
    );
    if (!response.ok || !response.data) return null;
    return normalizarFrequencia(response.data, tipoDia);
  } catch {
    return null;
  }
}
