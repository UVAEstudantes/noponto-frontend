import {
  familiasIndicadores,
  type ModalIndicador,
  type EstiloIndicador,
} from "../constants/indicadores";

/** Autossuficiente: a mesma funcao roda no app (previews) e na WebView. */
export function criarRenderizadorIndicadores(
  catalogo: typeof familiasIndicadores,
) {
  const cache = new Map<
    string,
    {
      svg: string;
      uri: string;
      largura: number;
      altura: number;
      ancoraY: number;
      orientacao: number;
    }
  >();
  return function renderizar(
    estilo: EstiloIndicador,
    modal: ModalIndicador,
    cor: string,
  ) {
    // Somente hex: cores das linhas sao selecionadas pela paleta do app.
    const color = /^#[0-9a-f]{6}$/i.test(cor)
      ? cor
      : /^#[0-9a-f]{3}$/i.test(cor)
        ? "#" +
          cor
            .slice(1)
            .split("")
            .map(function (c) {
              return c + c;
            })
            .join("")
        : "#FFC400";
    const key = estilo + ":" + modal + ":" + color.toLowerCase();
    const anterior = cache.get(key);
    if (anterior) return anterior;
    const a = catalogo[estilo].assets[modal];
    let svg = a.svg
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(
        /(<g\b[^>]*\bid="carroceria"[^>]*\bfill=")[^"]*(")/,
        "$1" + color + "$2",
      );
    // Os assets realistas usam acentos amarelos fixos em paineis/contornos.
    // Converte apenas esses acentos para tons da carroceria; vidros e lanternas ficam intactos.
    const rgb = [1, 3, 5].map(function (i) {
      return parseInt(color.slice(i, i + 2), 16);
    });
    svg = svg.replace(
      /#(?:604100|885000|ac7000|805200|a76d00|855600|6f4b00|926000)\b/gi,
      function (tom) {
        const fator =
          Math.max(
            parseInt(tom.slice(1, 3), 16),
            parseInt(tom.slice(3, 5), 16),
            parseInt(tom.slice(5, 7), 16),
          ) / 255;
        return (
          "#" +
          rgb
            .map(function (c) {
              return Math.round(c * fator)
                .toString(16)
                .padStart(2, "0");
            })
            .join("")
        );
      },
    );
    const resultado = {
      svg,
      uri: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
      largura: a.largura,
      altura: a.altura,
      ancoraY: a.ancoraY,
      orientacao: a.orientacao,
    };
    if (cache.size >= 256) cache.delete(cache.keys().next().value!);
    cache.set(key, resultado);
    return resultado;
  };
}
export const renderizarIndicador =
  criarRenderizadorIndicadores(familiasIndicadores);
