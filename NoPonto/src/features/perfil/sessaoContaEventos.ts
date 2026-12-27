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

// Pedido para abrir as Configuracoes da conta a partir do botao
// circular no topo do Perfil: quem ouve e o ContaPerfil montado
// no Perfil (local="perfil"), dono do painel. O das
// Configuracoes ignora, para nao abrir folha na aba errada.
const ouvintesPedidoConfiguracoes = new Set<() => void>();

export function pedirAberturaConfiguracoesConta(): void {
  ouvintesPedidoConfiguracoes.forEach((ouvinte) => ouvinte());
}

export function assinarPedidoConfiguracoesConta(
  ouvinte: () => void,
): () => void {
  ouvintesPedidoConfiguracoes.add(ouvinte);
  return () => {
    ouvintesPedidoConfiguracoes.delete(ouvinte);
  };
}
