import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTema } from '../hooks/useTema';
import { useMovimentoReduzido } from './demo/InterfaceDemo';
import { formatarBytes, type AtualizacaoApk } from '../services/atualizacaoApk';
import {
  ErroAtualizacao,
  abrirConfiguracaoPermissaoInstalar,
  abrirInstaladorAtualizacao,
  baixarEConferirAtualizacao,
  jaExplicouPermissaoInstalar,
  marcarExplicacaoPermissaoInstalar,
  permissaoInstalarConcedida,
  type ControleDownload,
  type ProgressoAtualizacao,
} from '../services/atualizacaoApp';
import { mostrarToast } from './ui/ToastAcao';

// Botao "Atualizar agora" com o fluxo inteiro dentro do proprio aviso:
// baixa com progresso, confere o arquivo, explica a permissao da primeira
// vez e abre o instalador do Android. Usado no aviso de atualizacao, na
// tela bloqueante e em Configuracoes. Quem chama garante que so aparece
// no canal de producao com APK anunciado.

type Estado =
  | { tipo: 'ocioso' }
  | { tipo: 'baixando'; progresso: ProgressoAtualizacao }
  | { tipo: 'permissao'; uriApk: string; primeiraVez: boolean }
  | { tipo: 'pronto'; uriApk: string; aviso?: string }
  | { tipo: 'instalando'; uriApk: string }
  | { tipo: 'erro'; mensagem: string; uriApk?: string };

// Barra do download com faixa de luz e sombra indo e voltando dentro
// do preenchimento (shimmer), para o download parecer vivo mesmo
// quando o percentual demora a andar, como na conferencia do arquivo.
// E a mesma barra do download do APK e do OTA (AtualizacaoOta).
// A faixa nunca passa do preenchimento: nao finge progresso alem do
// baixado. Sem gradiente novo nem dependencia: sao tres camadas
// translucidas (sombra, luz suave, luz forte) inclinadas, no mesmo
// Animated com driver nativo do resto do app. Com movimento reduzido
// a faixa nem entra e a barra fica como era.
export function BarraProgressoDownload({
  percentual,
  corPreenchimento,
  corTrilha,
  temaEscuro,
  altura = 6,
  raio = 3,
}: {
  percentual: number;
  corPreenchimento: string;
  corTrilha: string;
  temaEscuro: boolean;
  // Geometria de quem chama: a barra do APK e fina, a do OTA e mais
  // alta e redonda; o shimmer e o mesmo nas duas.
  altura?: number;
  raio?: number;
}) {
  const movimentoReduzido = useMovimentoReduzido();
  const [larguraTrilha, setLarguraTrilha] = useState(0);
  const faixa = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (movimentoReduzido) {
      faixa.stopAnimation();
      faixa.setValue(0);
      return;
    }
    const animacao = Animated.loop(
      Animated.sequence([
        Animated.timing(faixa, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(faixa, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animacao.start();
    return () => animacao.stop();
  }, [movimentoReduzido, faixa]);

  const larguraPreenchimento = (larguraTrilha * percentual) / 100;
  const larguraFaixa = Math.max(28, Math.min(72, larguraPreenchimento * 0.45));
  // No escuro o preenchimento e o amarelo da marca: luz branca aparece
  // bem e a sombra so marca a borda da faixa. No claro o preenchimento
  // e ambar escuro: a luz precisa ser um pouco mais fraca para nao
  // estourar e a sombra um pouco mais forte para continuar visivel.
  const corLuzForte = temaEscuro ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.45)';
  const corLuzSuave = temaEscuro ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.22)';
  const corSombra = temaEscuro ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.28)';

  return (
    <View
      style={[
        styles.trilhaProgresso,
        { backgroundColor: corTrilha, height: altura, borderRadius: raio },
      ]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percentual }}
      onLayout={evento => setLarguraTrilha(evento.nativeEvent.layout.width)}
    >
      <View
        style={[
          styles.preenchimentoProgresso,
          { width: `${percentual}%`, backgroundColor: corPreenchimento, borderRadius: raio },
        ]}
      >
        {!movimentoReduzido && larguraTrilha > 0 && (
          <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.faixaShimmer,
              {
                width: larguraFaixa,
                opacity: faixa.interpolate({
                  inputRange: [0, 0.15, 0.85, 1],
                  outputRange: [0, 1, 1, 0],
                }),
                transform: [
                  {
                    translateX: faixa.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-larguraFaixa, larguraPreenchimento],
                    }),
                  },
                  { skewX: '-18deg' },
                ],
              },
            ]}
          >
            <View style={[styles.camadaShimmer, { backgroundColor: corSombra }]} />
            <View
              style={[
                styles.camadaShimmer,
                styles.luzSuaveShimmer,
                { backgroundColor: corLuzSuave },
              ]}
            />
            <View
              style={[
                styles.camadaShimmer,
                styles.luzForteShimmer,
                { backgroundColor: corLuzForte },
              ]}
            />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

