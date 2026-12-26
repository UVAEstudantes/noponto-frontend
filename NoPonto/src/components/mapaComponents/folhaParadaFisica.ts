// Fisica da folha da parada: funcoes puras, sem dependencia de runtime,
// chamadas de dentro do worklet do gesto e testadas isoladas.
//
// A folha tem tres destinos estaveis: fechada (altura 0), recolhida
// (peek sobre o mapa) e expandida (detalhes e chegadas). O arrasto e
// livre entre fechada e expandida; alem dos extremos entra o
// rubber-band, com resistencia e teto, para o gesto nao parecer travado
// nem deslocar a folha sem limite.

export type DestinoFolha = "fechada" | "recolhida" | "expandida";

export interface AlturasFolha {
  recolhida: number;
  expandida: number;
}

// Janela de projecao da velocidade ao soltar: o destino e o snap mais
// perto de onde a folha estaria se o gesto continuasse por esse tempo.
// E o que faz um flick curto trocar de estado sem precisar arrastar
// ate a metade do caminho.
export const TEMPO_PROJECAO_S = 0.18;

// Tetos do rubber-band alem de cada extremo, em px.
export const RUBBER_ACIMA_PX = 48;
export const RUBBER_ABAIXO_PX = 32;
const RESISTENCIA_RUBBER = 0.35;

export function alturaDoDestino(destino: DestinoFolha, alturas: AlturasFolha): number {
  "worklet";
  if (destino === "expandida") return alturas.expandida;
  if (destino === "recolhida") return alturas.recolhida;
  return 0;
}

// Altura exibida durante o arrasto a partir da altura bruta do dedo.
// Dentro do intervalo util e identidade; fora, aplica resistencia.
export function alturaComRubberBand(bruta: number, alturas: AlturasFolha): number {
  "worklet";
  if (bruta > alturas.expandida) {
    const excesso = (bruta - alturas.expandida) * RESISTENCIA_RUBBER;
    return alturas.expandida + Math.min(RUBBER_ACIMA_PX, excesso);
  }
  if (bruta < 0) {
    return Math.max(-RUBBER_ABAIXO_PX, bruta * RESISTENCIA_RUBBER);
  }
  return bruta;
}

// Destino ao soltar o gesto. velocidadeY segue a convencao do gesto:
// positiva quando o dedo desce (altura diminuindo), negativa ao subir.
export function decidirDestinoFolha(
  altura: number,
  velocidadeY: number,
  alturas: AlturasFolha,
): DestinoFolha {
  "worklet";
  const projetada = altura - velocidadeY * TEMPO_PROJECAO_S;
  const destinos: DestinoFolha[] = ["fechada", "recolhida", "expandida"];
  let melhor: DestinoFolha = "recolhida";
  let menorDistancia = Infinity;
  for (const destino of destinos) {
    const distancia = Math.abs(projetada - alturaDoDestino(destino, alturas));
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      melhor = destino;
    }
  }
  return melhor;
}

// Filtro de linha da folha: tocar no chip de uma linha mostra so os
// proximos dela; tocar de novo limpa. Casa por linhaId ou pelo codigo
// normalizado, porque chegada e presenca fisica nem sempre trazem os
// dois (SV866 e 866 sao codigos diferentes e nao se confundem).
export interface FiltroLinhaFolha {
  linhaId: string;
  codigo: string;
}

function normalizarCodigoFolha(codigo?: string | null): string {
  return (codigo ?? "").trim().replace(/\s+/g, "").toLocaleUpperCase("pt-BR");
}

export function correspondeFiltroLinha(
  filtro: FiltroLinhaFolha | null,
  candidatos: { linhaId?: string | null; codigo?: string | null }[],
): boolean {
  if (!filtro) return true;
  const codigoFiltro = normalizarCodigoFolha(filtro.codigo);
  return candidatos.some(
    (candidato) =>
      (filtro.linhaId && candidato.linhaId === filtro.linhaId) ||
      (codigoFiltro &&
        normalizarCodigoFolha(candidato.codigo) === codigoFiltro),
  );
}
