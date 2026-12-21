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
  assert.match(receiver, /"pular-ocorrencia-assinado"/);
  assert.match(receiver, /put\("ocorrenciaUtc", ocorrenciaUtc\)/);
  assert.match(receiver, /put\("token", token\)/);
  // Confirmado dispensa; falha mantem a notificacao com texto de falha e
  // registra pendente para o JS tentar com a credencial ao abrir.
  assert.match(receiver, /ResultadoAcao\.CONFIRMADO -> \{[\s\S]*?cancelar\(context, rotulo\)/);
  assert.match(receiver, /ResultadoAcao\.FALHA,[\s\S]*?ResultadoAcao\.RECUSADO -> \{[\s\S]*?registrarPendente/);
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
  assert.match(receiver, /setContentIntent\(intentAbrirApp\(context, rotulo, programacaoId, ocorrenciaUtc\)\)/);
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


test('antecipar nativo segue o padrao do silenciar, com token proprio', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // Rota assinada propria, corpo igual ao do pulo assinado.
  assert.match(receiver, /"antecipar-ocorrencia-assinado"/);
  assert.match(receiver, /anteciparToken/);
  // Botao com rotulo igual ao da categoria Expo e do toast, broadcast
  // proprio distinguido por acao e data do PendingIntent.
  assert.match(receiver, /addAction\(R\.drawable\.radar_aviso_antecipar, "Antecipar"/);
  assert.match(receiver, /ACTION_ANTECIPAR/);
  assert.match(receiver, /aviso-previo\/\$\{acao\.chavePendente\}/);
  // Falha mantem a notificacao com texto proprio e pendente com a acao,
  // para o JS tentar a antecipacao autenticada ao abrir.
  assert.match(receiver, /Não foi possível antecipar/);
  assert.match(receiver, /"falha ao antecipar"/);
  assert.match(receiver, /\.put\("acao", acao\.chavePendente\)/);
  // Sem token de antecipar no payload, so o Silenciar aparece; sem
  // nenhum token, cai no caminho Expo.
  assert.match(receiver, /if \(tokenSilenciar == null && tokenAntecipar == null\) return false/);
  assert.match(receiver, /if \(tokenAntecipar != null\)/);
  assert.match(ler(`${modulo}/res/drawable/radar_aviso_antecipar.xml`), /<vector/);
  // Categoria Expo e toast usam o mesmo rotulo e identificador.
  const categoria = ler('./avisoPrevioCanalCategoria.ts');
  assert.match(categoria, /ACAO_ANTECIPAR_AVISO_PREVIO/);
  assert.match(categoria, /ROTULO_ANTECIPAR_AVISO_PREVIO/);
  const aviso = ler('./radarAvisoPrevio.ts');
  assert.match(aviso, /ACAO_ANTECIPAR_AVISO_PREVIO = 'antecipar'/);
  assert.match(aviso, /ROTULO_ANTECIPAR_AVISO_PREVIO = 'Antecipar'/);
  const toast = ler('../components/AvisoPrevioRadar.tsx');
  assert.match(toast, /ROTULO_ANTECIPAR_AVISO_PREVIO/);
  assert.match(toast, /anteciparOcorrenciaProgramacao/);
  // Rede de seguranca do JS distingue a acao pendente.
  const android = ler('./radarRemotoAndroid.ts');
  assert.match(android, /pendente\.acao === 'antecipar'/);
  assert.match(android, /anteciparOcorrenciaProgramacao\(programacaoId, ocorrenciaUtc\)/);
});

test('antecipar nativo so confirma com status de sucesso do backend', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // 200 do antecipar assinado passa pela leitura do status; o 200 do
  // silenciar segue confirmando direto.
  assert.match(receiver, /status == 200 && acao == AcaoAvisoPrevio\.ANTECIPAR/);
  assert.match(receiver, /"ativada", "ja_ativada" -> ResultadoRemoto\(ResultadoAcao\.CONFIRMADO/);
  assert.match(receiver, /"sessao_ja_ativa" -> ResultadoRemoto\(ResultadoAcao\.SESSAO_JA_ATIVA/);
  for (const status of ['pulada', 'cedo_demais', 'expirada',
    'ocorrencia_invalida', 'credencial_invalida']) {
    assert.match(receiver, new RegExp(`"${status}"`));
  }
  // sessao_ja_ativa nao dispensa como sucesso nem finge falha de
  // conexao: texto proprio, botoes mantidos e pendente para o JS.
  assert.match(receiver, /ResultadoAcao\.SESSAO_JA_ATIVA -> \{[\s\S]*?registrarPendente/);
  assert.match(receiver, /radar já ativo/);
  assert.match(receiver, /Já tem um radar ativo agora/);
  // Toast diferencia o mesmo caso da falha generica.
  const toast = ler('../components/AvisoPrevioRadar.tsx');
  assert.match(toast, /resultado\.status === 'sessao_ja_ativa'/);
  assert.match(toast, /Já tem um radar ativo agora/);
  // Core usa a interpretacao explicita, sem inferir sucesso por sessaoId.
  const core = ler('./radarRemotoCore.ts');
  assert.match(core, /interpretarRespostaAntecipar/);
  assert.doesNotMatch(core, /typeof resultado\?\.sessaoId/);
});

test('toque na notificacao nativa abre a lista pelo deep-link consumido no JS', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // Extras identificam o toque como aviso previo, com programacao e
  // ocorrencia; sem data URI para nao cair em rota do expo-router.
  assert.match(receiver, /putExtra\(EXTRA_ABRIR_MODO, MODO_AVISO_PREVIO\)/);
  assert.match(receiver, /putExtra\(EXTRA_ABRIR_PROGRAMACAO_ID, programacaoId\)/);
  assert.match(receiver, /putExtra\(EXTRA_ABRIR_OCORRENCIA_UTC, ocorrenciaUtc\)/);
  assert.doesNotMatch(receiver, /setData\(Uri\.parse\("noponto:\/\/radar-programado/);
  // Abertura pendente de consumo unico, com validade curta.
  assert.match(receiver, /fun consumirAberturaPendente/);
  assert.match(receiver, /remove\(KEY_ABERTURA_PENDENTE\)/);
  assert.match(receiver, /5 \* 60_000L/);
  const moduloKt = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  // App aberto: OnNewIntent guarda e avisa. Processo morto: a funcao de
  // consumo le os extras do intent da activity.
  assert.match(moduloKt, /OnNewIntent \{ intent ->/);
  assert.match(moduloKt, /sendEvent\("aberturaAvisoPrevio"\)/);
  assert.match(moduloKt, /registrarAberturaDoIntent\(context, appContext\.currentActivity\?\.intent\)/);
  // JS consome e pede a tela pelo mesmo caminho do toast/push.
  const android = ler('./radarRemotoAndroid.ts');
  assert.match(android, /consumirAberturaAvisoPrevio/);
  assert.match(android, /solicitarAberturaRadarProgramado\(abertura\.programacaoId\)/);
  assert.match(android, /addListener\?\.\('aberturaAvisoPrevio'/);
});

test('ack de apresentacao evita toast duplicado do que ja foi postado', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // Postou a notificacao nativa, registrou o ack da ocorrencia.
  assert.match(receiver, /notify\(rotulo, idNotificacao\(rotulo\), notificacao\)\s*\n\s*\/\/ Ack de apresentacao/);
  assert.match(receiver, /registrarApresentado\(context, programacaoId, ocorrenciaUtc\)/);
  assert.match(receiver, /fun apresentadosJson/);
  const servico = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarFirebaseMessagingService.kt`);
  // Fallback Expo em segundo plano tambem registra; em primeiro plano
  // quem apresenta e o toast.
  assert.match(servico, /if \(!RadarAppForeground\.emPrimeiroPlano\(\)\) \{\s*\n\s*RadarAvisoPrevioNativo\.registrarApresentado\(/);
  const moduloKt = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  assert.match(moduloKt, /AsyncFunction\("obterAvisosApresentados"\)/);
  // Toast le o ack do nativo a cada avaliacao e junta com o local.
  const toast = ler('../components/AvisoPrevioRadar.tsx');
  assert.match(toast, /obterAvisosApresentados/);
  assert.match(toast, /interpretarApresentadas\(salvoApresentadas, agora\)/);
  assert.match(toast, /new Set\(\[\.\.\.jaAvisadas\.current, \.\.\.apresentadas\.current\]\)/);
});

test('pendente do receiver e tentado com app aberto, nao so na carga', () => {
  const android = ler('./radarRemotoAndroid.ts');
  // Voltar a primeiro plano e checagem periodica em primeiro plano
  // disparam o retry autenticado; guarda evita execucao duplicada.
  assert.match(android, /estado === 'active'\) \{[\s\S]*?sincronizarSilenciarNativo\(true\)/);
  assert.match(android, /setInterval\(\(\) => \{\s*\n\s*if \(AppState\.currentState === 'active'\) void sincronizarSilenciarNativo\(\);/);
  assert.match(android, /sincronizandoSilenciarNativo/);
  // Credencial invalida mantem o pendente para tentar apos revalidar.
  assert.match(android, /resultado\.status !== 'credencial_invalida'/);
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // Recusa mostra o motivo, 401/400 tentam a proxima origem e a leitura
  // tem folga para o caminho pesado do antecipar.
  assert.match(receiver, /fun falhaAntecipar/);
  assert.match(receiver, /ocorrência silenciada/);
  assert.match(receiver, /conexao\.readTimeout = 15_000/);
  assert.doesNotMatch(receiver, /status == 401 \|\| status == 400 -> Resultado/);
  assert.match(receiver, /codigo=\$\{codigo/);
});

test('heads-up cabe na altura do MIUI com duas linhas visiveis', () => {
  for (const nome of ['radar_aviso_previo_heads_up.xml', 'radar_notification_heads_up.xml']) {
    const layout = ler(`${modulo}/res/layout/${nome}`);
    // Piso e respiro contidos: conteudo acima disso e cortado pelo
    // container do heads-up e a barra aparece vazia.
    assert.match(layout, /android:minHeight="48dp"/);
    assert.match(layout, /android:paddingTop="0dp"/);
    assert.match(layout, /android:paddingBottom="10dp"/);
    assert.doesNotMatch(layout, /android:layout_gravity=/);
    assert.doesNotMatch(layout, /android:minHeight="(?:5[3-9]|[6-9]\d|\d{3,})dp"/);
    const ids = [...layout.matchAll(/@\+id\/(\w+)/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${nome} com id duplicado`);
  }
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  // A linha inteira some sem destaque, nao so a contagem.
  assert.match(receiver, /R\.id\.aviso_heads_up_title, R\.id\.aviso_heads_up_row, R\.id\.aviso_heads_up_badge/);
  assert.match(receiver, /nome, hora, destaque, destaque == null, mensagem/);
  const nativo = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  // Terceira linha do Radar ativo nao entra no heads-up.
  assert.match(nativo, /setViewVisibility\(R\.id\.heads_up_next, View\.GONE\)/);
});

test('parar radar pela notificacao encerra no backend com token assinado', () => {
  const stop = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarStopReceiver.kt`);
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  const nativo = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  const android = ler('./radarRemotoAndroid.ts');
  // Token vem do payload do push e fica guardado na sessao nativa.
  assert.match(nativo, /data\["pararToken"\]/);
  assert.match(stop, /KEY_PARAR_TOKEN/);
  assert.match(stop, /pararToken\(context, sessionId\)/);
  // Some local na hora e chama a rota assinada; sem confirmar, pendente.
  assert.match(receiver, /\/radar\/sessao\/\$sessaoId\/parar-assinado/);
  assert.match(stop, /executarPararRemoto\(context, sessionId, token\)/);
  assert.match(stop, /registrarPararPendente\(context, sessionId\)/);
  // JS resolve o pendente com a credencial, so na mesma sessao.
  assert.match(nativo, /AsyncFunction\("obterPararPendente"\)/);
  assert.match(android, /obterPararPendente/);
  assert.match(android, /estado\.sessao\?\.sessaoId === sessaoId/);
});

test('ativar voz pela notificacao liga a preferencia e o painel reconcilia', () => {
  const stop = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarStopReceiver.kt`);
  const nativo = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  const preferencias = ler('./preferenciasVozRadar.ts');
  const programado = ler('../components/mapaComponents/radarProgramado.tsx');
  // Primeira ativacao sem painel: preferencia ligada, alto-falante.
  assert.match(nativo, /fun enableFromNotification/);
  assert.match(nativo, /headphonesOnly = if \(jaConfigurou\) atuais\.headphonesOnly else false/);
  assert.match(stop, /enableFromNotification\(context\)/);
  // Rotulo segue o estado real, nao so o silencio.
  assert.match(nativo, /fun isVoiceActive/);
  assert.match(nativo, /val ativa = RadarVoicePreferencesStore\.isVoiceActive\(context\)/);
  // Painel le o nativo e nao apaga a ativacao feita na notificacao.
  assert.match(nativo, /AsyncFunction\("getVoicePreferences"\)/);
  assert.match(preferencias, /getVoicePreferences/);
  assert.match(preferencias, /nativas\.enabled !== preferencias\.enabled/);
  // Mesma secao de voz do Radar de Espera dentro do Programado.
  assert.match(programado, /import RadarAvisosPorVoz from '\.\/radarAvisosPorVoz'/);
  assert.match(programado, /<RadarAvisosPorVoz tutorialScrollRef=\{rolagem\} \/>/);
});

test('antecipar pela notificacao posta a notificacao do radar na hora', () => {
  const receiver = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarAvisoPrevioReceiver.kt`);
  const nativo = ler(`${modulo}/java/expo/modules/radarnativenotification/RadarNativeNotificationModule.kt`);
  assert.match(receiver, /postarNotificacaoImediata\(context, sessaoId, nome\)/);
  assert.match(nativo, /fun postarNotificacaoImediata/);
  assert.match(nativo, /buscando = true/);
  assert.match(nativo, /Buscando previsões/);
  // Header sem hora e alerta so na transicao para o heads-up.
  assert.match(receiver, /setShowWhen\(false\)/);
  assert.match(nativo, /setShowWhen\(false\)/);
  assert.match(nativo, /onlyAlertOnce = !transicaoHeadsUp/);
});
