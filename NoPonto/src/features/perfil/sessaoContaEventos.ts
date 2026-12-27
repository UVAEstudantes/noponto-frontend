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

// Aviso local de que o avatar da conta mudou neste aparelho
// (salvou em Editar perfil). A barra inferior, que mostra a foto
// da conta no icone Perfil, escuta e relê o perfil, sem esperar
// trocar de aba nem reabrir o app. Entrar/sair continua pelo
// aviso de sessao acima.
const ouvintesAvatar = new Set<() => void>();

export function assinarMudancaAvatarConta(ouvinte: () => void): () => void {
  ouvintesAvatar.add(ouvinte);
  return () => {
    ouvintesAvatar.delete(ouvinte);
  };
}

export function avisarMudancaAvatarConta(): void {
  ouvintesAvatar.forEach((ouvinte) => ouvinte());
}
