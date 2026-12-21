// Estilos vetoriais reais do CARTO (tiles OSM). Trocar de tema troca o
// estilo base via setStyle: Voyager no claro, Dark Matter no escuro.
// Personalizacao: no claro da para trocar Voyager por Positron
// (minimalista); no escuro o CARTO so tem o Dark Matter, entao a
// interface avisa isso em vez de prometer diferenca. Rotulos e pontos
// de interesse sao camadas do estilo base e funcionam nos dois temas.
export const URL_ESTILO_MAPA_CLARO =
  "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
export const URL_ESTILO_MAPA_CLARO_MINIMALISTA =
  "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
export const URL_ESTILO_MAPA_ESCURO =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export type EstiloMapa = "padrao" | "minimalista";

export interface PreferenciasMapa {
  estilo: EstiloMapa;
  rotulos: boolean;
  pontosInteresse: boolean;
}

export const PREFERENCIAS_MAPA_PADRAO: PreferenciasMapa = {
  estilo: "padrao",
  rotulos: true,
  pontosInteresse: true,
};

export function normalizarPreferenciasMapa(valor: unknown): PreferenciasMapa {
  if (!valor || typeof valor !== "object") return { ...PREFERENCIAS_MAPA_PADRAO };
  const bruto = valor as Partial<PreferenciasMapa>;
  return {
    estilo: bruto.estilo === "minimalista" ? "minimalista" : "padrao",
    rotulos: bruto.rotulos !== false,
    pontosInteresse: bruto.pontosInteresse !== false,
  };
}
