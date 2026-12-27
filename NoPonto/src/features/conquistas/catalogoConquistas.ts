// Catalogo de trofeus do app, espelhado no servidor (ids e XP).
// O estado mora na conta e neste aparelho como cache; a raridade
// real vem do servidor e so sai do "ainda medindo" quando houver
// contas suficientes para medir.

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

  // Escada de avaliações: alvos diferentes, com teto diario de
  // progresso para nao incentivar farm.
  { id: "olho-vivo", nome: "Olho vivo", descricao: "Cinco opiniões e o ponto já te conhece.", comoPegar: "Avaliar 5 linhas ou paradas diferentes (contam ate 5 por dia).", xp: 80, imagem: "primeiraParada" },
  { id: "fiscal-de-linha", nome: "Fiscal de linha", descricao: "Prancheta imaginária, opinião de verdade.", comoPegar: "Avaliar 10 alvos diferentes (contam ate 5 por dia).", xp: 120, imagem: "vigilante" },
  { id: "arquivo-vivo", nome: "Arquivo vivo da cidade", descricao: "Sua memória do transporte vale ouro.", comoPegar: "Avaliar 25 alvos diferentes (contam ate 5 por dia).", xp: 250, imagem: "todosCaminhos" },
  { id: "cronista-do-ponto", nome: "Cronista do ponto", descricao: "Cinquenta histórias contadas do ponto.", comoPegar: "Avaliar 50 alvos diferentes (contam ate 5 por dia).", xp: 400, imagem: "olhoLetreiro" },
  { id: "lenda-das-avaliações", nome: "Lenda das avaliações", descricao: "Cem alvos. A cidade inteira já ouviu você.", comoPegar: "Avaliar 100 alvos diferentes (contam ate 5 por dia).", xp: 700, imagem: "aniversarioPonto" },
  // Fiel a um modal so: 5 avaliações e nenhuma de outro modal.
  { id: "busologo", nome: "Busólogo", descricao: "Só busão, só busão, só busão.", comoPegar: "Avaliar 5 linhas de ônibus sem avaliar outro modal.", xp: 100, imagem: "onibus" },
  { id: "fiel-da-faixa", nome: "Fiel da faixa", descricao: "A faixa exclusiva é sua segunda casa.", comoPegar: "Avaliar 5 linhas de BRT sem avaliar outro modal.", xp: 100, imagem: "brt" },
  { id: "ferroviario-de-coracao", nome: "Ferroviário de coração", descricao: "O apito do trem já é trilha sonora.", comoPegar: "Avaliar 5 linhas de trem sem avaliar outro modal.", xp: 100, imagem: "trem" },
  { id: "carioca-do-trilho", nome: "Carioca do trilho", descricao: "Centro inteiro no ritmo do VLT.", comoPegar: "Avaliar 5 linhas de VLT sem avaliar outro modal.", xp: 100, imagem: "vlt" },
  { id: "toupeira-oficial", nome: "Toupeira oficial", descricao: "Debaixo da terra você se acha fácil.", comoPegar: "Avaliar 5 linhas de metrô sem avaliar outro modal.", xp: 100, imagem: "metro" },
  { id: "marinheiro-de-baia", nome: "Marinheiro de baía", descricao: "A travessia já faz parte da rotina.", comoPegar: "Avaliar 5 linhas de barcas sem avaliar outro modal.", xp: 100, imagem: "barcas" },
  { id: "passa-pra-frente", nome: "Passa pra frente", descricao: "Coisa boa a gente compartilha.", comoPegar: "Compartilhar o NoPonto com alguém.", xp: 40, imagem: "compartilhar" },
  // Comuns novas, todas visiveis e automaticas: a meta aparece no
  // comoPegar e o desbloqueio vem de sinal real deste aparelho
  // (abrir linha, favoritar, Radar ativo, tema, tutorial e
  // compartilhar), sem registro manual e sem servidor.
  { id: "pe-na-rua", nome: "Pé na rua", descricao: "Primeira linha aberta. A cidade começou a se revelar.", comoPegar: "Abrir sua primeira linha em Linhas e Horários.", xp: 20, imagem: "olhoLetreiro" },
  { id: "explorador-de-linhas", nome: "Explorador de linhas", descricao: "Vinte e cinco linhas depois, o mapa já é seu quintal.", comoPegar: "Abrir 25 linhas diferentes em Linhas e Horários.", xp: 120, imagem: "todosCaminhos" },
  { id: "turista-dos-modais", nome: "Turista dos modais", descricao: "Três jeitos de andar pela cidade no mesmo dia.", comoPegar: "Abrir linhas de 3 modais diferentes no mesmo dia.", xp: 60, imagem: "diaTodosModais" },
  { id: "colecionador-de-linhas", nome: "Colecionador de linhas", descricao: "Cinco favoritas guardadas com carinho.", comoPegar: "Ter 5 linhas favoritas salvas.", xp: 80, imagem: "linhaCoracao" },
  { id: "mao-cheia-de-estrelas", nome: "Mão cheia de estrelas", descricao: "Dez favoritas: sua constelação particular do Rio.", comoPegar: "Ter 10 linhas favoritas salvas.", xp: 150, imagem: "ceuNota5" },
  { id: "radar-em-dose-dupla", nome: "Radar em dose dupla", descricao: "Dois avisos cuidando dos seus horários.", comoPegar: "Ter 2 Radares programados ativos ao mesmo tempo.", xp: 80, imagem: "radarLigado" },
  { id: "guardiao-da-rotina", nome: "Guardião da rotina", descricao: "Três Radares ativos e nenhum ponto te pega de surpresa.", comoPegar: "Ter 3 Radares programados ativos ao mesmo tempo.", xp: 120, imagem: "radarLigado" },
  { id: "mudou-de-roupa", nome: "Mudou de roupa", descricao: "Tema novo, mesmo ponto de sempre.", comoPegar: "Escolher um tema nas Configurações.", xp: 20, imagem: "interruptor" },
  { id: "aluno-aplicado", nome: "Aluno aplicado", descricao: "Tutorial inteiro, sem pular nenhuma parte.", comoPegar: "Concluir a jornada do tutorial.", xp: 30, imagem: "tutorial" },
  { id: "boca-a-boca", nome: "Boca a boca", descricao: "Três compartilhamentos: o ponto inteiro já sabe.", comoPegar: "Compartilhar o NoPonto ou seu perfil 3 vezes.", xp: 80, imagem: "compartilhar" },
  { id: "interruptor-cansado", nome: "Interruptor cansado", descricao: "Liga, desliga, liga... a lâmpada pediu arrego.", comoPegar: "Descobrir do seu jeito.", xp: 90, oculto: true, imagem: "interruptor" },
  { id: "repetente-voluntario", nome: "Repetente voluntário", descricao: "Viu o tutorial cinco vezes. Nota dez em paciência.", comoPegar: "Descobrir do seu jeito.", xp: 90, oculto: true, imagem: "tutorial" },
];

