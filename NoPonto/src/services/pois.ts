// Pontos de interesse da tela da linha: contrato novo do backend
// (GET /pois/por-padrao-versao/{id}). Ligado no build de
// desenvolvimento (APK dev da develop, para teste no aparelho) e
// desligado em producao ate liberacao separada; a variavel
// EXPO_PUBLIC_POIS_LINHA_ENABLED forca o estado em qualquer build.
// Com a flag desligada a tela nem chama o endpoint.
export const POIS_LINHA_ENABLED =
  process.env.EXPO_PUBLIC_POIS_LINHA_ENABLED === "true" ||
  (process.env.EXPO_PUBLIC_POIS_LINHA_ENABLED !== "false" &&
    typeof __DEV__ !== "undefined" &&
    __DEV__ === true);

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

// Trem, metro, VLT e barcas param em estacao; onibus e BRT, em parada. So o
// rotulo da tela muda: a busca de POIs vale para qualquer modal.
export function rotuloParadaModal(
  modal: string | null | undefined,
): "estação" | "parada" {
  const valor = (modal ?? "").trim().toLowerCase();
  return valor === "trem" || valor === "metro" || valor === "vlt" || valor === "barca" || valor === "barcas"
    ? "estação"
    : "parada";
}

// Grupos de apresentacao: o filtro da tela e por tipo de destino,
// nao por codigo solto. Saude junta hospital, UPA/clinica e farmacia
// na mesma cor; hospital e clinica/UPA usam o mesmo icone.
export const GRUPOS_POI = [
  {
    grupo: "saude",
    rotulo: "Saúde",
    categorias: ["hospital", "clinica_upa", "farmacia"],
    fundo: "#fee2e2",
    texto: "#b91c1c",
  },
  {
    grupo: "transporte",
    rotulo: "Transporte",
    categorias: ["terminal", "estacao"],
    fundo: "#dbeafe",
    texto: "#1d4ed8",
  },
  {
    grupo: "compras",
    rotulo: "Compras",
    categorias: ["shopping", "supermercado", "mercado_feira"],
    fundo: "#fef3c7",
    texto: "#b45309",
  },
  {
    grupo: "educacao",
    rotulo: "Educação",
    categorias: ["universidade", "faculdade", "escola"],
    fundo: "#ede9fe",
    texto: "#6d28d9",
  },
  {
    grupo: "lazer",
    rotulo: "Lazer",
    categorias: ["estadio", "parque", "atracao", "marco"],
    fundo: "#dcfce7",
    texto: "#15803d",
  },
  {
    grupo: "servicos",
    rotulo: "Serviços",
    categorias: ["banco", "correios"],
    fundo: "#e0f2fe",
    texto: "#0369a1",
  },
] as const;

export type GrupoPoi = (typeof GRUPOS_POI)[number]["grupo"];

const GRUPO_POR_CATEGORIA = new Map<string, (typeof GRUPOS_POI)[number]>(
  GRUPOS_POI.flatMap((grupo) =>
    grupo.categorias.map((categoria) => [categoria, grupo] as const),
  ),
);

export function grupoDaCategoria(categoria: string): GrupoPoi | null {
  return GRUPO_POR_CATEGORIA.get(categoria)?.grupo ?? null;
}

export function corGrupoCategoria(categoria: string): {
  fundo: string;
  texto: string;
} {
  const grupo = GRUPO_POR_CATEGORIA.get(categoria);
  return grupo
    ? { fundo: grupo.fundo, texto: grupo.texto }
    : { fundo: "#f3f4f6", texto: "#6b7280" };
}

