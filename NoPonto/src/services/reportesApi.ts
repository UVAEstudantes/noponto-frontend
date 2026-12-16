import { Platform } from 'react-native';
import { api } from './api';
import { versaoAtualApp } from './avisosApi';
import { montarPayloadReporte } from './reportes';

export type ResultadoReporte =
  | { ok: true; id?: string }
  | { ok: false; erro: string };

// Envia o reporte com contexto automatico de versao e plataforma.
export async function enviarReporte(entrada: {
  texto: string;
  contato: string;
  contexto?: string;
}): Promise<ResultadoReporte> {
  try {
    const payload = montarPayloadReporte({
      texto: entrada.texto,
      contato: entrada.contato,
      versaoApp: versaoAtualApp(),
      plataforma: Platform.OS,
      contexto: entrada.contexto,
    });
    const resposta = await api.post<{ id?: string }>('/reportes', payload);
    if (!resposta.ok)
      return { ok: false, erro: 'Nao foi possivel enviar agora. Tente de novo em instantes.' };
    return { ok: true, id: resposta.data?.id };
  } catch {
    return { ok: false, erro: 'Sem conexao com o servidor. Confira a internet e tente de novo.' };
  }
}
