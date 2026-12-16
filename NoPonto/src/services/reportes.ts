// Logica pura do reporte de problema: validacao e montagem do payload.

export const LIMITE_TEXTO_REPORTE = 1000;
export const LIMITE_CONTATO_REPORTE = 120;

export interface ReportePayload {
  texto: string;
  contato?: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
}

export type ValidacaoReporte =
  | { valido: true }
  | { valido: false; erro: string };

export function validarReporte(texto: string, contato: string): ValidacaoReporte {
  const textoLimpo = texto.trim();
  if (!textoLimpo) return { valido: false, erro: 'Descreva o problema antes de enviar.' };
  if (textoLimpo.length > LIMITE_TEXTO_REPORTE)
    return { valido: false, erro: `O texto pode ter no maximo ${LIMITE_TEXTO_REPORTE} caracteres.` };
  if (contato.trim().length > LIMITE_CONTATO_REPORTE)
    return { valido: false, erro: `O contato pode ter no maximo ${LIMITE_CONTATO_REPORTE} caracteres.` };
  return { valido: true };
}

export function montarPayloadReporte(entrada: {
  texto: string;
  contato: string;
  versaoApp: string;
  plataforma: string;
  contexto?: string;
}): ReportePayload {
  const contato = entrada.contato.trim();
  const contexto = entrada.contexto?.trim();
  return {
    texto: entrada.texto.trim(),
    ...(contato ? { contato } : {}),
    versaoApp: entrada.versaoApp,
    plataforma: entrada.plataforma,
    ...(contexto ? { contexto } : {}),
  };
}
