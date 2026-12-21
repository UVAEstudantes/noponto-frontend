import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { Sha256, ehCanalProducao, type AtualizacaoApk } from './atualizacaoApk';

// Download e instalacao da atualizacao dentro do app, so no canal de
// producao. O APK baixa para a pasta interna do app, e conferido por
// tamanho e SHA-256 antes de abrir o instalador do Android, que pede a
// confirmacao final. Nada e instalado sem o usuario confirmar la.

const CHAVE_EXPLICACAO_PERMISSAO = '@noponto/atualizacao-explicacao-permissao';
const PASTA_ATUALIZACAO = 'atualizacao/';
const TAMANHO_PEDACO_HASH = 512 * 1024;

// FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
const FLAGS_INSTALADOR = 1 | 0x10000000;

export type EtapaAtualizacao = 'baixando' | 'conferindo';

export interface ProgressoAtualizacao {
  etapa: EtapaAtualizacao;
  // 0 a 1; na conferencia e a fracao do arquivo ja lida para o hash.
  fracao: number;
  bytesBaixados: number;
  bytesTotal: number;
}

export class ErroAtualizacao extends Error {
  constructor(
    public codigo:
      | 'cancelado'
      | 'download'
      | 'integridade'
      | 'instalador'
      | 'indisponivel',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroAtualizacao';
  }
}

export function pacoteAtualApp(): string | null {
  return Constants.expoConfig?.android?.package ?? null;
}

// Producao e Android: o pacote dev e qualquer outra plataforma ficam fora
// do fluxo e seguem abrindo o site como antes.
export function atualizacaoInternaDisponivel(): boolean {
  return Platform.OS === 'android' && ehCanalProducao(pacoteAtualApp());
}

function caminhoApk(atualizacao: AtualizacaoApk): string {
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new ErroAtualizacao('indisponivel', 'Pasta interna do app indisponivel.');
  }
  const versaoSegura = atualizacao.versao.replace(/[^0-9A-Za-z.-]/g, '');
  return `${base}${PASTA_ATUALIZACAO}NoPonto-v${versaoSegura}.apk`;
}

async function apagarArquivo(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Limpeza e otimizacao; arquivo velho nao pode travar a atualizacao.
  }
}

// Confere tamanho e SHA-256 lendo o arquivo em pedacos, cedendo a vez
// entre um pedaco e outro para a tela continuar respondendo.
async function conferirArquivo(
  uri: string,
  atualizacao: AtualizacaoApk,
  aoProgredir: (progresso: ProgressoAtualizacao) => void,
): Promise<void> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory || info.size !== atualizacao.tamanhoBytes) {
    throw new ErroAtualizacao(
      'integridade',
      'O arquivo baixado nao tem o tamanho esperado. Tente de novo.',
    );
  }

  const arquivo = new File(uri);
  const handle = arquivo.open();
  try {
    const sha = new Sha256();
    let lidos = 0;
    while (lidos < atualizacao.tamanhoBytes) {
      const pedaco = handle.readBytes(
        Math.min(TAMANHO_PEDACO_HASH, atualizacao.tamanhoBytes - lidos),
      );
      if (!pedaco.length) break;
      sha.atualizar(pedaco);
      lidos += pedaco.length;
      aoProgredir({
        etapa: 'conferindo',
        fracao: lidos / atualizacao.tamanhoBytes,
        bytesBaixados: lidos,
        bytesTotal: atualizacao.tamanhoBytes,
      });
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (lidos !== atualizacao.tamanhoBytes || sha.hex() !== atualizacao.sha256) {
      throw new ErroAtualizacao(
        'integridade',
        'A conferencia do arquivo falhou. Ele foi descartado; tente de novo.',
      );
    }
  } finally {
    handle.close();
  }
}

export interface ControleDownload {
  cancelar: () => void;
}

