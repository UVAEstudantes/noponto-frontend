import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarClock, ChevronRight } from 'lucide-react-native';
import { useTema } from '../../../hooks/useTema';
import TutorialTarget from '../../tutorial/TutorialTarget';
import { useTutorial } from '../../tutorial/TutorialProvider';
import {
  solicitarAberturaRadarProgramado,
  type ContextoAberturaRadarProgramado,
} from '../../../services/radarAvisoPrevio';

// Entrada leve do Radar Programado: a tela vive embutida em Rotinas numa
// instancia unica, entao Radar de Espera, toast e push caem na mesma aba
// com o contexto de quem chamou, sem duplicar estado nem rascunho.
export default function EntradaRadarProgramado({
  contexto,
  subtitulo = 'Seu próximo embarque, no horário certo',
  destaqueTutorial = false,
  onAntesAbrir,
}: {
  contexto?: ContextoAberturaRadarProgramado;
  subtitulo?: string;
  destaqueTutorial?: boolean;
  onAntesAbrir?: () => void;
}) {
  const { cores, temaAtual } = useTema();
  const tutorial = useTutorial();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  const tint = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const cartao = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir Radar Programado"
      onPress={() => {
        onAntesAbrir?.();
        solicitarAberturaRadarProgramado(null, Date.now(), contexto);
      }}
      android_ripple={{ color: 'rgba(128,128,128,.15)' }}
      style={{
        backgroundColor: cores.fundoPainel, borderRadius: 22, borderWidth: 1,
        borderColor: cores.bordaSuave, padding: 14, flexDirection: 'row',
        alignItems: 'center', gap: 12, minHeight: 64,
      }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
        <CalendarClock size={22} color={destaque} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: cores.textoPrimario, fontSize: 15, fontWeight: '800' }}>Radar Programado</Text>
        <Text style={{ color: cores.textoSecundario, fontSize: 13, lineHeight: 19 }}>{subtitulo}</Text>
      </View>
      <ChevronRight size={19} color={cores.textoSecundario} />
    </Pressable>
  );
  if (!destaqueTutorial) return cartao;
  return (
    <TutorialTarget kind="chapter7" enabled={tutorial.step === 'scheduledIntro'} style={{ borderRadius: 22 }}>
      {cartao}
    </TutorialTarget>
  );
}