export function iconeWebCategoria(categoria: string): string {
  // Hospital, UPA e clinica sao o mesmo destino para quem desce do
  // onibus: mesmo icone no mapa e na lista.
  if (categoria === "hospital" || categoria === "clinica_upa") {
    return "hospital";
  }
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

export interface GrupoPresente {
  grupo: GrupoPoi;
  rotulo: string;
  quantidade: number;
}

// Filtro por tipo so oferece grupo que existe nesta linha.
export function gruposPresentes(pois: readonly PoiLinha[]): GrupoPresente[] {
  const quantidades = new Map<string, number>();
  for (const poi of pois) {
    const grupo = grupoDaCategoria(poi.categoria);
    if (grupo) quantidades.set(grupo, (quantidades.get(grupo) ?? 0) + 1);
  }
  return GRUPOS_POI.filter((grupo) => quantidades.has(grupo.grupo)).map(
    (grupo) => ({
      grupo: grupo.grupo,
      rotulo: grupo.rotulo,
      quantidade: quantidades.get(grupo.grupo) ?? 0,
    }),
  );
}

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Busca dentro da linha: nome do POI, da parada de descida e o tipo,
// sem exigir acento. Grupo e destaque combinam com a busca.
export function buscarPois(
  pois: readonly PoiLinha[],
  opcoes: {
    termo?: string;
    grupo?: GrupoPoi | null;
    somenteDestaques?: boolean;
  } = {},
): PoiLinha[] {
  const termo = normalizarTexto(opcoes.termo ?? "");
  return pois.filter((poi) => {
    if (opcoes.grupo && grupoDaCategoria(poi.categoria) !== opcoes.grupo) {
      return false;
    }
    if (opcoes.somenteDestaques && !poi.destaque) return false;
    if (!termo) return true;
    const alvo = normalizarTexto(
      `${poi.nome} ${poi.nomeParada} ${rotuloCategoria(poi.categoria)}`,
    );
    return termo.split(/\s+/).every((parte) => alvo.includes(parte));
  });
}

// Relevancia junta o que importa para quem vai descer: destaque e
// prioridade do cadastro primeiro, distancia da parada depois.
// Nao usa a ordem do itinerario, que tem criterio proprio.
export function pontuacaoRelevancia(poi: PoiLinha): number {
  const distancia = poi.distanciaAPeMetros ?? poi.distanciaAproximadaMetros;
  return (
    (poi.destaque ? 0 : 10000) +
    Math.max(poi.prioridade - 1, 0) * 3000 +
    Math.min(distancia, 2000)
  );
}

export type CriterioPois = "relevancia" | "itinerario" | "distancia";

export function ordenarPoisPor(
  pois: readonly PoiLinha[],
  criterio: CriterioPois,
): PoiLinha[] {
  if (criterio === "itinerario") return ordenarPois(pois);
  if (criterio === "distancia") {
    return [...pois].sort(
      (a, b) =>
        (a.distanciaAPeMetros ?? a.distanciaAproximadaMetros) -
          (b.distanciaAPeMetros ?? b.distanciaAproximadaMetros) ||
        a.ordemParada - b.ordemParada ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }
  return [...pois].sort(
    (a, b) =>
      pontuacaoRelevancia(a) - pontuacaoRelevancia(b) ||
      a.ordemParada - b.ordemParada ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

// Paginacao local: a lista ja vem inteira do sentido, a tela mostra
// uma pagina por vez para nao poluir o painel da linha.
export const POIS_POR_PAGINA = 8;

export function paginarPois(
  pois: readonly PoiLinha[],
  paginas: number,
  porPagina: number = POIS_POR_PAGINA,
): { exibidos: PoiLinha[]; total: number; temMais: boolean } {
  const limite = Math.max(paginas, 1) * porPagina;
  return {
    exibidos: pois.slice(0, limite),
    total: pois.length,
    temMais: pois.length > limite,
  };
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

// Escopo da lista e do mapa: a linha inteira ou so os lugares cuja
// melhor descida e a parada observada. Sem parada, nao inventa filtro.
export type EscopoPois = "linha" | "parada";

export function filtrarPoisPorEscopo(
  pois: readonly PoiLinha[],
  escopo: EscopoPois,
  paradaId: string | null | undefined,
): PoiLinha[] {
  if (escopo !== "parada" || !paradaId) return [...pois];
  return pois.filter((poi) => poi.paradaId === paradaId);
}
