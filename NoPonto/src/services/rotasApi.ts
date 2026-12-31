import { api } from "./api";

// Contrato público das rotas (mesmo desenho do adm, sem /admin).
export type ModalRota = "onibus" | "brt" | "vlt" | "metro" | "trem" | "barca";
export const MODAIS_ROTA: { id: ModalRota; rotulo: string }[] = [
  { id: "onibus", rotulo: "Ônibus" }, { id: "brt", rotulo: "BRT" },
  { id: "vlt", rotulo: "VLT" }, { id: "metro", rotulo: "Metrô" },
  { id: "trem", rotulo: "Trem" }, { id: "barca", rotulo: "Barca" },
];
export type OrdenacaoRotas = "tempo" | "caminhada" | "valor" | "trocas";
export interface PontoRota { latitude: number; longitude: number; nome: string }
export interface LugarBusca extends PontoRota { detalhe?: string | null; tipo?: string | null }
export interface ParadaRota { id?: string | null; paradaId?: string | null; nome: string; latitude?: number | null; longitude?: number | null; ordem?: number | null }
export interface PernaRota {
  linhaCodigo?: string | null; linhaNome?: string | null;
  linhaNomeExibicao?: string | null; sentidoNome?: string | null;
  modal?: string | null; embarque?: ParadaRota | null; desembarque?: ParadaRota | null;
  paradas?: ParadaRota[]; geometria?: { latitude: number; longitude: number }[];
  // Trecho da linha antes do embarque, terminando no embarque
  // (teto ~12 km; vazio quando o embarque e o inicio da linha).
  // Serve para ver o veiculo vindo, em cinza tracejado.
  geometriaAntesEmbarque?: { latitude: number; longitude: number }[];
  // Paradas desse trecho, na ordem ate o embarque (bolinhas cinza
  // no mapa). Opcional: backend antigo nao manda e o app segue sem.
  paradasAntesEmbarque?: ParadaRota[];
  tempoViagemMinutos?: number | null; tempoEsperaMinutos?: number | null;
  distanciaViagemMetros?: number | null; tarifa?: number | null;
  // Linhas equivalentes da mesma perna (mesmo modal, embarque,
  // desembarque e tarifa), ate 6, vindas do backend.
  alternativas?: PernaRota[];
}
export interface EtapaRota {
  tipo: string; rotulo?: string | null; descricao?: string | null;
  linhaCodigo?: string | null; modal?: string | null;
  tempoMinutos?: number | null; distanciaMetros?: number | null;
  geometria?: { latitude: number; longitude: number }[];
}
export interface RotaPlanejada {
  tipo?: string | null; baldeacoes?: number | null;
  linhaCodigo?: string | null; linhaNomeExibicao?: string | null;
  tempoTotalMinutos?: number | null;
  tempoCaminhadaMinutos?: number | null; tempoEsperaMinutos?: number | null;
  tempoViagemMinutos?: number | null; distanciaCaminhadaMetros?: number | null;
  tarifa?: number | null; pernas?: PernaRota[]; etapas?: EtapaRota[];
  geometria?: { latitude: number; longitude: number }[];
}
export interface PedidoRotas {
  origem: PontoRota; destino: PontoRota; modaisPermitidos: ModalRota[];
  ordenacao: OrdenacaoRotas;
  // Filtro comum vai ate 2; cadeia de linhas forcadas longa sobe
  // ate 5 (6 linhas), valendo so quando as forcadas cobrem a rota.
  maximoBaldeacoes: number;
  linhasForcadas?: string[]; linhasPreferidas?: string[]; limite?: number;
}

export async function buscarLugares(q: string): Promise<LugarBusca[]> {
  const r = await api.get<any>("/rotas/lugares", { params: { q } });
  if (!r.ok) return [];
  const lista = Array.isArray(r.data) ? r.data : r.data?.lugares ?? r.data?.resultados ?? [];
  return lista.filter((l: any) => Number.isFinite(l?.latitude) && Number.isFinite(l?.longitude))
    .map((l: any) => ({ nome: String(l.nome ?? l.rotulo ?? "Lugar"), latitude: l.latitude,
      longitude: l.longitude, detalhe: l.detalhe ?? l.endereco ?? null, tipo: l.tipo ?? null }));
}

// Backend manda geometria como [latitude, longitude]. A ordem e
// detectada pelos intervalos do Brasil para nao inverter o par:
// inverter jogava a latitude para -43, fora do intervalo valido,
// e o desenho descartava o tracado inteiro (so veiculos apareciam).
const normPonto = (p: any) => {
  if (!Array.isArray(p)) return p;
  const [a, b] = p;
  const ehLat = (v: any) => Number.isFinite(v) && v >= -35 && v <= 6;
  const ehLng = (v: any) => Number.isFinite(v) && v >= -75 && v <= -30;
  if (ehLat(a) && ehLng(b)) return { latitude: a, longitude: b };
  if (ehLng(a) && ehLat(b)) return { latitude: b, longitude: a };
  return { latitude: a, longitude: b };
};
const normGeo = (g: any) => Array.isArray(g) ? g.map(normPonto)
  .filter((p: any) => Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude)) : g;
