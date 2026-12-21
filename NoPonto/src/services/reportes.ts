// Logica pura do reporte: tipos, validacao e montagem do payload.
// Sem contato: nao coletamos dado pessoal no reporte.

export const LIMITE_TITULO_REPORTE = 120;
export const LIMITE_TEXTO_REPORTE = 1000;

export type TipoReporte = 'problema' | 'sugestao' | 'outro';

export const TIPOS_REPORTE: { valor: TipoReporte; rotulo: string }[] = [
  { valor: 'problema', rotulo: 'Problema' },
  { valor: 'sugestao', rotulo: 'Sugestão' },
  { valor: 'outro', rotulo: 'Outro' },
];

export interface ReportePayload {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
  instalacaoId?: string;
  // UUID gerado uma vez por reporte ao enfileirar e repetido igual em
  // todo retry: o backend deduplica por ele (200 duplicado, sem novo
  // disparo no Discord) em vez de criar outro reporte.
  chaveIdempotencia?: string;
  modeloAparelho?: string;
  versaoSistema?: string;
  tipoRede?: string;
  ultimaFuncionalidade?: string;
  fluxoLogs?: string;
  permissaoNotificacao?: string;
  tema?: string;
  escalaFonte?: number;
  tamanhoTela?: string;
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
}

export type ValidacaoReporte =
  | { valido: true }
  | { valido: false; erro: string };

export function validarReporte(entrada: {
  tipo: string;
  titulo: string;
  texto: string;
}): ValidacaoReporte {
  if (!TIPOS_REPORTE.some(tipo => tipo.valor === entrada.tipo))
    return { valido: false, erro: 'Escolha o tipo do reporte.' };
  const titulo = entrada.titulo.trim();
  if (!titulo) return { valido: false, erro: 'Dê um título ao reporte.' };
  if (titulo.length > LIMITE_TITULO_REPORTE)
    return { valido: false, erro: `O título pode ter no máximo ${LIMITE_TITULO_REPORTE} caracteres.` };
  const texto = entrada.texto.trim();
  if (!texto) return { valido: false, erro: 'Descreva com mais detalhes antes de enviar.' };
  if (texto.length > LIMITE_TEXTO_REPORTE)
    return { valido: false, erro: `A descrição pode ter no máximo ${LIMITE_TEXTO_REPORTE} caracteres.` };
  return { valido: true };
}

export function montarPayloadReporte(entrada: {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
  instalacaoId?: string;
  chaveIdempotencia?: string;
  modeloAparelho?: string;
  versaoSistema?: string;
  tipoRede?: string;
  ultimaFuncionalidade?: string;
  fluxoLogs?: string;
  permissaoNotificacao?: string;
  tema?: string;
  escalaFonte?: number;
  tamanhoTela?: string;
  bateriaPercentual?: number;
  bateriaCarregando?: boolean;
  modoEconomiaBateria?: boolean;
}): ReportePayload {
  const contexto = entrada.contexto?.trim();
  return {
    tipo: entrada.tipo,
    titulo: entrada.titulo.trim(),
    texto: entrada.texto.trim(),
    versaoApp: entrada.versaoApp,
    plataforma: entrada.plataforma,
    ...(contexto ? { contexto } : {}),
    ...(entrada.instalacaoId ? { instalacaoId: entrada.instalacaoId } : {}),
    // Quem chama valida o formato (fila): chave invalida no payload
    // viraria 400 definitivo no backend e travaria o reporte na fila.
    ...(entrada.chaveIdempotencia?.trim() ? { chaveIdempotencia: entrada.chaveIdempotencia.trim() } : {}),
    ...(entrada.modeloAparelho?.trim() ? { modeloAparelho: entrada.modeloAparelho.trim() } : {}),
    ...(entrada.versaoSistema?.trim() ? { versaoSistema: entrada.versaoSistema.trim() } : {}),
    ...(entrada.tipoRede?.trim() ? { tipoRede: entrada.tipoRede.trim() } : {}),
    ...(entrada.ultimaFuncionalidade?.trim() ? { ultimaFuncionalidade: entrada.ultimaFuncionalidade.trim() } : {}),
    ...(entrada.fluxoLogs?.trim() ? { fluxoLogs: entrada.fluxoLogs.trim() } : {}),
    ...(entrada.permissaoNotificacao?.trim() ? { permissaoNotificacao: entrada.permissaoNotificacao.trim() } : {}),
    ...(entrada.tema?.trim() ? { tema: entrada.tema.trim() } : {}),
    ...(typeof entrada.escalaFonte === 'number' && Number.isFinite(entrada.escalaFonte) ? { escalaFonte: entrada.escalaFonte } : {}),
    ...(entrada.tamanhoTela?.trim() ? { tamanhoTela: entrada.tamanhoTela.trim() } : {}),
    ...(typeof entrada.bateriaPercentual === 'number' && Number.isFinite(entrada.bateriaPercentual) ? { bateriaPercentual: Math.min(100, Math.max(0, Math.round(entrada.bateriaPercentual))) } : {}),
    ...(typeof entrada.bateriaCarregando === 'boolean' ? { bateriaCarregando: entrada.bateriaCarregando } : {}),
    ...(typeof entrada.modoEconomiaBateria === 'boolean' ? { modoEconomiaBateria: entrada.modoEconomiaBateria } : {}),
  };
}
