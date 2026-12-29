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
  linhaCodigo?: string | null; linhaNome?: string | null; sentidoNome?: string | null;
  modal?: string | null; embarque?: ParadaRota | null; desembarque?: ParadaRota | null;
  paradas?: ParadaRota[]; geometria?: { latitude: number; longitude: number }[];
  tempoViagemMinutos?: number | null; tempoEsperaMinutos?: number | null;
  distanciaViagemMetros?: number | null; tarifa?: number | null;
}
export interface EtapaRota {
  tipo: string; rotulo?: string | null; descricao?: string | null;
  linhaCodigo?: string | null; modal?: string | null;
  tempoMinutos?: number | null; distanciaMetros?: number | null;
  geometria?: { latitude: number; longitude: number }[];
}
export interface RotaPlanejada {
  tipo?: string | null; baldeacoes?: number | null;
  linhaCodigo?: string | null; tempoTotalMinutos?: number | null;
  tempoCaminhadaMinutos?: number | null; tempoEsperaMinutos?: number | null;
  tempoViagemMinutos?: number | null; distanciaCaminhadaMetros?: number | null;
  tarifa?: number | null; pernas?: PernaRota[]; etapas?: EtapaRota[];
  geometria?: { latitude: number; longitude: number }[];
}
export interface PedidoRotas {
  origem: PontoRota; destino: PontoRota; modaisPermitidos: ModalRota[];
  ordenacao: OrdenacaoRotas; maximoBaldeacoes: 0 | 1 | 2;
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

const normGeo = (g: any) => Array.isArray(g) ? g.map((p: any) =>
  Array.isArray(p) ? { latitude: p[1], longitude: p[0] } : p).filter((p: any) => Number.isFinite(p?.latitude)) : g;
const normRotas = (rotas: any[]) => (rotas ?? []).map((r) => ({ ...r,
  baldeacoes: r.baldeacoes ?? r.numeroBaldeacoes ?? null, geometria: normGeo(r.geometria),
  pernas: (r.pernas ?? []).map((p: any) => ({ ...p, geometria: normGeo(p.geometria) })),
  etapas: (r.etapas ?? []).map((e: any) => ({ ...e, rotulo: e.rotulo ?? e.descricao ?? null, geometria: normGeo(e.geometria) })) }));

export async function buscarRotas(pedido: PedidoRotas,
  aoParcial?: (rotas: RotaPlanejada[], mapeando: boolean) => void,
): Promise<{ rotas: RotaPlanejada[]; motivoSemRota?: string | null }> {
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
