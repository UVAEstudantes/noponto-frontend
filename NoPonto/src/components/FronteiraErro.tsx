import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { registrarErroDiagnostico } from '../services/diagnostico';

// Fronteira de erro global: registra erro e pilha de componentes no
// anel persistido (vai no proximo reporte) e mostra uma saida simples
// em vez de tela branca. Nao muda o layout quando nada quebra.
export class FronteiraErro extends React.Component<
  { children: React.ReactNode },
  { quebrou: boolean }
> {
  state = { quebrou: false };

  static getDerivedStateFromError() {
    return { quebrou: true };
  }

  componentDidCatch(erro: unknown, info: { componentStack?: string | null }) {
    registrarErroDiagnostico(erro, 'erro de tela');
    const pilha = info.componentStack?.split('\n').slice(0, 3).join(' ').trim();
    if (pilha) registrarErroDiagnostico(new Error(pilha), 'componentes');
  }

  render() {
    if (!this.state.quebrou) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
          Algo travou nesta tela
        </Text>
        <Text style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', opacity: 0.75 }}>
          O erro ficou registrado no aparelho. Se continuar, conte pra gente
          pelo botão de reporte: o registro vai junto e ajuda a corrigir.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ quebrou: false })}
          style={{
            minHeight: 50, paddingHorizontal: 26, borderRadius: 14,
            alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC107',
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: '700', color: '#1E1E1E' }}>
            Tentar de novo
          </Text>
        </Pressable>
      </View>
    );
  }
}
