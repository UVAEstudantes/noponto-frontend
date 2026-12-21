import type { IntervaloLinhaDto } from "@/src/types/transporte";
import { api } from "./api";

export interface IntervaloLinhaParams {
  linhaId: string;
  codigoLinha: string;
  paradaId: string;
  sentidoId?: string | null;
  padraoVersaoId?: string | null;
}

// Endpoint ainda não publicado no backend; a ausência mantém "Sem informação" na tela.
export async function buscarIntervaloLinha({
  linhaId,
  codigoLinha,
  paradaId,
  sentidoId,
  padraoVersaoId,
}: IntervaloLinhaParams): Promise<IntervaloLinhaDto | null> {
  const params: Record<string, string> = { linhaId, codigoLinha, paradaId };
  if (sentidoId) params.sentidoId = sentidoId;
  if (padraoVersaoId) params.padraoVersaoId = padraoVersaoId;
  const response = await api.get<IntervaloLinhaDto>("/linhas/intervalo", {
    params,
  });
  if (!response.ok || !response.data) return null;
  return response.data;
}
