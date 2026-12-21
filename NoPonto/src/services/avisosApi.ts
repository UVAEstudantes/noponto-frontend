import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { montarMarcadorToken, precisaRegistrarToken } from './avisosEnrollment';
import { obterInstalacaoId } from './instalacaoId';
import { api } from './api';
import {
  decidirExibicao,
  type Aviso,
  type DecisaoExibicao,
  type VersaoAppInfo,
} from './avisos';

const CHAVE_DISPENSADOS = '@noponto/avisos-dispensados';
const CHAVE_TOKEN_REGISTRADO = '@noponto/avisos-token-registrado';

export function versaoAtualApp(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

async function lerDispensados(): Promise<Set<string>> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_DISPENSADOS);
    const lista = bruto ? JSON.parse(bruto) : [];
    return new Set(Array.isArray(lista) ? lista.filter(item => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

export async function dispensarAviso(chave: string): Promise<void> {
  try {
    const dispensados = await lerDispensados();
    dispensados.add(chave);
    await AsyncStorage.setItem(CHAVE_DISPENSADOS, JSON.stringify([...dispensados]));
  } catch {
    // Falha ao persistir nao pode quebrar o uso do app.
  }
}

// Versao anunciada pelo servidor, ou null sem rede/resposta valida.
// Usado tambem pelo botao manual de verificar atualizacao.
export async function buscarVersaoApp(): Promise<VersaoAppInfo | null> {
  try {
    const resposta = await api.get<VersaoAppInfo>('/app/versao');
    return resposta.ok ? resposta.data ?? null : null;
  } catch {
    return null;
  }
}

// Busca versao e avisos no servidor. Falha retorna null para quem rebusca
// com o app aberto manter a decisao atual: sem rede, nada muda na tela e o
// app segue normal.
export async function buscarDecisaoAvisos(): Promise<DecisaoExibicao | null> {
  try {
    const [respostaVersao, respostaAvisos, dispensados] = await Promise.all([
      api.get<VersaoAppInfo>('/app/versao'),
      api.get<Aviso[]>('/avisos'),
      lerDispensados(),
    ]);
    if (!respostaVersao.ok || !respostaAvisos.ok) return null;
    const versaoInfo = respostaVersao.data ?? null;
    const avisos = Array.isArray(respostaAvisos.data) ? respostaAvisos.data : [];
    return decidirExibicao(versaoAtualApp(), versaoInfo, avisos, dispensados);
  } catch {
    return null;
  }
}


// Enrollment proprio de avisos: registra o token de push no backend para o
// aparelho receber avisos sem depender do Radar. So usa permissao ja
// concedida; nunca pede permissao nova e qualquer falha e silenciosa.
// Com forcar, registra mesmo com o marcador local fresco: o servidor pode
// ter perdido o vinculo sem o app saber (ex.: Redis recriado), e o POST e
// idempotente. Retorna true quando o vinculo esta registrado no servidor.
export async function registrarDispositivoAvisos(
  opcoes: { forcar?: boolean } = {},
): Promise<boolean> {
  try {
    const permissao = await Notifications.getPermissionsAsync();
    if (!permissao.granted) return false;

    const projectId =
      Constants.easConfig?.projectId ??
      Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return false;

    const devicePushToken = await Notifications.getDevicePushTokenAsync();
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId,
      devicePushToken,
    });

    const instalacaoId = await obterInstalacaoId();
    // O marcador guarda token, instalacao e data: alem de vincular uma
    // instalacao nova, o app revalida o registro uma vez por dia para o
    // vinculo se recuperar se o servidor o perder sem o app saber.
    const agoraMs = Date.now();
    const registrado = await AsyncStorage.getItem(CHAVE_TOKEN_REGISTRADO);
    if (!opcoes.forcar && !precisaRegistrarToken(token, instalacaoId, registrado, agoraMs))
      return true;

    const resposta = await api.post('/avisos/dispositivo', {
      token,
      instalacaoId,
      plataforma: Platform.OS,
      versaoApp: versaoAtualApp(),
    });
    if (!resposta.ok) return false;
    try {
      await AsyncStorage.setItem(
        CHAVE_TOKEN_REGISTRADO,
        montarMarcadorToken(token, instalacaoId, agoraMs),
      );
    } catch {
      // Marcador e so otimizacao; o vinculo no servidor ja esta registrado.
    }
    return true;
  } catch {
    // Sem rede ou sem token: o app segue normal e tenta na proxima abertura.
    return false;
  }
}
