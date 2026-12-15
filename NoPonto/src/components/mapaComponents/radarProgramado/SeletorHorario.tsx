import React, { useEffect, useRef, useState } from 'react';
import { Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View } from 'react-native';
import { useTema } from '../../../hooks/useTema';
import { formatarHora, partesHora } from './seletores';

type Props = {
  visivel: boolean;
  horaLocal: string;
  onCancelar: () => void;
  onConfirmar: (horaLocal: string) => void;
};

const HORAS = Array.from({ length: 24 }, (_, i) => i);
const MINUTOS = Array.from({ length: 60 }, (_, i) => i);
const ALTURA_ITEM = 48;
const ITENS_VISIVEIS = 5;
const ALTURA_ROTULO = 28;

// Seletor de horario em roleta: a faixa central e fixa e os numeros rolam por ela.
export default function SeletorHorario({ visivel, horaLocal, onCancelar, onConfirmar }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const fundoSelecionado = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const [hora, definirHora] = useState(8);
  const [minuto, definirMinuto] = useState(0);
  const colunaHora = useRef<ScrollView>(null);
  const colunaMinuto = useRef<ScrollView>(null);

  useEffect(() => {
    if (!visivel) return;
    const partes = partesHora(horaLocal);
    definirHora(partes.hora);
    definirMinuto(partes.minuto);
  }, [visivel, horaLocal]);

  function coluna(
    rotulo: string,
    valores: number[],
    selecionado: number,
    escolher: (valor: number) => void,
    referencia: React.RefObject<ScrollView | null>,
  ) {
    // O valor escolhido e sempre o que esta na faixa central da roleta.
    function aoRolar(evento: NativeSyntheticEvent<NativeScrollEvent>) {
      const indice = Math.round(evento.nativeEvent.contentOffset.y / ALTURA_ITEM);
      const valor = valores[Math.min(Math.max(indice, 0), valores.length - 1)];
      if (valor !== selecionado) escolher(valor);
    }

    return (
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ height: ALTURA_ROTULO - 8, textAlign: 'center', fontSize: 12, fontWeight: '700', color: cores.textoSecundario }}>{rotulo}</Text>
        <ScrollView
          ref={referencia}
          showsVerticalScrollIndicator={false}
          snapToInterval={ALTURA_ITEM}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={aoRolar}
          contentOffset={{ x: 0, y: selecionado * ALTURA_ITEM }}
          contentContainerStyle={{ paddingVertical: ALTURA_ITEM * Math.floor(ITENS_VISIVEIS / 2) }}
          style={{ height: ALTURA_ITEM * ITENS_VISIVEIS }}
        >
          {valores.map((valor) => {
            const ativo = valor === selecionado;
            const distancia = Math.abs(valor - selecionado);
            return (
              <Pressable
                key={valor}
                accessibilityRole="radio"
                accessibilityLabel={`${rotulo} ${String(valor).padStart(2, '0')}`}
                accessibilityState={{ selected: ativo }}
                onPress={() => {
                  escolher(valor);
                  referencia.current?.scrollTo({ y: valor * ALTURA_ITEM, animated: true });
                }}
                style={{ height: ALTURA_ITEM, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text
                  style={{
                    fontSize: ativo ? 28 : 21,
                    fontWeight: ativo ? '800' : '500',
                    color: ativo ? destaque : cores.textoSecundario,
                    opacity: distancia >= 2 ? 0.45 : 1,
                  }}
                >
                  {String(valor).padStart(2, '0')}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onCancelar}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: cores.overlay }}>
        <View style={{ borderRadius: 24, padding: 20, gap: 16, backgroundColor: cores.fundoPainel }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 13, color: cores.textoSecundario }}>Começar às</Text>
            <Text style={{ fontSize: 44, fontWeight: '800', letterSpacing: -1, color: cores.textoPrimario }}>
              {formatarHora(hora, minuto)}
            </Text>
          </View>
          <View style={{ position: 'relative', flexDirection: 'row', gap: 12 }}>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: ALTURA_ROTULO + ALTURA_ITEM * Math.floor(ITENS_VISIVEIS / 2),
                height: ALTURA_ITEM,
                borderRadius: 14,
                backgroundColor: fundoSelecionado,
                borderWidth: 1,
                borderColor: '#FFC107',
              }}
            />
            {coluna('Hora', HORAS, hora, definirHora, colunaHora)}
            {coluna('Minuto', MINUTOS, minuto, definirMinuto, colunaMinuto)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancelar horário"
              onPress={onCancelar}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: cores.textoPrimario }}>Cancelar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirmar horário"
              onPress={() => onConfirmar(formatarHora(hora, minuto))}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC107' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#302600' }}>Confirmar</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
