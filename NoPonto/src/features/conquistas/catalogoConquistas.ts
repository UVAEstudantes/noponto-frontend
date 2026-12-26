// Catalogo inicial de trofeus. Nesta fatia o estado e local, neste
// aparelho: nada aqui finge dado de servidor. Raridade so entra quando
// houver contas suficientes para medir, por isso "ainda medindo".

export type Trofeu = {
  id: string;
  nome: string;
  descricao: string;
  comoPegar: string;
  xp: number;
  oculto?: boolean;
  imagem?: string;
};

export const trofeus: Trofeu[] = [
  {
    id: "primeiro-embarque",
    nome: "Primeiro embarque",
    descricao: "Você entrou. Agora é só não perder o bonde.",
    comoPegar: "Criar sua conta no NoPonto.",
    xp: 10,
    imagem: "primeiroEmbarque",
  },
  {
    id: "linha-do-coracao",
    nome: "Linha do coração",
    descricao: "Aquela linha que você defende em qualquer conversa.",
    comoPegar: "Favoritar sua primeira linha.",
    xp: 20,
    imagem: "linhaCoracao",
  },
  {
    id: "radar-ligado",
    nome: "Radar ligado",
    descricao: "Quem avisa amigo é. O Radar avisa você.",
    comoPegar: "Criar e ativar seu primeiro Radar programado.",
    xp: 40,
    imagem: "radarLigado",
  },
  {
    id: "primeira-parada",
    nome: "Primeira parada",
    descricao: "Primeira opinião registrada. O ponto agradece.",
    comoPegar: "Avaliar uma linha ou parada.",
    xp: 30,
    imagem: "primeiraParada",
  },
  {
    id: "de-busao",
    nome: "De busão",
    descricao: "Clássico carioca: janela, vento e paciência.",
    comoPegar: "Avaliar uma linha de ônibus.",
    xp: 60,
    imagem: "onibus",
  },
  {
    id: "na-faixa-exclusiva",
    nome: "Na faixa exclusiva",
    descricao: "Passou voando enquanto o trânsito olhava.",
    comoPegar: "Avaliar uma linha de BRT.",
    xp: 60,
    imagem: "brt",
  },
  {
    id: "nos-trilhos",
    nome: "Nos trilhos",
    descricao: "Quem conhece a grade não fica a pé.",
    comoPegar: "Avaliar uma linha de trem.",
    xp: 60,
    imagem: "trem",
  },
  {
    id: "no-trilho-do-centro",
    nome: "No trilho do Centro",
    descricao: "Devagar e sempre, cortando o Centro.",
    comoPegar: "Avaliar uma linha de VLT.",
    xp: 60,
    imagem: "vlt",
  },
  {
    id: "debaixo-da-terra",
    nome: "Debaixo da terra",
    descricao: "Sem sinal, sem problema. Você sabe o caminho.",
    comoPegar: "Avaliar uma linha de metrô.",
    xp: 60,
    imagem: "metro",
  },
  {
    id: "do-outro-lado-da-baia",
    nome: "Do outro lado da baía",
    descricao: "Atravessou a baía e voltou pra contar.",
    comoPegar: "Avaliar uma linha de barcas.",
    xp: 60,
    imagem: "barcas",
  },
  {
    id: "todos-os-caminhos",
    nome: "Todos os caminhos",
    descricao: "Seis modais, uma cidade só. Você conhece todos.",
    comoPegar: "Avaliar pelo menos um alvo de cada modal.",
    xp: 250,
    imagem: "todosCaminhos",
  },
  {
    id: "vigilante",
    nome: "Vigilante",
    descricao: "Viu algo errado e não deixou passar.",
    comoPegar: "Ter uma denúncia considerada procedente.",
    xp: 80,
    imagem: "vigilante",
  },
  {
    id: "ceu-de-nota-5",
    nome: "Céu de nota 5",
    descricao: "O céu inteiro comemorou com você.",
    comoPegar: "Descobrir o céu de fogos da nota 5.",
    xp: 100,
    oculto: true,
    imagem: "ceuNota5",
  },
  {
    id: "numero-da-sorte",
    nome: "Número da sorte",
    descricao: "Tem linha que já nasce premiada.",
    comoPegar: "Avaliar uma linha de número repetido.",
    xp: 50,
    oculto: true,
    imagem: "numeroSorte",
  },
  {
    id: "dedo-no-ponto",
    nome: "Dedo no ponto",
    descricao: "Você apertou tanto que o mapa entendeu o recado.",
    comoPegar: "Descobrir o botão do mapa do seu jeito.",
    xp: 75,
    oculto: true,
    imagem: "botaoMapa",
  },
  {
    id: "teimoso-do-ponto",
    nome: "Teimoso do ponto",
    descricao: "Mesma parada, semana inteira. Respeito.",
    comoPegar: "Abrir a mesma parada em 7 dias diferentes.",
    xp: 80,
    oculto: true,
    imagem: "teimosoPonto",
  },
  {
    id: "nao-perde-o-bonde",
    nome: "Não perde o bonde",
    descricao: "Sua linha favorita, sempre no seu radar.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 60, oculto: true, imagem: "naoPerdeBonde",
  },
  {
    id: "por-do-sol-na-baia",
    nome: "Pôr do sol na baía",
    descricao: "A baía dourada e você no horário certo.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 100, oculto: true, imagem: "porSolBaia",
  },
  {
    id: "dia-de-todos-os-modais",
    nome: "Dia de todos os modais",
    descricao: "Um dia, seis jeitos de atravessar a cidade.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 150, oculto: true, imagem: "diaTodosModais",
  },
  {
    id: "madrugada-no-ponto",
    nome: "Madrugada no ponto",
    descricao: "Três da manhã e você já de olho na linha.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 120, oculto: true, imagem: "madrugadaPonto",
  },
  {
    id: "volta-completa",
    nome: "Volta completa",
    descricao: "Ida e volta da mesma linha, sem se perder.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 80, oculto: true, imagem: "voltaCompleta",
  },
  {
    id: "olho-no-letreiro",
    nome: "Olho no letreiro",
    descricao: "Você já conhece os letreiros da cidade.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 80, oculto: true, imagem: "olhoLetreiro",
  },
  {
    id: "aniversario-de-ponto",
    nome: "Aniversário de ponto",
    descricao: "Um ano de NoPonto. Parabéns pra você.",
    comoPegar: "Descobrir do seu jeito.",
    xp: 200, oculto: true, imagem: "aniversarioPonto",
  },
];

