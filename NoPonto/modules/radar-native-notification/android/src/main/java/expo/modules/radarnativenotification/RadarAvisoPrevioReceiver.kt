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
// modulo, nao o expo-notifications. A acao Silenciar de categoria com
// opensAppToForeground=false fica pendente no expo-notifications quando o
// processo esta morto (MIUI) e so executa na proxima abertura; aqui o
// botao e um PendingIntent de broadcast para um receiver proprio, que o
// Android entrega mesmo com o processo morto, e o receiver chama o
// backend com o token assinado de escopo unico que veio nos dados do
// push. A credencial da instalacao continua so no SecureStore do JS: o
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
  // Mesmo canal registrado no JS (radarAvisoPrevio.ts).
  const val CANAL = "radar-aviso-previo-v1"
  private val SUFIXOS_NGROK = listOf(
    "ngrok-free.dev", "ngrok-free.app", "ngrok.io", "ngrok.app", "ngrok.dev",
  )

  fun idNotificacao(rotulo: String) = 749_000 + (rotulo.hashCode() and 0x3FF)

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

  // Monta e posta a notificacao do aviso com o botao Silenciar nativo.
  // Retorna false com payload incompleto ou sem permissao, para o
  // servico FCM cair no caminho do expo-notifications.
  fun mostrar(context: Context, data: Map<String, String>): Boolean {
    val titulo = data["titulo"]?.trim()?.takeIf { it.isNotEmpty() }?.take(120) ?: return false
    val mensagem = data["mensagem"]?.trim()?.takeIf { it.isNotEmpty() }?.take(300) ?: return false
    val programacaoId = data["programacaoId"]?.trim()
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return false
    val ocorrenciaUtc = data["ocorrenciaUtc"]?.trim()?.takeIf { it.isNotEmpty() } ?: return false
    val token = data["silenciarToken"]?.trim()
      ?.takeIf { it.isNotEmpty() && it.length <= 200 } ?: return false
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
      context, titulo, mensagem, nome, hora, programacaoId, ocorrenciaUtc, token, rotulo, false)
    return try {
      NotificationManagerCompat.from(context).notify(rotulo, idNotificacao(rotulo), notificacao)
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
  // customizada) e a acao Silenciar continua sendo a do sistema, visivel
  // recolhido e expandido, agora com icone. Na falha do Silenciar o
  // destaque vira o aviso de falha e a mensagem inteira aparece abaixo.
  private fun montar(context: Context, titulo: String, mensagem: String, nome: String,
    hora: String?, programacaoId: String, ocorrenciaUtc: String, token: String, rotulo: String,
    somenteAlertarUmaVez: Boolean): android.app.Notification {
    val contagem = Regex("começa em (\\d{1,2}) min").find(mensagem)
      ?.let { "começa em ${it.groupValues[1]} min" }
    val destaque = contagem ?: if (somenteAlertarUmaVez) "falha ao silenciar" else null
    return NotificationCompat.Builder(context, CANAL)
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
      .setCustomHeadsUpContentView(visao(context, R.layout.radar_aviso_previo_heads_up,
        R.id.aviso_heads_up_title, R.id.aviso_heads_up_row, R.id.aviso_heads_up_badge,
        R.id.aviso_heads_up_countdown, R.id.aviso_heads_up_message,
        nome, hora, destaque, contagem == null, mensagem))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setAutoCancel(true)
      .setOnlyAlertOnce(somenteAlertarUmaVez)
      .setContentIntent(intentAbrirApp(context, rotulo))
      .addAction(R.drawable.radar_aviso_silenciar, "Silenciar dessa vez",
        intentSilenciar(context, programacaoId, ocorrenciaUtc, token, titulo, mensagem, nome, hora, rotulo))
      .build()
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

  private fun intentAbrirApp(context: Context, rotulo: String): PendingIntent? {
    val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: return null
    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(context, idNotificacao(rotulo) + 1, abrir,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun intentSilenciar(context: Context, programacaoId: String, ocorrenciaUtc: String,
    token: String, titulo: String, mensagem: String, nome: String, hora: String?,
    rotulo: String): PendingIntent {
    val intent = Intent(context, RadarAvisoPrevioReceiver::class.java).apply {
      action = RadarAvisoPrevioReceiver.ACTION_SILENCIAR
      // Extras nao distinguem PendingIntent; a data distingue por
      // ocorrencia para um aviso nao sobrescrever o botao de outro.
      data = Uri.parse("noponto://aviso-previo/$programacaoId/${ocorrenciaUtc.hashCode()}")
      putExtra(RadarAvisoPrevioReceiver.EXTRA_PROGRAMACAO_ID, programacaoId)
      putExtra(RadarAvisoPrevioReceiver.EXTRA_OCORRENCIA_UTC, ocorrenciaUtc)
      putExtra(RadarAvisoPrevioReceiver.EXTRA_TOKEN, token)
      putExtra(RadarAvisoPrevioReceiver.EXTRA_TITULO, titulo)
      putExtra(RadarAvisoPrevioReceiver.EXTRA_MENSAGEM, mensagem)
      // Nome e horario para o repost de falha manter o mesmo visual.
      putExtra(RadarAvisoPrevioReceiver.EXTRA_NOME, nome)
      hora?.let { putExtra(RadarAvisoPrevioReceiver.EXTRA_HORA, it) }
      putExtra(RadarAvisoPrevioReceiver.EXTRA_ROTULO, rotulo)
    }
    return PendingIntent.getBroadcast(context, idNotificacao(rotulo), intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun cancelar(context: Context, rotulo: String) {
    NotificationManagerCompat.from(context).cancel(rotulo, idNotificacao(rotulo))
  }

  // Falha nao finge sucesso: a notificacao continua, com o texto de
  // falha e o mesmo botao para tentar de novo, sem realertar.
  fun mostrarFalha(context: Context, titulo: String, nome: String, hora: String?,
    programacaoId: String, ocorrenciaUtc: String, token: String, rotulo: String) {
    val mensagem = "Não foi possível silenciar. Confira a conexão e toque em Silenciar dessa vez de novo, ou abra o app."
    try {
      NotificationManagerCompat.from(context).notify(rotulo, idNotificacao(rotulo),
        montar(context, titulo, mensagem, nome, hora, programacaoId, ocorrenciaUtc, token, rotulo, true))
    } catch (error: Exception) {
      Log.e(TAG, "aviso_previo_falha_exception type=${error.javaClass.simpleName}")
    }
  }

  // Pendente para a rede de seguranca do JS ao abrir o app (com a
  // credencial). Sem o token: ele expira e o JS nao precisa dele.
  fun registrarPendente(context: Context, programacaoId: String, ocorrenciaUtc: String, rotulo: String) {
    val pendentes = lerPendentes(context)
      .filterNot { it.optString("programacaoId") == programacaoId
        && it.optString("ocorrenciaUtc") == ocorrenciaUtc }
      .takeLast(19)
    val novo = JSONObject()
      .put("programacaoId", programacaoId)
      .put("ocorrenciaUtc", ocorrenciaUtc)
      .put("rotulo", rotulo)
    salvarPendentes(context, pendentes + novo)
  }

  fun pendentesJson(context: Context): String =
    JSONArray(lerPendentes(context)).toString()

  // Limpa o pendente e dispensa a notificacao correspondente: chamado
  // pelo JS depois de confirmar o pulo com a credencial.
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

  // Resultado da chamada: confirmado somente com 200 do backend (pulada
  // true ou false, que e o no-op idempotente) ou programacao inexistente
  // declarada no corpo. 404 sem esse codigo e backend antigo sem a rota:
  // falha, para o JS tentar com a credencial ao abrir.
  enum class ResultadoSilenciar { CONFIRMADO, FALHA }

  fun silenciarRemoto(context: Context, programacaoId: String,
    ocorrenciaUtc: String, token: String): ResultadoSilenciar {
    for (origem in origens(context)) {
      val resultado = runCatching {
        chamarOrigem(origem, programacaoId, ocorrenciaUtc, token)
      }.getOrNull()
      when (resultado) {
        ResultadoSilenciar.CONFIRMADO -> return ResultadoSilenciar.CONFIRMADO
        // Token recusado nao melhora trocando de origem do mesmo backend.
        ResultadoSilenciar.FALHA -> return ResultadoSilenciar.FALHA
        null -> continue
      }
    }
    return ResultadoSilenciar.FALHA
  }

  // Null significa falha transitoria desta origem (rede, 5xx, 429):
  // vale tentar a proxima origem sincronizada.
  private fun chamarOrigem(origem: String, programacaoId: String,
    ocorrenciaUtc: String, token: String): ResultadoSilenciar? {
    val url = URL("$origem/radar/programacoes/$programacaoId/pular-ocorrencia-assinado")
    val conexao = url.openConnection() as HttpURLConnection
    try {
      conexao.requestMethod = "POST"
      conexao.connectTimeout = 8_000
      conexao.readTimeout = 8_000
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
      Log.i(TAG, "aviso_previo_silenciar status=$status")
      return when {
        status == 200 -> ResultadoSilenciar.CONFIRMADO
        status == 404 && texto.contains("programacao_inexistente") ->
          ResultadoSilenciar.CONFIRMADO
        status == 401 || status == 400 -> ResultadoSilenciar.FALHA
        else -> null
      }
    } finally {
      conexao.disconnect()
    }
  }
}

class RadarAvisoPrevioReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != ACTION_SILENCIAR) return
    val programacaoId = intent.getStringExtra(EXTRA_PROGRAMACAO_ID)
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return
    val ocorrenciaUtc = intent.getStringExtra(EXTRA_OCORRENCIA_UTC)
      ?.takeIf { it.isNotEmpty() && it.length <= 64 } ?: return
    val token = intent.getStringExtra(EXTRA_TOKEN)
      ?.takeIf { it.isNotEmpty() && it.length <= 200 } ?: return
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
        when (RadarAvisoPrevioNativo.silenciarRemoto(context, programacaoId, ocorrenciaUtc, token)) {
          RadarAvisoPrevioNativo.ResultadoSilenciar.CONFIRMADO -> {
            RadarAvisoPrevioNativo.removerPendente(context, programacaoId, ocorrenciaUtc)
            RadarAvisoPrevioNativo.cancelar(context, rotulo)
            Log.i(TAG, "aviso_previo_silenciar=confirmado")
          }
          RadarAvisoPrevioNativo.ResultadoSilenciar.FALHA -> {
            RadarAvisoPrevioNativo.registrarPendente(context, programacaoId, ocorrenciaUtc, rotulo)
            RadarAvisoPrevioNativo.mostrarFalha(
              context, titulo, nome, hora, programacaoId, ocorrenciaUtc, token, rotulo)
            Log.w(TAG, "aviso_previo_silenciar=falha_pendente")
          }
        }
      } catch (error: Exception) {
        Log.e(TAG, "aviso_previo_silenciar_exception type=${error.javaClass.simpleName}")
        runCatching {
          RadarAvisoPrevioNativo.registrarPendente(context, programacaoId, ocorrenciaUtc, rotulo)
        }
      } finally {
        pendente.finish()
      }
    }.start()
  }

  companion object {
    private const val TAG = "RadarNativeProbe"
    const val ACTION_SILENCIAR = "expo.modules.radarnativenotification.SILENCIAR_AVISO_PREVIO"
    const val EXTRA_PROGRAMACAO_ID = "programacao_id"
    const val EXTRA_OCORRENCIA_UTC = "ocorrencia_utc"
    const val EXTRA_TOKEN = "silenciar_token"
    const val EXTRA_TITULO = "titulo"
    const val EXTRA_MENSAGEM = "mensagem"
    const val EXTRA_NOME = "nome"
    const val EXTRA_HORA = "hora"
    const val EXTRA_ROTULO = "rotulo"
  }
}
