import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { api } from './api';
import {
  decidirExibicao,
  type Aviso,
  type DecisaoExibicao,
  type VersaoAppInfo,
} from './avisos';

const CHAVE_DISPENSADOS = '@noponto/avisos-dispensados';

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

// Busca versao e avisos no servidor. Qualquer falha retorna decisao vazia:
// sem rede, nada acontece e o app segue normal.
export async function buscarDecisaoAvisos(): Promise<DecisaoExibicao> {
  try {
    const [respostaVersao, respostaAvisos, dispensados] = await Promise.all([
      api.get<VersaoAppInfo>('/app/versao'),
      api.get<Aviso[]>('/avisos'),
      lerDispensados(),
    ]);
    const versaoInfo = respostaVersao.ok ? respostaVersao.data ?? null : null;
    const avisos = respostaAvisos.ok && Array.isArray(respostaAvisos.data) ? respostaAvisos.data : [];
    return decidirExibicao(versaoAtualApp(), versaoInfo, avisos, dispensados);
  } catch {
    return { bloqueante: null, fila: [] };
  }
}
