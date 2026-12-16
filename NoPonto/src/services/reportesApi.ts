import { Platform } from 'react-native';
import { api } from './api';
import { versaoAtualApp } from './avisosApi';
import { obterInstalacaoId } from './instalacaoId';
import { montarPayloadReporte, type TipoReporte } from './reportes';

export type ResultadoReporte =
  | { ok: true; id?: string }
  | { ok: false; erro: string };

// Envia o reporte com contexto automatico de versao e plataforma.
export async function enviarReporte(entrada: {
  tipo: TipoReporte;
  titulo: string;
  texto: string;
  contexto?: string;
}): Promise<ResultadoReporte> {
  try {
    // ID de instalacao permite responder direto a quem reportou; se
    // falhar, o reporte segue sem ele.
    const instalacaoId = await obterInstalacaoId().catch(() => undefined);
    const payload = montarPayloadReporte({
      tipo: entrada.tipo,
      titulo: entrada.titulo,
      texto: entrada.texto,
      versaoApp: versaoAtualApp(),
      plataforma: Platform.OS,
      contexto: entrada.contexto,
      instalacaoId,
    });
    const resposta = await api.post<{ id?: string }>('/reportes', payload);
    if (!resposta.ok)
      return { ok: false, erro: 'Nao foi possivel enviar agora. Tente de novo em instantes.' };
    return { ok: true, id: resposta.data?.id };
  } catch {
    return { ok: false, erro: 'Sem conexao com o servidor. Confira a internet e tente de novo.' };
  }
}
