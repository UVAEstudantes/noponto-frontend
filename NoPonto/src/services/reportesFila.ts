// Fila persistida de reportes pendentes: o usuario recebe o
// agradecimento na hora e o envio roda em segundo plano, com novas
// tentativas. O reporte so sai da fila quando o servidor confirma ou
// quando o usuario descarta uma falha definitiva. Logica pura com
// armazenamento injetavel, no padrao de perfilLocal.

import type {
  ContextoEstruturadoReporte,
  DiagnosticoV2Reporte,
  FrequenciaReporte,
  ImpactoReporte,
  QuandoReporte,
  TipoReporte,
} from './reportes';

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
  categoria?: string;
  quando?: QuandoReporte;
  frequencia?: FrequenciaReporte;
  impacto?: ImpactoReporte;
  nota?: number;
  linhaInformada?: string;
  incluirDiagnostico?: boolean;
  // Pacote congelado ao enfileirar: diagnostico, log, hora da
  // ocorrencia e contexto sao os do momento do reporte, nao os do
  // retry horas depois. Item antigo nao tem pacote e coleta na hora
  // do envio, como antes.
  ocorridoEm?: string;
  contextoEstruturado?: ContextoEstruturadoReporte;
  diagnosticoCongelado?: {
    tipoRede?: string;
    fluxoLogs?: string;
    permissaoNotificacao?: string;
    escalaFonte?: number;
    tamanhoTela?: string;
    bateriaPercentual?: number;
    bateriaCarregando?: boolean;
    modoEconomiaBateria?: boolean;
    modeloAparelho?: string;
    versaoSistema?: string;
    versaoApp?: string;
    plataforma?: string;
    diagnostico?: DiagnosticoV2Reporte;
  };
}

export interface ItemFilaReporte {
  id: string;
  entrada: EntradaReporteFila;
  // UUID de idempotencia deste reporte: gerado uma vez ao enfileirar,
  // persistido com o item e repetido igual em todo retry. Item antigo,
  // de antes da chave, ganha uma gerada e persistida antes do primeiro
  // envio nesta versao (ver processarFilaReportes).
  chaveIdempotencia?: string;
  tentativas: number;
  criadoEm: number;
  proximaTentativaEm: number;
  // Servidor recusou de vez (ex.: validacao): nao adianta retentar
  // sozinho; fica guardado ate o usuario tentar de novo ou descartar.
  falhaDefinitiva?: boolean;
  // Servidor pediu pausa (429): fica guardado, retenta depois do prazo
  // dele e o aviso explica a espera em vez de parecer falha comum.
  aguardandoLimite?: boolean;
  ultimoErro?: string;
}

export type ResultadoEnvioFila =
  | { ok: true; id?: string }
  | {
      ok: false;
      erro?: string;
      definitivo?: boolean;
      // Limite de taxa do servidor (429): nao e recusa definitiva e nao
      // adianta retentar ja nem disparar o resto da fila em rajada.
      limiteTaxa?: boolean;
      aguardarMs?: number;
    };

// Pausa apos um 429 sem prazo informado, e teto para prazo exagerado.
const ATRASO_LIMITE_PADRAO_MS = 5 * 60_000;
const ATRASO_LIMITE_MINIMO_MS = 60_000;
const ATRASO_LIMITE_MAXIMO_MS = 60 * 60_000;

export function atrasoLimiteTaxa(aguardarMs: number | undefined, tentativas: number): number {
  const pedido = Number.isFinite(aguardarMs) && (aguardarMs as number) > 0
    ? (aguardarMs as number)
    : ATRASO_LIMITE_PADRAO_MS;
  return Math.min(
    ATRASO_LIMITE_MAXIMO_MS,
    Math.max(ATRASO_LIMITE_MINIMO_MS, pedido, atrasoProximaTentativa(tentativas)),
  );
}

// Mesmo formato do UUID de instalacao (instalacao.ts), sem importar o
// modulo para este arquivo seguir puro e testavel isolado. Chave fora
// do formato nao vai no payload: o backend responderia 400 definitivo
// e o reporte ficaria travado na fila; sem chave ele cai no dedupe por
// conteudo, e a fila gera uma valida antes de enviar.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_ZERO = '00000000-0000-0000-0000-000000000000';

