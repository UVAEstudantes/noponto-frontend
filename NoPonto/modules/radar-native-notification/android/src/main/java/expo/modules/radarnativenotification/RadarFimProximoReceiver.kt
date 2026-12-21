package expo.modules.radarnativenotification

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

// Aviso de fim proximo da sessao, 10 minutos antes do fim. Com o
// processo morto quem monta a notificacao e este modulo, em id e canal
// proprios: a notificacao rica do Radar ativo nao e tocada. Os botoes
// Estender 30 min e Encerrar agora sao PendingIntents de broadcast e
// chamam o backend com os tokens assinados de escopo unico que vieram
// nos dados do push, no mesmo padrao do aviso previo. Em primeiro
// plano o servico FCM delega ao expo-notifications, o JS suprime o
// banner e quem avisa e o toast com a acao de estender.
internal object RadarFimProximoNativo {
  private const val TAG = "RadarNativeProbe"
  // Mesmo canal registrado no JS (radarFimProximo.ts).
  const val CANAL = "radar-fim-proximo-v1"
  const val NOTIFICATION_ID = 748300

  fun rotulo(sessaoId: String) = "radar-fim-${sessaoId.replace("-", "")}"

  private fun tokenAcao(data: Map<String, String>, campos: List<String>): String? =
    campos.firstNotNullOfOrNull { campo ->
      data[campo]?.trim()?.takeIf { it.isNotEmpty() && it.length <= 200 }
    }

