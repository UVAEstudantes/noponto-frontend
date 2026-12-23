import { api } from "./api";

// Grade de horarios de modal sem tempo real (barca hoje; trem e metro
// entram aqui quando tiverem grade completa). O back devolve as saidas
// do dia de servico em UTC; a tela formata no fuso do aparelho e
// destaca a proxima pelo relogio atual.
export interface GradeHorarios {
  dataLocal: string;
  tipoDia: string;
  duracaoMinutos: number;
  saidasUtc: string[];
  observacao?: string | null;
}

export async function buscarGradeBarca(
  codigoLinha: string,
  origemParadaCodigo: string,
): Promise<GradeHorarios | null> {
  const resposta = await api.get<GradeHorarios>(
    `/barcas/grade?linha=${encodeURIComponent(codigoLinha)}&origem=${encodeURIComponent(origemParadaCodigo)}`,
  );
  if (!resposta.ok || !resposta.data?.saidasUtc?.length) return null;
  return resposta.data;
}

/** Indice da proxima saida a partir de agora; -1 se todas ja passaram. */
export function indiceProximaSaida(saidasUtc: string[], agora = Date.now()): number {
  return saidasUtc.findIndex((saida) => Date.parse(saida) >= agora);
}

export function formatarHoraLocal(isoUtc: string): string {
  const data = new Date(isoUtc);
  return `${String(data.getHours()).padStart(2, "0")}:${String(data.getMinutes()).padStart(2, "0")}`;
}