export function FluxoAtualizacao({
  atualizacao,
  variante = 'aviso',
  aoMudarAtividade,
}: {
  atualizacao: AtualizacaoApk;
  variante?: 'aviso' | 'bloqueio' | 'configuracao';
  // Avisa quem mostra o aviso para nao dispensar sozinho no meio do fluxo.
  aoMudarAtividade?: (ativo: boolean) => void;
}) {
  const { cores, temaAtual } = useTema();
  const destaque = temaAtual === 'escuro' ? '#FFC107' : '#906800';
  const [estado, setEstado] = useState<Estado>({ tipo: 'ocioso' });
  const controleRef = useRef<ControleDownload>({ cancelar: () => {} });
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      // Fechar o aviso no meio cancela o download; nada abre depois.
      controleRef.current.cancelar();
      aoMudarAtividade?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ativo = estado.tipo !== 'ocioso';
  useEffect(() => {
    aoMudarAtividade?.(ativo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo]);

  const definirEstado = (novo: Estado) => {
    if (montadoRef.current) setEstado(novo);
  };

  const instalar = async (uriApk: string) => {
    definirEstado({ tipo: 'instalando', uriApk });
    try {
      await abrirInstaladorAtualizacao(uriApk);
      // Voltou ao app sem trocar de versao: cancelou no instalador ou o
      // Android barrou. O arquivo continua pronto para tentar de novo.
      definirEstado({
        tipo: 'pronto',
        uriApk,
        aviso: 'Instalação não concluída. Quando quiser, toque em Instalar.',
      });
    } catch (erro) {
      const mensagem =
        erro instanceof ErroAtualizacao
          ? erro.message
          : 'Não foi possível abrir o instalador do Android. Tente de novo.';
      definirEstado({ tipo: 'erro', mensagem, uriApk });
      mostrarToast({ tipo: 'erro', titulo: 'Não foi possível instalar', descricao: mensagem });
    }
  };

  const depoisDoDownload = async (uriApk: string) => {
    const [concedida, jaExplicou] = await Promise.all([
      permissaoInstalarConcedida(),
      jaExplicouPermissaoInstalar(),
    ]);
    if (concedida) {
      await instalar(uriApk);
      return;
    }
    definirEstado({ tipo: 'permissao', uriApk, primeiraVez: !jaExplicou });
  };

  const iniciar = async () => {
    // Resposta imediata ao toque: o progresso aparece antes da rede.
    definirEstado({
      tipo: 'baixando',
      progresso: {
        etapa: 'baixando',
        fracao: 0,
        bytesBaixados: 0,
        bytesTotal: atualizacao.tamanhoBytes,
      },
    });
    try {
      const uriApk = await baixarEConferirAtualizacao(
        atualizacao,
        progresso => definirEstado({ tipo: 'baixando', progresso }),
        controleRef.current,
      );
      if (!montadoRef.current) return;
      mostrarToast({
        tipo: 'sucesso',
        titulo: 'Atualização baixada',
        descricao: `Versão ${atualizacao.versao} conferida e pronta para instalar.`,
      });
      await depoisDoDownload(uriApk);
    } catch (erro) {
      if (erro instanceof ErroAtualizacao && erro.codigo === 'cancelado') {
        if (!montadoRef.current) return;
        definirEstado({ tipo: 'ocioso' });
        mostrarToast({
          tipo: 'neutro',
          titulo: 'Download cancelado',
          descricao: 'Você pode atualizar quando quiser.',
        });
        return;
      }
      const mensagem =
        erro instanceof ErroAtualizacao
          ? erro.message
          : 'Não foi possível baixar a atualização. Tente de novo.';
      definirEstado({ tipo: 'erro', mensagem });
      mostrarToast({ tipo: 'erro', titulo: 'Falha na atualização', descricao: mensagem });
    }
  };

  const abrirConfiguracao = async (uriApk: string) => {
    await marcarExplicacaoPermissaoInstalar();
    try {
      await abrirConfiguracaoPermissaoInstalar();
    } catch {
      mostrarToast({
        tipo: 'erro',
        titulo: 'Não foi possível abrir as configurações',
        descricao: 'Libere "Instalar apps desconhecidos" para o NoPonto nas configurações do Android.',
      });
      return;
    }
    // Voltou das configuracoes: se liberou, segue direto para o instalador.
    if (await permissaoInstalarConcedida()) {
      await instalar(uriApk);
    } else {
      definirEstado({ tipo: 'permissao', uriApk, primeiraVez: false });
    }
  };

  const grande = variante !== 'aviso';
  const botaoPrincipal = (rotulo: string, aoTocar: () => void, acessivel: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={acessivel}
      onPress={aoTocar}
      style={({ pressed }) => [
        styles.botaoPrincipal,
        grande && styles.botaoPrincipalGrande,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.textoBotaoPrincipal, grande && styles.textoBotaoPrincipalGrande]}>
        {rotulo}
      </Text>
    </Pressable>
  );

  const botaoSecundario = (rotulo: string, aoTocar: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={[styles.textoBotaoSecundario, { color: destaque }]}>{rotulo}</Text>
    </Pressable>
  );

  const texto = (conteudo: string) => (
    <Text
      style={[
        styles.texto,
        grande && styles.textoGrande,
        { color: cores.textoSecundario },
        variante === 'bloqueio' && styles.textoCentrado,
      ]}
    >
      {conteudo}
    </Text>
  );

  if (estado.tipo === 'ocioso') {
    return (
      <View style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}>
        {botaoPrincipal(
          'Atualizar agora',
          () => void iniciar(),
          `Atualizar agora para a versão ${atualizacao.versao}`,
        )}
        {texto(`Baixa ${formatarBytes(atualizacao.tamanhoBytes)} dentro do app.`)}
      </View>
    );
  }

  if (estado.tipo === 'baixando') {
    const { progresso } = estado;
    const percentual = Math.round(progresso.fracao * 100);
    const rotulo =
      progresso.etapa === 'baixando'
        ? `Baixando atualização... ${percentual}% (${formatarBytes(progresso.bytesBaixados)} de ${formatarBytes(progresso.bytesTotal)})`
        : `Conferindo o arquivo... ${percentual}%`;
    return (
      <View
        style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}
        accessibilityLiveRegion="polite"
      >
        {texto(rotulo)}
        <BarraProgressoDownload
          percentual={percentual}
          corPreenchimento={destaque}
          corTrilha={cores.bordaSuave}
          temaEscuro={temaAtual === 'escuro'}
        />
        {progresso.etapa === 'baixando' &&
          botaoSecundario('Cancelar download', () => controleRef.current.cancelar())}
      </View>
    );
  }

  if (estado.tipo === 'permissao') {
    return (
      <View style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}>
        {texto(
          estado.primeiraVez
            ? 'Download pronto. Na primeira vez, o Android pede uma permissão para o NoPonto instalar a própria atualização: libere "Instalar apps desconhecidos" para o NoPonto e volte aqui.'
            : 'Download pronto. Falta liberar "Instalar apps desconhecidos" para o NoPonto nas configurações do Android.',
        )}
        {botaoPrincipal(
          'Abrir configurações',
          () => void abrirConfiguracao(estado.uriApk),
          'Abrir configurações de permissão de instalação',
        )}
        {botaoSecundario('Instalar mesmo assim', () => void instalar(estado.uriApk))}
      </View>
    );
  }

  if (estado.tipo === 'pronto') {
    return (
      <View style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}>
        {!!estado.aviso && texto(estado.aviso)}
        {botaoPrincipal(
          'Instalar',
          () => void instalar(estado.uriApk),
          `Instalar a versão ${atualizacao.versao}`,
        )}
      </View>
    );
  }

  if (estado.tipo === 'instalando') {
    return (
      <View
        style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}
        accessibilityLiveRegion="polite"
      >
        {texto('Abrindo o instalador do Android...')}
      </View>
    );
  }

  return (
    <View style={[styles.container, variante === 'bloqueio' && styles.containerCentrado]}>
      {texto(estado.mensagem)}
      {botaoPrincipal(
        'Tentar de novo',
        () => void (estado.uriApk ? instalar(estado.uriApk) : iniciar()),
        'Tentar atualizar de novo',
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8, alignItems: 'flex-start' },
  containerCentrado: { alignItems: 'center', alignSelf: 'stretch' },
  texto: { fontSize: 12, lineHeight: 17 },
  textoGrande: { fontSize: 14, lineHeight: 20 },
  textoCentrado: { textAlign: 'center' },
  botaoPrincipal: {
    backgroundColor: '#FFC107',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  botaoPrincipalGrande: {
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  textoBotaoPrincipal: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  textoBotaoPrincipalGrande: { fontSize: 15 },
  textoBotaoSecundario: { fontSize: 13, fontWeight: '700' },
  trilhaProgresso: { alignSelf: 'stretch', overflow: 'hidden' },
  preenchimentoProgresso: { height: '100%', overflow: 'hidden' },
  faixaShimmer: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  camadaShimmer: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  luzSuaveShimmer: { left: '15%', right: '15%' },
  luzForteShimmer: { left: '32%', right: '32%' },
});