// Feriados ocultos por ano: ativar o Radar no dia libera o daquele
// ano, escada anual de coleção. Na tela eles aparecem agrupados por
// feriado, com nome enigmático e pista leve: o nome real e a
// condição só aparecem depois de conquistar algum ano. Os ids dos
// troféus por ano não mudam, para não perder o estado já salvo.
const FERIADOS: {
  chave: string;
  nome: string;
  nomeEnigmatico: string;
  pista: string;
  descricao: string;
  xp: number;
  imagem: string;
}[] = [
  { chave: "natal", nome: "Natal", nomeEnigmatico: "Uma estrela no ponto", pista: "Uma estrela aparece quando o ano já está cansado.", descricao: "Radar ligado procurando o Papai Noel no ponto.", xp: 150, imagem: "ceuNota5" },
  { chave: "ano-novo", nome: "Ano Novo", nomeEnigmatico: "Página virada", pista: "Uma página vira e a cidade recomeça.", descricao: "Primeiro Radar do ano, promessa cumprida.", xp: 150, imagem: "aniversarioPonto" },
  { chave: "carnaval", nome: "Carnaval", nomeEnigmatico: "Ritmo na rua", pista: "A rua muda de ritmo por alguns dias.", descricao: "Entre um bloco e outro, o Radar não dorme.", xp: 150, imagem: "diaTodosModais" },
  { chave: "sao-joao", nome: "São João", nomeEnigmatico: "Bandeirinha no fio", pista: "Bandeirinhas no fio e cheiro de fogueira no ar.", descricao: "Pula fogueira, mas nao perde o ônibus.", xp: 120, imagem: "madrugadaPonto" },
  { chave: "independencia", nome: "Independência", nomeEnigmatico: "Bandeira no vento", pista: "Uma bandeira tremula sobre a cidade.", descricao: "Radar a postos no feriado da pátria.", xp: 120, imagem: "primeiroEmbarque" },
];
for (let ano = 2026; ano <= 2035; ano++) {
  for (const f of FERIADOS) {
    trofeus.push({
      id: `feriado-${f.chave}-${ano}`,
      nome: `${f.nome} ${ano}`,
      descricao: f.descricao,
      comoPegar: "Descobrir do seu jeito.",
      xp: f.xp,
      oculto: true,
      imagem: f.imagem,
    });
  }
}

// Famílias: escadas e coleções aparecem num card só na tela, com
// nível atual, progresso e próxima meta, em vez de um card por
// degrau (ou por ano, nos feriados). Os degraus continuam sendo os
// troféus de sempre, com os mesmos ids: agrupar é só apresentação,
// o estado salvo e o destaque não mudam.
export type DegrauFamilia = {
  trofeuId: string;
  // Meta numérica do degrau quando existe (avaliações, ano).
  meta?: number;
  rotulo: string;
};

