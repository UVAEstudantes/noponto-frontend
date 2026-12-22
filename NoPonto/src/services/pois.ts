// Pontos de interesse da tela da linha: contrato novo do backend
// (GET /pois/por-padrao-versao/{id}), atras de flag propria e
// desligada por padrao. Com a flag desligada a tela nem chama o
// endpoint; a logica de apresentacao fica pura e testavel aqui.
export const POIS_LINHA_ENABLED =
  process.env.EXPO_PUBLIC_POIS_LINHA_ENABLED === "true";

// Categorias fechadas, na mesma ordem e com os mesmos codigos do
// backend. Fora desta lista nao entra: posto, conveniencia e loja
// generica poluem e quase nunca sao destino de onibus.
export const CATEGORIAS_POI = [
  { categoria: "hospital", rotulo: "Hospital", iconeWeb: "hospital" },
  { categoria: "terminal", rotulo: "Terminal", iconeWeb: "bus" },
  { categoria: "estacao", rotulo: "Estação", iconeWeb: "train" },
  { categoria: "shopping", rotulo: "Shopping", iconeWeb: "shopping-bag" },
  { categoria: "universidade", rotulo: "Universidade", iconeWeb: "university" },
  { categoria: "estadio", rotulo: "Estádio", iconeWeb: "trophy" },
  { categoria: "clinica_upa", rotulo: "Clínica/UPA", iconeWeb: "stethoscope" },
  { categoria: "supermercado", rotulo: "Supermercado", iconeWeb: "shopping-cart" },
  { categoria: "farmacia", rotulo: "Farmácia", iconeWeb: "pill" },
  { categoria: "banco", rotulo: "Banco", iconeWeb: "banknote" },
  { categoria: "correios", rotulo: "Correios", iconeWeb: "mail" },
  { categoria: "faculdade", rotulo: "Faculdade", iconeWeb: "graduation-cap" },
  { categoria: "mercado_feira", rotulo: "Mercado/Feira", iconeWeb: "store" },
  { categoria: "escola", rotulo: "Escola", iconeWeb: "school" },
  { categoria: "parque", rotulo: "Parque", iconeWeb: "trees" },
  { categoria: "atracao", rotulo: "Atração", iconeWeb: "camera" },
  { categoria: "marco", rotulo: "Marco", iconeWeb: "landmark" },
] as const;

export type CategoriaPoi = (typeof CATEGORIAS_POI)[number]["categoria"];

// Item do contrato: POI ja casado com a ocorrencia da parada na
// versao do padrao, com a parada de descida e a distancia em linha
// reta, rotulada como aproximada. A distancia a pe, quando o lote
// calcular, vem ao lado sem esconder a aproximada.
export interface PoiLinha {
  poiId: string;
  nome: string;
  categoria: string;
  prioridade: number;
  destaque: boolean;
  latitude: number;
  longitude: number;
  ocorrenciaId: string;
  ordemParada: number;
  paradaId: string;
  nomeParada: string;
  distanciaAproximadaMetros: number;
  distanciaAPeMetros: number | null;
  distanciaTipo: string;
}

export interface PoisPorPadraoVersao {
  padraoVersaoId: string;
  total: number;
  truncado: boolean;
  itens: PoiLinha[];
}

export interface CategoriaPresente {
  categoria: string;
  rotulo: string;
  quantidade: number;
}

const DEFINICAO_POR_CATEGORIA = new Map<string, (typeof CATEGORIAS_POI)[number]>(
  CATEGORIAS_POI.map((definicao) => [definicao.categoria, definicao]),
);

export function rotuloCategoria(categoria: string): string {
  return DEFINICAO_POR_CATEGORIA.get(categoria)?.rotulo ?? categoria;
}

export function iconeWebCategoria(categoria: string): string {
  return DEFINICAO_POR_CATEGORIA.get(categoria)?.iconeWeb ?? "map-pin";
}

// So busca com a flag ligada e uma versao do padrao escolhida. E a
// trava que garante que, desligada, a tela nem chama o endpoint.
export function deveBuscarPois(
  habilitado: boolean,
  padraoVersaoId: string | null | undefined,
): boolean {
  return habilitado && !!padraoVersaoId;
}