  // Monta e posta o aviso com os botoes das acoes que tiverem token no
  // payload. Retorna false com payload incompleto, sem nenhum token ou
  // sem permissao, para o servico FCM cair no caminho do
  // expo-notifications.
  fun mostrar(context: Context, data: Map<String, String>): Boolean {
    val sessaoId = (data["sessaoId"] ?: data["sessionId"])?.trim()
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return false
    val fimUtc = data["fimUtc"]?.trim()?.takeIf { it.isNotEmpty() && it.length <= 64 }
    val tokenEstender = tokenAcao(data, listOf("estenderToken", "tokenEstender", "estender_token"))
    val tokenParar = tokenAcao(data,
      listOf("pararToken", "tokenParar", "parar_token", "encerrarToken"))
    if (tokenEstender == null && tokenParar == null) return false
    val titulo = data["titulo"]?.trim()?.takeIf { it.isNotEmpty() }?.take(120)
      ?: "Radar termina em breve"
    val mensagem = data["mensagem"]?.trim()?.takeIf { it.isNotEmpty() }?.take(300)
      ?: "Faltam cerca de 10 min de acompanhamento. Estenda por 30 min ou encerre agora."
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED) {
      Log.w(TAG, "fim_proximo_nativo=sem_permissao")
      return false
    }
    garantirCanal(context)
    return try {
      NotificationManagerCompat.from(context).notify(
        rotulo(sessaoId), NOTIFICATION_ID,
        montar(context, titulo, mensagem, sessaoId, fimUtc, tokenEstender, tokenParar, false))
      Log.i(TAG, "fim_proximo_nativo=postado")
      true
    } catch (error: Exception) {
      Log.e(TAG, "fim_proximo_nativo_exception type=${error.javaClass.simpleName}")
      false
    }
  }

  fun cancelar(context: Context) {
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
  }

  // Falha nao finge sucesso: o aviso continua, com o motivo e os
  // botoes para tentar de novo, sem realertar.
  fun mostrarFalha(context: Context, sessaoId: String, fimUtc: String?,
    tokenEstender: String?, tokenParar: String?,
    destaque: String, mensagem: String) {
    try {
      garantirCanal(context)
      NotificationManagerCompat.from(context).notify(
        rotulo(sessaoId), NOTIFICATION_ID,
        montar(context, "Radar termina em breve · $destaque", mensagem,
          sessaoId, fimUtc, tokenEstender, tokenParar, true))
    } catch (error: Exception) {
      Log.e(TAG, "fim_proximo_falha_exception type=${error.javaClass.simpleName}")
    }
  }

  private fun garantirCanal(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    if (manager.getNotificationChannel(CANAL) != null) return
    val canal = NotificationChannel(CANAL, "Radar terminando",
      NotificationManager.IMPORTANCE_HIGH)
    canal.enableLights(true)
    canal.lightColor = Color.parseColor("#FFC107")
    canal.setShowBadge(false)
    manager.createNotificationChannel(canal)
  }

  private fun montar(context: Context, titulo: String, mensagem: String,
    sessaoId: String, fimUtc: String?, tokenEstender: String?,
    tokenParar: String?, falha: Boolean): android.app.Notification {
    val builder = NotificationCompat.Builder(context, CANAL)
      .setSmallIcon(R.drawable.ic_stat_noponto)
      .setColor(Color.rgb(255, 193, 7))
      .setContentTitle(titulo)
      .setContentText(mensagem)
      .setStyle(NotificationCompat.BigTextStyle().bigText(mensagem))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setAutoCancel(true)
      .setShowWhen(false)
      .setOnlyAlertOnce(falha)
    intentAbrirApp(context)?.let { builder.setContentIntent(it) }
    // O aviso perde o sentido no fim da sessao: some sozinho se
    // ninguem agir, sem depender de outro push.
    restanteMs(fimUtc)?.let { builder.setTimeoutAfter(it) }
    if (tokenEstender != null) {
      builder.addAction(R.drawable.radar_aviso_antecipar, "Estender 30 min",
        intentAcao(context, RadarFimProximoReceiver.ACTION_ESTENDER,
          sessaoId, fimUtc, tokenEstender, tokenParar))
    }
    if (tokenParar != null) {
      builder.addAction(R.drawable.radar_stop_icon, "Encerrar agora",
        intentAcao(context, RadarFimProximoReceiver.ACTION_ENCERRAR,
          sessaoId, fimUtc, tokenEstender, tokenParar))
    }
    return builder.build()
  }

  private fun restanteMs(fimUtc: String?): Long? {
    val texto = fimUtc ?: return null
    val fim = listOf("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX")
      .firstNotNullOfOrNull { padrao ->
        runCatching {
          val formato = java.text.SimpleDateFormat(padrao, java.util.Locale.US)
          formato.timeZone = java.util.TimeZone.getTimeZone("UTC")
          formato.parse(texto)?.time
        }.getOrNull()
      } ?: return null
    val restante = fim - System.currentTimeMillis()
    return if (restante > 0) restante else null
  }

  private fun intentAbrirApp(context: Context): PendingIntent? {
    val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: return null
    abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(context, NOTIFICATION_ID + 1, abrir,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun intentAcao(context: Context, acao: String, sessaoId: String,
    fimUtc: String?, tokenEstender: String?, tokenParar: String?): PendingIntent {
    val intent = Intent(context, RadarFimProximoReceiver::class.java).apply {
      action = acao
      // Extras nao distinguem PendingIntent; acao e data distinguem por
      // sessao e por acao, para um aviso nao sobrescrever o botao de
      // outro nem o Estender sobrescrever o Encerrar do mesmo aviso.
      data = Uri.parse("noponto://fim-proximo/${acao.substringAfterLast('.')}/$sessaoId")
      putExtra(RadarFimProximoReceiver.EXTRA_SESSAO_ID, sessaoId)
      fimUtc?.let { putExtra(RadarFimProximoReceiver.EXTRA_FIM_UTC, it) }
      // Os dois tokens viajam nos dois botoes: o repost de falha de uma
      // acao mantem a outra disponivel.
      tokenEstender?.let { putExtra(RadarFimProximoReceiver.EXTRA_TOKEN_ESTENDER, it) }
      tokenParar?.let { putExtra(RadarFimProximoReceiver.EXTRA_TOKEN_PARAR, it) }
    }
    return PendingIntent.getBroadcast(context, NOTIFICATION_ID, intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}

class RadarFimProximoReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val acao = intent?.action ?: return
    if (acao != ACTION_ESTENDER && acao != ACTION_ENCERRAR) return
    val sessaoId = intent.getStringExtra(EXTRA_SESSAO_ID)
      ?.takeIf { it.matches(Regex("[0-9a-fA-F-]{36}")) } ?: return
    val fimUtc = intent.getStringExtra(EXTRA_FIM_UTC)
      ?.takeIf { it.isNotEmpty() && it.length <= 64 }
    val tokenEstender = intent.getStringExtra(EXTRA_TOKEN_ESTENDER)
      ?.takeIf { it.isNotEmpty() && it.length <= 200 }
    val tokenParar = intent.getStringExtra(EXTRA_TOKEN_PARAR)
      ?.takeIf { it.isNotEmpty() && it.length <= 200 }

    if (acao == ACTION_ENCERRAR) {
      // Encerrar de verdade: some local na hora (aviso, notificacao
      // rica e voz) e encerra no backend com o token assinado, mesmo
      // com o processo morto. Sem token ou sem rede, fica o pendente
      // para o JS encerrar com a credencial ao abrir.
      val token = tokenParar ?: RadarNotificationSession.pararToken(context, sessaoId)
      RadarFimProximoNativo.cancelar(context)
      RadarNotificationSession.stop(context, sessaoId)
      if (token == null) {
        RadarAvisoPrevioNativo.registrarPararPendente(context, sessaoId)
        Log.w(TAG, "fim_proximo_encerrar=sem_token_pendente")
        return
      }
      val pendente = goAsync()
      Thread {
        try {
          if (RadarAvisoPrevioNativo.executarPararRemoto(context, sessaoId, token)) {
            RadarAvisoPrevioNativo.limparPararPendente(context, sessaoId)
            Log.i(TAG, "fim_proximo_encerrar=confirmado")
          } else {
            RadarAvisoPrevioNativo.registrarPararPendente(context, sessaoId)
            Log.w(TAG, "fim_proximo_encerrar=falha_pendente")
          }
        } catch (error: Exception) {
          RadarAvisoPrevioNativo.registrarPararPendente(context, sessaoId)
          Log.e(TAG, "fim_proximo_encerrar_exception type=${error.javaClass.simpleName}")
        } finally {
          pendente.finish()
        }
      }.start()
      return
    }

    val token = tokenEstender ?: return
    val pendente = goAsync()
    Thread {
      try {
        val remoto = RadarAvisoPrevioNativo.executarEstenderRemoto(context, sessaoId, token)
        when (remoto.resultado) {
          RadarAvisoPrevioNativo.ResultadoAcao.CONFIRMADO -> {
            RadarAvisoPrevioNativo.limparEstenderPendente(context, sessaoId)
            RadarFimProximoNativo.cancelar(context)
            Log.i(TAG, "fim_proximo_estender=confirmado")
          }
          else -> {
            // Recusa pelo teto ou falha de rede: o aviso fica com o
            // motivo e os botoes, e o pendente faz o JS tentar com a
            // credencial ao abrir se a sessao ainda for esta.
            RadarAvisoPrevioNativo.registrarEstenderPendente(context, sessaoId, fimUtc)
            val falha = RadarAvisoPrevioNativo.falhaEstender(remoto.codigo)
            RadarFimProximoNativo.mostrarFalha(context, sessaoId, fimUtc,
              tokenEstender, tokenParar, falha.first, falha.second)
            Log.w(TAG, "fim_proximo_estender=falha_pendente codigo=${remoto.codigo ?: "-"}")
          }
        }
      } catch (error: Exception) {
        Log.e(TAG, "fim_proximo_estender_exception type=${error.javaClass.simpleName}")
        runCatching {
          RadarAvisoPrevioNativo.registrarEstenderPendente(context, sessaoId, fimUtc)
        }
      } finally {
        pendente.finish()
      }
    }.start()
  }

  companion object {
    private const val TAG = "RadarNativeProbe"
    const val ACTION_ESTENDER = "expo.modules.radarnativenotification.ESTENDER_FIM_PROXIMO"
    const val ACTION_ENCERRAR = "expo.modules.radarnativenotification.ENCERRAR_FIM_PROXIMO"
    const val EXTRA_SESSAO_ID = "sessao_id"
    const val EXTRA_FIM_UTC = "fim_utc"
    const val EXTRA_TOKEN_ESTENDER = "estender_token"
    const val EXTRA_TOKEN_PARAR = "parar_token"
  }
}
