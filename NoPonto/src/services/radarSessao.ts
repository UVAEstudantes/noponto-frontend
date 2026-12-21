// Helpers puros da sessao do Radar, sem dependencias: tela e lista
// usam sem carregar o cliente remoto inteiro.

// Fim exibido e usado nas guardas: fimUtc quando o backend manda,
// expiraEm no payload antigo. Um so lugar para os dois nao divergirem.
export function fimSessaoRemota(
  sessao: { fimUtc?: string | null; expiraEm: string } | null | undefined,
): string | null {
  if (!sessao) return null;
  return sessao.fimUtc && Number.isFinite(Date.parse(sessao.fimUtc))
    ? sessao.fimUtc : sessao.expiraEm;
}

// Recusa da extensao explicada: teto de 4 horas, sem sessao ou sessao
// ja encerrada nao viram erro generico de conexao.
export function mensagemExtensaoRecusada(codigo: string | null | undefined): string {
  switch (codigo) {
    case 'teto_extensao':
    case 'limite_extensao':
    case 'extensao_limite_atingido':
    case 'duracao_maxima':
      return 'Limite de 4 horas de acompanhamento atingido; não dá para estender mais.';
    case 'sem_sessao_ativa':
    case 'sessao_inexistente':
    case 'sessao_encerrada':
      return 'Não há radar ativo para estender.';
    default:
      return 'Não foi possível estender agora. Confira a conexão e tente novamente.';
  }
}