// Faixa visual da celebracao enquanto a raridade real ainda mede:
// pelo XP do trofeu, com oculta sempre tratada a parte na tela.
export function faixaCelebracao(trofeu: Trofeu): {
  rotulo: string;
  cor: string;
} {
  if (trofeu.oculto) return { rotulo: "Conquista oculta", cor: "#7C3AED" };
  if (trofeu.xp >= 200) return { rotulo: "Conquista épica", cor: "#B48200" };
  if (trofeu.xp >= 60) return { rotulo: "Conquista rara", cor: "#2563EB" };
  if (trofeu.xp >= 30) return { rotulo: "Conquista incomum", cor: "#15803D" };
  return { rotulo: "Conquista desbloqueada", cor: "#FFC107" };
}

export const niveis = [
  { nivel: 1, titulo: "Turista", xpMinimo: 0 },
  { nivel: 2, titulo: "Passageiro", xpMinimo: 100 },
  { nivel: 3, titulo: "Conhecedor de linha", xpMinimo: 250 },
  { nivel: 4, titulo: "Veterano do ponto", xpMinimo: 500 },
  { nivel: 5, titulo: "Guia da cidade", xpMinimo: 900 },
  { nivel: 6, titulo: "Mestre dos modais", xpMinimo: 1400 },
  { nivel: 7, titulo: "Lenda do transporte", xpMinimo: 2100 },
  { nivel: 8, titulo: "NoPonto honorário", xpMinimo: 3000 },
] as const;

export function progressoNivel(xp: number) {
  let atual: (typeof niveis)[number] = niveis[0];
  for (const n of niveis) if (xp >= n.xpMinimo) atual = n;
  const proximo = niveis.find((n) => n.xpMinimo > xp) ?? null;
  const fracao = proximo
    ? (xp - atual.xpMinimo) / (proximo.xpMinimo - atual.xpMinimo)
    : 1;
  return { atual, proximo, fracao: Math.min(1, Math.max(0, fracao)) };
}

export function xpDosConquistados(conquistados: string[]): number {
  const ids = new Set(conquistados);
  return trofeus.filter((t) => ids.has(t.id)).reduce((s, t) => s + t.xp, 0);
}
