// Protecao no cliente contra abuso do reporte, convivendo com a fila
// assincrona: teto de envios por janela deslizante e intervalo minimo
// entre um reporte e outro, contados no momento em que o reporte entra
// na fila (vale tambem sem conexao, para a fila nao virar rajada quando
// a rede voltar). O limite e generoso para uso normal, incluindo os
// pedidos de opiniao do tutorial; quem bate nele mantem o texto no
// formulario e ve quanto falta esperar, nada se perde em silencio.
// Logica pura com armazenamento injetavel, no padrao de reportesFila.

export const CHAVE_HISTORICO_REPORTES = '@noponto/reportes-envios-v1';
export const JANELA_LIMITE_REPORTE_MS = 10 * 60_000;
export const MAX_REPORTES_POR_JANELA = 5;
export const INTERVALO_MINIMO_REPORTE_MS = 10_000;

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

// Erro lancado ao guardar quando o limite do cliente barra o envio. O
// formulario mostra a espera e mantem o texto preenchido.
export class ErroLimiteReporte extends Error {
  constructor(public aguardarMs: number) {
    super('limite_reporte_cliente');
  }
}

// So contam envios dentro da janela. Carimbo no futuro (relogio do
// aparelho voltou) conta como agora: a espera fica limitada a janela.
function recentes(historico: readonly number[], agora: number): number[] {
  return historico
    .filter(instante => Number.isFinite(instante) && instante > agora - JANELA_LIMITE_REPORTE_MS)
    .map(instante => Math.min(instante, agora))
    .sort((a, b) => a - b);
}

export function avaliarLimiteReporte(
  historico: readonly number[],
  agora: number,
): { permitido: boolean; aguardarMs: number } {
  const envios = recentes(historico, agora);
  let aguardarMs = 0;
  const ultimo = envios[envios.length - 1];
  if (ultimo !== undefined)
    aguardarMs = Math.max(aguardarMs, ultimo + INTERVALO_MINIMO_REPORTE_MS - agora);
  if (envios.length >= MAX_REPORTES_POR_JANELA)
    aguardarMs = Math.max(aguardarMs, envios[0] + JANELA_LIMITE_REPORTE_MS - agora);
  return { permitido: aguardarMs <= 0, aguardarMs: Math.max(0, aguardarMs) };
}

export function registrarEnvioReporte(
  historico: readonly number[],
  agora: number,
): number[] {
  return [...recentes(historico, agora), agora];
}

export async function lerHistoricoReportes(storage: Storage): Promise<number[]> {
  try {
    const bruto = await storage.getItem(CHAVE_HISTORICO_REPORTES);
    const lista = bruto ? JSON.parse(bruto) as unknown : [];
    return Array.isArray(lista)
      ? lista.filter((instante): instante is number => typeof instante === 'number')
      : [];
  } catch {
    return [];
  }
}

export async function gravarHistoricoReportes(
  storage: Storage,
  historico: readonly number[],
): Promise<void> {
  await storage.setItem(CHAVE_HISTORICO_REPORTES, JSON.stringify(historico));
}

// Espera em linguagem simples para o formulario.
export function textoAguardarReporte(aguardarMs: number): string {
  if (aguardarMs <= 60_000) return 'alguns segundos';
  const minutos = Math.ceil(aguardarMs / 60_000);
  return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
}
