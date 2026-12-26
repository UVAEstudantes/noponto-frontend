// Aviso local de que a sessao da conta mudou neste aparelho
// (entrou, criou, saiu, apagou). Quem mostra a conta no Perfil
// (card publico, acesso as configuracoes, botao de sair no fim da
// tela) escuta e relê a sessao, sem precisar fechar e abrir o app
// nem trocar de aba para a tela acompanhar.
const ouvintes = new Set<() => void>();

export function assinarMudancaSessaoConta(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function avisarMudancaSessaoConta(): void {
  ouvintes.forEach((ouvinte) => ouvinte());
}
