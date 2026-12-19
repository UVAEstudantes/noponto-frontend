// Aviso de fim proximo da sessao do Radar: 10 minutos antes do fim, o
// backend manda push so com dados (tipo radar_fim_proximo, sessaoId,
// fimUtc e tokens assinados de estender e parar). Com o app fechado
// quem monta a notificacao e o modulo nativo, com os botoes Estender
// 30 min e Encerrar agora executando pelos tokens assinados; em
// primeiro plano o banner e suprimido e quem avisa e o toast com a
// acao de estender. A notificacao rica do Radar ativo e outra, em
// outro id, e nao e tocada por este aviso.
export const MODO_PUSH_FIM_PROXIMO = 'radar_fim_proximo';
// Sem '-' nem ':' no identificador da categoria, igual ao aviso previo.
export const CATEGORIA_PUSH_FIM_PROXIMO = 'radar_fim_proximo';
export const CANAL_PUSH_FIM_PROXIMO = 'radar-fim-proximo-v1';
export const ACAO_ESTENDER_FIM_PROXIMO = 'estender';
export const ACAO_ENCERRAR_FIM_PROXIMO = 'encerrar';
export const ROTULO_ESTENDER_FIM_PROXIMO = 'Estender 30 min';
export const ROTULO_ENCERRAR_FIM_PROXIMO = 'Encerrar agora';

export interface PushFimProximo {
  sessaoId: string;
  fimUtc: string | null;
  estenderToken: string | null;
  pararToken: string | null;
}

function tokenAssinado(
  dados: Record<string, unknown>,
  campos: readonly string[],
): string | null {
  for (const campo of campos) {
    const valor = dados[campo];
    if (typeof valor === 'string' && valor.trim() && valor.length <= 200)
      return valor.trim();
  }
  return null;
}

// Dados do push de fim proximo. O tipo pode vir em `tipo` ou `mode`;
// payload sem sessao nao vira aviso.
export function interpretarPushFimProximo(
  dados: Record<string, unknown> | null | undefined,
): PushFimProximo | null {
  if (!dados) return null;
  if (dados.tipo !== MODO_PUSH_FIM_PROXIMO && dados.mode !== MODO_PUSH_FIM_PROXIMO)
    return null;
  const sessaoId = dados.sessaoId ?? dados.sessionId;
  if (typeof sessaoId !== 'string' || !sessaoId) return null;
  const fimUtc = typeof dados.fimUtc === 'string'
    && Number.isFinite(Date.parse(dados.fimUtc))
    ? dados.fimUtc
    : null;
  return {
    sessaoId,
    fimUtc,
    estenderToken: tokenAssinado(dados,
      ['estenderToken', 'tokenEstender', 'estender_token']),
    pararToken: tokenAssinado(dados,
      ['pararToken', 'tokenParar', 'parar_token', 'encerrarToken']),
  };
}

// Texto do aviso em primeiro plano, com o fim que o backend mandou.
export function textoFimProximo(
  fimUtc: string | null,
  agora: number,
): { titulo: string; descricao: string } {
  const fim = fimUtc ? Date.parse(fimUtc) : NaN;
  if (!Number.isFinite(fim))
    return {
      titulo: 'Radar termina em breve',
      descricao: 'Estenda por 30 min ou encerre no painel do Radar.',
    };
  const hora = new Date(fim).toLocaleTimeString('pt-BR',
    { hour: '2-digit', minute: '2-digit' });
  const minutos = Math.max(1, Math.round((fim - agora) / 60000));
  return {
    titulo: `Radar termina às ${hora}`,
    descricao: `Faltam cerca de ${minutos} min. Estenda por 30 min ou encerre no painel do Radar.`,
  };
}
