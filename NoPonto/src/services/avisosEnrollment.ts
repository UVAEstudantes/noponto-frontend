// Logica pura do enrollment de avisos: decidir se o token precisa ser
// registrado no backend, sem rede nem armazenamento.

// O servidor pode perder o vinculo instalacao-token sem o app saber
// (restart sem persistencia, token removido pelo provedor, expiracao).
// Revalidar uma vez por dia recria o vinculo e renova o TTL no servidor,
// sem registrar a cada abertura do app.
export const INTERVALO_REVALIDACAO_TOKEN_MS = 24 * 60 * 60 * 1000;

export function montarMarcadorToken(
  token: string,
  instalacaoId: string,
  registradoEmMs: number,
): string {
  return `v3|${token}|${instalacaoId}|${registradoEmMs}`;
}

// Registra token novo, alterado, de outra instalacao, com marcador antigo
// sem data ou cuja ultima revalidacao passou do intervalo.
export function precisaRegistrarToken(
  tokenAtual: string | null | undefined,
  instalacaoAtual: string | null | undefined,
  marcadorRegistrado: string | null | undefined,
  agoraMs: number,
): boolean {
  if (!tokenAtual || !tokenAtual.trim()) return false;
  if (!instalacaoAtual || !instalacaoAtual.trim()) return false;
  if (!marcadorRegistrado) return true;

  const partes = marcadorRegistrado.split('|');
  if (partes.length !== 4 || partes[0] !== 'v3') return true;
  if (partes[1] !== tokenAtual || partes[2] !== instalacaoAtual) return true;

  const registradoEmMs = Number(partes[3]);
  if (!Number.isFinite(registradoEmMs)) return true;
  const idadeMs = agoraMs - registradoEmMs;
  return idadeMs >= INTERVALO_REVALIDACAO_TOKEN_MS
    || idadeMs < -INTERVALO_REVALIDACAO_TOKEN_MS;
}
