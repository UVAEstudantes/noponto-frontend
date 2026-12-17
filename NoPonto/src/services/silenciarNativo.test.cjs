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

test('aviso previo usa o visual do Radar ativo sem alterar os layouts dele', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // Mesma montagem rica do Radar ativo, em layouts proprios do aviso.
  assert.match(receiver, /DecoratedCustomViewStyle\(\)/);
  assert.match(receiver, /setCustomContentView\(visao\(context, R\.layout\.radar_aviso_previo_collapsed/);
  assert.match(receiver, /setCustomBigContentView\(visaoExpandida\(/);
  assert.match(receiver, /setCustomHeadsUpContentView\(visao\(context, R\.layout\.radar_aviso_previo_heads_up/);
  assert.match(receiver, /R\.layout\.radar_aviso_previo_expanded/);
  assert.doesNotMatch(receiver, /radar_notification_(collapsed|expanded|heads_up)/);
  // Cor de acento e icone na acao, como o Radar; texto de sempre segue
  // no builder como fallback e o toque continua abrindo o app.
  assert.match(receiver, /setColor\(Color\.rgb\(255, 193, 7\)\)/);
  assert.match(receiver, /addAction\(R\.drawable\.radar_aviso_silenciar, "Silenciar dessa vez"/);
  assert.match(receiver, /setContentTitle\(titulo\)/);
  assert.match(receiver, /setContentText\(mensagem\)/);
  assert.match(receiver, /setContentIntent\(intentAbrirApp\(context, rotulo\)\)/);
  // Nome e horario vem do payload que o backend ja envia, com fallback
  // para o titulo; a contagem sai da mensagem e a falha troca o
  // destaque mantendo nome e horario nos extras do PendingIntent.
  assert.match(receiver, /data\["horaLocal"\]/);
  assert.match(receiver, /nomeExibicao\(data\["nome"\], titulo, hora\)/);
  assert.match(receiver, /começa em \(\\\\d\{1,2\}\) min/);
  assert.match(receiver, /"falha ao silenciar"/);
  assert.match(receiver, /EXTRA_NOME/);
  assert.match(receiver, /EXTRA_HORA/);
  // Todo id citado no Kotlin existe em algum layout do modulo e os
  // layouts do aviso reaproveitam o chip amarelo da linha do Radar.
  const layouts = ['collapsed', 'expanded', 'heads_up']
    .map(nome => ler(`${modulo}/res/layout/radar_aviso_previo_${nome}.xml`));
  layouts.forEach(layout => assert.match(layout, /@drawable\/radar_route_badge/));
  const idsLayouts = new Set(layouts.flatMap(layout =>
    [...layout.matchAll(/@\+id\/(\w+)/g)].map(m => m[1])));
  [...receiver.matchAll(/R\.id\.(aviso_\w+)/g)]
    .forEach(m => assert.ok(idsLayouts.has(m[1]), `id ${m[1]} sem layout`));
  assert.match(ler(`${modulo}/res/drawable/radar_aviso_silenciar.xml`), /<vector/);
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