// Baixa o APK (ou reaproveita o que ja esta baixado e conferido) e devolve
// o caminho local pronto para instalar. Falha apaga o arquivo parcial para
// a proxima tentativa comecar limpa.
export async function baixarEConferirAtualizacao(
  atualizacao: AtualizacaoApk,
  aoProgredir: (progresso: ProgressoAtualizacao) => void,
  controle?: ControleDownload,
): Promise<string> {
  if (!atualizacaoInternaDisponivel()) {
    throw new ErroAtualizacao('indisponivel', 'Atualizacao interna indisponivel neste canal.');
  }
  const destino = caminhoApk(atualizacao);

  // Ja baixado numa tentativa anterior e integro: nao baixa de novo.
  const existente = await FileSystem.getInfoAsync(destino).catch(() => null);
  if (existente?.exists && !existente.isDirectory && existente.size === atualizacao.tamanhoBytes) {
    try {
      await conferirArquivo(destino, atualizacao, aoProgredir);
      return destino;
    } catch {
      await apagarArquivo(destino);
    }
  }

  await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}${PASTA_ATUALIZACAO}`, {
    intermediates: true,
  }).catch(() => {});
  await apagarArquivo(destino);

  let cancelado = false;
  const tarefa = FileSystem.createDownloadResumable(
    atualizacao.urlApk,
    destino,
    {},
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      const total =
        totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : atualizacao.tamanhoBytes;
      aoProgredir({
        etapa: 'baixando',
        fracao: total > 0 ? Math.min(1, totalBytesWritten / total) : 0,
        bytesBaixados: totalBytesWritten,
        bytesTotal: total,
      });
    },
  );
  if (controle) {
    controle.cancelar = () => {
      cancelado = true;
      void tarefa.cancelAsync().catch(() => {});
    };
  }

  aoProgredir({
    etapa: 'baixando',
    fracao: 0,
    bytesBaixados: 0,
    bytesTotal: atualizacao.tamanhoBytes,
  });

  try {
    const resultado = await tarefa.downloadAsync();
    if (cancelado || !resultado) {
      throw new ErroAtualizacao('cancelado', 'Download cancelado.');
    }
    if (resultado.status < 200 || resultado.status >= 300) {
      throw new ErroAtualizacao(
        'download',
        'Nao foi possivel baixar a atualizacao. Confira a conexao e tente de novo.',
      );
    }
    await conferirArquivo(destino, atualizacao, aoProgredir);
    return destino;
  } catch (erro) {
    await apagarArquivo(destino);
    if (erro instanceof ErroAtualizacao) throw erro;
    if (cancelado) throw new ErroAtualizacao('cancelado', 'Download cancelado.');
    throw new ErroAtualizacao(
      'download',
      'Nao foi possivel baixar a atualizacao. Confira a conexao e tente de novo.',
    );
  }
}

// True quando o Android ja permite ao NoPonto pedir instalacao. Sem a
// permissao declarada no manifesto a consulta falha; nesse caso retorna
// null (desconhecido) e quem chama mostra a explicacao mesmo assim.
export async function permissaoInstalarConcedida(): Promise<boolean | null> {
  if (Platform.OS !== 'android') return null;
  try {
    return await Device.isSideLoadingEnabledAsync();
  } catch {
    return null;
  }
}

export async function jaExplicouPermissaoInstalar(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CHAVE_EXPLICACAO_PERMISSAO)) === '1';
  } catch {
    return false;
  }
}

export async function marcarExplicacaoPermissaoInstalar(): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE_EXPLICACAO_PERMISSAO, '1');
  } catch {
    // Sem persistir, a explicacao so aparece de novo na proxima vez.
  }
}

// Atalho direto para a tela do Android onde se libera "instalar apps
// desconhecidos" para o NoPonto. Resolve quando o usuario volta ao app.
export async function abrirConfiguracaoPermissaoInstalar(): Promise<void> {
  const pacote = pacoteAtualApp();
  await IntentLauncher.startActivityAsync(
    IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
    pacote ? { data: `package:${pacote}` } : {},
  );
}

// Abre o instalador do Android com o APK conferido. O content:// vem do
// FileProvider do expo-file-system. Resolve quando o usuario volta ao app:
// se voltou, cancelou ou o Android barrou; a instalacao confirmada troca
// o app e este codigo nao continua na versao antiga.
export async function abrirInstaladorAtualizacao(uriApk: string): Promise<void> {
  try {
    const contentUri = await FileSystem.getContentUriAsync(uriApk);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: FLAGS_INSTALADOR,
    });
  } catch {
    throw new ErroAtualizacao(
      'instalador',
      'Nao foi possivel abrir o instalador do Android. Tente de novo.',
    );
  }
}
