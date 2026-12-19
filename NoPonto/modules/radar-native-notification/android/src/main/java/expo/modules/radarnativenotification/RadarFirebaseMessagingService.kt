package expo.modules.radarnativenotification

import android.util.Log
import com.google.firebase.messaging.RemoteMessage
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import org.json.JSONArray
import org.json.JSONObject

class RadarFirebaseMessagingService : ExpoFirebaseMessagingService() {
  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val directData = remoteMessage.data
    val bodyData = if (directData[MODE_KEY] == null) parseExpoBody(directData[BODY_KEY]) else null
    val data = bodyData ?: directData
    val modeSource = when {
      directData[MODE_KEY] != null -> "direct"
      bodyData != null && bodyData[MODE_KEY] != null -> "body"
      else -> "missing"
    }
    val receivedKeys = (directData.keys + bodyData.orEmpty().keys).distinct().sorted().joinToString(",")
    Log.i(TAG, "fcm_entry keys=$receivedKeys mode_source=$modeSource")
    val mode = data[MODE_KEY] ?: data["tipo"]
    if (mode == MODE_AVISO_PREVIO) {
      // Fora de primeiro plano, quem monta a notificacao e o modulo
      // nativo: os botoes Antecipar e Silenciar viram PendingIntents
      // para o receiver proprio e executam com o processo morto,
      // chamando o backend com o token assinado de cada acao nos dados.
      // A acao de categoria do
      // expo-notifications com opensAppToForeground=false ficava
      // pendente ate a proxima abertura nesse cenario. Payload sem
      // nenhum token (backend anterior) ou app em primeiro plano segue o
      // caminho do Expo abaixo: em primeiro plano o handler JS suprime
      // o banner e quem avisa e o toast.
      if (!RadarAppForeground.emPrimeiroPlano()
        && RadarAvisoPrevioNativo.mostrar(this, data)) {
        Log.i(TAG, "fcm_aviso_previo=apresentacao_nativa mode_source=$modeSource")
        return
      }
      // Aviso previo chega so com dados (sem titulo/corpo na mensagem Expo):
      // com titulo/corpo o FCM posta a notificacao direto na bandeja com o
      // app em segundo plano, sem passar pelo builder do expo-notifications,
      // e os botoes da categoria nunca sao anexados. Reconstruindo a
      // mensagem com title/message/categoryId/channelId no mapa de dados e
      // delegando ao Expo, quem monta a notificacao e o builder dele, com
      // as acoes da categoria registrada e a resposta chegando no
      // listener JS de sempre.
      val apresentavel = mensagemApresentavelAvisoPrevio(remoteMessage, data)
      if (apresentavel != null) {
        // Fora de primeiro plano o Expo posta na bandeja: ack de
        // apresentacao igual ao caminho nativo, para o toast nao
        // duplicar ao abrir o app. Em primeiro plano quem apresenta e
        // o toast, e o ack e do JS.
        if (!RadarAppForeground.emPrimeiroPlano()) {
          RadarAvisoPrevioNativo.registrarApresentado(
            this, data["programacaoId"], data["ocorrenciaUtc"])
        }
        Log.i(TAG, "fcm_aviso_previo=apresentacao_expo mode_source=$modeSource")
        super.onMessageReceived(apresentavel)
        return
      }
      Log.w(TAG, "fcm_aviso_previo=payload_incompleto mode_source=$modeSource")
    }
    if (mode == MODE_FIM_PROXIMO) {
      // Fora de primeiro plano, quem monta o aviso e o modulo nativo,
      // em id proprio: os botoes Estender 30 min e Encerrar agora
      // executam com o processo morto pelos tokens assinados, sem
      // tocar a notificacao rica do Radar ativo. Em primeiro plano ou
      // sem token, delega ao Expo: o JS suprime o banner e quem avisa
      // e o toast com a acao de estender.
      if (!RadarAppForeground.emPrimeiroPlano()
        && RadarFimProximoNativo.mostrar(this, data)) {
        Log.i(TAG, "fcm_fim_proximo=apresentacao_nativa mode_source=$modeSource")
        return
      }
      val apresentavel = mensagemApresentavelFimProximo(remoteMessage, data)
      if (apresentavel != null) {
        Log.i(TAG, "fcm_fim_proximo=apresentacao_expo mode_source=$modeSource")
        super.onMessageReceived(apresentavel)
        return
      }
      Log.w(TAG, "fcm_fim_proximo=payload_incompleto mode_source=$modeSource")
    }
    if (mode != MODE_NATIVE_RADAR) {
      Log.i(TAG, "fcm_delegate=expo mode_source=$modeSource")
      super.onMessageReceived(remoteMessage)
      return
    }

