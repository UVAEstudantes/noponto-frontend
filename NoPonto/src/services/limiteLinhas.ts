// Limite por modal: so as linhas do modal ativo sao desenhadas e
// assinadas no mapa, entao 10 de onibus nao bloqueiam selecionar barca.
export const MAX_LINHAS_POR_MODAL = 10;

export function contarLinhasDoModal(
  linhas: readonly { modal?: string | null }[],
  modal: string,
): number {
  return linhas.filter((linha) => linha.modal === modal).length;
}

export function limiteDoModalAtingido(
  linhas: readonly { modal?: string | null }[],
  modal: string,
): boolean {
  return contarLinhasDoModal(linhas, modal) >= MAX_LINHAS_POR_MODAL;
}
