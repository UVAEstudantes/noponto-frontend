import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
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

// Seletor de horario proprio, em duas colunas rolaveis, no tema do app.
export default function SeletorHorario({ visivel, horaLocal, onCancelar, onConfirmar }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const fundoSelecionado = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const [hora, definirHora] = useState(8);
  const [minuto, definirMinuto] = useState(0);

  useEffect(() => {
    if (!visivel) return;
    const partes = partesHora(horaLocal);
    definirHora(partes.hora);
    definirMinuto(partes.minuto);
  }, [visivel, horaLocal]);

  function coluna(rotulo: string, valores: number[], selecionado: number, escolher: (valor: number) => void) {
    return (
      <View style={{ flex: 1, gap: 8 }}>
        <Text style={{ textAlign: 'center', fontSize: 12, fontWeight: '700', color: cores.textoSecundario }}>{rotulo}</Text>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentOffset={{ x: 0, y: Math.max(0, (selecionado - 2) * ALTURA_ITEM) }}
          style={{ maxHeight: ALTURA_ITEM * 5 }}
        >
          {valores.map((valor) => {
            const ativo = valor === selecionado;
            return (
              <Pressable
                key={valor}
                accessibilityRole="radio"
                accessibilityLabel={`${rotulo} ${String(valor).padStart(2, '0')}`}
                accessibilityState={{ selected: ativo }}
                onPress={() => escolher(valor)}
                style={{
                  height: ALTURA_ITEM,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ativo ? fundoSelecionado : 'transparent',
                  borderWidth: 1,
                  borderColor: ativo ? '#FFC107' : 'transparent',
                }}
              >
                <Text style={{ fontSize: ativo ? 26 : 20, fontWeight: ativo ? '800' : '500', color: ativo ? destaque : cores.textoSecundario }}>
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
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {coluna('Hora', HORAS, hora, definirHora)}
            {coluna('Minuto', MINUTOS, minuto, definirMinuto)}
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
