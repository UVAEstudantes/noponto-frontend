// Regras puras do toast, separadas da tela para teste: quanto tempo
// fica e quando o arrasto para o lado conta como fechar.
export function duracaoToastMs(dados: {
  tipo?: "sucesso" | "neutro" | "erro";
  onAcao?: unknown;
  duracaoMs?: number;
}): number {
  if (dados.duracaoMs && dados.duracaoMs > 0) return dados.duracaoMs;
  if (dados.onAcao) return 6000;
  return dados.tipo === "sucesso" || dados.tipo === "neutro" ? 3000 : 5000;
}

// Fecha arrastando igual notificacao: passou de 72dp ou soltou com
// velocidade, dispensa; senao volta para o lugar.
export function deveFecharArrasto(dx: number, velocidadeX: number): boolean {
  return Math.abs(dx) >= 72 || (Math.abs(dx) >= 24 && Math.abs(velocidadeX) >= 0.65);
}
