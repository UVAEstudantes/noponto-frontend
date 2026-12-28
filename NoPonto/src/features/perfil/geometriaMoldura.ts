// Regra unica de tamanho do circulo do meio das molduras.
//
// Vale para avatar com borda de perfil e para insignia dentro da
// moldura de conquista, em qualquer tela (perfil, editar perfil,
// grade de conquistas, toast de celebracao e card de compartilhar):
// o circulo visivel do meio mede sempre 60% da caixa da moldura,
// centrado em 47,5% da altura da caixa. Antes cada lugar tinha um
// numero (0,60 no perfil, 0,555 na conquista, 0,644 e 0,746 no
// card) e o avatar vazava da moldura no card e ficava quadrado no
// seletor.
//
// A arte sincronizada do site (prateleira) vem com respiro
// transparente: a cena circular mede 86,5% do canvas do avatar e
// da insignia (medido no catalogo v5: avatar 296px com cena de
// 256px, insignia 222px com cena de 192px) e 80,7% no banner
// (890px com cena de 718px). No avatar do site o respiro e um
// quadrado com cantos pretos em volta da cena; sem compensar, o
// canto preto aparece dentro do recorte redondo. Por isso a
// imagem sincronizada entra ampliada por 1/respiro e recortada
// no circulo exato do meio: a cena preenche o circulo, sem canto
// quadrado e sem fundo vazando. A reserva local embutida ja e a
// cena cheia no canvas, entao entra sem ampliacao, no mesmo
// circulo visivel. Tamanho visivel nao muda com a origem.

export const GEOMETRIA_MOLDURA = {
  // Diametro do circulo do meio em relacao a caixa da moldura.
  abertura: 0.6,
  // Centro do circulo do meio em relacao a altura da caixa.
  centroY: 0.475,
  // Caixa externa da borda de perfil em relacao ao tamanho
  // pedido do avatar (o layout das telas ja reserva esse espaco).
  externoAvatar: 1.34,
  // Fracao do canvas que a cena circular ocupa na arte do site.
  respiroArteSite: 0.865,
  respiroBannerSite: 0.807,
} as const;

export type EncaixeCirculo = {
  /** Diametro visivel do circulo do meio, em dp. */
  diametro: number;
  /** Lado da caixa da imagem (maior que o circulo se do site). */
  ladoImagem: number;
  /** Posicao da imagem dentro da caixa da moldura. */
  esquerda: number;
  topo: number;
};

/**
 * Encaixe da imagem (avatar ou insignia) dentro da caixa da
 * moldura: circulo do meio sempre do mesmo tamanho, imagem
 * centrada nele e recortada por quem desenha (borderRadius ou
 * clipPath com `diametro`).
 */
export function encaixeCirculoMoldura(
  caixaMoldura: number,
  sincronizada: boolean,
): EncaixeCirculo {
  const diametro = caixaMoldura * GEOMETRIA_MOLDURA.abertura;
  const ladoImagem = sincronizada
    ? diametro / GEOMETRIA_MOLDURA.respiroArteSite
    : diametro;
  return {
    diametro,
    ladoImagem,
    esquerda: (caixaMoldura - ladoImagem) / 2,
    topo: caixaMoldura * GEOMETRIA_MOLDURA.centroY - ladoImagem / 2,
  };
}

/**
 * Encaixe do avatar solto (sem moldura) num circulo de diametro
 * fixo: mesma compensacao do respiro do site, para o avatar ser
 * redondo e do mesmo tamanho no seletor, nos comentarios e na
 * barra, venha a arte do site ou da reserva local.
 */
export function encaixeAvatarSolto(
  diametro: number,
  sincronizada: boolean,
): { ladoImagem: number; deslocamento: number } {
  const ladoImagem = sincronizada
    ? diametro / GEOMETRIA_MOLDURA.respiroArteSite
    : diametro;
  return { ladoImagem, deslocamento: (diametro - ladoImagem) / 2 };
}

/** Mesmo encaixe para a cena circular do banner do perfil. */
export function encaixeBanner(
  diametro: number,
  sincronizada: boolean,
): { ladoImagem: number; deslocamento: number } {
  const ladoImagem = sincronizada
    ? diametro / GEOMETRIA_MOLDURA.respiroBannerSite
    : diametro;
  return { ladoImagem, deslocamento: (diametro - ladoImagem) / 2 };
}
