// Logica pura do enrollment de avisos: decidir se o token precisa ser
// registrado no backend, sem rede nem armazenamento.

// Registra apenas token valido e diferente do ultimo registrado.
export function precisaRegistrarToken(
  tokenAtual: string | null | undefined,
  tokenRegistrado: string | null | undefined,
): boolean {
  if (!tokenAtual || !tokenAtual.trim()) return false;
  return tokenAtual !== tokenRegistrado;
}
