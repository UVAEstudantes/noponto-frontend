export type EstiloMapaId =
  | "padrao"
  | "aurora-urbana"
  | "grafite-suave"
  | "oceano-noturno"
  | "contraste-vivo";

export interface EstiloMapa {
  id: EstiloMapaId;
  nome: string;
  descricao: string;
  // Ajuste leve só no tema claro. No escuro não há filtro CSS: o mapa usa o
  // estilo Dark Matter do CARTO, sem repintar o canvas inteiro a cada frame.
  filtroLight: string;
}

export const ESTILO_MAPA_PADRAO: EstiloMapaId = "padrao";

// Estilos vetoriais reais do CARTO (tiles OSM). Trocar de tema troca o estilo
// base via setStyle; as variantes acima só diferenciam o tema claro.
export const URL_ESTILO_MAPA_CLARO =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
export const URL_ESTILO_MAPA_ESCURO =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export const estilosMapaDisponiveis: EstiloMapa[] = [
  {
    id: "padrao",
    nome: "Padrão",
    descricao: "Balanceado para leitura no claro e no escuro.",
    filtroLight: "none",
  },
  {
    id: "aurora-urbana",
    nome: "Aurora Urbana",
    descricao: "Tons frios com contraste leve para rotas e vias.",
    filtroLight: "contrast(1.04) saturate(1.07) hue-rotate(6deg)",
  },
  {
    id: "grafite-suave",
    nome: "Grafite Suave",
    descricao: "Visual discreto, ideal para foco nas linhas.",
    filtroLight: "grayscale(0.1) contrast(1.03)",
  },
  {
    id: "oceano-noturno",
    nome: "Floresta Noturna",
    descricao: "Esverdeado moderno, sem escurecer demais o mapa.",
    filtroLight: "contrast(1.02) saturate(1.1) hue-rotate(10deg)",
  },
  {
    id: "contraste-vivo",
    nome: "Contraste Vivo",
    descricao: "Destaque forte para ruas, limites e percursos.",
    filtroLight: "contrast(1.15) saturate(1.1)",
  },
];

export function validarEstiloMapa(
  estiloMapa: string | null | undefined,
): EstiloMapaId {
  if (!estiloMapa) {
    return ESTILO_MAPA_PADRAO;
  }

  const estiloValido = estilosMapaDisponiveis.find(
    (estilo) => estilo.id === estiloMapa,
  );

  return estiloValido?.id ?? ESTILO_MAPA_PADRAO;
}
