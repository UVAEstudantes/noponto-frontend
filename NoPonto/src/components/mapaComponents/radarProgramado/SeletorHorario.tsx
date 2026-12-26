import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View } from 'react-native';
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { useTema } from '../../../hooks/useTema';
import { formatarHora, indiceRoleta, partesHora } from './seletores';
import { hapticTick } from '../../../utils/haptics';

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

type ItemProps = {
  rotulo: string;
  valor: number;
  ativo: boolean;
  perto: boolean;
  destaque: string;
  corTexto: string;
  onEscolher: (valor: number) => void;
};

// Item memoizado: durante o arrasto so os vizinhos do valor central re-renderizam.
const ItemRoleta = memo(function ItemRoleta({ rotulo, valor, ativo, perto, destaque, corTexto, onEscolher }: ItemProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${rotulo} ${String(valor).padStart(2, '0')}`}
      accessibilityState={{ selected: ativo }}
      onPress={() => onEscolher(valor)}
      style={{ height: ALTURA_ITEM, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text
        style={{
          fontSize: ativo ? 28 : 21,
          fontWeight: ativo ? '800' : '500',
          color: ativo ? destaque : corTexto,
          opacity: perto ? 1 : 0.45,
        }}
      >
        {String(valor).padStart(2, '0')}
      </Text>
    </Pressable>
  );
});

type ColunaProps = {
  rotulo: string;
  valores: number[];
  inicial: number;
  selecionado: number;
  destaque: string;
  corTexto: string;
  corRotulo: string;
  onEscolher: (valor: number) => void;
};

// Coluna da roleta. A posicao da rolagem nao e controlada por prop: controlar
// o contentOffset a cada evento brigava com o momentum e travava o arrasto.
function ColunaRoleta({ rotulo, valores, inicial, selecionado, destaque, corTexto, corRotulo, onEscolher }: ColunaProps) {
  const referencia = useRef<ScrollView>(null);
  const valorAtual = useRef(inicial);
  const posicionado = useRef(false);

  // Cada abertura reposiciona a coluna no valor inicial, uma unica vez.
  useEffect(() => {
    posicionado.current = false;
    valorAtual.current = inicial;
  }, [inicial]);

  const posicionar = useCallback(() => {
    if (posicionado.current) return;
    posicionado.current = true;
    referencia.current?.scrollTo({ y: inicial * ALTURA_ITEM, animated: false });
  }, [inicial]);

  const registrar = useCallback(
    (deslocamento: number) => {
      const valor = valores[indiceRoleta(deslocamento, ALTURA_ITEM, valores.length)];
      if (valor !== valorAtual.current) {
        valorAtual.current = valor;
        // Tick so ao trocar o numero central, nunca a cada evento de scroll.
        hapticTick();
        onEscolher(valor);
      }
      return valor;
    },
    [valores, onEscolher],
  );

  // Durante o arrasto so acompanha o valor central, sem forcar posicao.
  const aoRolar = useCallback(
    (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
      registrar(evento.nativeEvent.contentOffset.y);
    },
    [registrar],
  );

  // O encaixe so acontece quando o momentum termina, nunca no meio dele.
  const aoAssentar = useCallback(
    (evento: NativeSyntheticEvent<NativeScrollEvent>) => {
      const deslocamento = evento.nativeEvent.contentOffset.y;
      const valor = registrar(deslocamento);
      if (Math.abs(deslocamento - valor * ALTURA_ITEM) > 1) {
        referencia.current?.scrollTo({ y: valor * ALTURA_ITEM, animated: true });
      }
    },
    [registrar],
  );

  const tocar = useCallback(
    (valor: number) => {
      if (valor !== valorAtual.current) hapticTick();
      valorAtual.current = valor;
      onEscolher(valor);
      referencia.current?.scrollTo({ y: valor * ALTURA_ITEM, animated: true });
    },
    [onEscolher],
  );

  return (
    <View style={{ flex: 1, gap: 8 }}>
      <Text style={{ height: ALTURA_ROTULO - 8, textAlign: 'center', fontSize: 12, fontWeight: '700', color: corRotulo }}>{rotulo}</Text>
      <ScrollView
        ref={referencia}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        snapToInterval={ALTURA_ITEM}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={aoRolar}
        onMomentumScrollEnd={aoAssentar}
        onContentSizeChange={posicionar}
        contentContainerStyle={{ paddingVertical: ALTURA_ITEM * Math.floor(ITENS_VISIVEIS / 2) }}
        style={{ height: ALTURA_ITEM * ITENS_VISIVEIS }}
      >
        {valores.map((valor) => (
          <ItemRoleta
            key={valor}
            rotulo={rotulo}
            valor={valor}
            ativo={valor === selecionado}
            perto={Math.abs(valor - selecionado) < 2}
            destaque={destaque}
            corTexto={corTexto}
            onEscolher={tocar}
          />
        ))}
      </ScrollView>
    </View>
  );
}

// Seletor de horario em roleta: a faixa central e fixa e os numeros rolam por ela.
export default function SeletorHorario({ visivel, horaLocal, onCancelar, onConfirmar }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const fundoSelecionado = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const inicial = partesHora(horaLocal);
  const [hora, definirHora] = useState(inicial.hora);
  const [minuto, definirMinuto] = useState(inicial.minuto);

  useEffect(() => {
    if (!visivel) return;
    const partes = partesHora(horaLocal);
    definirHora(partes.hora);
    definirMinuto(partes.minuto);
  }, [visivel, horaLocal]);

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
            {visivel && (
              <>
                <ColunaRoleta
                  rotulo="Hora"
                  valores={HORAS}
                  inicial={inicial.hora}
                  selecionado={hora}
                  destaque={destaque}
                  corTexto={cores.textoSecundario}
                  corRotulo={cores.textoSecundario}
                  onEscolher={definirHora}
                />
                <ColunaRoleta
                  rotulo="Minuto"
                  valores={MINUTOS}
                  inicial={inicial.minuto}
                  selecionado={minuto}
                  destaque={destaque}
                  corTexto={cores.textoSecundario}
                  corRotulo={cores.textoSecundario}
                  onEscolher={definirMinuto}
                />
              </>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressablePadrao
              accessibilityRole="button"
              accessibilityLabel="Cancelar horário"
              onPress={onCancelar}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.fundoSecundario }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: cores.textoPrimario }}>Cancelar</Text>
            </PressablePadrao>
            <PressablePadrao
              accessibilityRole="button"
              accessibilityLabel="Confirmar horário"
              onPress={() => onConfirmar(formatarHora(hora, minuto))}
              style={{ flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC107' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#302600' }}>Confirmar</Text>
            </PressablePadrao>
          </View>
        </View>
      </View>
    </Modal>
  );
}
