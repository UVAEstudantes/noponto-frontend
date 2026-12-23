import * as Location from "expo-location";
import { useEffect, useRef } from "react";

// Bussola do aparelho para a seta do usuario e para o modo direcao do mapa.
// O GPS so entrega rumo andando; parado ou devagar quem sabe para onde a
// pessoa esta virada e o magnetometro. A leitura vai direto para a WebView
// pelo callback, sem passar pelo estado de localizacao da tela, para nao
// re-renderizar a raiz nem mexer no watch de posicao (Radar e bateria
// ficam como estao: magnetometro custa muito menos que o GPS continuo).
export function useUserHeadingWatch(
  ativo: boolean,
  onHeading: (heading: number) => void,
) {
  const callbackRef = useRef(onHeading);
  callbackRef.current = onHeading;

  useEffect(() => {
    if (!ativo) return;
    let cancelado = false;
    let subscription: Location.LocationSubscription | null = null;
    let ultimoEnvio = 0;
    let ultimoRumo: number | null = null;

    Location.watchHeadingAsync((leitura) => {
      if (cancelado) return;
      // trueHeading ja vem corrigido da declinacao magnetica quando a
      // plataforma entrega; sem ele, magHeading e o que ha. No Rio a
      // declinacao e de ~-23 graus, entao a diferenca importa e vale
      // conferir no aparelho qual dos dois o Android esta entregando.
      const bruto =
        leitura.trueHeading >= 0 ? leitura.trueHeading : leitura.magHeading;
      if (!Number.isFinite(bruto) || bruto < 0) return;
      const rumo = bruto % 360;
      const agora = Date.now();
      // No maximo ~11 envios por segundo e so com mudanca real: a
      // WebView filtra e interpola entre leituras, entao nao precisa
      // de mais que isso para a rotacao ficar continua.
      if (agora - ultimoEnvio < 90) return;
      if (ultimoRumo !== null) {
        const delta = Math.abs(((rumo - ultimoRumo + 540) % 360) - 180);
        if (delta < 1.5 && agora - ultimoEnvio < 1000) return;
      }
      ultimoEnvio = agora;
      ultimoRumo = rumo;
      callbackRef.current(rumo);
    })
      .then((sub) => {
        if (cancelado) sub.remove();
        else subscription = sub;
      })
      .catch(() => {
        // Sem bussola disponivel a seta volta a depender so do GPS.
      });

    return () => {
      cancelado = true;
      subscription?.remove();
    };
  }, [ativo]);
}
