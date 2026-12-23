import { api } from "./api";
import {
  adaptarPosicaoRodoviariaV2,
  type PosicaoRodoviariaV2Dto,
  type VeiculoMapaRodoviario,
} from "./veiculosMapa";

// Barca nao tem GPS publico nem entra no hub de posicoes: o objeto
// estimado pela grade so existe no REST /barcas/veiculos. Sem esta
// busca a linha assina o hub, recebe linha vazia e nada se move no mapa.
export const INTERVALO_VEICULOS_BARCA_MS = 15_000;

export function adaptarVeiculosBarca(
  payload: unknown,
  codigos: ReadonlySet<string>,
  agora = Date.now(),
): VeiculoMapaRodoviario[] {
  if (!Array.isArray(payload)) return [];
  const veiculos: VeiculoMapaRodoviario[] = [];
  for (const item of payload as PosicaoRodoviariaV2Dto[]) {
    if (!item || typeof item.ordem !== "string" || !item.ordem.trim()) continue;
    if (typeof item.codigoLinha !== "string") continue;
    const codigo = item.codigoLinha.trim().toUpperCase();
    if (!codigos.has(codigo)) continue;
    if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
    // O relogio do servidor pode estar segundos a frente do aparelho;
    // posicao estimada no futuro seria descartada como invalida.
    const timestamp = Date.parse(item.timestampGps);
    const timestampGps = Number.isFinite(timestamp) && timestamp <= agora
      ? item.timestampGps
      : new Date(agora).toISOString();
    veiculos.push(adaptarPosicaoRodoviariaV2(
      { ...item, codigoLinha: codigo, timestampGps, timestampServidor: timestampGps },
      "barca",
    ));
  }
  return veiculos;
}

/** null em falha de rede: quem chama mantem o ultimo objeto conhecido. */
export async function buscarVeiculosBarca(
  codigos: ReadonlySet<string>,
  signal?: AbortSignal,
): Promise<VeiculoMapaRodoviario[] | null> {
  if (codigos.size === 0) return [];
  const resposta = await api.get<PosicaoRodoviariaV2Dto[]>("/barcas/veiculos", { signal });
  if (!resposta.ok || !Array.isArray(resposta.data)) return null;
  return adaptarVeiculosBarca(resposta.data, codigos);
}
