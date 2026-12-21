// Ship source as data: Hermes does not preserve executable Function.toString() source.
// Filtro alpha-beta (Kalman de velocidade constante simplificado) em metros
// locais: prediz pela velocidade estimada, corrige pelo fix com ganho pela
// precisao, confirma salto grande com um segundo fix consistente antes de
// teleportar e trava a deriva quando parado. Retorna tambem velocidade e
// rumo suavizados para a animacao continua do ponto no mapa.
export const USER_LOCATION_FILTER_JS = String.raw`(function createUserLocationFilter() {
  var M = 111320;
  var estado = null;
  var candidato = null;
  var watermark = 0;
  function paraMetros(lat, lng, lat0, lng0) {
    var dx = ((lng - lng0 + 540) % 360 - 180) * Math.cos(lat0 * Math.PI / 180);
    return { x: dx * M, y: (lat - lat0) * M };
  }
  function paraLatLng(x, y, lat0, lng0) {
    return { lat: lat0 + y / M, lng: lng0 + x / (M * Math.cos(lat0 * Math.PI / 180)) };
  }
  function resultado(snap) {
    var p = paraLatLng(estado.x, estado.y, estado.lat0, estado.lng0);
    return {
      lat: p.lat, lng: p.lng, timestamp: estado.timestamp,
      accuracy: estado.accuracy, snap: snap,
      vx: estado.vx, vy: estado.vy,
      speed: Math.hypot(estado.vx, estado.vy),
      heading: estado.rumo,
    };
  }
  function reiniciar(lat, lng, timestamp, accuracy) {
    estado = { x: 0, y: 0, vx: 0, vy: 0, lat0: lat, lng0: lng,
      timestamp: timestamp, accuracy: accuracy, rumo: null, parado: 0 };
    candidato = null;
    return resultado(true);
  }
  return (data, now = Date.now()) => {
    const lat = data.userLocation[0], lng = data.userLocation[1];
    const timestamp = data.timestamp;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180
      || !Number.isFinite(timestamp) || timestamp <= watermark || timestamp < now - 30000 || timestamp > now + 10000) return null;
    const accuracy = data.accuracy == null ? 65 : data.accuracy;
    if (!Number.isFinite(accuracy) || accuracy < 0) return null;
    if (accuracy > 250 && estado && timestamp - estado.timestamp < 20000) return null;
    watermark = timestamp;
    if (!estado) return reiniciar(lat, lng, timestamp, accuracy);
    const dt = Math.max(0.1, (timestamp - estado.timestamp) / 1000);
    if (dt > 15) return reiniciar(lat, lng, timestamp, accuracy);
    const z = paraMetros(lat, lng, estado.lat0, estado.lng0);
    const px = estado.x + estado.vx * dt;
    const py = estado.y + estado.vy * dt;
    const rx = z.x - px, ry = z.y - py;
    const residuo = Math.hypot(rx, ry);
    const velocidadeRelatada = data.speed != null && Number.isFinite(data.speed) ? data.speed : 0;
    if (residuo > Math.max(30, accuracy, velocidadeRelatada * dt * 1.5 + accuracy)) {
      if (candidato && Math.hypot(z.x - candidato.x, z.y - candidato.y) <= Math.max(15, accuracy)) {
        return reiniciar(lat, lng, timestamp, accuracy);
      }
      candidato = { x: z.x, y: z.y };
      return null;
    }
    candidato = null;
    const velocidadeFix = data.speed != null && Number.isFinite(data.speed) && data.speed >= 0 ? data.speed : null;
    const tau = Math.max(0.4, Math.min(4, accuracy / 6));
    let alpha = dt / (dt + tau);
    // Velocidade relatada perto de zero e sinal de parado mesmo com residuo
    // grande: sem isso o jitter vira velocidade estimada e o ponto treme.
    if ((velocidadeFix !== null && velocidadeFix < 0.3)
      || (velocidadeFix === null && residuo < accuracy * 0.5)) estado.parado += 1;
    else estado.parado = 0;
    if (estado.parado === 1) alpha *= 0.5;
    else if (estado.parado >= 2) alpha *= 0.15;
    if (estado.parado >= 2) { estado.vx = 0; estado.vy = 0; }
    const beta = alpha * alpha / (2 - alpha);
    estado.x = px + alpha * rx;
    estado.y = py + alpha * ry;
    estado.vx += (beta / dt) * rx;
    estado.vy += (beta / dt) * ry;
    const v = Math.hypot(estado.vx, estado.vy);
    if (v > 90) { estado.vx *= 90 / v; estado.vy *= 90 / v; }
    if (estado.parado >= 2) { estado.vx = 0; estado.vy = 0; }
    estado.timestamp = timestamp;
    estado.accuracy = accuracy;
    let rumoNovo = null;
    const vFinal = Math.hypot(estado.vx, estado.vy);
    if (vFinal >= 1) rumoNovo = (Math.atan2(estado.vx, estado.vy) * 180 / Math.PI + 360) % 360;
    else if (data.heading != null && Number.isFinite(data.heading) && data.heading >= 0
      && velocidadeFix !== null && velocidadeFix >= 1) rumoNovo = data.heading % 360;
    if (rumoNovo !== null) {
      if (estado.rumo === null) estado.rumo = rumoNovo;
      else {
        const delta = ((rumoNovo - estado.rumo + 540) % 360) - 180;
        estado.rumo = (estado.rumo + delta * 0.35 + 360) % 360;
      }
    }
    return resultado(false);
  };
})()`;
