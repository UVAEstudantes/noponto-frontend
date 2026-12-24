import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { useMovimentoReduzido } from '../demo/InterfaceDemo';

// Texto de uma linha que nao cabe desliza devagar ate mostrar o resto,
// espera, volta e repete (marquee, como nos players de musica). A
// largura real do texto e medida num medidor invisivel bem largo: medir
// o texto ja cortado devolve a largura da caixa e nada desliza. Quem
// prefere menos movimento ve o texto parado, cortado com reticencias.
export default function TextoDeslizante({ texto, style }: {
  texto: string;
  style: React.ComponentProps<typeof Text>['style'];
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const [larguraCaixa, setLarguraCaixa] = useState(0);
  const [larguraTexto, setLarguraTexto] = useState(0);
  const deslocamento = useRef(new Animated.Value(0)).current;
  const excesso = larguraTexto - larguraCaixa;
  const desliza = !movimentoReduzido && larguraCaixa > 0 && excesso > 4;

  useEffect(() => {
    deslocamento.setValue(0);
    if (!desliza) return;
    const ida = Animated.timing(deslocamento, {
      toValue: -excesso, duration: Math.max(1000, excesso * 32),
      delay: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
    });
    const volta = Animated.timing(deslocamento, {
      toValue: 0, duration: Math.max(800, excesso * 24),
      delay: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true,
    });
    const ciclo = Animated.loop(Animated.sequence([ida, volta]));
    ciclo.start();
    return () => ciclo.stop();
  }, [texto, excesso, desliza, deslocamento]);

  return (
    <View
      style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}
      onLayout={e => setLarguraCaixa(e.nativeEvent.layout.width)}
    >
      {/* Medidor invisivel: largura folgada para o texto inteiro caber
          e a linha reportar a largura de verdade. */}
      <Text
        numberOfLines={1}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onTextLayout={e => {
          const largura = e.nativeEvent.lines[0]?.width ?? 0;
          if (largura > 0 && Math.abs(largura - larguraTexto) > 0.5)
            setLarguraTexto(largura);
        }}
        style={[style, {
          position: 'absolute', left: 0, top: 0, width: 2000, opacity: 0,
        }]}
      >
        {texto}
      </Text>
      <Animated.View style={{
        width: larguraTexto > 0 ? larguraTexto : undefined,
        flexShrink: 0,
        transform: [{ translateX: deslocamento }],
      }}>
        <Text numberOfLines={1} style={style}>
          {texto}
        </Text>
      </Animated.View>
    </View>
  );
}