    try {
      val priority = if (remoteMessage.priority == RemoteMessage.PRIORITY_HIGH) "high" else "normal"
      Log.i(TAG, "native_dispatch=start fcm_priority=$priority ttl_s=${remoteMessage.ttl}")
      RadarNativeNotificationModule().receiveRemote(
        this, data, remoteMessage.priority, remoteMessage.sentTime, remoteMessage.ttl,
      )
      Log.i(TAG, "native_dispatch=returned")
    } catch (error: Exception) {
      Log.e(TAG, "native_dispatch_exception type=${error.javaClass.simpleName}")
    }
  }

  // Monta a mensagem que o expo-notifications apresenta em segundo plano:
  // titulo e texto vem dos dados (titulo/mensagem), a categoria e o canal
  // sao os registrados no app e o corpo original segue intacto para o JS
  // ler mode/programacaoId/ocorrenciaUtc da resposta. Payload sem
  // titulo/mensagem (backend antigo) retorna null e segue o caminho comum.
  private fun mensagemApresentavelAvisoPrevio(
    remoteMessage: RemoteMessage,
    data: Map<String, String>,
  ): RemoteMessage? {
    val titulo = data["titulo"]?.trim()?.takeIf { it.isNotEmpty() }?.take(120) ?: return null
    val mensagem = data["mensagem"]?.trim()?.takeIf { it.isNotEmpty() }?.take(300) ?: return null
    val programacaoId = data["programacaoId"]?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    val categoria = data["categoryId"]?.takeIf { it.matches(CATEGORIA_VALIDA) }
      ?: CATEGORIA_AVISO_PREVIO
    val canal = data["channelId"]?.takeIf { it.matches(CANAL_VALIDO) } ?: CANAL_AVISO_PREVIO
    val rotulo = data["rotulo"]?.trim()?.takeIf { it.isNotEmpty() }
      ?: "radar-aviso-${programacaoId.replace("-", "")}"
    val dados = remoteMessage.data.toMutableMap()
    dados["title"] = titulo
    dados["message"] = mensagem
    dados["categoryId"] = categoria
    dados["channelId"] = canal
    dados["tag"] = rotulo
    val builder = RemoteMessage.Builder(remoteMessage.from ?: packageName)
      .setData(dados)
      .setCollapseKey(rotulo)
      .setTtl(remoteMessage.ttl.coerceIn(0, 86_400))
    remoteMessage.messageId?.let { builder.setMessageId(it) }
    return builder.build()
  }

  // Mesmo caminho do aviso previo: titulo e texto dos dados, categoria
  // e canal registrados no app, corpo original intacto para o JS ler
  // tipo/sessaoId/fimUtc da resposta.
  private fun mensagemApresentavelFimProximo(
    remoteMessage: RemoteMessage,
    data: Map<String, String>,
  ): RemoteMessage? {
    val titulo = data["titulo"]?.trim()?.takeIf { it.isNotEmpty() }?.take(120)
      ?: "Radar termina em breve"
    val mensagem = data["mensagem"]?.trim()?.takeIf { it.isNotEmpty() }?.take(300)
      ?: "Faltam cerca de 10 min de acompanhamento. Estenda por 30 min ou encerre agora."
    val sessaoId = (data["sessaoId"] ?: data["sessionId"])?.trim()
      ?.takeIf { it.isNotEmpty() } ?: return null
    val categoria = data["categoryId"]?.takeIf { it.matches(CATEGORIA_VALIDA) }
      ?: CATEGORIA_FIM_PROXIMO
    val canal = data["channelId"]?.takeIf { it.matches(CANAL_VALIDO) } ?: CANAL_FIM_PROXIMO
    val rotulo = data["rotulo"]?.trim()?.takeIf { it.isNotEmpty() }
      ?: RadarFimProximoNativo.rotulo(sessaoId)
    val dados = remoteMessage.data.toMutableMap()
    dados["title"] = titulo
    dados["message"] = mensagem
    dados["categoryId"] = categoria
    dados["channelId"] = canal
    dados["tag"] = rotulo
    val builder = RemoteMessage.Builder(remoteMessage.from ?: packageName)
      .setData(dados)
      .setCollapseKey(rotulo)
      .setTtl(remoteMessage.ttl.coerceIn(0, 86_400))
    remoteMessage.messageId?.let { builder.setMessageId(it) }
    return builder.build()
  }

  private fun parseExpoBody(body: String?): Map<String, String>? {
    if (body == null) return null
    return try {
      val json = JSONObject(body)
      buildMap {
        val keys = json.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          val value = json.get(key)
          put(key, when (value) {
            JSONObject.NULL -> "null"
            is JSONObject, is JSONArray -> value.toString()
            else -> value.toString()
          })
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  companion object {
    private const val TAG = "RadarNativeProbe"
    private const val MODE_KEY = "mode"
    private const val BODY_KEY = "body"
    private const val MODE_NATIVE_RADAR = "remote-radar-native-v1"
    private const val MODE_AVISO_PREVIO = "radar-aviso-previo"
    private const val MODE_FIM_PROXIMO = "radar_fim_proximo"
    private const val CATEGORIA_FIM_PROXIMO = "radar_fim_proximo"
    private const val CANAL_FIM_PROXIMO = "radar-fim-proximo-v1"
    // Mesmos identificadores registrados no JS (radarAvisoPrevio.ts).
    private const val CATEGORIA_AVISO_PREVIO = "radar_aviso_previo"
    private const val CANAL_AVISO_PREVIO = "radar-aviso-previo-v1"
    private val CATEGORIA_VALIDA = Regex("[A-Za-z0-9_]+")
    private val CANAL_VALIDO = Regex("[A-Za-z0-9_-]+")
  }
}
