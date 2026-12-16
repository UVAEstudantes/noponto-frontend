const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ler = relativo => fs.readFileSync(path.resolve(__dirname, relativo), 'utf8');
const modulo = '../../modules/radar-native-notification/android/src/main';

test('silenciar fora de primeiro plano e montado pelo nativo, com fallback Expo', () => {
  const servico = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarFirebaseMessagingService.kt`);
  // Processo morto/segundo plano: notificacao nativa com receiver proprio.
  assert.match(servico, /!RadarAppForeground\.emPrimeiroPlano\(\)/);
  assert.match(servico, /RadarAvisoPrevioNativo\.mostrar\(this, data\)/);
  // Primeiro plano ou backend sem token: caminho do expo-notifications
  // continua, com categoria e canal registrados de sempre.
  assert.match(servico, /CATEGORIA_AVISO_PREVIO = "radar_aviso_previo"/);
  assert.match(servico, /CANAL_AVISO_PREVIO = "radar-aviso-previo-v1"/);
  assert.match(servico, /dados\["categoryId"\] = categoria/);
});

test('receiver chama o pulo assinado e so dispensa com confirmacao', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  assert.match(receiver, /\/pular-ocorrencia-assinado/);
  assert.match(receiver, /put\("ocorrenciaUtc", ocorrenciaUtc\)/);
  assert.match(receiver, /put\("token", token\)/);
  // Confirmado dispensa; falha mantem a notificacao com texto de falha e
  // registra pendente para o JS tentar com a credencial ao abrir.
  assert.match(receiver, /ResultadoSilenciar\.CONFIRMADO -> \{[\s\S]*?cancelar\(context, rotulo\)/);
  assert.match(receiver, /ResultadoSilenciar\.FALHA -> \{[\s\S]*?registrarPendente/);
  assert.match(receiver, /Não foi possível silenciar/);
  // 404 de backend antigo sem a rota nao finge sucesso.
  assert.match(receiver, /status == 404 && texto\.contains\("programacao_inexistente"\)/);
  // Botao e broadcast explicito imutavel, sem depender de abrir o app.
  assert.match(receiver, /PendingIntent\.getBroadcast/);
  assert.match(receiver, /FLAG_IMMUTABLE/);
  assert.match(receiver, /"Silenciar dessa vez"/);
});

test('manifesto registra receiver e provider sem exportar', () => {
  const manifesto = ler(`${modulo}/AndroidManifest.xml`);
  assert.match(manifesto, /RadarAvisoPrevioReceiver"[\s\S]*?android:exported="false"/);
  assert.match(manifesto, /RadarAppForegroundProvider"[\s\S]*?android:exported="false"/);
});

test('JS sincroniza origens e tenta o pendente com a credencial ao abrir', () => {
  const android = ler('./radarRemotoAndroid.ts');
  assert.match(android, /sincronizarOrigensRadar\(JSON\.stringify\(origens\)\)/);
  assert.match(android, /obterSilenciarPendente\(\)/);
  assert.match(android, /pularOcorrenciaProgramacao\(programacaoId, ocorrenciaUtc\)/);
  assert.match(android, /limparSilenciarPendente\(programacaoId, ocorrenciaUtc\)/);
  const nativo = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  assert.match(nativo, /AsyncFunction\("sincronizarOrigensRadar"\)/);
  assert.match(nativo, /AsyncFunction\("obterSilenciarPendente"\)/);
  assert.match(nativo, /AsyncFunction\("limparSilenciarPendente"\)/);
});
