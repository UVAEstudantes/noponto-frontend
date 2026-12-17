// Fila persistida de reportes pendentes: o usuario recebe o
// agradecimento na hora e o envio roda em segundo plano, com novas
// tentativas. O reporte so sai da fila quando o servidor confirma ou
// quando o usuario descarta uma falha definitiva. Logica pura com
// armazenamento injetavel, no padrao de perfilLocal.

import type { TipoReporte } from './reportes';

export const CHAVE_FILA_REPORTES = '@noponto/reportes-pendentes-v1';

// Atraso antes da proxima tentativa, por numero de falhas seguidas.
const ATRASOS_MS = [5_000, 30_000, 120_000, 600_000, 1_800_000];

export interface EntradaReporteFila {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  contexto?: string;
  tema?: string;
  ultimaFuncionalidade?: string;
}

export interface ItemFilaReporte {
  id: string;
  entrada: EntradaReporteFila;
  tentativas: number;
  criadoEm: number;
  proximaTentativaEm: number;
  // Servidor recusou de vez (ex.: validacao): nao adianta retentar
  // sozinho; fica guardado ate o usuario tentar de novo ou descartar.
  falhaDefinitiva?: boolean;
  ultimoErro?: string;
}

export type ResultadoEnvioFila =
  | { ok: true }
  | { ok: false; erro?: string; definitivo?: boolean };

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

export function atrasoProximaTentativa(tentativas: number): number {
  return ATRASOS_MS[Math.min(Math.max(tentativas - 1, 0), ATRASOS_MS.length - 1)];
}

function itemValido(valor: unknown): valor is ItemFilaReporte {
  if (!valor || typeof valor !== 'object') return false;
  const item = valor as ItemFilaReporte;
  return typeof item.id === 'string'
    && !!item.entrada
    && typeof item.entrada.tipo === 'string'
    && typeof item.entrada.titulo === 'string'
    && typeof item.entrada.texto === 'string'
    && typeof item.tentativas === 'number'
    && typeof item.proximaTentativaEm === 'number';
}

export async function lerFilaReportes(storage: Storage): Promise<ItemFilaReporte[]> {
  try {
    const bruto = await storage.getItem(CHAVE_FILA_REPORTES);
    if (!bruto) return [];
    const lista = JSON.parse(bruto) as unknown;
    return Array.isArray(lista) ? lista.filter(itemValido) : [];
  } catch {
    return [];
  }
}

async function gravarFilaReportes(storage: Storage, fila: ItemFilaReporte[]) {
  await storage.setItem(CHAVE_FILA_REPORTES, JSON.stringify(fila));
}

export async function enfileirarReporte(
  storage: Storage,
  entrada: EntradaReporteFila,
  agora: number,
  id: string,
): Promise<ItemFilaReporte> {
  const item: ItemFilaReporte = {
    id,
    entrada,
    tentativas: 0,
    criadoEm: agora,
    proximaTentativaEm: agora,
  };
  const fila = await lerFilaReportes(storage);
  await gravarFilaReportes(storage, [...fila, item]);
  return item;
}

export async function descartarReportePendente(storage: Storage, id: string) {
  const fila = await lerFilaReportes(storage);
  await gravarFilaReportes(storage, fila.filter(item => item.id !== id));
}

// Usuario pediu nova tentativa de um item com falha definitiva ou em
// espera: zera o atraso e a marca, mantendo o conteudo.
export async function reativarReportePendente(storage: Storage, id: string, agora: number) {
  const fila = await lerFilaReportes(storage);
  await gravarFilaReportes(storage, fila.map(item => item.id === id
    ? { ...item, tentativas: 0, falhaDefinitiva: false, proximaTentativaEm: agora }
    : item));
}

export interface ResumoProcessamentoFila {
  enviados: number;
  restantes: ItemFilaReporte[];
}

// Tenta enviar os itens vencidos, um a um. Sucesso remove; falha
// temporaria agenda a proxima tentativa com atraso crescente; falha
// definitiva marca e mantem guardado. Itens em espera ou definitivos
// nao sao tentados.
export async function processarFilaReportes(
  storage: Storage,
  enviar: (entrada: EntradaReporteFila) => Promise<ResultadoEnvioFila>,
  agora: number,
): Promise<ResumoProcessamentoFila> {
  const fila = await lerFilaReportes(storage);
  const restantes: ItemFilaReporte[] = [];
  let enviados = 0;
  for (const item of fila) {
    if (item.falhaDefinitiva || item.proximaTentativaEm > agora) {
      restantes.push(item);
      continue;
    }
    let resultado: ResultadoEnvioFila;
    try {
      resultado = await enviar(item.entrada);
    } catch {
      resultado = { ok: false };
    }
    if (resultado.ok) {
      enviados += 1;
      continue;
    }
    const tentativas = item.tentativas + 1;
    restantes.push({
      ...item,
      tentativas,
      falhaDefinitiva: !!resultado.definitivo,
      ultimoErro: resultado.erro,
      proximaTentativaEm: agora + atrasoProximaTentativa(tentativas),
    });
  }
  await gravarFilaReportes(storage, restantes);
  return { enviados, restantes };
}
