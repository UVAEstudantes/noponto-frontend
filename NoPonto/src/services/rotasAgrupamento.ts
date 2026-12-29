import type { PernaRota, RotaPlanejada } from "./rotasApi";

// Agrupamento das opcoes de rota e nomes legiveis das linhas.
// Opcoes que diferem so pela linha de uma perna (mesmo embarque,
// desembarque, troca, modal e valor, tempos parecidos) viram um
// card so, com as linhas como alternativas. Qualquer diferenca de
// ponto, valor, troca, modal ou tempo relevante separa os cards.

// "TREM-SANTA-CRUZ" -> "Trem Santa Cruz", "METRO-LINHA-1" ->
// "Metro Linha 1" (com acento), "BRT-22" -> "BRT 22". Codigo comum
// de onibus ("838", "SV866") fica como esta. So apresentacao: o
// codigo enviado ao backend nao muda.
const PREFIXOS_MODAL: Record<string, string> = {
  TREM: "Trem", METRO: "Metrô", BRT: "BRT", VLT: "VLT",
  BARCA: "Barca", ONIBUS: "Ônibus",
};
const tituloPalavra = (palavra: string) =>
  palavra.length <= 2 && !/^\d+$/.test(palavra)
    ? palavra.toLowerCase()
    : palavra.charAt(0).toUpperCase() + palavra.slice(1).toLowerCase();

export function nomeLinhaLegivel(codigo?: string | null): string {
  const bruto = (codigo ?? "").trim();
  if (!bruto) return "Trecho";
  if (!bruto.includes("-") && !bruto.includes("_")) return bruto;
  const partes = bruto.split(/[-_]+/).filter(Boolean);
  const prefixo = PREFIXOS_MODAL[partes[0].toUpperCase()];
  if (!prefixo) return bruto;
  const resto = partes.slice(1).map((parte, i) =>
    i === 0 && /^(LINHA|RAMAL)$/i.test(parte) ? tituloPalavra(parte)
      : /^\d+$/.test(parte) ? parte : tituloPalavra(parte));
  return [prefixo, ...resto].join(" ");
}

export interface AlternativaRota {
  rota: RotaPlanejada;
  indice: number;
  // Minutos estimados ate o veiculo chegar ao embarque da perna que
  // muda; null quando nao ha tempo real para aquela linha.
  proximidadeMinutos: number | null;
}
export interface GrupoRotas {
  chave: string;
  // Indice da perna cuja linha muda entre as alternativas (-1 se
  // o grupo tem uma opcao so).
  pernaVariavel: number;
  alternativas: AlternativaRota[];
}

