import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registrarDispositivoAvisos } from './avisosApi';
import { registrarEventoDiagnostico } from './diagnostico';

export interface OpcoesEnrollmentsPush {
  // true somente em ponto de uso com contexto (enviar reporte, ativar ou
  // programar radar); na abertura do app a permissao nunca e pedida.
  solicitarPermissao: boolean;
  // false quando o fluxo chamador ja fez o enrollment do Radar (ativar,
  // preparar programacoes) e so falta o de avisos.
  incluirRadar?: boolean;
}

// Ponto comum dos enrollments de push: permissao e token nao dependem de
// uma feature especifica. Com a permissao concedida, registra o token no
// enrollment de avisos (resposta de reporte, avisos) e no do Radar (aviso
// previo, sessao), sem a tela precisar conhecer os dois. Retorna true se
// a permissao esta concedida; falha de rede nao lanca nem bloqueia o uso.
const emAndamento = new Map<string, Promise<boolean>>();

export function garantirEnrollmentsPush(
  opcoes: OpcoesEnrollmentsPush,
): Promise<boolean> {
  // Chamadas simultaneas iguais compartilham o trabalho: abertura do app
  // e um ponto de uso nao registram duas vezes nem pedem permissao em dobro.
  const chave = `${opcoes.solicitarPermissao}|${opcoes.incluirRadar !== false}`;
  const existente = emAndamento.get(chave);
  if (existente) return existente;
  const trabalho = executar(opcoes).finally(() => {
    if (emAndamento.get(chave) === trabalho) emAndamento.delete(chave);
  });
  emAndamento.set(chave, trabalho);
  return trabalho;
}

async function executar(opcoes: OpcoesEnrollmentsPush): Promise<boolean> {
  try {
    let permissao = await Notifications.getPermissionsAsync();
    if (!permissao.granted && permissao.canAskAgain && opcoes.solicitarPermissao)
      permissao = await Notifications.requestPermissionsAsync();
    if (!permissao.granted) {
      registrarEventoDiagnostico('push: permissao nao concedida', 'push');
      return false;
    }
  } catch {
    registrarEventoDiagnostico('push: falha ao ler permissao', 'push');
    return false;
  }

  // Avisos primeiro e aguardado: a resposta de um reporte depende deste
  // vinculo ja existir no servidor. Forcar ignora o marcador local fresco
  // porque o servidor pode ter perdido o vinculo sem o app saber.
  await registrarDispositivoAvisos({ forcar: true });

  if (opcoes.incluirRadar !== false
    && Platform.OS === 'android'
    && Constants.expoConfig?.extra?.radarRemoteEnabled === true) {
    try {
      // Import dinamico: o modulo do Radar remoto so carrega com a
      // feature habilitada, como nos demais pontos do app.
      const modulo = await import('./radarRemotoAndroid');
      await modulo.radarRemotoAndroid.garantirPush();
    } catch {
      // Sem rede ou sem confirmacao ainda: a proxima abertura ou ponto de
      // uso tenta de novo. O evento deixa o rastro no diagnostico.
      registrarEventoDiagnostico('push: enrollment do radar falhou', 'push');
    }
  }
  return true;
}
