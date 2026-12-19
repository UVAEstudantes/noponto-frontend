import { gateway, gatewayBase } from './gateway';

import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { codigoErroRadar, diagnosticarRadar, etapaRadar, familiaRotaRadar } from './radarRemotoDiagnostico';
import { Linking, Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { configurarRecebimentoRemoto } from './notificacaoLocalCanal';
import { registrarDispositivoAvisos } from './avisosApi';
import { clienteRadarEspera, IDENTIFICADOR_RADAR_ESPERA } from './notificacaoRadarLocal';
import {
  criarRadarRemoto, ErroRadarRemoto, fimSessaoRemota, mensagemExtensaoRecusada,
  sessaoRemotaAtiva,
} from './radarRemotoCore';
import {
  ACAO_ENCERRAR_FIM_PROXIMO,
  ACAO_ESTENDER_FIM_PROXIMO,
  ROTULO_ENCERRAR_FIM_PROXIMO,
  ROTULO_ESTENDER_FIM_PROXIMO,
  interpretarPushFimProximo,
  textoFimProximo,
} from './radarFimProximo';
import { mostrarToast } from '../components/ui/ToastAcao';
import {
  ACAO_ABRIR_AVISO_PREVIO,
  ACAO_ANTECIPAR_AVISO_PREVIO,
  ACAO_SILENCIAR_AVISO_PREVIO,
  CHAVE_APRESENTADAS_AVISO_PREVIO,
  MODO_PUSH_AVISO_PREVIO,
  chaveAvisoPrevio,
  interpretarApresentadas,
  interpretarAberturaAvisoPrevio,
  interpretarPushAvisoPrevio,
  notificarOcorrenciaAntecipada,
  notificarOcorrenciaSilenciada,
  notificarProgramacoesAlteradas,
  solicitarAberturaRadarProgramado,
} from './radarAvisoPrevio';
import {
  interpretarRespostaRadar,
  opcoesRequisicaoRadar,
} from './radarRemotoHttp';

const baseUrl = process.env.EXPO_PUBLIC_RADAR_API_BASE_URL ?? '';
const projectId =
  Constants.easConfig?.projectId ??
  Constants.expoConfig?.extra?.eas?.projectId ??
  '';
const standalone = Constants.expoConfig?.extra?.radarStandalone === true;
const configuredOrigin = Constants.expoConfig?.extra?.radarApiOrigin;
const nativePackageId = Constants.expoConfig?.android?.package;
const nativeV1 = Platform.OS === 'android'
  && Constants.expoConfig?.extra?.nativeRadarV1Enabled === true
  && Constants.expoConfig?.extra?.radarRemoteEnabled === true
  && (nativePackageId === 'com.guilhermedesales.nononto.dev'
    || nativePackageId === 'com.guilhermedesales.nononto'
    || (Constants.expoConfig?.extra?.nativeNotificationProbe === true
      && nativePackageId === 'com.guilhermedesales.nononto.nativeprobe'));

const storageOptions = {
  keychainService: 'noponto.radar.dev.v1',
  requireAuthentication: false,
};

export const radarRemotoAndroid = criarRadarRemoto({
  projectId,
  nativeV1,

  id: () => Crypto.randomUUID(),

  fingerprint: (token: string) =>
    Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token),

  now: () => Date.now(),

  read: key => etapaRadar('secure-store.leitura', () => SecureStore.getItemAsync(key, storageOptions)),

  write: (key, value) =>
    etapaRadar('secure-store.escrita', () => SecureStore.setItemAsync(key, value, storageOptions)),

  remove: key =>
    etapaRadar('secure-store.remocao', () => SecureStore.deleteItemAsync(key, storageOptions)),

  async request<T>(
    method: string,
    path: string,
    credential?: string,
    body?: unknown
  ): Promise<T> {
    // Só Dev e Native Probe com Firebase correspondente podem usar este cliente.
    // APK standalone aceita somente a origem HTTPS declarada pelo seu build.
    diagnosticarRadar('http.configuracao', 'inicio');
    const url = await etapaRadar('http.url', async () => new URL(gatewayBase(baseUrl)));
    const packageId = Constants.expoConfig?.android?.package;
    const packageAllowed = packageId === 'com.guilhermedesales.nononto.dev'
      || (nativeV1 && packageId === 'com.guilhermedesales.nononto')
      || (nativeV1 && packageId === 'com.guilhermedesales.nononto.nativeprobe');
    diagnosticarRadar('http.plataforma', Platform.OS === 'android' ? 'android' : 'incompativel');
    diagnosticarRadar('http.pacote-manifesto', packageAllowed ? 'compativel' : 'incompativel');
    diagnosticarRadar('http.perfil', standalone ? 'standalone' : 'metro');

    if (
      Platform.OS !== 'android' ||
      !packageAllowed ||
      url.username !== '' || url.password !== '' ||
      (standalone && (url.protocol !== 'https:' || !([configuredOrigin, ...(Constants.expoConfig?.extra?.radarApiOrigins ?? [])] as string[]).includes(url.origin))) ||
      (
        url.protocol !== 'https:' &&
        !(
          __DEV__ && !standalone && url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)
        )
      )
    ) {
      diagnosticarRadar('http.configuracao', 'rejeitada');
      throw new ErroRadarRemoto(0);
    }
    diagnosticarRadar('http.configuracao', 'ok');

    // Timeout compatível com React Native/Hermes.
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, 10000);

    try {
      // Rotas podem conter identificadores: registra somente a família.
      const rota = familiaRotaRadar(path);
      const response = await etapaRadar(`http.${method}.${rota}`, () => gateway.request(
        new URL(path, url).toString(),
        {
          // Cabeçalhos iguais em GET/POST/PUT/DELETE; ngrok recebe o header
          // anti-interstitial conforme o host, sem alterar autorização.
          ...opcoesRequisicaoRadar(
            method,
            url.hostname,
            credential,
            body
          ),
          signal: controller.signal,
        }
      ));
      diagnosticarRadar('http.resposta', `status_${response.status}`);

      const resultado = await interpretarRespostaRadar<T>(response);
      diagnosticarRadar('http.formato', resultado.ok ? 'ok' : resultado.diagnostico.categoria);

      if (!resultado.ok) {
        // Código do erro no log de diagnóstico (só DEV, via diagnosticarRadar),
        // sanitizado: sem corpo, token ou credencial.
        diagnosticarRadar('http.erro', codigoErroRadar(resultado.codigo));
        // Diagnóstico de desenvolvimento sem corpo, token ou credencial.
        // Erros JSON do backend são esperados e não geram ruído no console.
        if (
          __DEV__ &&
          resultado.diagnostico.categoria !== 'problema'
        ) {
          console.warn(
            `[Radar remoto] ${resultado.diagnostico.mensagem}`
          );
        }

        throw new ErroRadarRemoto(
          resultado.status,
          resultado.codigo
        );
      }

      return resultado.dados as T;
    } finally {
      clearTimeout(timeout);
    }
  },

  async token(ask) {
    if (!projectId) {
      diagnosticarRadar('push.project-id', 'ausente');
      throw new ErroRadarRemoto(0);
    }

    await etapaRadar('push.canal', () => Notifications.setNotificationChannelAsync(
      'radar-espera-updates-v1',
      {
        name: 'Radar de Espera',
        importance: Notifications.AndroidImportance.LOW,
        sound: null,
        enableVibrate: false,
        showBadge: false,
      }
    ));

    let permissions =
      await etapaRadar('push.permissoes.consultar', () => Notifications.getPermissionsAsync());

    if (
      !permissions.granted &&
      permissions.canAskAgain &&
      ask
    ) {
      permissions =
        await etapaRadar('push.permissoes.solicitar', () => Notifications.requestPermissionsAsync());
    }

    if (!permissions.granted) {
      throw new ErroRadarRemoto(
        0,
        'permissao_negada'
      );
    }

    const devicePushToken = await etapaRadar('push.fcm-token', () => Notifications.getDevicePushTokenAsync());
    return (
      await etapaRadar('push.expo-token', () => Notifications.getExpoPushTokenAsync({
        projectId,
        devicePushToken,
      }))
    ).data;
  },

  async clearNotifications(current) {
    diagnosticarRadar('notificacoes.limpar', 'inicio');
    clienteRadarEspera.invalidar();

    const limpezaLocal = await clienteRadarEspera.remover();
    diagnosticarRadar('notificacoes.limpeza-local', limpezaLocal);

    const items =
      await Notifications.getPresentedNotificationsAsync();

    await Promise.all(
      items
        .filter(n => {
          const data = n.request.content.data;

          const keep =
            data?.mode === 'remote-radar' &&
            sessaoRemotaAtiva(current, Date.now()) &&
            data.sessionId === current?.sessaoId &&
            data.revision === current?.revisao &&
            Date.parse(String(data.validUntil)) >
              Date.now();
          const fimProximo = interpretarPushFimProximo(data);
          const keepFimProximo = fimProximo !== null
            && sessaoRemotaAtiva(current, Date.now())
            && fimProximo.sessaoId === current?.sessaoId
            && fimProximo.fimUtc !== null
            && fimProximo.fimUtc === fimSessaoRemota(current);

          return (
            !keep && !keepFimProximo &&
            (
              ['remote-radar', 'radar-enrollment'].includes(
                String(data?.mode)
              ) ||
              fimProximo !== null ||
              n.request.identifier ===
                IDENTIFICADOR_RADAR_ESPERA
            )
          );
        })
        .map(n =>
          Notifications.dismissNotificationAsync(
            n.request.identifier
          )
        )
    );
    diagnosticarRadar('notificacoes.limpar', 'ok');
  },

  async startLocalNotification(session) {
    if (!nativeV1) return;
    const { requireNativeModule } = await import('expo-modules-core');
    const native = requireNativeModule<{
      startRadarNotification: (id: string, presentationJson: string) => Promise<void>;
    }>('RadarNativeNotification');
    // Apresentacao inicial sem previsao: o push seguinte substitui no
    // mesmo id com parada, linhas e token de parar.
    await native.startRadarNotification(session.sessaoId, JSON.stringify({
      paradaNome: 'acompanhando', linhas: [], maisLinhas: 0, maisPrevisoes: 0, buscando: true,
    }));
  },

  async stopLocalSession(sessionId) {
    if (!nativeV1) return;
    const { requireNativeModule } = await import('expo-modules-core');
    const native = requireNativeModule<{ stopRadarNotification: (id: string | null) => Promise<boolean> }>(
      'RadarNativeNotification',
    );
    await native.stopRadarNotification(sessionId);
  },
});
diagnosticarRadar('modulo.android', 'carregado');

