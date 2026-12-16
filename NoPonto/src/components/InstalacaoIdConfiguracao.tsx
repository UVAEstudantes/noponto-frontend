import React, { useEffect, useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import { useTema } from '@/src/hooks/useTema';
import { obterInstalacaoId } from '@/src/services/instalacaoId';

// Rodape discreto com o ID desta instalacao, para cadastrar o aparelho
// como desenvolvedor no servidor. Toque compartilha o ID.
export function InstalacaoIdConfiguracao() {
  const { cores } = useTema();
  const [instalacaoId, setInstalacaoId] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    obterInstalacaoId()
      .then(id => { if (ativo) setInstalacaoId(id); })
      .catch(() => {});
    return () => { ativo = false; };
  }, []);

  if (!instalacaoId) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ID de instalação ${instalacaoId}. Toque para compartilhar.`}
      onPress={() => { void Share.share({ message: instalacaoId }).catch(() => {}); }}
      style={{ marginTop: 16, padding: 14, gap: 4, borderRadius: 16, borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}
    >
      <Text style={{ color: cores.textoSecundario, fontSize: 12, fontWeight: '600' }}>
        ID de instalação
      </Text>
      <Text selectable style={{ color: cores.textoPrimario, fontSize: 13 }}>
        {instalacaoId}
      </Text>
      <View>
        <Text style={{ color: cores.textoSecundario, fontSize: 12 }}>
          Identifica só esta instalação do app, sem dado pessoal. Toque para compartilhar.
        </Text>
      </View>
    </Pressable>
  );
}
