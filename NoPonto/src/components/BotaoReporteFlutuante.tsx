import React, { memo, useEffect, useState } from 'react';
import PressablePadrao from './ui/PressablePadrao';
import { Flag } from 'lucide-react-native';
import { useTema } from '../hooks/useTema';
import { FormularioReporte } from './FormularioReporte';
import TutorialTarget from './tutorial/TutorialTarget';
import TutorialOverlay from './tutorial/TutorialOverlay';
import { useTutorial } from './tutorial/TutorialProvider';
import { chapter7AutoOpenHost } from './tutorial/tutorialSteps';

// Botao de reporte no mesmo padrao circular da pilha de controles do mapa:
// estilo direto e cores do tema, igual ao botao de linhas do mapControls.
function BotaoReporteFlutuanteBase({ tamanho = 48 }: { tamanho?: number }) {
  const { cores, temaAtual } = useTema();
  const tutorial = useTutorial();
  const [aberto, setAberto] = useState(false);
  const passoTutorial = tutorial.step;
  // Tutorial capitulo 7: entrar no passo abre o formulario real, como se
  // a bandeira tivesse sido tocada; o card guia de dentro dele. Fechar na
  // mao nao reabre sozinho, pois o efeito so roda na troca de passo.
  useEffect(() => {
    if (chapter7AutoOpenHost(passoTutorial) === 'report') setAberto(true);
  }, [passoTutorial]);
  return (
    <>
      <TutorialTarget kind="chapter7" enabled={tutorial.step === 'reportIntro' || tutorial.step === 'reportHow' || tutorial.step === 'reportFields'} style={{ borderRadius: 999 }}>
      <PressablePadrao
        key={temaAtual}
        accessibilityRole="button"
        accessibilityLabel="Reportar problema ou sugerir melhoria"
        hitSlop={8}
        onPress={() => setAberto(true)}
        style={{
          width: tamanho,
          height: tamanho,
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
        <Flag size={tamanho < 48 ? 18 : 22} color={cores.iconePrimario} strokeWidth={2} />
      </PressablePadrao>
      </TutorialTarget>
      <FormularioReporte visivel={aberto} aoFechar={() => setAberto(false)} contexto="mapa" contextoEstruturado={{ origem: "mapa" }} cartaoTutorial={<TutorialOverlay host="report" docked />} />
    </>
  );
}

// Memoizado: re-render do mapa nao arrasta o botao; tema chega por contexto.
export const BotaoReporteFlutuante = memo(BotaoReporteFlutuanteBase);
