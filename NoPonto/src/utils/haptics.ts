import * as Haptics from "expo-haptics";

// Feedback tatil escasso e com significado: encaixe de valor, snap de
// folha e confirmacao de acao do usuario. Nao usar em scroll, refresh,
// chegada de ETA ou qualquer evento que o usuario nao tenha provocado.
// Nao ha preferencia de haptics no app; onde o aparelho nao suporta,
// a falha e silenciosa e nao afeta a acao.
const INTERVALO_MINIMO_TICK_MS = 45;
let ultimoTick = 0;

function disparar(feedback: Promise<void>) {
  void feedback.catch(() => {});
}

// Tick curto ao passar de um valor para outro, ex. numero da roleta.
// O intervalo minimo evita virar vibracao continua num arrasto rapido.
export function hapticTick() {
  const agora = Date.now();
  if (agora - ultimoTick < INTERVALO_MINIMO_TICK_MS) return;
  ultimoTick = agora;
  disparar(Haptics.selectionAsync());
}

// Encaixe fisico de um elemento, ex. folha que assenta expandida/recolhida.
export function hapticEncaixe() {
  disparar(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

// Confirmacao de acao deliberada, ex. switch do Radar e favoritar.
export function hapticConfirmacao() {
  disparar(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
}
