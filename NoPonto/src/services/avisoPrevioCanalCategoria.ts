import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  ACAO_ABRIR_AVISO_PREVIO,
  ACAO_SILENCIAR_AVISO_PREVIO,
  CANAL_PUSH_AVISO_PREVIO,
  CATEGORIA_PUSH_AVISO_PREVIO,
} from './radarAvisoPrevio';
import { registrarEventoDiagnostico } from './diagnostico';

// Canal e acoes do push de aviso previo. O registro fica fora do modulo do
// Radar remoto de proposito: ele so carrega com o Radar remoto habilitado e
// por import dinamico, e sem a categoria registrada no aparelho a
// notificacao chega sem os botoes, mesmo com o categoryId certo no push.
// Chamado na abertura do app, sem condicao alem da plataforma, e o resultado
// vai para o diagnostico de reportes para nao falhar em silencio.
export async function registrarCanalECategoriaAvisoPrevio(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CANAL_PUSH_AVISO_PREVIO, {
      name: 'Radar Programado',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#FFC107',
      showBadge: false,
    });
    await Notifications.setNotificationCategoryAsync(CATEGORIA_PUSH_AVISO_PREVIO, [
      {
        identifier: ACAO_SILENCIAR_AVISO_PREVIO,
        buttonTitle: 'Silenciar dessa vez',
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACAO_ABRIR_AVISO_PREVIO,
        buttonTitle: 'Abrir',
        options: { opensAppToForeground: true },
      },
    ]);
    const categorias = await Notifications.getNotificationCategoriesAsync();
    const registrada = categorias.some(
      categoria => categoria.identifier === CATEGORIA_PUSH_AVISO_PREVIO
        && categoria.actions.length === 2,
    );
    registrarEventoDiagnostico(
      registrada
        ? 'aviso previo: canal e categoria registrados'
        : 'aviso previo: categoria ausente apos registro',
    );
  } catch {
    registrarEventoDiagnostico('aviso previo: erro ao registrar canal/categoria');
  }
}
