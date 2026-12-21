package expo.modules.radarnativenotification

import android.app.Activity
import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.util.concurrent.atomic.AtomicInteger

// Aviso previo com o processo morto: quem monta a notificacao e este
// modulo, nao o expo-notifications. As acoes Antecipar e Silenciar de categoria com
// opensAppToForeground=false fica pendente no expo-notifications quando o
// processo esta morto (MIUI) e so executa na proxima abertura; aqui o
// botoes sao PendingIntents de broadcast para um receiver proprio, que o
// Android entrega mesmo com o processo morto, e o receiver chama o
// backend com o token assinado de escopo unico de cada acao, que veio
// nos dados do push. A credencial da instalacao continua so no SecureStore do JS: o
// nativo guarda apenas as origens HTTPS da API (sincronizadas pelo JS na
// abertura) e, em falha, o registro pendente para o JS tentar de novo
// com a credencial ao abrir. Com o app em primeiro plano o caminho nao
// muda: o servico FCM delega ao expo-notifications, o JS suprime o
// banner e quem avisa e o toast.
internal object RadarAppForeground {
  private val resumed = AtomicInteger(0)
  fun emPrimeiroPlano() = resumed.get() > 0
  fun registrar(app: Application) {
    app.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityResumed(activity: Activity) { resumed.incrementAndGet() }
      override fun onActivityPaused(activity: Activity) {
        resumed.updateAndGet { if (it > 0) it - 1 else 0 }
      }
      override fun onActivityCreated(activity: Activity, state: Bundle?) {}
      override fun onActivityStarted(activity: Activity) {}
      override fun onActivityStopped(activity: Activity) {}
      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
      override fun onActivityDestroyed(activity: Activity) {}
    })
  }
}

// Provider minimo so para registrar o rastreio de primeiro plano na
// subida do processo, inclusive quando ele nasce pelo FCM ou pelo
// broadcast do botao. Nao expoe dado nenhum.
class RadarAppForegroundProvider : ContentProvider() {
  override fun onCreate(): Boolean {
    (context?.applicationContext as? Application)?.let(RadarAppForeground::registrar)
    return true
  }
  override fun query(uri: Uri, projection: Array<out String>?, selection: String?,
    args: Array<out String>?, sort: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?,
    args: Array<out String>?) = 0
}

internal object RadarAvisoPrevioNativo {
  private const val TAG = "RadarNativeProbe"
  private const val PREFERENCES = "radar_aviso_previo_nativo"
  private const val KEY_ORIGENS = "origens_api"
  private const val KEY_PENDENTES = "silenciar_pendentes"
  private const val KEY_PARAR_PENDENTES = "parar_pendentes"
  private const val KEY_ESTENDER_PENDENTES = "estender_pendentes"
  private const val KEY_ABERTURA_PENDENTE = "abertura_pendente"
  private const val KEY_APRESENTADOS = "avisos_apresentados"
  // Extras do toque na notificacao: sem eles o launch intent so abre o
  // app e o JS nunca sabe que o toque era do aviso previo.
  const val EXTRA_ABRIR_MODO = "abrir_modo"
  const val EXTRA_ABRIR_PROGRAMACAO_ID = "abrir_programacao_id"
  const val EXTRA_ABRIR_OCORRENCIA_UTC = "abrir_ocorrencia_utc"
  const val MODO_AVISO_PREVIO = "radar-aviso-previo"
  // Mesmo canal registrado no JS (radarAvisoPrevio.ts).
  const val CANAL = "radar-aviso-previo-v1"
  private val SUFIXOS_NGROK = listOf(
    "ngrok-free.dev", "ngrok-free.app", "ngrok.io", "ngrok.app", "ngrok.dev",
  )

  fun idNotificacao(rotulo: String) = 749_000 + (rotulo.hashCode() and 0x3FF)

  // As duas acoes do aviso, cada uma com seu token assinado de escopo
  // unico e sua rota assinada no backend, no padrao uma da outra.
  // Rotulos iguais aos da categoria Expo e do toast (radarAvisoPrevio.ts).
  enum class AcaoAvisoPrevio(
    val chavePendente: String,
    val sufixoRota: String,
    val destaqueFalha: String,
    val mensagemFalha: String,
  ) {
    ANTECIPAR(
      "antecipar",
      "antecipar-ocorrencia-assinado",
      "falha ao antecipar",
      "Não foi possível antecipar. Confira a conexão e toque em Antecipar de novo, ou abra o app.",
    ),
    SILENCIAR(
      "silenciar",
      "pular-ocorrencia-assinado",
      "falha ao silenciar",
      "Não foi possível silenciar. Confira a conexão e toque em Silenciar dessa vez de novo, ou abra o app.",
    ),
  }

  // Token de uma acao nos dados do push, aceitando as grafias provaveis
  // do campo; ausente ou invalido, a acao simplesmente nao aparece aqui
  // e segue disponivel pela categoria Expo com a chamada autenticada.
  private fun tokenAcao(data: Map<String, String>, campos: List<String>): String? =
    campos.firstNotNullOfOrNull { campo ->
      data[campo]?.trim()?.takeIf { it.isNotEmpty() && it.length <= 200 }
    }

