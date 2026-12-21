import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { resolverInstalacaoId } from './instalacao';

const CHAVE_INSTALACAO_ID = '@noponto/instalacao-id';
// ID ja gerado pelo refresh de trens: reaproveitar mantem um unico
// identificador de instalacao para o app inteiro.
const CHAVE_INSTALACAO_TRENS = 'trens.installation.v1';

let pendente: Promise<string> | null = null;

async function carregarInstalacaoId(): Promise<string> {
  let salvos: (string | null)[] = [];
  try {
    salvos = await Promise.all([
      AsyncStorage.getItem(CHAVE_INSTALACAO_ID),
      AsyncStorage.getItem(CHAVE_INSTALACAO_TRENS),
    ]);
  } catch {
    // Sem armazenamento legivel, gera um ID para esta sessao.
  }
  const id = resolverInstalacaoId(salvos, () => Crypto.randomUUID());
  if (id !== salvos[0]) {
    try {
      await AsyncStorage.setItem(CHAVE_INSTALACAO_ID, id);
    } catch {
      // Falha ao persistir nao pode quebrar o uso do app; o cache em
      // memoria mantem o mesmo ID durante a sessao.
    }
  }
  return id;
}

// UUID novo do mesmo gerador do ID de instalacao, para chaves de uso
// unico como a de idempotencia do reporte. Nao persiste nada: quem
// chama guarda a chave onde ela precisa sobreviver ao retry.
export function gerarUuid(): string {
  return Crypto.randomUUID();
}

// ID estavel desta instalacao do app. Nao identifica a pessoa nem o
// aparelho: desinstalar o app gera um ID novo na proxima instalacao.
export function obterInstalacaoId(): Promise<string> {
  pendente ??= carregarInstalacaoId();
  return pendente;
}
