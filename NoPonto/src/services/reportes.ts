// Logica pura do reporte: tipos, validacao e montagem do payload.
// Sem contato: nao coletamos dado pessoal no reporte.

export const LIMITE_TITULO_REPORTE = 120;
export const LIMITE_TEXTO_REPORTE = 1000;

export type TipoReporte = 'problema' | 'sugestao' | 'outro';

export const TIPOS_REPORTE: { valor: TipoReporte; rotulo: string }[] = [
  { valor: 'problema', rotulo: 'Problema no app' },
  { valor: 'sugestao', rotulo: 'Sugestao de melhoria' },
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
  if (!titulo) return { valido: false, erro: 'De um titulo ao reporte.' };
  if (titulo.length > LIMITE_TITULO_REPORTE)
    return { valido: false, erro: `O titulo pode ter no maximo ${LIMITE_TITULO_REPORTE} caracteres.` };
  const texto = entrada.texto.trim();
  if (!texto) return { valido: false, erro: 'Descreva com mais detalhes antes de enviar.' };
  if (texto.length > LIMITE_TEXTO_REPORTE)
    return { valido: false, erro: `A descricao pode ter no maximo ${LIMITE_TEXTO_REPORTE} caracteres.` };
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
}): ReportePayload {
  const contexto = entrada.contexto?.trim();
  const instalacaoId = entrada.instalacaoId?.trim();
  return {
    tipo: entrada.tipo,
    titulo: entrada.titulo.trim(),
    texto: entrada.texto.trim(),
    versaoApp: entrada.versaoApp,
    plataforma: entrada.plataforma,
    ...(contexto ? { contexto } : {}),
    ...(instalacaoId ? { instalacaoId } : {}),
  };
}