function numeroFinito(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

// Resposta do servidor nao e confiavel por si: item sem identidade,
// sem coordenada valida ou fora das categorias fechadas fica de
// fora, e POI repetido fica com a parada mais perto.
export function normalizarPois(resposta: unknown): PoisPorPadraoVersao {
  const vazia: PoisPorPadraoVersao = {
    padraoVersaoId: "",
    total: 0,
    truncado: false,
    itens: [],
  };
  if (!resposta || typeof resposta !== "object") return vazia;
  const dados = resposta as Record<string, unknown>;
  if (!Array.isArray(dados.itens)) return vazia;

  const porPoi = new Map<string, PoiLinha>();
  for (const bruto of dados.itens) {
    if (!bruto || typeof bruto !== "object") continue;
    const item = bruto as Record<string, unknown>;
    if (
      typeof item.poiId !== "string" ||
      !item.poiId ||
      typeof item.nome !== "string" ||
      !item.nome.trim() ||
      typeof item.categoria !== "string" ||
      !DEFINICAO_POR_CATEGORIA.has(item.categoria) ||
      !numeroFinito(item.latitude) ||
      !numeroFinito(item.longitude) ||
      Math.abs(item.latitude) > 90 ||
      Math.abs(item.longitude) > 180 ||
      !numeroFinito(item.ordemParada) ||
      !numeroFinito(item.distanciaAproximadaMetros) ||
      item.distanciaAproximadaMetros < 0
    ) {
      continue;
    }
    const poi: PoiLinha = {
      poiId: item.poiId,
      nome: item.nome,
      categoria: item.categoria,
      prioridade: numeroFinito(item.prioridade) ? item.prioridade : 3,
      destaque: item.destaque === true,
      latitude: item.latitude,
      longitude: item.longitude,
      ocorrenciaId:
        typeof item.ocorrenciaId === "string" ? item.ocorrenciaId : "",
      ordemParada: item.ordemParada,
      paradaId: typeof item.paradaId === "string" ? item.paradaId : "",
      nomeParada: typeof item.nomeParada === "string" ? item.nomeParada : "",
      distanciaAproximadaMetros: item.distanciaAproximadaMetros,
      distanciaAPeMetros:
        numeroFinito(item.distanciaAPeMetros) && item.distanciaAPeMetros >= 0
          ? item.distanciaAPeMetros
          : null,
      distanciaTipo:
        typeof item.distanciaTipo === "string" ? item.distanciaTipo : "aproximada",
    };
    const atual = porPoi.get(poi.poiId);
    if (
      !atual ||
      poi.distanciaAproximadaMetros < atual.distanciaAproximadaMetros ||
      (poi.distanciaAproximadaMetros === atual.distanciaAproximadaMetros &&
        poi.ordemParada < atual.ordemParada)
    ) {
      porPoi.set(poi.poiId, poi);
    }
  }

  const itens = ordenarPois([...porPoi.values()]);
  return {
    padraoVersaoId:
      typeof dados.padraoVersaoId === "string" ? dados.padraoVersaoId : "",
    total: numeroFinito(dados.total) ? Math.max(dados.total, itens.length) : itens.length,
    truncado: dados.truncado === true,
    itens,
  };
}

// A lista segue o itinerario: ordem da parada de descida primeiro,
// depois prioridade e distancia, como o backend ja entrega.
export function ordenarPois(pois: readonly PoiLinha[]): PoiLinha[] {
  return [...pois].sort(
    (a, b) =>
      a.ordemParada - b.ordemParada ||
      a.prioridade - b.prioridade ||
      a.distanciaAproximadaMetros - b.distanciaAproximadaMetros ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

// Filtro so oferece categoria que existe nesta linha e neste
// sentido, na ordem da lista fechada, com a quantidade de cada uma.
export function categoriasPresentes(
  pois: readonly PoiLinha[],
): CategoriaPresente[] {
  const quantidades = new Map<string, number>();
  for (const poi of pois) {
    quantidades.set(poi.categoria, (quantidades.get(poi.categoria) ?? 0) + 1);
  }
  return CATEGORIAS_POI.filter((definicao) =>
    quantidades.has(definicao.categoria),
  ).map((definicao) => ({
    categoria: definicao.categoria,
    rotulo: definicao.rotulo,
    quantidade: quantidades.get(definicao.categoria) ?? 0,
  }));
}

export function filtrarPois(
  pois: readonly PoiLinha[],
  categoria: string | null,
): PoiLinha[] {
  const ordenados = ordenarPois(pois);
  return categoria
    ? ordenados.filter((poi) => poi.categoria === categoria)
    : ordenados;
}

// Distancia em linha reta vai sempre rotulada como aproximada; a
// distancia a pe, quando existe, e a que vale para andar.
export function formatarDistancia(poi: PoiLinha): string {
  if (poi.distanciaAPeMetros != null) {
    return `${formatarMetros(poi.distanciaAPeMetros)} a pé`;
  }
  return `~${formatarMetros(poi.distanciaAproximadaMetros)} (aprox.)`;
}

function formatarMetros(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`;
  const km = metros / 1000;
  return `${km.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}

// Linha do item e do painel: onde descer e quanto anda depois.
export function textoDescida(poi: PoiLinha): string {
  const parada = poi.nomeParada.trim();
  return parada
    ? `Desça em ${parada} · ${formatarDistancia(poi)}`
    : formatarDistancia(poi);
}

// Resumo do topo da lista: quantos pontos e o que mais aparece no
// percurso, sem prometer contagem que o teto do servidor cortou.
export function textoResumoPois(resposta: PoisPorPadraoVersao): string {
  const { itens, total, truncado } = resposta;
  if (itens.length === 0) return "";
  const presentes = categoriasPresentes(itens)
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 3)
    .map((presente) => `${presente.quantidade} ${presente.rotulo.toLowerCase()}`)
    .join(" · ");
  const contagem = truncado
    ? `${itens.length} de ${total} pontos neste sentido`
    : `${total} ${total === 1 ? "ponto" : "pontos"} neste sentido`;
  return presentes ? `${contagem} · ${presentes}` : contagem;
}
