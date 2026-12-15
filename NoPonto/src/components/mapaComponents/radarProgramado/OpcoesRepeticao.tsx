import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarClock, Check, ChevronRight } from 'lucide-react-native';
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
  { id: 'diariamente', rotulo: 'Diariamente' },
  { id: 'seg-sex', rotulo: 'Seg. a Sex.' },
  { id: 'personalizado', rotulo: 'Personalizado' },
];

// Selecao de repeticao no padrao de alarmes: presets primeiro, dias manuais sob demanda.
export default function OpcoesRepeticao({ dias, dataLocal, disabled, onUmaVez, onDias, onAlterarData }: Props) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const fundoSelecionado = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const [personalizadoAberto, abrirPersonalizado] = useState(false);
  const preset = presetRepeticao(dias, dataLocal);
  const mostrarDias = personalizadoAberto || preset === 'personalizado';

  function escolher(id: PresetRepeticao) {
    if (id === 'uma-vez') { abrirPersonalizado(false); onUmaVez(); return; }
    if (id === 'personalizado') { abrirPersonalizado(!mostrarDias); return; }
    const novosDias = diasDoPreset(id);
    if (novosDias) { abrirPersonalizado(false); onDias(novosDias); }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: cores.textoSecundario, fontSize: 13 }}>Repetir</Text>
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
              minHeight: 52,
              borderRadius: 16,
              paddingHorizontal: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: selecionado ? fundoSelecionado : cores.fundoSecundario,
              borderWidth: 1,
              borderColor: selecionado ? '#FFC107' : 'transparent',
              opacity: disabled ? 0.5 : 1,
            }}
          >
            <View style={{ width: 22, alignItems: 'center' }}>
              {selecionado && <Check size={18} color={destaque} />}
            </View>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: selecionado ? '700' : '500', color: selecionado ? destaque : cores.textoPrimario }}>
              {rotulo}
            </Text>
            {id === 'personalizado' && <ChevronRight size={18} color={cores.textoSecundario} />}
          </Pressable>
        );
      })}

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
        <View style={{ flexDirection: 'row', gap: 4, paddingTop: 2 }}>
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
                  minHeight: 44,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selecionado ? fundoSelecionado : 'transparent',
                  borderWidth: 1,
                  borderColor: selecionado ? '#FFC107' : cores.bordaSuave,
                }}
              >
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={{ fontSize: 12, fontWeight: '700', color: selecionado ? destaque : cores.textoSecundario }}
                >
                  {dia}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
