import { api } from "./api";

// Grade de horarios de modal programado (barca e trem; metro entra
// aqui quando tiver grade completa). O back devolve as saidas
// do dia de servico em UTC; a tela formata no fuso do aparelho e
// destaca a proxima pelo relogio atual.
export interface GradeHorarios {
  dataLocal: string;
  tipoDia: string;
  duracaoMinutos: number;
  saidasUtc: string[];
  observacao?: string | null;
}

async function buscarGrade(
  rota: string,
  codigoLinha: string,
  origemParadaCodigo: string,
  padraoVersaoId?: string | null,
  sentidoId?: string | null,
): Promise<GradeHorarios | null> {
  const parametros = new URLSearchParams({ linha: codigoLinha, origem: origemParadaCodigo });
  if (padraoVersaoId) parametros.set("padraoVersaoId", padraoVersaoId);
  if (sentidoId) parametros.set("sentidoId", sentidoId);
  const resposta = await api.get<GradeHorarios>(`${rota}?${parametros.toString()}`);
  if (!resposta.ok || !resposta.data?.saidasUtc?.length) return null;
  return resposta.data;
}

export function buscarGradeBarca(codigoLinha: string, origemParadaCodigo: string) {
  return buscarGrade("/barcas/grade", codigoLinha, origemParadaCodigo);
}

export function buscarGradeTrem(
  codigoLinha: string,
  origemParadaCodigo: string,
  padraoVersaoId?: string | null,
  sentidoId?: string | null,
) {
  return buscarGrade("/trem/grade", codigoLinha, origemParadaCodigo, padraoVersaoId, sentidoId);
}

/** Indice da proxima saida a partir de agora; -1 se todas ja passaram. */
export function indiceProximaSaida(saidasUtc: string[], agora = Date.now()): number {
  return saidasUtc.findIndex((saida) => Date.parse(saida) >= agora);
}

function formatarIntervaloMinutos(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas}h${String(resto).padStart(2, "0")}` : `${horas}h`;
}

/**
 * Intervalo tipico entre saidas, calculado da propria grade: faixa dos
 * espacamentos do dia, sem a pausa longa (almoco, madrugada) virar o
 * intervalo. Grade fixa esparsa (Paqueta, Cocota) mostra a faixa real.
 */
export function intervaloDaGrade(saidasUtc: string[]): string | null {
  const tempos = saidasUtc.map((saida) => Date.parse(saida)).filter(Number.isFinite).sort((a, b) => a - b);
  if (tempos.length < 2) return null;
  const espacamentos = tempos.slice(1).map((tempo, i) => Math.round((tempo - tempos[i]) / 60_000)).filter((m) => m > 0);
  if (!espacamentos.length) return null;
  // Pausa muito maior que o ritmo normal nao e intervalo: corta espacamentos
  // acima de 3x a mediana (ex.: pausa de almoco da Charitas).
  const ordenados = [...espacamentos].sort((a, b) => a - b);
  const mediana = ordenados[Math.floor(ordenados.length / 2)];
  const tipicos = espacamentos.filter((m) => m <= mediana * 3);
  const menor = Math.min(...tipicos);
  const maior = Math.max(...tipicos);
  return menor === maior
    ? formatarIntervaloMinutos(menor)
    : `${formatarIntervaloMinutos(menor)}–${formatarIntervaloMinutos(maior)}`;
}

export function formatarHoraLocal(isoUtc: string): string {
  const data = new Date(isoUtc);
  return `${String(data.getHours()).padStart(2, "0")}:${String(data.getMinutes()).padStart(2, "0")}`;
}
