import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MessageSquareWarning } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';

const CHAVE_POSICAO = '@noponto/reporte-botao-posicao';
const TAMANHO = 52;
// Distancia minima para considerar arrasto em vez de toque.
const LIMIAR_ARRASTO = 6;

interface Posicao {
  x: number;
  y: number;
}

// Botao circular de reporte sobre o mapa: toque abre o formulario,
// arrasto reposiciona e a posicao fica lembrada entre aberturas.
export function BotaoReporteFlutuante() {
  const { cores } = useTema();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [aberto, setAberto] = useState(false);
  const posicao = useRef(new Animated.ValueXY({ x: 16, y: height / 2 })).current;
  const inicioArrasto = useRef<Posicao>({ x: 16, y: height / 2 });
  const arrastou = useRef(false);

  // Limites para nao cobrir a busca no topo nem a barra inferior.
  const limitar = (valor: Posicao): Posicao => ({
    x: Math.min(Math.max(valor.x, 8), Math.max(width - TAMANHO - 8, 8)),
    y: Math.min(
      Math.max(valor.y, insets.top + 76),
      Math.max(height - insets.bottom - 96 - TAMANHO, insets.top + 76),
    ),
  });

  useEffect(() => {
    let ativo = true;
    void AsyncStorage.getItem(CHAVE_POSICAO)
      .then(bruto => {
        if (!ativo || !bruto) return;
        const salva = JSON.parse(bruto) as Posicao;
        if (Number.isFinite(salva.x) && Number.isFinite(salva.y)) {
          posicao.setValue(limitar(salva));
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
    // So na montagem; limites usam as dimensoes atuais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evento, gesto) =>
        Math.abs(gesto.dx) > LIMIAR_ARRASTO || Math.abs(gesto.dy) > LIMIAR_ARRASTO,
      onPanResponderGrant: () => {
        arrastou.current = false;
        inicioArrasto.current = {
          x: (posicao.x as unknown as { _value: number })._value,
          y: (posicao.y as unknown as { _value: number })._value,
        };
      },
      onPanResponderMove: (_evento, gesto) => {
        if (Math.abs(gesto.dx) > LIMIAR_ARRASTO || Math.abs(gesto.dy) > LIMIAR_ARRASTO)
          arrastou.current = true;
        if (arrastou.current) {
          posicao.setValue(
            limitar({
              x: inicioArrasto.current.x + gesto.dx,
              y: inicioArrasto.current.y + gesto.dy,
            }),
          );
        }
      },
      onPanResponderRelease: () => {
        if (!arrastou.current) {
          setAberto(true);
          return;
        }
        const atual = {
          x: (posicao.x as unknown as { _value: number })._value,
          y: (posicao.y as unknown as { _value: number })._value,
        };
        void AsyncStorage.setItem(CHAVE_POSICAO, JSON.stringify(atual)).catch(() => {});
      },
    }),
  ).current;

  return (
    <>
      <Animated.View
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        {...responder.panHandlers}
        style={[
          styles.botao,
          {
            backgroundColor: cores.fundoPrimario,
            transform: posicao.getTranslateTransform(),
          },
        ]}
      >
        <MessageSquareWarning size={24} color={cores.textoSobrePrimario} strokeWidth={2} />
      </Animated.View>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" />
    </>
  );
}

const styles = StyleSheet.create({
  botao: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: TAMANHO,
    height: TAMANHO,
    borderRadius: TAMANHO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
});
