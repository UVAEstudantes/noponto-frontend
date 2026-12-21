import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarClock, ChevronRight } from 'lucide-react-native';
import { useTema } from '../../../hooks/useTema';
import { DIAS_SEMANA, diasDoPreset, presetRepeticao, type PresetRepeticao } from './repeticao';

type Props = {
  dias: number[];
  dataLocal: string | null;
  disabled: boolean;
  // Chamado ao escolher execucao unica; abre a selecao de data.
  onUmaVez: () => void;
  // Chamado com os dias resultantes de preset ou selecao manual.
  onDias: (dias: number[]) => void;
  // Chamado ao tocar na data de uma execucao unica ja definida.
  onAlterarData: () => void;
};

const PRESETS: { id: PresetRepeticao; rotulo: string }[] = [
  { id: 'uma-vez', rotulo: 'Uma vez' },
  { id: 'diariamente', rotulo: 'Diário' },
  { id: 'seg-sex', rotulo: 'Seg–Sex' },
  { id: 'personalizado', rotulo: 'Outro' },
];

// Selecao de repeticao no padrao de alarmes: presets primeiro, dias manuais sob demanda.
export default function OpcoesRepeticao({ dias, dataLocal, disabled, onUmaVez, onDias, onAlterarData }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const [, abrirPersonalizado] = useState(false);
  const preset = presetRepeticao(dias, dataLocal);
  // Dias sempre visiveis fora da execucao unica, como na referencia.
  const mostrarDias = preset !== 'uma-vez';

  function escolher(id: PresetRepeticao) {
    if (id === 'uma-vez') { abrirPersonalizado(false); onUmaVez(); return; }
    if (id === 'personalizado') { abrirPersonalizado(!mostrarDias); return; }
    const novosDias = diasDoPreset(id);
    if (novosDias) { abrirPersonalizado(false); onDias(novosDias); }
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: cores.textoSecundario, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 }}>REPETIR</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
      {PRESETS.map(({ id, rotulo }) => {
        const selecionado = preset === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={rotulo}
            accessibilityState={{ selected: selecionado, disabled }}
            disabled={disabled}
            onPress={() => escolher(id)}
            android_ripple={{ color: 'rgba(128,128,128,.15)' }}
            style={{
              flex: 1,
              minHeight: 42,
              borderRadius: 999,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selecionado ? '#FFC107' : cores.fundoSecundario,
              opacity: disabled ? 0.5 : 1,
            }}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 13, fontWeight: selecionado ? '800' : '600', color: selecionado ? '#302600' : cores.textoPrimario }}>
              {rotulo}
            </Text>
          </Pressable>
        );
      })}
      </View>

      {preset === 'uma-vez' && dataLocal && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Alterar data"
          disabled={disabled}
          onPress={onAlterarData}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 4 }}
        >
          <CalendarClock size={20} color={destaque} />
          <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: cores.textoPrimario }}>
            {dataLocal.split('-').reverse().join('/')}
          </Text>
          <ChevronRight size={18} color={cores.textoSecundario} />
        </Pressable>
      )}

      {mostrarDias && preset !== 'uma-vez' && (
        <View style={{ flexDirection: 'row', gap: 6, paddingTop: 2, flexWrap: 'wrap' }}>
          {DIAS_SEMANA.map((dia, i) => {
            const selecionado = dias.includes(i);
            return (
              <Pressable
                key={dia}
                accessibilityRole="checkbox"
                accessibilityLabel={dia}
                accessibilityState={{ checked: selecionado, disabled }}
                disabled={disabled}
                onPress={() => onDias(selecionado ? dias.filter((d) => d !== i) : [...dias, i])}
                style={{
                  flex: 1,
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selecionado ? '#FFC107' : cores.fundoSecundario,
                  borderWidth: 1,
                  borderColor: 'transparent',
                }}
              >
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={{ fontSize: 13, fontWeight: '800', color: selecionado ? '#302600' : cores.textoSecundario }}
                >
                  {dia[0]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
