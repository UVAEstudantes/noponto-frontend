import { api } from "./api";
import {
  deveBuscarPois,
  normalizarPois,
  POIS_LINHA_ENABLED,
  type PoisPorPadraoVersao,
} from "./pois";

const VAZIO: PoisPorPadraoVersao = {
  padraoVersaoId: "",
  total: 0,
  truncado: false,
  itens: [],
};

// Leitura publica de POI por versao do padrao. Com a flag do app
// desligada nao chama o endpoint; com a flag do backend desligada
// ele responde 404 e a secao some sem erro na tela. O filtro por
// categoria e local, sobre a lista ja carregada do sentido.
export async function buscarPoisPorPadraoVersao(
  padraoVersaoId: string,
  signal?: AbortSignal,
): Promise<PoisPorPadraoVersao> {
  if (!deveBuscarPois(POIS_LINHA_ENABLED, padraoVersaoId)) return VAZIO;
  const response = await api.get<unknown>(
    `/pois/por-padrao-versao/${encodeURIComponent(padraoVersaoId)}`,
    { signal },
  );
  if (!response.ok || !response.data) return VAZIO;
  return normalizarPois(response.data);
}
