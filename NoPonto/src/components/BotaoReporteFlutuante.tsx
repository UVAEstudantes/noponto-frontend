import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { Flag } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';
import TutorialTarget from './tutorial/TutorialTarget';
import TutorialOverlay from './tutorial/TutorialOverlay';
import { useTutorial } from './tutorial/TutorialProvider';
import { chapter7AutoOpenStep, chapter7ModalHost } from './tutorial/tutorialSteps';

// Botao de reporte no mesmo padrao circular da pilha de controles do mapa:
// estilo direto e cores do tema, igual ao botao de linhas do mapControls.
export function BotaoReporteFlutuante() {
  const { cores } = useTema();
  const tutorial = useTutorial();
  const [aberto, setAberto] = useState(false);
  const passoTutorial = tutorial.step;
  // Tutorial capitulo 7: entrar no passo abre o formulario real, como se
  // a bandeira tivesse sido tocada; o card guia de dentro dele. Fechar na
  // mao nao reabre sozinho, pois o efeito so roda na troca de passo.
  useEffect(() => {
    if (chapter7ModalHost(passoTutorial) === 'report' && chapter7AutoOpenStep(passoTutorial)) setAberto(true);
  }, [passoTutorial]);
  return (
    <>
      <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportIntro' || tutorial.step === 'reportHow' || tutorial.step === 'reportFields'} style={{ borderRadius: 999 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        hitSlop={8}
        onPress={() => setAberto(true)}
        style={{
          width: 48,
          height: 48,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: cores.fundoPainel,
          borderWidth: 1,
          borderColor: cores.borda,
          shadowColor: cores.sombra,
          shadowOpacity: 0.15,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 4,
        }}
      >
        <Flag size={22} color={cores.iconePrimario} strokeWidth={2} />
      </Pressable>
      </TutorialTarget>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" cartaoTutorial={<TutorialOverlay host="report" docked />} />
    </>
  );
}