configurarRecebimentoRemoto(data =>
  // Aviso previo com o app aberto quem mostra e o toast, sem duplicar banner.
  data.mode === MODO_PUSH_AVISO_PREVIO || interpretarPushFimProximo(data)
    ? false
    : data.mode === 'aviso' ||
      data.mode === 'atualizacao' ||
      data.mode === 'reporte-resposta' ||
      data.mode === 'reporte-novo'
      ? true
      : radarRemotoAndroid.autorizarNotificacao(data)
);

// Canal e categoria do aviso previo sao registrados na abertura do app em
// avisoPrevioCanalCategoria, sem depender deste modulo carregar.

Notifications.addNotificationReceivedListener(
  notification => {
    const dados = notification.request.content.data;
    if (dados?.mode === 'radar-enrollment') {
      void radarRemotoAndroid.confirmar(dados);
    }
    // Aviso previo em primeiro plano nao vira banner (quem avisa e o
    // toast): o recebimento reavalia o toast na hora, sem esperar o timer
    // agendado a partir da lista antiga.
    if (interpretarPushAvisoPrevio(dados)) {
      notificarProgramacoesAlteradas();
    }
    // Fim proximo com o app aberto: toast com Estender, sem banner
    // duplicado. Fechado, quem posta e o modulo nativo.
    const fimProximo = interpretarPushFimProximo(dados);
    if (fimProximo && AppState.currentState === 'active') {
      const texto = textoFimProximo(fimProximo.fimUtc, Date.now());
      mostrarToast({
        tipo: 'neutro',
        titulo: texto.titulo,
        descricao: texto.descricao,
        acaoRotulo: ROTULO_ESTENDER_FIM_PROXIMO,
        acaoSecundariaRotulo: ROTULO_ENCERRAR_FIM_PROXIMO,
        onAcaoSecundaria: () => { void radarRemotoAndroid.encerrar(); },
        duracaoMs: 15000,
        onAcao: () => {
          void radarRemotoAndroid.estender().then(resultado => {
            if (resultado?.estendida) {
              const fim = fimSessaoRemota(resultado.sessao);
              mostrarToast({ tipo: 'sucesso', titulo: 'Radar estendido por 30 min',
                descricao: fim ? `Acompanhamento até ${new Date(fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : undefined });
            } else if (resultado) {
              mostrarToast({ tipo: 'erro', titulo: 'Não foi possível estender',
                descricao: mensagemExtensaoRecusada(resultado.motivo) });
            }
          });
        },
      });
    }
  }
);

// A abertura pelo toque pode entregar a mesma resposta pelo listener e pela
// ultima resposta. A guarda curta evita executar a acao duas vezes.
let ultimaRespostaTratada = '';
let ultimaRespostaTratadaEm = 0;

// Ack de apresentacao no mesmo armazenamento que o toast le: tocar na
// notificacao ou agir nela encerra a apresentacao daquela ocorrencia,
// sem toast duplicado ao abrir o app.
function registrarApresentada(programacaoId: string, ocorrenciaUtc: string | null) {
  if (!ocorrenciaUtc) return;
  const chave = chaveAvisoPrevio(programacaoId, ocorrenciaUtc);
  void (async () => {
    const atuais = interpretarApresentadas(
      await AsyncStorage.getItem(CHAVE_APRESENTADAS_AVISO_PREVIO), Date.now());
    atuais.add(chave);
    await AsyncStorage.setItem(
      CHAVE_APRESENTADAS_AVISO_PREVIO, JSON.stringify([...atuais]));
  })().catch(() => {});
}

function tratarRespostaNotificacao(
  response: Notifications.NotificationResponse | null
) {
  const dados = response?.notification.request.content.data;
  if (!response || !dados) return;
  const chaveResposta = [
    response.notification.request.identifier,
    response.notification.date,
    response.actionIdentifier,
  ].join('|');
  const agora = Date.now();
  if (chaveResposta === ultimaRespostaTratada && agora - ultimaRespostaTratadaEm < 5000) return;
  ultimaRespostaTratada = chaveResposta;
  ultimaRespostaTratadaEm = agora;
  if (dados.mode === 'radar-enrollment') {
    void radarRemotoAndroid.confirmar(dados);
  }
  const avisoPrevio = interpretarPushAvisoPrevio(dados);
  if (avisoPrevio) {
    registrarApresentada(avisoPrevio.programacaoId, avisoPrevio.ocorrenciaUtc);
    if (response?.actionIdentifier === ACAO_ANTECIPAR_AVISO_PREVIO) {
      // Antecipar ativa o radar agora, so nesta ocorrencia. So dispensa
      // a notificacao se o servidor confirmou a ativacao (status ativada
      // ou ja_ativada); sessao_ja_ativa, pulada, expirada e falha mantem
      // o aviso com os botoes para tentar de novo ou silenciar.
      void radarRemotoAndroid.anteciparOcorrenciaProgramacao(avisoPrevio.programacaoId, avisoPrevio.ocorrenciaUtc)
        .then(resultado => {
          if (!resultado.antecipada) return;
          notificarOcorrenciaAntecipada(avisoPrevio.programacaoId);
          return Notifications.dismissNotificationAsync(
            response.notification.request.identifier
          );
        })
        .catch(() => {});
    } else if (response?.actionIdentifier === ACAO_SILENCIAR_AVISO_PREVIO) {
      // Silenciar pula so esta ocorrencia; a recorrencia continua ativa.
      // So dispensa a notificacao se o servidor confirmou o pulo.
      void radarRemotoAndroid.pularOcorrenciaProgramacao(avisoPrevio.programacaoId, avisoPrevio.ocorrenciaUtc)
        .then(resultado => {
          if (!resultado.pulada) return;
          notificarOcorrenciaSilenciada(avisoPrevio.programacaoId);
          return Notifications.dismissNotificationAsync(
            response.notification.request.identifier
          );
        })
        .catch(() => {});
    } else {
      // Toque na notificacao ou na acao Abrir leva a tela do Radar Programado.
      solicitarAberturaRadarProgramado(avisoPrevio.programacaoId);
    }
  }
  const fimProximoResposta = interpretarPushFimProximo(dados);
  if (fimProximoResposta) {
    if (response?.actionIdentifier === ACAO_ESTENDER_FIM_PROXIMO) {
      void radarRemotoAndroid.estender().then(resultado => {
        if (resultado?.estendida) {
          return Notifications.dismissNotificationAsync(
            response.notification.request.identifier);
        }
        return undefined;
      }).catch(() => {});
    } else if (response?.actionIdentifier === ACAO_ENCERRAR_FIM_PROXIMO) {
      void radarRemotoAndroid.encerrar()
        .then(() => Notifications.dismissNotificationAsync(
          response.notification.request.identifier))
        .catch(() => {});
    } else {
      void radarRemotoAndroid.reconciliar();
    }
  }
  // Toque em push de aviso ou resposta de reporte abre o link, quando houver.
  if (
    (dados.mode === 'aviso' ||
      dados.mode === 'atualizacao' ||
      dados.mode === 'reporte-resposta') &&
    typeof dados.url === 'string' &&
    dados.url
  ) {
    void Linking.openURL(dados.url).catch(() => {});
  }
}

Notifications.addNotificationResponseReceivedListener(
  tratarRespostaNotificacao
);

// Toque que abriu o app fechado nao passa pelo listener; vem na ultima
// resposta. Limpar depois de tratar impede reprocessar a cada abertura.
void Notifications.getLastNotificationResponseAsync()
  .then(async response => {
    if (!response) return;
    try {
      tratarRespostaNotificacao(response);
    } finally {
      await Notifications.clearLastNotificationResponseAsync();
    }
  })
  .catch(() => {});

// Silenciar e Antecipar com o processo morto quem executa e o receiver nativo, com o
// token assinado do aviso. O JS so sincroniza as origens HTTPS da API na
// abertura (o receiver nao le o SecureStore nem a configuracao do app) e
// funciona como rede de seguranca: se o receiver falhou, o pendente e
// tentado de novo aqui com a credencial e limpo apos confirmar, o que
// tambem dispensa a notificacao de falha que ficou na bandeja.
interface ModuloSilenciarNativo {
  sincronizarOrigensRadar: (origensJson: string) => Promise<boolean>;
  obterSilenciarPendente: () => Promise<string>;
  limparSilenciarPendente: (programacaoId: string, ocorrenciaUtc: string) => Promise<boolean>;
  obterPararPendente?: () => Promise<string>;
  limparPararPendente?: (sessaoId: string) => Promise<boolean>;
  obterEstenderPendente?: () => Promise<string>;
  limparEstenderPendente?: (sessaoId: string) => Promise<boolean>;
  consumirAberturaAvisoPrevio?: () => Promise<string>;
  addListener?: (evento: string, ouvinte: () => void) => { remove: () => void };
}

async function moduloNativo(): Promise<ModuloSilenciarNativo | null> {
  if (!nativeV1) return null;
  try {
    const { requireNativeModule } = await import('expo-modules-core');
    return requireNativeModule<ModuloSilenciarNativo>('RadarNativeNotification');
  } catch {
    return null;
  }
}

// Toque na notificacao nativa do aviso previo abre a lista do Radar
// Programado. O nativo guarda a abertura pendente (extras do launch
// intent com o processo morto, OnNewIntent com o app aberto) e o JS
// consome uma unica vez: na carga do modulo, no evento do novo intent e
// ao voltar para primeiro plano. O pedido de abertura fica pendente ate
// a tela montar, como no toque do toast e do push do Expo.
let aberturaNativaConsumindo = false;
async function consumirAberturaNativa(): Promise<void> {
  if (aberturaNativaConsumindo) return;
  aberturaNativaConsumindo = true;
  try {
    const nativo = await moduloNativo();
    if (!nativo?.consumirAberturaAvisoPrevio) return;
    const abertura = interpretarAberturaAvisoPrevio(
      await nativo.consumirAberturaAvisoPrevio(),
    );
    if (!abertura) return;
    registrarApresentada(abertura.programacaoId, abertura.ocorrenciaUtc);
    diagnosticarRadar('aviso-previo.abertura-nativa', 'consumida');
    solicitarAberturaRadarProgramado(abertura.programacaoId);
  } catch {
    diagnosticarRadar('aviso-previo.abertura-nativa', 'indisponivel');
  } finally {
    aberturaNativaConsumindo = false;
  }
}

void (async () => {
  const nativo = await moduloNativo();
  nativo?.addListener?.('aberturaAvisoPrevio', () => void consumirAberturaNativa());
  await consumirAberturaNativa();
})();

AppState.addEventListener('change', estado => {
  if (estado === 'active') {
    void consumirAberturaNativa();
    // Pendente do receiver (Antecipar/Silenciar que falhou na
    // notificacao) tambem e tentado ao abrir/voltar ao app, nao so na
    // carga do modulo: sem isso, "abra o app" nao disparava o retry
    // com o processo ja vivo.
    void sincronizarSilenciarNativo(true);
  }
});

let sincronizandoSilenciarNativo = false;
let ultimaSincronizacaoSilenciarNativo = 0;
async function sincronizarSilenciarNativo(forcar = false): Promise<void> {
  if (!nativeV1 || sincronizandoSilenciarNativo) return;
  const agora = Date.now();
  // Periodico e espacado; voltar ao app forca, mas sem martelar em
  // alternancias rapidas de primeiro plano.
  if (agora - ultimaSincronizacaoSilenciarNativo < (forcar ? 5_000 : 20_000)) return;
  sincronizandoSilenciarNativo = true;
  ultimaSincronizacaoSilenciarNativo = agora;
  try {
    const { requireNativeModule } = await import('expo-modules-core');
    const nativo = requireNativeModule<ModuloSilenciarNativo>('RadarNativeNotification');
    const origens = [
      ...((Constants.expoConfig?.extra?.radarApiOrigins ?? []) as string[]),
      configuredOrigin,
      baseUrl,
    ].filter((origem, indice, todas) =>
      typeof origem === 'string' && origem.startsWith('https://')
      && todas.indexOf(origem) === indice);
    if (origens.length) await nativo.sincronizarOrigensRadar(JSON.stringify(origens));
    const pendentes = JSON.parse(await nativo.obterSilenciarPendente()) as {
      programacaoId?: unknown; ocorrenciaUtc?: unknown; acao?: unknown;
    }[];
    for (const pendente of Array.isArray(pendentes) ? pendentes : []) {
      const { programacaoId, ocorrenciaUtc } = pendente;
      if (typeof programacaoId !== 'string' || typeof ocorrenciaUtc !== 'string') continue;
      // Pendente antigo nao tem acao: era sempre Silenciar.
      const antecipar = pendente.acao === 'antecipar';
      // Antecipar e silenciar valem ate o fim normal da ocorrencia
      // (inicio + 1h, o fimUtc do push): o backend aceita antecipar
      // nessa janela inteira e responde ja_ativada se o executor ja
      // tiver ativado no horario. Fora da validade, limpa registro e
      // notificacao em vez de tentar para sempre.
      const validade = Date.parse(ocorrenciaUtc) + 60 * 60_000;
      if (validade <= Date.now()) {
        await nativo.limparSilenciarPendente(programacaoId, ocorrenciaUtc);
        continue;
      }
      try {
        if (antecipar) {
          const resultado = await radarRemotoAndroid
            .anteciparOcorrenciaProgramacao(programacaoId, ocorrenciaUtc);
          // Credencial invalida pode se resolver com a revalidacao do
          // app aberto; manter o pendente para a proxima tentativa
          // dentro da validade. Os demais status sao definitivos.
          if (resultado.status !== 'credencial_invalida') {
            await nativo.limparSilenciarPendente(programacaoId, ocorrenciaUtc);
          }
          if (resultado.antecipada) notificarOcorrenciaAntecipada(programacaoId);
          // Status fora do sucesso (sessao_ja_ativa, pulada, expirada)
          // tambem limpa o pendente: a ocorrencia nao foi consumida e o
          // executor tenta no horario normal, sem retentar a cada abertura.
          diagnosticarRadar('aviso-previo.antecipar-pendente',
            resultado.antecipada ? 'confirmado' : codigoErroRadar(resultado.status ?? undefined));
        } else {
          const resultado = await radarRemotoAndroid
            .pularOcorrenciaProgramacao(programacaoId, ocorrenciaUtc);
          await nativo.limparSilenciarPendente(programacaoId, ocorrenciaUtc);
          if (resultado.pulada) notificarOcorrenciaSilenciada(programacaoId);
          diagnosticarRadar('aviso-previo.silenciar-pendente', 'confirmado');
        }
      } catch {
        diagnosticarRadar(
          antecipar ? 'aviso-previo.antecipar-pendente' : 'aviso-previo.silenciar-pendente',
          'falha',
        );
      }
    }
    // Parar radar pela notificacao que nao confirmou no backend (sem
    // token no payload ou sem rede): encerra com a credencial, mas so
    // se a sessao do backend ainda for a que foi parada; sessao nova
    // criada depois nao e encerrada por um pendente velho.
    if (nativo.obterPararPendente && nativo.limparPararPendente) {
      const pararPendentes = JSON.parse(await nativo.obterPararPendente()) as {
        sessaoId?: unknown;
      }[];
      for (const pendente of Array.isArray(pararPendentes) ? pararPendentes : []) {
        const sessaoId = pendente.sessaoId;
        if (typeof sessaoId !== 'string' || !sessaoId) continue;
        try {
          await radarRemotoAndroid.reconciliar();
          if (radarRemotoAndroid.estado.sessao?.sessaoId === sessaoId) {
            await radarRemotoAndroid.encerrar();
            diagnosticarRadar('radar.parar-pendente', 'confirmado');
          }
          await nativo.limparPararPendente(sessaoId);
        } catch {
          diagnosticarRadar('radar.parar-pendente', 'falha');
        }
      }
    }
    // Estender pelo aviso de fim proximo que nao confirmou no
    // backend: tenta com a credencial, so se a sessao vigente ainda
    // for a do aviso e o fim dela ainda nao passou.
    if (nativo.obterEstenderPendente && nativo.limparEstenderPendente) {
      const estenderPendentes = JSON.parse(
        await nativo.obterEstenderPendente()) as {
        sessaoId?: unknown; fimUtc?: unknown;
      }[];
      for (const pendente of Array.isArray(estenderPendentes) ? estenderPendentes : []) {
        const sessaoId = pendente.sessaoId;
        if (typeof sessaoId !== 'string' || !sessaoId) continue;
        try {
          await radarRemotoAndroid.reconciliar();
          const atual = radarRemotoAndroid.estado.sessao;
          const fimPendente = typeof pendente.fimUtc === 'string'
            ? Date.parse(pendente.fimUtc) : NaN;
          if (atual?.sessaoId === sessaoId
            && radarRemotoAndroid.estado.modo === 'ativo'
            && (!Number.isFinite(fimPendente) || fimPendente > Date.now())) {
            const resultado = await radarRemotoAndroid.estender();
            diagnosticarRadar('radar.estender-pendente',
              resultado?.estendida ? 'confirmado' : 'recusado');
          }
          await nativo.limparEstenderPendente(sessaoId);
        } catch {
          diagnosticarRadar('radar.estender-pendente', 'falha');
        }
      }
    }
  } catch {
    diagnosticarRadar('aviso-previo.silenciar-nativo', 'indisponivel');
  } finally {
    sincronizandoSilenciarNativo = false;
  }
}

void sincronizarSilenciarNativo(true);
// Com o app aberto em primeiro plano nao ha transicao de AppState
// quando o botao da notificacao falha: a checagem periodica barata
// (leitura do pendente nativo) faz o retry autenticado acontecer em
// segundos, sem esperar fechar e reabrir o app.
setInterval(() => {
  if (AppState.currentState === 'active') void sincronizarSilenciarNativo();
}, 20_000);

// Expo Android also emits this event when getDevicePushTokenAsync reads an
// unchanged token. Re-enqueuing reconciliation on every read creates a loop.
// Keep only an in-memory comparison; foreground recovery remains independent.
let ultimoTokenNotificado: string | undefined;
Notifications.addPushTokenListener(token => {
  if (typeof token.data !== 'string' || token.data === ultimoTokenNotificado) return;
  ultimoTokenNotificado = token.data;
  if (AppState.currentState === 'active') {
    // Token novo vale para os dois enrollments, nao so para a sessao do
    // Radar: sem isso o vinculo de avisos ficaria com o token antigo.
    void radarRemotoAndroid.reconciliar()
      .then(() => radarRemotoAndroid.garantirPush())
      .catch(() => {});
    void registrarDispositivoAvisos({ forcar: true });
  }
});