const normalizar = (texto?: string | null) => (texto ?? "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();
const pontoChave = (ponto?: { id?: string | null; paradaId?: string | null;
  nome?: string | null; latitude?: number | null; longitude?: number | null } | null) => {
  if (!ponto) return "";
  const id = ponto.id ?? ponto.paradaId;
  if (id) return `id:${id}`;
  const coord = ponto.latitude != null && ponto.longitude != null
    ? `@${ponto.latitude.toFixed(4)},${ponto.longitude.toFixed(4)}` : "";
  return `${normalizar(ponto.nome)}${coord}`;
};
const perto = (a?: number | null, b?: number | null, tolerancia: number) =>
  a == null || b == null || Math.abs(a - b) <= tolerancia;

// Indices das pernas em que as duas rotas usam linhas diferentes,
// ou null quando nao sao a mesma rota com linha trocada.
function pernasDiferentes(a: RotaPlanejada, b: RotaPlanejada): number[] | null {
  const pernasA = a.pernas ?? [], pernasB = b.pernas ?? [];
  if (!pernasA.length || pernasA.length !== pernasB.length) return null;
  if ((a.baldeacoes ?? pernasA.length - 1) !== (b.baldeacoes ?? pernasB.length - 1)) return null;
  // Valor diferente e outra rota para quem paga: nao agrupa.
  if (!perto(a.tarifa, b.tarifa, 0.01) || a.tarifa == null || b.tarifa == null) {
    if (a.tarifa != null || b.tarifa != null) return null;
  }
  // Tempo de viagem/caminhada muito diferente separa. A espera nao:
  // ela e justamente o que diferencia as linhas equivalentes e
  // decide qual e a principal, entao compara o total sem espera.
  const semEspera = (r: RotaPlanejada) => r.tempoTotalMinutos == null ? null
    : r.tempoTotalMinutos - (r.tempoEsperaMinutos ?? 0);
  const tempoRef = Math.max(semEspera(a) ?? 0, semEspera(b) ?? 0);
  if (!perto(semEspera(a), semEspera(b), Math.max(5, tempoRef * 0.15))) return null;
  if (!perto(a.tempoCaminhadaMinutos, b.tempoCaminhadaMinutos, 3)) return null;
  const diferentes: number[] = [];
  for (let i = 0; i < pernasA.length; i++) {
    const pa = pernasA[i], pb = pernasB[i];
    if ((pa.modal ?? "") !== (pb.modal ?? "")) return null;
    if (pontoChave(pa.embarque) !== pontoChave(pb.embarque)) return null;
    if (pontoChave(pa.desembarque) !== pontoChave(pb.desembarque)) return null;
    if (!perto(pa.tarifa, pb.tarifa, 0.01)) return null;
    if (!perto(pa.tempoViagemMinutos, pb.tempoViagemMinutos, 6)) return null;
    if ((pa.linhaCodigo ?? "") !== (pb.linhaCodigo ?? "")) diferentes.push(i);
    else if (normalizar(pa.sentidoNome) !== normalizar(pb.sentidoNome)) return null;
  }
  return diferentes;
}

const esperaDaPerna = (rota: RotaPlanejada, perna: number) =>
  rota.pernas?.[perna]?.tempoEsperaMinutos ?? rota.tempoEsperaMinutos
  ?? rota.tempoTotalMinutos ?? Number.POSITIVE_INFINITY;

// proximidades: chave `${indiceDaRota}` -> minutos do veiculo mais
// perto do embarque (tempo real). Sem tempo real, ordena pela
// espera estimada e depois pelo tempo total.
export function agruparRotas(rotas: RotaPlanejada[],
  proximidades?: Record<string, number>): GrupoRotas[] {
  const grupos: GrupoRotas[] = [];
  rotas.forEach((rota, indice) => {
    let destino: GrupoRotas | null = null;
    for (const grupo of grupos) {
      const representante = grupo.alternativas[0].rota;
      const diferentes = pernasDiferentes(representante, rota);
      if (!diferentes || diferentes.length !== 1) continue;
      if (grupo.pernaVariavel !== -1 && grupo.pernaVariavel !== diferentes[0]) continue;
      // Mesma linha repetida no grupo nao e alternativa nova.
      const codigo = rota.pernas?.[diferentes[0]]?.linhaCodigo ?? "";
      if (grupo.alternativas.some((alt) =>
        (alt.rota.pernas?.[diferentes[0]]?.linhaCodigo ?? "") === codigo)) continue;
      grupo.pernaVariavel = diferentes[0];
      destino = grupo;
      break;
    }
    const alternativa: AlternativaRota = { rota, indice,
      proximidadeMinutos: proximidades?.[String(indice)] ?? null };
    if (destino) destino.alternativas.push(alternativa);
    else grupos.push({ chave: `grupo-${indice}`, pernaVariavel: -1,
      alternativas: [alternativa] });
  });
  for (const grupo of grupos) {
    if (grupo.alternativas.length < 2) continue;
    grupo.alternativas.sort((a, b) => {
      const pa = a.proximidadeMinutos, pb = b.proximidadeMinutos;
      if (pa != null && pb != null && pa !== pb) return pa - pb;
      if (pa != null && pb == null) return -1;
      if (pa == null && pb != null) return 1;
      const espera = esperaDaPerna(a.rota, grupo.pernaVariavel)
        - esperaDaPerna(b.rota, grupo.pernaVariavel);
      if (espera) return espera;
      return (a.rota.tempoTotalMinutos ?? Number.POSITIVE_INFINITY)
        - (b.rota.tempoTotalMinutos ?? Number.POSITIVE_INFINITY);
    });
  }
  return grupos;
}

export interface VeiculoProximidade {
  latitude?: number | string | null;
  longitude?: number | string | null;
  direcao?: number | string | null;
  velocidade?: number | string | null;
}

// Minutos estimados ate o veiculo mais perto chegar ao embarque,
// seguindo o tracado da perna: projeta veiculo e embarque na
// geometria e mede o que falta percorrer. Veiculo que ja passou do
// embarque, longe do tracado ou no sentido contrario nao conta.
export function proximidadeAoEmbarque(perna: PernaRota,
  veiculos: VeiculoProximidade[]): number | null {
  const embarque = perna.embarque;
  if (!embarque || embarque.latitude == null || embarque.longitude == null) return null;
  const geo = (perna.geometria ?? []).filter((p) =>
    Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  const kx = 111320 * Math.cos(embarque.latitude * Math.PI / 180), ky = 110540;
  const paraMetros = (lat: number, lng: number) =>
    ({ x: (lng - embarque.longitude!) * kx, y: (lat - embarque.latitude!) * ky });
  // Posicao do embarque ao longo do tracado (0 = embarque mesmo
  // quando nao ha geometria: ai vale a distancia reta).
  const projetar = (lat: number, lng: number) => {
    const alvo = paraMetros(lat, lng);
    if (geo.length < 2) return { posicao: 0, distancia: Math.hypot(alvo.x, alvo.y), rumo: null as number | null };
    let acumulado = 0, melhor = { posicao: 0, distancia: Number.POSITIVE_INFINITY, rumo: null as number | null };
    for (let i = 0; i < geo.length - 1; i++) {
      const a = paraMetros(geo[i].latitude, geo[i].longitude);
      const b = paraMetros(geo[i + 1].latitude, geo[i + 1].longitude);
      const dx = b.x - a.x, dy = b.y - a.y, comp = Math.hypot(dx, dy);
      if (!comp) continue;
      const t = Math.max(0, Math.min(1, ((alvo.x - a.x) * dx + (alvo.y - a.y) * dy) / (comp * comp)));
      const distancia = Math.hypot(alvo.x - (a.x + dx * t), alvo.y - (a.y + dy * t));
      if (distancia < melhor.distancia) {
        melhor = { posicao: acumulado + comp * t, distancia,
          rumo: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360 };
      }
      acumulado += comp;
    }
    return melhor;
  };
  const posEmbarque = projetar(embarque.latitude, embarque.longitude).posicao;
  let melhorMinutos: number | null = null;
  for (const veiculo of veiculos) {
    const lat = Number(veiculo.latitude), lng = Number(veiculo.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const proj = projetar(lat, lng);
    if (geo.length >= 2 && proj.distancia > 450) continue;
    const faltaMetros = geo.length >= 2 ? posEmbarque - proj.posicao : proj.distancia;
    if (faltaMetros < -150) continue;
    const rumo = Number(veiculo.direcao);
    if (proj.rumo != null && Number.isFinite(rumo)) {
      const diferenca = Math.abs(((rumo - proj.rumo + 540) % 360) - 180);
      if (diferenca > 75) continue;
    }
    const velocidade = Number(veiculo.velocidade);
    const kmh = Number.isFinite(velocidade) && velocidade >= 5 && velocidade <= 80
      ? velocidade : 18;
    const minutos = Math.max(0, faltaMetros) / (kmh * 1000 / 60);
    if (melhorMinutos == null || minutos < melhorMinutos) melhorMinutos = minutos;
  }
  return melhorMinutos;
}
