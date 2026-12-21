import {useEffect, useRef} from 'react';
import {AppState} from 'react-native';
import * as Location from 'expo-location';

// Preciso e o comportamento historico aprovado (indicador continuo e follow):
// fix a cada segundo, sem filtro de distancia. Economico so entra com parado
// comprovado e mantem Accuracy.High de proposito: Balanced rebaixa a prioridade
// no Android e entrega fixes de dezenas de metros, que fazem o circulo de
// precisao crescer e o filtro do mapa descartar posicoes. O corte seguro e
// frequencia/distancia, nao precisao; movimento detectado volta ao preciso
// no mesmo fix. Radar ativo nao forca o preciso: o alvo dele e a parada
// remota, e sair andando e detectado pelo deslocamento/velocidade abaixo.
const OPCOES = {
  preciso: {accuracy: Location.Accuracy.Highest, timeInterval: 1000, distanceInterval: 0},
  economico: {accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 3},
} as const;
type Modo = keyof typeof OPCOES;

const PARADO_MS = 20_000;
const VELOCIDADE_PARADO_MS = 0.3;
const VELOCIDADE_MOVIMENTO_MS = 0.8;
const DESLOCAMENTO_MOVIMENTO_M = 8;
const DERIVA_PARADO_M = 10;
// Sem entregar fix por mais que isso o filtro do mapa trata o proximo como
// salto (dt > 15s) e teleporta o ponto; o heartbeat mantem a continuidade.
const HEARTBEAT_MS = 10_000;

interface Ponto { latitude: number; longitude: number; timestamp: number }

function distanciaMetros(a: Ponto, b: Ponto): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function watchUserLocation(onLocation: (location: Location.LocationObject) => void) {
  let generation = 0;
  let subscription: Location.LocationSubscription | undefined;
  let modo: Modo = 'preciso';
  let ancora: Ponto | null = null;
  let paradoDesde: number | null = null;
  let ultimoEntregue: Ponto | null = null;

  const stop = () => { generation++; subscription?.remove(); subscription = undefined; };

  const processar = (value: Location.LocationObject) => {
    const coords = value?.coords;
    if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
      onLocation(value);
      return;
    }
    const ponto: Ponto = {
      latitude: coords.latitude,
      longitude: coords.longitude,
      timestamp: Number.isFinite(value.timestamp) ? value.timestamp : Date.now(),
    };
    const velocidade = coords.speed != null && Number.isFinite(coords.speed) && coords.speed >= 0
      ? coords.speed : null;

    if (modo === 'economico') {
      const deslocamento = ancora ? distanciaMetros(ancora, ponto) : 0;
      const movimento = (velocidade !== null && velocidade >= VELOCIDADE_MOVIMENTO_MS)
        || deslocamento >= DESLOCAMENTO_MOVIMENTO_M;
      // Parado, fix repetido so re-renderizaria a tela raiz: entrega apenas
      // deslocamento visivel, movimento ou heartbeat.
      const entregar = movimento || !ultimoEntregue
        || distanciaMetros(ultimoEntregue, ponto) >= 2
        || ponto.timestamp - ultimoEntregue.timestamp >= HEARTBEAT_MS;
      if (entregar) {
        ultimoEntregue = ponto;
        onLocation(value);
      }
      if (movimento) {
        ancora = ponto;
        paradoDesde = null;
        void start('preciso');
      }
      return;
    }

    const deslocamento = ancora ? distanciaMetros(ancora, ponto) : 0;
    const parado = velocidade !== null
      ? velocidade < VELOCIDADE_PARADO_MS
      : deslocamento < DERIVA_PARADO_M;
    if (!parado || deslocamento >= DERIVA_PARADO_M) {
      ancora = ponto;
      paradoDesde = null;
    } else {
      ancora ??= ponto;
      paradoDesde ??= ponto.timestamp;
    }
    ultimoEntregue = ponto;
    onLocation(value);
    if (paradoDesde !== null && ponto.timestamp - paradoDesde >= PARADO_MS) {
      ancora = ponto;
      paradoDesde = null;
      void start('economico');
    }
  };

  const start = async (novoModo: Modo) => {
    modo = novoModo;
    stop();
    const current = generation;
    try {
      if (!(await Location.getForegroundPermissionsAsync()).granted || current !== generation) return;
      const next = await Location.watchPositionAsync(OPCOES[modo],
        value => { if (current === generation) processar(value); });
      if (current !== generation) next.remove();
      else subscription = next;
    } catch { /* Permission or provider unavailable; retry on next foreground entry. */ }
  };

  const listener = AppState.addEventListener('change', state => {
    if (state === 'active') {
      // Retorno ao primeiro plano sempre comeca preciso: fix fresco rapido
      // para centralizar/follow, sem herdar o parado de antes da pausa.
      ancora = null;
      paradoDesde = null;
      ultimoEntregue = null;
      void start('preciso');
    } else stop();
  });
  if (AppState.currentState === 'active') void start('preciso');
  return () => { stop(); listener.remove(); };
}

export function useUserLocationWatch(enabled: boolean, onLocation: (location: Location.LocationObject) => void) {
  const latest = useRef(onLocation);
  latest.current = onLocation;
  useEffect(() => enabled ? watchUserLocation(value => latest.current(value)) : undefined, [enabled]);
}