export type FamiliaConquistas = {
  id: string;
  // Nome do card. Nos feriados é o nome enigmático, nunca o feriado.
  nome: string;
  descricao: string;
  tipo: "escada" | "colecao" | "feriado";
  oculto?: boolean;
  // Unidade da contagem da escada, para o "faltam X ...".
  unidade?: string;
  degraus: DegrauFamilia[];
};

export const familiasConquistas: FamiliaConquistas[] = [
  {
    id: "familia-avaliacoes",
    nome: "Escada de avaliações",
    descricao:
      "Avalie linhas e paradas diferentes e suba degrau por degrau. Contam até 5 alvos novos por dia.",
    tipo: "escada",
    unidade: "avaliações em alvos diferentes",
    degraus: [
      { trofeuId: "primeira-parada", meta: 1, rotulo: "1 alvo diferente" },
      { trofeuId: "olho-vivo", meta: 5, rotulo: "5 alvos diferentes" },
      { trofeuId: "fiscal-de-linha", meta: 10, rotulo: "10 alvos diferentes" },
      { trofeuId: "arquivo-vivo", meta: 25, rotulo: "25 alvos diferentes" },
      { trofeuId: "cronista-do-ponto", meta: 50, rotulo: "50 alvos diferentes" },
      { trofeuId: "lenda-das-avaliações", meta: 100, rotulo: "100 alvos diferentes" },
    ],
  },
  {
    id: "familia-modais",
    nome: "Todos os caminhos",
    descricao:
      "Avalie pelo menos um alvo de cada modal: ônibus, BRT, trem, VLT, metrô e barcas.",
    tipo: "colecao",
    unidade: "modais avaliados",
    degraus: [
      { trofeuId: "de-busao", rotulo: "Ônibus" },
      { trofeuId: "na-faixa-exclusiva", rotulo: "BRT" },
      { trofeuId: "nos-trilhos", rotulo: "Trem" },
      { trofeuId: "no-trilho-do-centro", rotulo: "VLT" },
      { trofeuId: "debaixo-da-terra", rotulo: "Metrô" },
      { trofeuId: "do-outro-lado-da-baia", rotulo: "Barcas" },
      { trofeuId: "todos-os-caminhos", rotulo: "Seis modais completos" },
    ],
  },
  // Um card por feriado, com os anos dentro como degraus.
  ...FERIADOS.map(
    (f): FamiliaConquistas => ({
      id: `familia-feriado-${f.chave}`,
      nome: f.nomeEnigmatico,
      descricao: f.pista,
      tipo: "feriado",
      oculto: true,
      unidade: "anos conquistados",
      degraus: Array.from({ length: 10 }, (_, i) => {
        const ano = 2026 + i;
        return {
          trofeuId: `feriado-${f.chave}-${ano}`,
          meta: ano,
          rotulo: `${ano}`,
        };
      }),
    }),
  ),
];

export const trofeuPorId = new Map(trofeus.map((t) => [t.id, t]));

// Troféu que pertence a uma família não ganha card próprio na grade.
export const familiaDoTrofeu = new Map<string, FamiliaConquistas>(
  familiasConquistas.flatMap((familia) =>
    familia.degraus.map((d) => [d.trofeuId, familia] as const),
  ),
);

// Faixa visual da celebracao enquanto a raridade real ainda mede:
// pelo XP do trofeu, com oculta sempre tratada a parte na tela.
export type Raridade = "comum" | "incomum" | "raro" | "epico" | "lendario" | "oculto";

// Escada de raridade (borda do pin): comum branco, incomum verde,
// raro azul, epico roxo, lendario dourado; oculta com degrade animado.
export function raridadeTrofeu(trofeu: Trofeu): Raridade {
  if (trofeu.oculto) return "oculto";
  if (trofeu.xp >= 400) return "lendario";
  if (trofeu.xp >= 200) return "epico";
  if (trofeu.xp >= 80) return "raro";
  if (trofeu.xp >= 30) return "incomum";
  return "comum";
}

export function faixaCelebracao(trofeu: Trofeu): {
  rotulo: string;
  cor: string;
} {
  switch (raridadeTrofeu(trofeu)) {
    case "oculto": return { rotulo: "Conquista oculta", cor: "#7C3AED" };
    case "lendario": return { rotulo: "Conquista lendária", cor: "#B48200" };
    case "epico": return { rotulo: "Conquista épica", cor: "#7C3AED" };
    case "raro": return { rotulo: "Conquista rara", cor: "#2563EB" };
    case "incomum": return { rotulo: "Conquista incomum", cor: "#15803D" };
    default: return { rotulo: "Conquista desbloqueada", cor: "#6B7280" };
  }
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