export function ehChaveIdempotenciaValida(valor: unknown): valor is string {
  return typeof valor === 'string'
    && UUID.test(valor)
    && valor.toLowerCase() !== UUID_ZERO;
}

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
  chaveIdempotencia?: string,
): Promise<ItemFilaReporte> {
  const item: ItemFilaReporte = {
    id,
    entrada,
    ...(ehChaveIdempotenciaValida(chaveIdempotencia) ? { chaveIdempotencia } : {}),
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
    ? { ...item, tentativas: 0, falhaDefinitiva: false, aguardandoLimite: false, proximaTentativaEm: agora }
    : item));
}

export interface ResumoProcessamentoFila {
  enviados: number;
  // Ids confirmados pelo servidor, para "meus reportes" guardar.
  idsEnviados: string[];
  restantes: ItemFilaReporte[];
}

// Tenta enviar os itens vencidos, um a um. Sucesso remove (inclui o
// 200 duplicado do backend: o reporte ja foi recebido, so a resposta
// anterior se perdeu); falha temporaria agenda a proxima tentativa com
// atraso crescente; falha definitiva marca e mantem guardado. Itens em
// espera ou definitivos nao sao tentados.
export async function processarFilaReportes(
  storage: Storage,
  enviar: (
    entrada: EntradaReporteFila,
    chaveIdempotencia?: string,
  ) => Promise<ResultadoEnvioFila>,
  agora: number,
  gerarChaveIdempotencia?: () => string,
): Promise<ResumoProcessamentoFila> {
  let fila = await lerFilaReportes(storage);
  // Item antigo sem chave (ou com chave corrompida): gera e persiste
  // ANTES de qualquer envio, para um crash com a resposta perdida nao
  // gerar chave diferente no retry e duplicar o reporte. Se persistir
  // falhar, envia sem a chave nova mesmo assim: o backend deduplica
  // por conteudo e o reporte nao fica preso por causa da chave.
  if (gerarChaveIdempotencia
    && fila.some(item => !ehChaveIdempotenciaValida(item.chaveIdempotencia))) {
    const comChave = fila.map(item => {
      if (ehChaveIdempotenciaValida(item.chaveIdempotencia)) return item;
      const gerada = gerarChaveIdempotencia();
      return ehChaveIdempotenciaValida(gerada)
        ? { ...item, chaveIdempotencia: gerada }
        : item;
    });
    try {
      await gravarFilaReportes(storage, comChave);
      fila = comChave;
    } catch {
      // Segue com a fila como estava; chave invalida nao vai no envio.
    }
  }
  const restantes: ItemFilaReporte[] = [];
  const idsEnviados: string[] = [];
  let enviados = 0;
  // Um 429 pausa a fila inteira ate o prazo do servidor: disparar os
  // proximos so piora o limite e pode duplicar envio quando ele abrir.
  let pausaAte = 0;
  for (const item of fila) {
    if (item.falhaDefinitiva || item.proximaTentativaEm > agora) {
      restantes.push(item);
      continue;
    }
    if (pausaAte > agora) {
      restantes.push({ ...item, proximaTentativaEm: Math.max(item.proximaTentativaEm, pausaAte) });
      continue;
    }
    let resultado: ResultadoEnvioFila;
    try {
      resultado = await enviar(
        item.entrada,
        ehChaveIdempotenciaValida(item.chaveIdempotencia)
          ? item.chaveIdempotencia
          : undefined,
      );
    } catch {
      resultado = { ok: false };
    }
    if (resultado.ok) {
      enviados += 1;
      if (resultado.id) idsEnviados.push(resultado.id);
      continue;
    }
    const tentativas = item.tentativas + 1;
    if (resultado.limiteTaxa) {
      const proximaTentativaEm = agora + atrasoLimiteTaxa(resultado.aguardarMs, tentativas);
      pausaAte = proximaTentativaEm;
      restantes.push({
        ...item,
        tentativas,
        falhaDefinitiva: false,
        aguardandoLimite: true,
        ultimoErro: resultado.erro,
        proximaTentativaEm,
      });
      continue;
    }
    restantes.push({
      ...item,
      tentativas,
      falhaDefinitiva: !!resultado.definitivo,
      aguardandoLimite: false,
      ultimoErro: resultado.erro,
      proximaTentativaEm: agora + atrasoProximaTentativa(tentativas),
    });
  }
  await gravarFilaReportes(storage, restantes);
  return { enviados, idsEnviados, restantes };
}
