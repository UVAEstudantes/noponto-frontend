// Altura da faixa de abas sem o inset do aparelho.
export const ALTURA_NAVBAR = 58;

// Altura total que a NavBar ocupa sobre a tela: faixa de abas mais o
// inset inferior real (gesto, tres botoes ou nenhum). Rodape fixo e
// folha que precisam ficar acima dela somam esta altura, nunca um
// numero fixo: com tres botoes o inset passa de 40dp e o botao some
// atras da barra; com gesto, sobra espaco gigante se o valor for fixo.
export function alturaTotalNavBar(insetInferior: number): number {
  return ALTURA_NAVBAR + Math.max(0, insetInferior);
}
