export type NomeTema = "claro" | "escuro";

export interface CoresTema {
  fundoApp: string;
  fundoPainel: string;
  fundoCard: string;
  fundoInput: string;
  fundoNav: string;
  bordaNav: string;
  fundoSecundario: string;
  fundoPrimario: string;
  fundoPrimarioSuave: string;
  textoPrimario: string;
  textoSecundario: string;
  textoInverso: string;
  textoDestaque: string;
  textoSobrePrimario: string;
  iconePrimario: string;
  iconeSecundario: string;
  borda: string;
  bordaSuave: string;
  sombra: string;
  overlay: string;
  perigo: string;
  sucesso: string;
}

export interface TemaAplicacao {
  nome: NomeTema;
  cores: CoresTema;
}

// Tema claro: texto/icone usam ambar escuro legivel; o amarelo da
// marca fica nos fundos (fundoPrimario) e no tema escuro.
export const temas: Record<NomeTema, TemaAplicacao> = {
  claro: {
    nome: "claro",
    cores: {
      fundoApp: "#F2F4F7",
      fundoPainel: "#FFFFFF",
      fundoCard: "#FFFFFF",
      fundoInput: "rgba(255,255,255,0.8)",
      fundoNav: "rgba(255,255,255,1)",
      bordaNav: "rgba(0,0,0,0.1)",
      fundoSecundario: "#E4E4E4",
      fundoPrimario: "#FFC107",
      fundoPrimarioSuave: "rgba(255, 193, 7, 0.6)",
      textoPrimario: "#1E1E1E",
      textoSecundario: "#5F6368",
      textoInverso: "#F2F4F7",
      textoDestaque: "#7A5200",
      textoSobrePrimario: "#1E1E1E",
      iconePrimario: "#8A5F00",
      iconeSecundario: "#5F6368",
      borda: "#DEDEDE",
      bordaSuave: "#E4E4E4",
      sombra: "#000000",
      overlay: "rgba(0, 0, 0, 0.18)",
      perigo: "#C81E1E",
      sucesso: "#027A0D",
    },
  },
  escuro: {
    nome: "escuro",
    cores: {
      fundoApp: "#111315",
      fundoPainel: "#1A1D21",
      fundoCard: "#1E1E1E",
      fundoInput: "rgba(36,38,43,0.8)",
      fundoNav: "rgba(30, 30, 30, 1)",
      bordaNav: "rgba(255,255,255,0.1)",
      fundoSecundario: "#2C3036",
      fundoPrimarioSuave: "rgba(255, 193, 7, 0.5)",
      fundoPrimario: "#FFC107",
      textoPrimario: "#F2F4F7",
      textoSecundario: "#B2BAC2",
      textoInverso: "#1E1E1E",
      textoDestaque: "#FFC107",
      textoSobrePrimario: "#1E1E1E",
      iconePrimario: "#FFC107",
      iconeSecundario: "#D0D6DC",
      borda: "#343A40",
      bordaSuave: "#2A2F35",
      sombra: "#000000",
      overlay: "rgba(0, 0, 0, 0.45)",
      perigo: "#F87171",
      sucesso: "#22C55E",
    },
  },
};

// Fundo da abertura enquanto a preferencia salva ainda nao carregou: segue o
// esquema do sistema, igual ao splash nativo, para nao piscar claro no escuro.
export function fundoAbertura(
  temaAtual: NomeTema,
  carregandoTema: boolean,
  esquemaSistema: string | null | undefined,
): string {
  const nome = carregandoTema
    ? esquemaSistema === "dark"
      ? "escuro"
      : "claro"
    : temaAtual;
  return temas[nome].cores.fundoApp;
}
