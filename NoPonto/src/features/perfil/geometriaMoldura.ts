// Geometria padrao exata das artes do site (catalogo v6).
//
// Canvas quadrado de 768x768, centro em 384,384: o disco do
// avatar/insignia e a abertura da moldura (perfil e conquista)
// medem 450px de diametro, ou seja 450/768 = 0,5859375 da caixa,
// centrados em 0,5/0,5. Fora do disco a arte e transparente.
//
// Encaixe, sem zoom de respiro e sem recorte extra: avatar/
// insignia e moldura sao desenhados na MESMA caixa quadrada, com
// o mesmo tamanho e o mesmo centro, avatar atras e moldura por
// cima. O disco de 450 cai exatamente na abertura de 450.
//
// Quando o catalogo sincronizado traz `geometriaPadrao`, ela e
// lida e passada para ca (ver catalogoPrateleira e
// prateleiraAparelho); sem ela, vale o padrao v6 embutido abaixo,
// que e o mesmo numero. A reserva local embutida nao segue o
// canvas do site (cena cheia no quadrado), entao ela entra
// recortada no disco visivel, do mesmo diametro final.

import type { GeometriaPadraoPrateleira } from "@/src/features/prateleira/catalogoPrateleira";

export type { GeometriaPadraoPrateleira };

/** Padrao do catalogo v6, usado ate a prateleira sincronizar. */
export const GEOMETRIA_PADRAO_V6: GeometriaPadraoPrateleira = {
  canvasQuadrado: 768,
  centroX: 384,
  centroY: 384,
  diametroAbertura: 450,
  diametroDisco: 450,
  diametroDiscoBanner: 708,
  fracaoAbertura: 450 / 768,
  fracaoDisco: 450 / 768,
  fracaoCentroX: 0.5,
  fracaoCentroY: 0.5,
  fracaoDiscoBanner: 708 / 768,
};

export const GEOMETRIA_MOLDURA = {
  // Diametro do circulo do meio em relacao a caixa da moldura:
  // 450/768 do catalogo v6, nao mais os 60% estimados da v5.
  abertura: GEOMETRIA_PADRAO_V6.fracaoAbertura,
  disco: GEOMETRIA_PADRAO_V6.fracaoDisco,
  // Centro do circulo do meio: meio exato da caixa, nos dois eixos.
  centroX: 0.5,
  centroY: 0.5,
  // Caixa externa da borda de perfil em relacao ao tamanho
  // pedido do avatar (o layout das telas ja reserva esse espaco).
  externoAvatar: 1.34,
} as const;

export type EncaixeCirculo = {
  /** Diametro visivel do circulo do meio, em dp. */
  diametro: number;
  /** Lado da caixa da imagem: a caixa inteira se do site. */
  ladoImagem: number;
  /** Posicao da imagem dentro da caixa da moldura. */
  esquerda: number;
  topo: number;
  /** true quando a arte do site ja vem em disco: nao recortar. */
  semRecorte: boolean;
};

/**
 * Encaixe da imagem (avatar ou insignia) dentro da caixa da
 * moldura. Arte do site: mesma caixa quadrada da moldura, mesmo
 * tamanho e mesmo centro, sem recorte extra (o disco de 450 ja
 * casa com a abertura de 450). Reserva local: cena cheia
 * recortada no disco visivel, no mesmo centro.
 */
export function encaixeCirculoMoldura(
  caixaMoldura: number,
  sincronizada: boolean,
  geometria: GeometriaPadraoPrateleira = GEOMETRIA_PADRAO_V6,
): EncaixeCirculo {
  const diametro = caixaMoldura * geometria.fracaoAbertura;
  if (sincronizada) {
    return {
      diametro,
      ladoImagem: caixaMoldura,
      esquerda: 0,
      topo: 0,
      semRecorte: true,
    };
  }
  return {
    diametro,
    ladoImagem: diametro,
    esquerda: caixaMoldura * geometria.fracaoCentroX - diametro / 2,
    topo: caixaMoldura * geometria.fracaoCentroY - diametro / 2,
    semRecorte: false,
  };
}

/**
 * Encaixe do avatar solto (sem moldura) num circulo de diametro
 * fixo. Arte do site: a caixa da imagem e maior que o disco
 * (disco = 450/768 da caixa), centrada e sem recorte, porque fora
 * do disco ela e transparente; assim o disco visivel mede
 * exatamente o diametro pedido. Reserva local: imagem no
 * diametro, recortada redonda por quem desenha.
 */
export function encaixeAvatarSolto(
  diametro: number,
  sincronizada: boolean,
  geometria: GeometriaPadraoPrateleira = GEOMETRIA_PADRAO_V6,
): { ladoImagem: number; deslocamento: number; semRecorte: boolean } {
  const ladoImagem = sincronizada
    ? diametro / geometria.fracaoDisco
    : diametro;
  return {
    ladoImagem,
    deslocamento: (diametro - ladoImagem) / 2,
    semRecorte: sincronizada,
  };
}

/**
 * Mesmo encaixe para a cena circular do banner do perfil: no
 * catalogo v6 o disco do banner mede 708px no canvas de 768,
 * centrado em 384,384, transparente fora dele.
 */
export function encaixeBanner(
  diametro: number,
  sincronizada: boolean,
  geometria: GeometriaPadraoPrateleira = GEOMETRIA_PADRAO_V6,
): { ladoImagem: number; deslocamento: number; semRecorte: boolean } {
  const ladoImagem = sincronizada
    ? diametro / geometria.fracaoDiscoBanner
    : diametro;
  return {
    ladoImagem,
    deslocamento: (diametro - ladoImagem) / 2,
    semRecorte: sincronizada,
  };
}