// Parada antes do embarque pode vir com latitude/longitude ou com
// coordenadas [latitude, longitude]; normaliza para o primeiro
// formato e descarta quem nao tem posicao valida.
const normParadasAntes = (lista: any) => Array.isArray(lista) ? lista
  .map((p: any) => {
    if (!p || typeof p !== "object") return null;
    const coord = Array.isArray(p.coordenadas) ? normPonto(p.coordenadas) : null;
    const latitude = p.latitude ?? p.lat ?? coord?.latitude ?? null;
    const longitude = p.longitude ?? p.lng ?? p.lon ?? coord?.longitude ?? null;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { ...p, id: p.id ?? p.paradaId ?? null,
      nome: String(p.nome ?? "Parada"), latitude, longitude };
  }).filter(Boolean) : undefined;
const normRotas = (rotas: any[]) => (rotas ?? []).map((r) => ({ ...r,
  baldeacoes: r.baldeacoes ?? r.numeroBaldeacoes ?? null, geometria: normGeo(r.geometria),
  pernas: (r.pernas ?? []).map((p: any) => ({ ...p, geometria: normGeo(p.geometria),
    geometriaAntesEmbarque: normGeo(p.geometriaAntesEmbarque),
    paradasAntesEmbarque: normParadasAntes(p.paradasAntesEmbarque),
    alternativas: (p.alternativas ?? []).map((a: any) => ({ ...a, geometria: normGeo(a.geometria),
      geometriaAntesEmbarque: normGeo(a.geometriaAntesEmbarque),
      paradasAntesEmbarque: normParadasAntes(a.paradasAntesEmbarque) })) })),
  etapas: (r.etapas ?? []).map((e: any) => ({ ...e, rotulo: e.rotulo ?? e.descricao ?? null, geometria: normGeo(e.geometria) })) }));

// Lugar salvo como "UVA" cai no meio do campus e a caminhada
// final vira reta ate la, sem entrada nem passarela. Perto do
// campus, UVA/Veiga vira a porta da Rua Ibituruna, 108 antes
// do pedido, igual a busca de lugares ja devolve.
const ENTRADA_VEIGA = { latitude: -22.911929, longitude: -43.221592 };
export function pontoParaPedido(ponto: PontoRota): PontoRota {
  const nome = ponto.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const ehVeiga = nome.includes("veiga de almeida")
    || nome.split(/[^a-z0-9]+/).includes("uva");
  if (!ehVeiga) return ponto;
  const kx = 111320 * Math.cos(ponto.latitude * Math.PI / 180);
  const distancia = Math.hypot(
    (ponto.longitude - ENTRADA_VEIGA.longitude) * kx,
    (ponto.latitude - ENTRADA_VEIGA.latitude) * 110540);
  if (distancia > 1500) return ponto;
  return { nome: "Universidade Veiga de Almeida", ...ENTRADA_VEIGA };
}

export async function buscarRotas(pedidoOriginal: PedidoRotas,
  aoParcial?: (rotas: RotaPlanejada[], mapeando: boolean) => void,
): Promise<{ rotas: RotaPlanejada[]; motivoSemRota?: string | null }> {
  const pedido = { ...pedidoOriginal,
    origem: pontoParaPedido(pedidoOriginal.origem),
    destino: pontoParaPedido(pedidoOriginal.destino) };
  // Progressivo quando o runtime suporta leitura em fluxo; senão, JSON único.
  try {
    const { gateway } = await import("./gateway");
    const url = new URL("/rotas/direta/progressivo", gateway.base()).toString();
    const resp: any = await gateway.request(url, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido) });
    if (resp?.ok && resp.body?.getReader) {
      const reader = resp.body.getReader(); const dec = new TextDecoder();
      let buf = ""; let final: any = null;
      for (;;) { const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const linhas = buf.split("\n"); buf = linhas.pop() ?? "";
        for (const linha of linhas) { if (!linha.trim()) continue;
          try { const ev = JSON.parse(linha);
            if (ev.rotas) { final = ev; aoParcial?.(normRotas(ev.rotas), ev.tipo !== "concluido"); }
          } catch { /* linha parcial */ } } }
      if (final) return { rotas: normRotas(final.rotas ?? []), motivoSemRota: final.motivoSemRota ?? null };
    }
  } catch { /* cai para o JSON único */ }
  const r = await api.post<any>("/rotas/direta", pedido);
  if (!r.ok) throw new Error(r.error || "Não foi possível buscar rotas agora.");
  return { rotas: normRotas(r.data?.rotas ?? []), motivoSemRota: r.data?.motivoSemRota ?? null };
}
