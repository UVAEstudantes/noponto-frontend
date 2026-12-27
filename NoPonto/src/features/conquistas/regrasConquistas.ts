// Regras puras de desbloqueio: qual acao real concede qual trofeu
// do catalogo. Sem armazenamento nem tela aqui, para testar direto.

export type AcaoConquista =
  | { tipo: "conta" }
  | { tipo: "favoritar" }
  | { tipo: "radar" }
  | { tipo: "botao-mapa" }
  | { tipo: "compartilhar" }
  | { tipo: "tema" }
  | { tipo: "tutorial" }
  | { tipo: "oculta"; id: string }
  | {
      tipo: "avaliar";
      // Modal do alvo avaliado ("onibus", "brt", "trem", "vlt",
      // "metro", "barca"); parada avaliada nao tem modal.
      modal?: string | null;
      nota?: number;
      // Codigo exibido da linha ("838", "888"), para o numero da sorte.
      codigoLinha?: string | null;
      alvoId?: string | null;
      tipoAlvo?: string | null;
      nova?: boolean;
      publicada?: boolean;
    };

const TROFEU_POR_MODAL: Record<string, string> = {
  onibus: "de-busao",
  brt: "na-faixa-exclusiva",
  trem: "nos-trilhos",
  vlt: "no-trilho-do-centro",
  metro: "debaixo-da-terra",
  barca: "do-outro-lado-da-baia",
};

const TROFEUS_MODAIS = Object.values(TROFEU_POR_MODAL);

const normalizarModal = (modal?: string | null): string =>
  `${modal ?? ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

// Linha de numero repetido: 11, 777, 888. Prefixo de letra (SV866)
// nao conta, e codigo tecnico de ramal tambem nao.
export function ehNumeroRepetido(codigo?: string | null): boolean {
  const limpo = `${codigo ?? ""}`.trim();
  return /^(\d)\1+$/.test(limpo);
}

// Trofeus que esta acao concede, ja descontando os conquistados.
// Pura e testavel: quem chama decide quando a acao de verdade
// aconteceu (so depois do sucesso, nunca no toque otimista).
export function trofeusDaAcao(
  acao: AcaoConquista,
  conquistados: readonly string[],
): string[] {
  const tem = new Set(conquistados);
  const novos: string[] = [];
  const conceder = (id: string) => {
    if (!tem.has(id) && !novos.includes(id)) novos.push(id);
  };
  switch (acao.tipo) {
    case "conta":
      conceder("primeiro-embarque");
      break;
    case "favoritar":
      conceder("linha-do-coracao");
      break;
    case "radar":
      conceder("radar-ligado");
      break;
    case "botao-mapa":
      conceder("dedo-no-ponto");
      break;
    case "compartilhar":
      conceder("passa-pra-frente");
      break;
    case "tema":
      // Comum e visivel: a primeira troca de tema ja conta. A
      // oculta das 20 trocas continua existindo por cima.
      conceder("mudou-de-roupa");
      break;
    case "tutorial":
      conceder("aluno-aplicado");
      break;
    case "oculta":
      conceder(acao.id);
      break;
    case "avaliar": {
      conceder("primeira-parada");
      const doModal = TROFEU_POR_MODAL[normalizarModal(acao.modal)];
      if (doModal) conceder(doModal);
      const depois = new Set([...tem, ...novos]);
      if (TROFEUS_MODAIS.every((id) => depois.has(id))) {
        conceder("todos-os-caminhos");
      }
      if (acao.nota === 5) conceder("ceu-de-nota-5");
      if (ehNumeroRepetido(acao.codigoLinha)) conceder("numero-da-sorte");
      break;
    }
  }
  return novos;
}


// Conquistas comuns por contagem, com a meta visivel no catalogo:
// quem chama passa o total real ja medido neste aparelho (linhas
// favoritas salvas, Radares programados ativos, linhas diferentes
// abertas, modais abertos hoje) e recebe os degraus alcancados.
// Puras, para testar sem armazenamento nem tela.
export function trofeusDeFavoritas(totalFavoritas: number): string[] {
  const ids: string[] = [];
  if (totalFavoritas >= 5) ids.push("colecionador-de-linhas");
  if (totalFavoritas >= 10) ids.push("mao-cheia-de-estrelas");
  return ids;
}

export function trofeusDeRadaresAtivos(totalAtivos: number): string[] {
  const ids: string[] = [];
  if (totalAtivos >= 2) ids.push("radar-em-dose-dupla");
  if (totalAtivos >= 3) ids.push("guardiao-da-rotina");
  return ids;
}

export function trofeusDeAberturaDeLinhas(dados: {
  linhasDiferentes: number;
  modaisHoje: number;
}): string[] {
  const ids: string[] = [];
  if (dados.linhasDiferentes >= 1) ids.push("pe-na-rua");
  if (dados.linhasDiferentes >= 25) ids.push("explorador-de-linhas");
  if (dados.modaisHoje >= 3) ids.push("turista-dos-modais");
  return ids;
}

export function trofeusDeCompartilhamentos(total: number): string[] {
  return total >= 3 ? ["boca-a-boca"] : [];
}