  // Origens sincronizadas pelo JS: somente origens HTTPS sem caminho,
  // para o receiver nunca enviar o token a um destino arbitrario.
  fun sincronizarOrigens(context: Context, origensJson: String): Boolean {
    val origens = runCatching {
      val array = JSONArray(origensJson)
      (0 until array.length()).mapNotNull { i ->
        array.optString(i).takeIf { origemValida(it) }
      }.distinct().take(4)
    }.getOrNull() ?: return false
    if (origens.isEmpty()) return false
    return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_ORIGENS, JSONArray(origens).toString()).commit()
  }

  private fun origemValida(origem: String): Boolean = runCatching {
    val uri = URI(origem)
    uri.scheme == "https" && !uri.host.isNullOrBlank() && uri.userInfo == null
      && (uri.path.isNullOrEmpty() || uri.path == "/")
      && uri.query == null && uri.fragment == null
  }.getOrDefault(false)

  fun origens(context: Context): List<String> {
    val salvo = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .getString(KEY_ORIGENS, null) ?: return emptyList()
    return runCatching {
      val array = JSONArray(salvo)
      (0 until array.length()).mapNotNull { i ->
        array.optString(i).takeIf { origemValida(it) }
      }
    }.getOrDefault(emptyList())
  }

  // Monta e posta a notificacao do aviso com os botoes nativos das
  // acoes que tiverem token no payload. Retorna false com payload
  // incompleto, sem nenhum token ou sem permissao, para o servico FCM
  // cair no caminho do expo-notifications.
  fun mostrar(context: Context, data: Map<String, String>): Boolean {
    val titulo = data["titulo"]?.trim()?.takeIf { it.isNotEmpty() }?.take(120) ?: return false
    val mensagem = data["mensagem"]?.trim()?.takeIf { it.isNotEmpty() }?.take(300) ?: return false
    val programacaoId = data["programacaoId"]?.trim()
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return false
    val ocorrenciaUtc = data["ocorrenciaUtc"]?.trim()?.takeIf { it.isNotEmpty() } ?: return false
    val tokenSilenciar = tokenAcao(data, listOf("silenciarToken", "tokenSilenciar", "silenciar_token"))
    val tokenAntecipar = tokenAcao(data, listOf("anteciparToken", "tokenAntecipar", "antecipar_token"))
    if (tokenSilenciar == null && tokenAntecipar == null) return false
    val rotulo = data["rotulo"]?.trim()?.takeIf { it.isNotEmpty() }
      ?: "radar-aviso-${programacaoId.replace("-", "")}"
    // Nome e horario ja viajam no payload; o titulo e o fallback para
    // payload antigo sem esses campos. Nome padrao ("Radar 19:50") ou
    // vazio vira "Radar Programado", sem repetir o horario do chip.
    val hora = data["horaLocal"]?.trim()?.takeIf { it.matches(Regex("\\d{2}:\\d{2}")) }
      ?: Regex(" · (\\d{2}:\\d{2})$").find(titulo)?.groupValues?.get(1)
    val nome = nomeExibicao(data["nome"], titulo, hora)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED) {
      Log.w(TAG, "aviso_previo_nativo=sem_permissao")
      return false
    }
    garantirCanal(context)
    val notificacao = montar(
      context, titulo, mensagem, nome, hora, programacaoId, ocorrenciaUtc,
      tokenSilenciar, tokenAntecipar, rotulo, null)
    return try {
      NotificationManagerCompat.from(context).notify(rotulo, idNotificacao(rotulo), notificacao)
      // Ack de apresentacao: abrir o app dentro da janela nao mostra o
      // toast do que ja foi postado na bandeja.
      registrarApresentado(context, programacaoId, ocorrenciaUtc)
      Log.i(TAG, "aviso_previo_nativo=postado")
      true
    } catch (error: Exception) {
      Log.e(TAG, "aviso_previo_nativo_exception type=${error.javaClass.simpleName}")
      false
    }
  }

  private fun garantirCanal(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    if (manager.getNotificationChannel(CANAL) != null) return
    // Mesmos atributos do registro no JS; quem criar primeiro define a
    // importancia, entao ela precisa nascer alta aqui tambem.
    val canal = NotificationChannel(CANAL, "Radar Programado", NotificationManager.IMPORTANCE_HIGH)
    canal.enableLights(true)
    canal.lightColor = Color.parseColor("#FFC107")
    canal.setShowBadge(false)
    manager.createNotificationChannel(canal)
  }

  // Nome exibido no titulo da visao customizada. Sem nome no payload,
  // deriva do titulo removendo o sufixo de horario.
  private fun nomeExibicao(nomePayload: String?, titulo: String, hora: String?): String {
    val bruto = nomePayload?.trim()?.take(64)?.takeIf { it.isNotEmpty() }
      ?: titulo.removeSuffix(hora?.let { " · $it" } ?: "").trim()
    return if (bruto.isEmpty() || bruto == "Radar $hora") "Radar Programado" else bruto
  }

  // Mesmo visual da notificacao rica do Radar ativo (DecoratedCustomView
  // com chip amarelo e destaque em negrito), em layouts proprios do aviso
  // para nao alterar os do Radar: o chip da linha vira o chip do horario
  // e o destaque e a contagem. Titulo e texto de sempre seguem no
  // builder como fallback (acessibilidade, relogio, OEM sem visao
  // customizada) e as acoes continuam sendo as do sistema, visiveis
  // recolhido e expandido, com icone. Na falha de uma acao o
  // destaque vira o aviso de falha e a mensagem inteira aparece abaixo,
  // com os dois botoes para tentar de novo.
  private fun montar(context: Context, titulo: String, mensagem: String, nome: String,
    hora: String?, programacaoId: String, ocorrenciaUtc: String, tokenSilenciar: String?,
    tokenAntecipar: String?, rotulo: String,
    falha: AcaoAvisoPrevio?, destaqueFalha: String? = null): android.app.Notification {
    val contagem = Regex("começa em (\\d{1,2}) min").find(mensagem)
      ?.let { "começa em ${it.groupValues[1]} min" }
    val destaque = contagem ?: destaqueFalha ?: falha?.destaqueFalha
    val builder = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(R.drawable.ic_stat_noponto)
      .setColor(Color.rgb(255, 193, 7))
      .setContentTitle(titulo)
      .setContentText(mensagem)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(visao(context, R.layout.radar_aviso_previo_collapsed,
        R.id.aviso_collapsed_title, R.id.aviso_collapsed_row, R.id.aviso_collapsed_badge,
        R.id.aviso_collapsed_countdown, R.id.aviso_collapsed_message,
        nome, hora, destaque, contagem == null, mensagem))
      .setCustomBigContentView(visaoExpandida(context, nome, hora, destaque, contagem == null, mensagem))
      // Heads-up tem duas linhas no maximo: com destaque a mensagem
      // fica no recolhido e no expandido; sem destaque ela ocupa a
      // segunda linha no lugar da linha do chip.
      .setCustomHeadsUpContentView(visao(context, R.layout.radar_aviso_previo_heads_up,
        R.id.aviso_heads_up_title, R.id.aviso_heads_up_row, R.id.aviso_heads_up_badge,
        R.id.aviso_heads_up_countdown, R.id.aviso_heads_up_message,
        nome, hora, destaque, destaque == null, mensagem))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setAutoCancel(true)
      .setShowWhen(false)
      .setOnlyAlertOnce(falha != null)
      .setContentIntent(intentAbrirApp(context, rotulo, programacaoId, ocorrenciaUtc))
    if (tokenAntecipar != null) {
      builder.addAction(R.drawable.radar_aviso_antecipar, "Antecipar",
        intentAcao(context, AcaoAvisoPrevio.ANTECIPAR, programacaoId, ocorrenciaUtc,
          tokenSilenciar, tokenAntecipar, titulo, nome, hora, rotulo))
    }
    if (tokenSilenciar != null) {
      builder.addAction(R.drawable.radar_aviso_silenciar, "Silenciar dessa vez",
        intentAcao(context, AcaoAvisoPrevio.SILENCIAR, programacaoId, ocorrenciaUtc,
          tokenSilenciar, tokenAntecipar, titulo, nome, hora, rotulo))
    }
    return builder.build()
  }

  // Preenche titulo, chip do horario, destaque e mensagem de uma das
  // visoes do aviso. Sem destaque (mensagem fora do padrao conhecido),
  // a linha do chip some e a mensagem aparece, como no texto de antes.
  private fun visao(context: Context, layout: Int, tituloId: Int, linhaId: Int, chipId: Int,
    destaqueId: Int, mensagemId: Int, nome: String, hora: String?, destaque: String?,
    mostrarMensagem: Boolean, mensagem: String): RemoteViews =
    RemoteViews(context.packageName, layout).apply {
      setTextViewText(tituloId, nome)
      setViewVisibility(linhaId, if (destaque == null) View.GONE else View.VISIBLE)
      setViewVisibility(chipId, if (hora == null) View.GONE else View.VISIBLE)
      hora?.let { setTextViewText(chipId, it) }
      destaque?.let { setTextViewText(destaqueId, it) }
      setTextViewText(mensagemId, mensagem)
      setViewVisibility(mensagemId, if (mostrarMensagem) View.VISIBLE else View.GONE)
    }

  private fun visaoExpandida(context: Context, nome: String, hora: String?, destaque: String?,
    mostrarMensagem: Boolean, mensagem: String): RemoteViews =
    visao(context, R.layout.radar_aviso_previo_expanded,
      R.id.aviso_expanded_title, R.id.aviso_expanded_row, R.id.aviso_expanded_badge,
      R.id.aviso_expanded_countdown, R.id.aviso_expanded_message,
      nome, hora, destaque, mostrarMensagem, mensagem).apply {
      // Contexto so quando o titulo e o nome da programacao; com o nome
      // padrao o titulo ja diz Radar Programado.
      val contexto = if (!mostrarMensagem && nome != "Radar Programado") "Radar Programado" else null
      setTextViewText(R.id.aviso_expanded_context, contexto ?: "")
      setViewVisibility(R.id.aviso_expanded_context,
        if (contexto == null) View.GONE else View.VISIBLE)
    }

  // Toque na notificacao abre o app ja identificado como aviso previo:
  // os extras viajam no launch intent e o JS consome a abertura pelo
  // modulo nativo (processo morto: extras do intent da activity; app
  // aberto: OnNewIntent guarda a abertura pendente e avisa o JS). Sem
  // data URI de proposito: o scheme noponto e do expo-router e uma rota
  // inexistente mostraria a tela de rota nao encontrada.
  private fun intentAbrirApp(context: Context, rotulo: String, programacaoId: String,
    ocorrenciaUtc: String): PendingIntent? {
    val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: return null
    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    abrir.putExtra(EXTRA_ABRIR_MODO, MODO_AVISO_PREVIO)
    abrir.putExtra(EXTRA_ABRIR_PROGRAMACAO_ID, programacaoId)
    abrir.putExtra(EXTRA_ABRIR_OCORRENCIA_UTC, ocorrenciaUtc)
    return PendingIntent.getActivity(context, idNotificacao(rotulo) + 1, abrir,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  // Guarda a abertura pedida pelo toque para o JS consumir uma unica
  // vez, mesmo se ele ainda nao montou quando o intent chegou.
  fun registrarAberturaPendente(context: Context, programacaoId: String,
    ocorrenciaUtc: String): Boolean {
    val abertura = JSONObject()
      .put("programacaoId", programacaoId)
      .put("ocorrenciaUtc", ocorrenciaUtc)
      .put("emMs", System.currentTimeMillis())
    return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_ABERTURA_PENDENTE, abertura.toString()).commit()
  }

  // Extras de abertura de um intent (criacao ou OnNewIntent): valida,
  // guarda a abertura pendente e limpa os extras para o mesmo toque nao
  // reabrir a lista numa leitura seguinte do intent.
  fun registrarAberturaDoIntent(context: Context, intent: Intent?): Boolean {
    if (intent?.getStringExtra(EXTRA_ABRIR_MODO) != MODO_AVISO_PREVIO) return false
    val programacaoId = intent.getStringExtra(EXTRA_ABRIR_PROGRAMACAO_ID)
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return false
    val ocorrenciaUtc = intent.getStringExtra(EXTRA_ABRIR_OCORRENCIA_UTC)
      ?.takeIf { it.isNotEmpty() && it.length <= 64 } ?: return false
    intent.removeExtra(EXTRA_ABRIR_MODO)
    intent.removeExtra(EXTRA_ABRIR_PROGRAMACAO_ID)
    intent.removeExtra(EXTRA_ABRIR_OCORRENCIA_UTC)
    val registrada = registrarAberturaPendente(context, programacaoId, ocorrenciaUtc)
    if (registrada) Log.i(TAG, "aviso_previo_abertura=registrada")
    return registrada
  }

  // Consumo unico pelo JS: retorna o JSON da abertura ou vazio. Abertura
  // velha (toque de uma sessao anterior que o JS nunca consumiu) nao
  // abre a lista sozinha numa abertura comum do app.
  fun consumirAberturaPendente(context: Context): String {
    val prefs = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    val salvo = prefs.getString(KEY_ABERTURA_PENDENTE, null) ?: return ""
    prefs.edit().remove(KEY_ABERTURA_PENDENTE).commit()
    val emMs = runCatching { JSONObject(salvo).optLong("emMs") }.getOrDefault(0L)
    if (emMs <= 0 || System.currentTimeMillis() - emMs > 5 * 60_000L) return ""
    return salvo
  }

  private fun intentAcao(context: Context, acao: AcaoAvisoPrevio, programacaoId: String,
    ocorrenciaUtc: String, tokenSilenciar: String?, tokenAntecipar: String?, titulo: String,
    nome: String, hora: String?, rotulo: String): PendingIntent {
    val intent = Intent(context, RadarAvisoPrevioReceiver::class.java).apply {
      action = when (acao) {
        AcaoAvisoPrevio.ANTECIPAR -> RadarAvisoPrevioReceiver.ACTION_ANTECIPAR
        AcaoAvisoPrevio.SILENCIAR -> RadarAvisoPrevioReceiver.ACTION_SILENCIAR
      }
      // Extras nao distinguem PendingIntent; acao e data distinguem por
      // ocorrencia e por acao, para um aviso nao sobrescrever o botao de
      // outro nem o Antecipar sobrescrever o Silenciar do mesmo aviso.
      data = Uri.parse(
        "noponto://aviso-previo/${acao.chavePendente}/$programacaoId/${ocorrenciaUtc.hashCode()}")
      putExtra(RadarAvisoPrevioReceiver.EXTRA_PROGRAMACAO_ID, programacaoId)
      putExtra(RadarAvisoPrevioReceiver.EXTRA_OCORRENCIA_UTC, ocorrenciaUtc)
      // Os dois tokens viajam nos dois botoes: o repost de falha de uma
      // acao mantem a outra disponivel.
      tokenSilenciar?.let { putExtra(RadarAvisoPrevioReceiver.EXTRA_TOKEN, it) }
      tokenAntecipar?.let { putExtra(RadarAvisoPrevioReceiver.EXTRA_TOKEN_ANTECIPAR, it) }
      putExtra(RadarAvisoPrevioReceiver.EXTRA_TITULO, titulo)
      // Nome e horario para o repost de falha manter o mesmo visual.
      putExtra(RadarAvisoPrevioReceiver.EXTRA_NOME, nome)
      hora?.let { putExtra(RadarAvisoPrevioReceiver.EXTRA_HORA, it) }
      putExtra(RadarAvisoPrevioReceiver.EXTRA_ROTULO, rotulo)
    }
    return PendingIntent.getBroadcast(context, idNotificacao(rotulo), intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  // Ack de apresentacao por programacao+ocorrencia, lido pelo JS ao
  // avaliar o toast: notificacao ja postada nao vira toast ao abrir o
  // app dentro da janela de 30 minutos. Lista curta e podada pelas
  // ocorrencias que ja comecaram.
  fun registrarApresentado(context: Context, programacaoId: String?, ocorrenciaUtc: String?) {
    val id = programacaoId?.trim()
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return
    val ocorrencia = ocorrenciaUtc?.trim()
      ?.takeIf { it.isNotEmpty() && it.length <= 64 } ?: return
    val atuais = lerApresentados(context).filterNot {
      it.optString("programacaoId") == id && it.optString("ocorrenciaUtc") == ocorrencia
    }
    val novo = JSONObject()
      .put("programacaoId", id)
      .put("ocorrenciaUtc", ocorrencia)
      .put("emMs", System.currentTimeMillis())
    salvarApresentados(context, (atuais + novo).takeLast(20))
  }

  fun apresentadosJson(context: Context): String =
    JSONArray(lerApresentados(context)).toString()

  private fun lerApresentados(context: Context): List<JSONObject> {
    val salvo = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .getString(KEY_APRESENTADOS, null) ?: return emptyList()
    val agora = System.currentTimeMillis()
    return runCatching {
      val array = JSONArray(salvo)
      (0 until array.length()).mapNotNull { array.optJSONObject(it) }
        .filter { item ->
          // Ocorrencia que ja comecou nao precisa mais do ack; sem
          // instante legivel, vale 1 hora a partir da apresentacao.
          // Sem java.time: o modulo nao assume API 26+.
          val inicio = runCatching {
            val texto = item.optString("ocorrenciaUtc")
            listOf("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX")
              .firstNotNullOfOrNull { padrao ->
                runCatching {
                  val formato = java.text.SimpleDateFormat(padrao, java.util.Locale.US)
                  formato.timeZone = java.util.TimeZone.getTimeZone("UTC")
                  formato.parse(texto)?.time
                }.getOrNull()
              }
          }.getOrNull()
          if (inicio != null) inicio > agora
          else agora - item.optLong("emMs") < 60 * 60_000L
        }
    }.getOrDefault(emptyList())
  }

  private fun salvarApresentados(context: Context, apresentados: List<JSONObject>): Boolean =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_APRESENTADOS, JSONArray(apresentados).toString()).commit()

  fun cancelar(context: Context, rotulo: String) {
    NotificationManagerCompat.from(context).cancel(rotulo, idNotificacao(rotulo))
  }

  // Falha nao finge sucesso: a notificacao continua, com o texto de
  // falha da acao e os botoes para tentar de novo, sem realertar.
  fun mostrarFalha(context: Context, titulo: String, nome: String, hora: String?,
    programacaoId: String, ocorrenciaUtc: String, tokenSilenciar: String?,
    tokenAntecipar: String?, rotulo: String, acao: AcaoAvisoPrevio,
    destaqueFalha: String? = null, mensagemFalha: String = acao.mensagemFalha) {
    try {
      NotificationManagerCompat.from(context).notify(rotulo, idNotificacao(rotulo),
        montar(context, titulo, mensagemFalha, nome, hora, programacaoId, ocorrenciaUtc,
          tokenSilenciar, tokenAntecipar, rotulo, acao, destaqueFalha))
    } catch (error: Exception) {
      Log.e(TAG, "aviso_previo_falha_exception type=${error.javaClass.simpleName}")
    }
  }

  // Pendente para a rede de seguranca do JS ao abrir o app (com a
  // credencial). Sem o token: ele expira e o JS nao precisa dele.
  fun registrarPendente(context: Context, programacaoId: String, ocorrenciaUtc: String,
    rotulo: String, acao: AcaoAvisoPrevio) {
    val pendentes = lerPendentes(context)
      .filterNot { it.optString("programacaoId") == programacaoId
        && it.optString("ocorrenciaUtc") == ocorrenciaUtc
        && it.optString("acao", AcaoAvisoPrevio.SILENCIAR.chavePendente) == acao.chavePendente }
      .takeLast(19)
    val novo = JSONObject()
      .put("programacaoId", programacaoId)
      .put("ocorrenciaUtc", ocorrenciaUtc)
      .put("rotulo", rotulo)
      .put("acao", acao.chavePendente)
    salvarPendentes(context, pendentes + novo)
  }

  fun pendentesJson(context: Context): String =
    JSONArray(lerPendentes(context)).toString()

  // Parar radar que nao confirmou no backend (sem token no payload ou
  // sem rede): o JS encerra com a credencial ao abrir, so se a sessao
  // do backend ainda for esta. Sem o token, igual aos outros pendentes.
  fun registrarPararPendente(context: Context, sessaoId: String) {
    val pendentes = lerPararPendentes(context)
      .filterNot { it.optString("sessaoId") == sessaoId }
      .takeLast(4)
    salvarPararPendentes(context, pendentes + JSONObject().put("sessaoId", sessaoId))
  }

  fun pararPendentesJson(context: Context): String =
    JSONArray(lerPararPendentes(context)).toString()

  fun limparPararPendente(context: Context, sessaoId: String): Boolean =
    salvarPararPendentes(context,
      lerPararPendentes(context).filterNot { it.optString("sessaoId") == sessaoId })

  private fun lerPararPendentes(context: Context): List<JSONObject> {
    val salvo = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .getString(KEY_PARAR_PENDENTES, null) ?: return emptyList()
    return runCatching {
      val array = JSONArray(salvo)
      (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }.getOrDefault(emptyList())
  }

  private fun salvarPararPendentes(context: Context, pendentes: List<JSONObject>): Boolean =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_PARAR_PENDENTES, JSONArray(pendentes).toString()).commit()

  // Estender pelo aviso de fim proximo que nao confirmou no backend:
  // o JS tenta com a credencial ao abrir, so se a sessao vigente ainda
  // for esta e o fim dela ainda nao passou. Sem o token, igual aos
  // outros pendentes.
  fun registrarEstenderPendente(context: Context, sessaoId: String, fimUtc: String?) {
    val pendentes = lerEstenderPendentes(context)
      .filterNot { it.optString("sessaoId") == sessaoId }
      .takeLast(4)
    val novo = JSONObject().put("sessaoId", sessaoId)
    fimUtc?.let { novo.put("fimUtc", it) }
    salvarEstenderPendentes(context, pendentes + novo)
  }

  fun estenderPendentesJson(context: Context): String =
    JSONArray(lerEstenderPendentes(context)).toString()

  fun limparEstenderPendente(context: Context, sessaoId: String): Boolean =
    salvarEstenderPendentes(context,
      lerEstenderPendentes(context).filterNot { it.optString("sessaoId") == sessaoId })

  private fun lerEstenderPendentes(context: Context): List<JSONObject> {
    val salvo = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .getString(KEY_ESTENDER_PENDENTES, null) ?: return emptyList()
    return runCatching {
      val array = JSONArray(salvo)
      (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }.getOrDefault(emptyList())
  }

  private fun salvarEstenderPendentes(context: Context, pendentes: List<JSONObject>): Boolean =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_ESTENDER_PENDENTES, JSONArray(pendentes).toString()).commit()

  // Estende a sessao no backend com o token assinado de estender, nas
  // origens sincronizadas pelo JS. Confirmado so com 2xx; recusa com
  // codigo conhecido (teto de 4 horas, sessao encerrada) volta como
  // RECUSADO para o aviso dizer o motivo, e falha transitoria tenta a
  // proxima origem antes de virar pendente para o JS.
  fun executarEstenderRemoto(context: Context, sessaoId: String, token: String): ResultadoRemoto {
    for (origem in origens(context)) {
      val resultado = runCatching { chamarEstender(origem, sessaoId, token) }.getOrNull()
      if (resultado != null) return resultado
    }
    return ResultadoRemoto(ResultadoAcao.FALHA)
  }

  private fun chamarEstender(origem: String, sessaoId: String, token: String): ResultadoRemoto? {
    val url = URL("$origem/radar/sessao/$sessaoId/estender-assinado")
    val conexao = url.openConnection() as HttpURLConnection
    try {
      conexao.requestMethod = "POST"
      conexao.connectTimeout = 8_000
      conexao.readTimeout = 15_000
      conexao.doOutput = true
      conexao.setRequestProperty("Content-Type", "application/json")
      val host = url.host.lowercase()
      if (SUFIXOS_NGROK.any { host == it || host.endsWith(".$it") }) {
        conexao.setRequestProperty("ngrok-skip-browser-warning", "1")
      }
      val corpo = JSONObject().put("token", token).toString()
      conexao.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
      val status = conexao.responseCode
      val texto = runCatching {
        (if (status in 200..299) conexao.inputStream else conexao.errorStream)
          ?.bufferedReader()?.use { it.readText() } ?: ""
      }.getOrDefault("")
      val codigo = codigoResposta(texto)
      Log.i(TAG, "radar_estender status=$status codigo=${codigo ?: "-"}")
      return when {
        status in 200..299 -> ResultadoRemoto(ResultadoAcao.CONFIRMADO)
        status == 422 || status == 409 ->
          ResultadoRemoto(ResultadoAcao.RECUSADO, codigo)
        else -> null
      }
    } finally {
      conexao.disconnect()
    }
  }

  // Mensagem de falha do estender por motivo: teto nao e falha de
  // conexao e nao deve mandar conferir a rede.
  fun falhaEstender(codigo: String?): Pair<String, String> = when (codigo) {
    "teto_extensao", "limite_extensao", "extensao_limite_atingido", "duracao_maxima" ->
      "limite de 4 horas" to
        "Limite de 4 horas de acompanhamento atingido; não dá para estender mais."
    "sem_sessao_ativa", "sessao_inexistente", "sessao_encerrada" ->
      "sessão encerrada" to
        "Esse acompanhamento já encerrou, então não dá mais para estender."
    else -> "falha ao estender" to
      "Não foi possível estender. Confira a conexão e toque em Estender 30 min de novo, ou abra o app."
  }

  // Encerra a sessao no backend com o token assinado de parar, nas
  // origens sincronizadas pelo JS. Confirmado so com 2xx; qualquer
  // outra resposta ou falha de rede tenta a proxima origem e, no fim,
  // vira pendente para o JS.
  fun executarPararRemoto(context: Context, sessaoId: String, token: String): Boolean {
    for (origem in origens(context)) {
      val confirmado = runCatching { chamarParar(origem, sessaoId, token) }
        .getOrDefault(false)
      if (confirmado) return true
    }
    return false
  }

  private fun chamarParar(origem: String, sessaoId: String, token: String): Boolean {
    val url = URL("$origem/radar/sessao/$sessaoId/parar-assinado")
    val conexao = url.openConnection() as HttpURLConnection
    try {
      conexao.requestMethod = "POST"
      conexao.connectTimeout = 8_000
      conexao.readTimeout = 15_000
      conexao.doOutput = true
      conexao.setRequestProperty("Content-Type", "application/json")
      val host = url.host.lowercase()
      if (SUFIXOS_NGROK.any { host == it || host.endsWith(".$it") }) {
        conexao.setRequestProperty("ngrok-skip-browser-warning", "1")
      }
      val corpo = JSONObject().put("token", token).toString()
      conexao.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
      val status = conexao.responseCode
      Log.i(TAG, "radar_parar status=$status")
      return status in 200..299
    } finally {
      conexao.disconnect()
    }
  }

  // Limpa os pendentes da ocorrencia e dispensa a notificacao: chamado
  // pelo JS depois de confirmar uma acao com a credencial; a outra acao
  // pendente da mesma ocorrencia perde o sentido junto.
  fun limparPendente(context: Context, programacaoId: String, ocorrenciaUtc: String): Boolean {
    val pendentes = lerPendentes(context)
    val removidos = pendentes.filter {
      it.optString("programacaoId") == programacaoId
        && it.optString("ocorrenciaUtc") == ocorrenciaUtc
    }
    removidos.forEach { cancelar(context, it.optString("rotulo")) }
    return salvarPendentes(context, pendentes - removidos.toSet())
  }

  fun removerPendente(context: Context, programacaoId: String, ocorrenciaUtc: String) {
    val pendentes = lerPendentes(context).filterNot {
      it.optString("programacaoId") == programacaoId
        && it.optString("ocorrenciaUtc") == ocorrenciaUtc
    }
    salvarPendentes(context, pendentes)
  }

  private fun lerPendentes(context: Context): List<JSONObject> {
    val salvo = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .getString(KEY_PENDENTES, null) ?: return emptyList()
    return runCatching {
      val array = JSONArray(salvo)
      (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }.getOrDefault(emptyList())
  }

  private fun salvarPendentes(context: Context, pendentes: List<JSONObject>): Boolean =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putString(KEY_PENDENTES, JSONArray(pendentes).toString()).commit()

  // Resultado da chamada: confirmado somente com 200 do backend (acao
  // feita ou no-op idempotente) ou programacao inexistente declarada no
  // corpo. 404 sem esse codigo e backend antigo sem a rota: falha, para
  // o JS tentar com a credencial ao abrir. No antecipar o 200 traz
  // status explicito e so ativada/ja_ativada confirmam: sessao_ja_ativa
  // e os demais status (pulada, cedo_demais, expirada,
  // ocorrencia_invalida, credencial_invalida) nao anteciparam nada,
  // mesmo se vierem com sessaoId, e a notificacao fica com os botoes.
  enum class ResultadoAcao { CONFIRMADO, FALHA, SESSAO_JA_ATIVA, RECUSADO }

  // Codigo de recusa do corpo (status do antecipar ou code do erro),
  // para a notificacao de falha dizer o motivo em vez de culpar a
  // conexao por qualquer recusa de negocio.
  data class ResultadoRemoto(val resultado: ResultadoAcao, val codigo: String? = null,
    val sessaoId: String? = null)

  fun executarRemoto(context: Context, acao: AcaoAvisoPrevio, programacaoId: String,
    ocorrenciaUtc: String, token: String): ResultadoRemoto {
    for (origem in origens(context)) {
      val resultado = runCatching {
        chamarOrigem(origem, acao, programacaoId, ocorrenciaUtc, token)
      }.getOrNull()
      // Resposta definitiva nao melhora trocando de origem do mesmo
      // backend; so falha transitoria (null) tenta a proxima.
      if (resultado != null) return resultado
    }
    return ResultadoRemoto(ResultadoAcao.FALHA)
  }

  // Null significa falha transitoria desta origem (rede, 5xx, 429):
  // vale tentar a proxima origem sincronizada.
  private fun chamarOrigem(origem: String, acao: AcaoAvisoPrevio, programacaoId: String,
    ocorrenciaUtc: String, token: String): ResultadoRemoto? {
    val url = URL("$origem/radar/programacoes/$programacaoId/${acao.sufixoRota}")
    val conexao = url.openConnection() as HttpURLConnection
    try {
      conexao.requestMethod = "POST"
      conexao.connectTimeout = 8_000
      // Antecipar e o caminho pesado (lock, remapeamento, Redis) e o
      // homeserver pode demorar no primeiro toque; 8s estourava e a
      // falha parecia permanente.
      conexao.readTimeout = 15_000
      conexao.doOutput = true
      conexao.setRequestProperty("Content-Type", "application/json")
      val host = url.host.lowercase()
      if (SUFIXOS_NGROK.any { host == it || host.endsWith(".$it") }) {
        conexao.setRequestProperty("ngrok-skip-browser-warning", "1")
      }
      val corpo = JSONObject()
        .put("ocorrenciaUtc", ocorrenciaUtc)
        .put("token", token)
        .toString()
      conexao.outputStream.use { it.write(corpo.toByteArray(Charsets.UTF_8)) }
      val status = conexao.responseCode
      val texto = runCatching {
        (if (status in 200..299) conexao.inputStream else conexao.errorStream)
          ?.bufferedReader()?.use { it.readText() } ?: ""
      }.getOrDefault("")
      val codigo = codigoResposta(texto)
      Log.i(TAG, "aviso_previo_${acao.chavePendente} status=$status codigo=${codigo ?: "-"}")
      return when {
        status == 200 && acao == AcaoAvisoPrevio.ANTECIPAR ->
          resultadoAntecipar(texto)
        status == 200 -> ResultadoRemoto(ResultadoAcao.CONFIRMADO)
        status == 404 && texto.contains("programacao_inexistente") ->
          ResultadoRemoto(ResultadoAcao.CONFIRMADO)
        // 401/400 podem ser de uma origem sincronizada velha apontando
        // para outro backend; tenta a proxima antes de desistir. Se
        // todas recusarem, executarRemoto devolve FALHA.
        else -> null
      }
    } finally {
      conexao.disconnect()
    }
  }

  // Status do antecipar assinado, mesmo vocabulario da rota autenticada
  // e da interpretacao no JS (radarAvisoPrevio.ts). Sem status, vale a
  // inferencia antiga (sessao criada ou booleano); 200 sem nada disso
  // nao confirma e cai no pendente para o JS resolver com a credencial.
  private fun resultadoAntecipar(texto: String): ResultadoRemoto {
    val corpo = runCatching { JSONObject(texto) }.getOrNull()
      ?: return ResultadoRemoto(ResultadoAcao.RECUSADO)
    val status = corpo.optString("status")
    val sessaoId = corpo.optString("sessaoId").takeIf {
      it.matches(Regex("[0-9a-fA-F-]{36}")) }
    return when (status) {
      "ativada", "ja_ativada" -> ResultadoRemoto(ResultadoAcao.CONFIRMADO, status, sessaoId)
      "sessao_ja_ativa" -> ResultadoRemoto(ResultadoAcao.SESSAO_JA_ATIVA, status)
      "pulada", "cedo_demais", "expirada", "ocorrencia_invalida",
      "credencial_invalida" -> ResultadoRemoto(ResultadoAcao.RECUSADO, status)
      "" -> if (sessaoId != null
        || corpo.optBoolean("antecipada") || corpo.optBoolean("ativada")) {
        ResultadoRemoto(ResultadoAcao.CONFIRMADO, sessaoId = sessaoId)
      } else {
        ResultadoRemoto(ResultadoAcao.RECUSADO)
      }
      else -> ResultadoRemoto(ResultadoAcao.RECUSADO, codigoSeguro(status))
    }
  }

  // Status/code do corpo para log e mensagem, so no vocabulario
  // conhecido (minusculas e underscore): nunca ecoa texto arbitrario
  // do servidor na notificacao nem no log.
  private fun codigoSeguro(valor: String?): String? =
    valor?.trim()?.takeIf { it.matches(Regex("[a-z_]{1,40}")) }

  private fun codigoResposta(texto: String): String? {
    val corpo = runCatching { JSONObject(texto) }.getOrNull() ?: return null
    return codigoSeguro(corpo.optString("status"))
      ?: codigoSeguro(corpo.optString("code"))
  }

  // Mensagem de falha por motivo: recusa de negocio nao e falha de
  // conexao e nao deve mandar conferir a rede.
  fun falhaAntecipar(codigo: String?): Pair<String, String> = when (codigo) {
    "pulada" -> "ocorrência silenciada" to
      "Essa ocorrência foi silenciada, então não foi antecipada. Ela não começa no horário normal."
    "cedo_demais" -> "ainda é cedo" to
      "Ainda é cedo para antecipar essa ocorrência. Toque em Antecipar de novo mais perto do horário."
    "expirada" -> "ocorrência encerrada" to
      "Essa ocorrência já encerrou, então não dá mais para antecipar."
    "ocorrencia_invalida" -> "programação alterada" to
      "Essa programação mudou desde o aviso, então a ocorrência não foi antecipada. Abra o app para conferir."
    "credencial_invalida" -> "abra o app" to
      "Não foi possível antecipar agora. Abra o app para revalidar e toque em Antecipar de novo."
    else -> AcaoAvisoPrevio.ANTECIPAR.destaqueFalha to AcaoAvisoPrevio.ANTECIPAR.mensagemFalha
  }
}

class RadarAvisoPrevioReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val acao = when (intent?.action) {
      ACTION_ANTECIPAR -> RadarAvisoPrevioNativo.AcaoAvisoPrevio.ANTECIPAR
      ACTION_SILENCIAR -> RadarAvisoPrevioNativo.AcaoAvisoPrevio.SILENCIAR
      else -> return
    }
    val programacaoId = intent.getStringExtra(EXTRA_PROGRAMACAO_ID)
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return
    val ocorrenciaUtc = intent.getStringExtra(EXTRA_OCORRENCIA_UTC)
      ?.takeIf { it.isNotEmpty() && it.length <= 64 } ?: return
    val tokenSilenciar = intent.getStringExtra(EXTRA_TOKEN)
      ?.takeIf { it.isNotEmpty() && it.length <= 200 }
    val tokenAntecipar = intent.getStringExtra(EXTRA_TOKEN_ANTECIPAR)
      ?.takeIf { it.isNotEmpty() && it.length <= 200 }
    val token = when (acao) {
      RadarAvisoPrevioNativo.AcaoAvisoPrevio.ANTECIPAR -> tokenAntecipar
      RadarAvisoPrevioNativo.AcaoAvisoPrevio.SILENCIAR -> tokenSilenciar
    } ?: return
    val titulo = intent.getStringExtra(EXTRA_TITULO)?.take(120) ?: "Radar programado"
    val nome = intent.getStringExtra(EXTRA_NOME)?.take(64)?.takeIf { it.isNotEmpty() }
      ?: "Radar Programado"
    val hora = intent.getStringExtra(EXTRA_HORA)
      ?.takeIf { it.matches(Regex("\\d{2}:\\d{2}")) }
    val rotulo = intent.getStringExtra(EXTRA_ROTULO)?.takeIf { it.isNotEmpty() }
      ?: "radar-aviso-${programacaoId.replace("-", "")}"
    // Rede fora da thread principal; goAsync mantem o processo vivo ate
    // o backend confirmar, sem abrir o app.
    val pendente = goAsync()
    Thread {
      try {
        val remoto = RadarAvisoPrevioNativo.executarRemoto(context, acao, programacaoId, ocorrenciaUtc, token)
        when (remoto.resultado) {
          RadarAvisoPrevioNativo.ResultadoAcao.CONFIRMADO -> {
            RadarAvisoPrevioNativo.removerPendente(context, programacaoId, ocorrenciaUtc)
            RadarAvisoPrevioNativo.cancelar(context, rotulo)
            // Antecipar e ativar: a notificacao do radar chega na
            // hora, sem esperar o ciclo de previsao do backend.
            if (acao == RadarAvisoPrevioNativo.AcaoAvisoPrevio.ANTECIPAR) {
              remoto.sessaoId?.let { sessaoId ->
                RadarNativeNotificationModule()
                  .postarNotificacaoImediata(context, sessaoId, nome)
              }
            }
            Log.i(TAG, "aviso_previo_${acao.chavePendente}=confirmado")
          }
          RadarAvisoPrevioNativo.ResultadoAcao.SESSAO_JA_ATIVA -> {
            // Nao e falha de conexao: ja tem radar ativo e a ocorrencia
            // segue no horario normal. Pendente para o JS limpar a
            // notificacao ao abrir (ou antecipar se a sessao tiver
            // acabado e ainda der tempo).
            RadarAvisoPrevioNativo.registrarPendente(context, programacaoId, ocorrenciaUtc, rotulo, acao)
            RadarAvisoPrevioNativo.mostrarFalha(
              context, titulo, nome, hora, programacaoId, ocorrenciaUtc,
              tokenSilenciar, tokenAntecipar, rotulo, acao,
              destaqueFalha = "radar já ativo",
              mensagemFalha = "Já tem um radar ativo agora, então essa ocorrência não foi antecipada. Ela segue no horário normal.")
            Log.w(TAG, "aviso_previo_${acao.chavePendente}=sessao_ja_ativa")
          }
          RadarAvisoPrevioNativo.ResultadoAcao.FALHA,
          RadarAvisoPrevioNativo.ResultadoAcao.RECUSADO -> {
            RadarAvisoPrevioNativo.registrarPendente(context, programacaoId, ocorrenciaUtc, rotulo, acao)
            // Recusa com motivo conhecido mostra o motivo; sem motivo,
            // segue a mensagem de conexao da acao.
            val falha = if (acao == RadarAvisoPrevioNativo.AcaoAvisoPrevio.ANTECIPAR) {
              RadarAvisoPrevioNativo.falhaAntecipar(remoto.codigo)
            } else null
            RadarAvisoPrevioNativo.mostrarFalha(
              context, titulo, nome, hora, programacaoId, ocorrenciaUtc,
              tokenSilenciar, tokenAntecipar, rotulo, acao,
              destaqueFalha = falha?.first,
              mensagemFalha = falha?.second ?: acao.mensagemFalha)
            Log.w(TAG, "aviso_previo_${acao.chavePendente}=falha_pendente codigo=${remoto.codigo ?: "-"}")
          }
        }
      } catch (error: Exception) {
        Log.e(TAG, "aviso_previo_acao_exception type=${error.javaClass.simpleName}")
        runCatching {
          RadarAvisoPrevioNativo.registrarPendente(context, programacaoId, ocorrenciaUtc, rotulo, acao)
        }
      } finally {
        pendente.finish()
      }
    }.start()
  }

  companion object {
    private const val TAG = "RadarNativeProbe"
    const val ACTION_SILENCIAR = "expo.modules.radarnativenotification.SILENCIAR_AVISO_PREVIO"
    const val ACTION_ANTECIPAR = "expo.modules.radarnativenotification.ANTECIPAR_AVISO_PREVIO"
    const val EXTRA_PROGRAMACAO_ID = "programacao_id"
    const val EXTRA_OCORRENCIA_UTC = "ocorrencia_utc"
    const val EXTRA_TOKEN = "silenciar_token"
    const val EXTRA_TOKEN_ANTECIPAR = "antecipar_token"
    const val EXTRA_TITULO = "titulo"
    const val EXTRA_NOME = "nome"
    const val EXTRA_HORA = "hora"
    const val EXTRA_ROTULO = "rotulo"
  }
}
