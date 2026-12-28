import React, { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Animated, AppState, Easing, Image, Modal, Text, View } from "react-native";
import { Trophy } from "lucide-react-native";
import {
  BotaoDemo,
  useMovimentoReduzido,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import {
  faixaCelebracao,
  raridadeTrofeu,
  progressoNivel,
  trofeus,
  xpDosConquistados,
  type Trofeu,
} from "./catalogoConquistas";
import {
  assinarEstadoConquistas,
  carregarEstadoConquistas,
  estadoConquistasAtual,
  type EstadoConquistas,
} from "./estadoConquistas";
import {
  assinarCelebracoes,
  celebracaoAtual,
  fecharCelebracaoAtual,
} from "./acoesConquistas";
import { imagensInsignias } from "./imagensInsignias";
import {
  assinarSincronizacaoConquistas,
  estadoSincronizacaoConquistas,
  sincronizarConquistasConta,
  type EstadoSincronizacaoConquistas,
} from "./sincronizarConquistas";
import { assinarMudancaSessaoConta } from "@/src/features/perfil/sessaoContaEventos";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import { MOLDURAS_CONQUISTA } from "@/src/features/perfil/bordasImagens";
import { encaixeCirculoMoldura } from "@/src/features/perfil/geometriaMoldura";
import {
  uriPrateleira,
  useGeometriaPadraoPrateleira,
  useImagemPrateleira,
  useImagemPrateleiraOrigem,
} from "@/src/features/prateleira/prateleiraAparelho";

export function codigoMolduraConquista(trofeu: Trofeu): string {
  const id = trofeu.id;
  if (trofeu.oculto && /natal|ano-novo|carnaval|sao-joao|independencia|feriado/.test(id)) return "feriado";
  if (trofeu.oculto) return "oculta";
  if (/barca|baia|marinheiro|por-do-sol/.test(id)) return "barca";
  if (/onibus|busao|busologo|linha|fiscal|arquivo|cronista/.test(id)) return "onibus";
  if (/trem|ferroviario|trilho|metro|toupeira|vlt|brt|faixa/.test(id)) return "trem";
  if (/radar|rotina|bonde|volta|letreiro|colecionador|todos-os-caminhos/.test(id)) return "rota";
  if (/vigilante|guardiao|sentinela|compartilhar|passa/.test(id)) return "estrela";
  if (trofeu.xp >= 250) return "cristo";
  if (trofeu.xp >= 100) return "louro";
  return "comum";
}

export function molduraConquista(trofeu: Trofeu): string {
  const id = trofeu.id;
  if (trofeu.oculto && /natal|ano-novo|carnaval|sao-joao|independencia|feriado/.test(id)) return MOLDURAS_CONQUISTA.feriado;
  if (trofeu.oculto) return MOLDURAS_CONQUISTA.oculta;
  if (/barca|baia|marinheiro|por-do-sol/.test(id)) return MOLDURAS_CONQUISTA.barca;
  if (/onibus|busao|busologo|linha|fiscal|arquivo|cronista/.test(id)) return MOLDURAS_CONQUISTA.onibus;
  if (/trem|ferroviario|trilho|metro|toupeira|vlt|brt|faixa/.test(id)) return MOLDURAS_CONQUISTA.trem;
  if (/radar|rotina|bonde|volta|letreiro|colecionador|todos-os-caminhos/.test(id)) return MOLDURAS_CONQUISTA.rota;
  if (/vigilante|guardiao|sentinela|compartilhar|passa/.test(id)) return MOLDURAS_CONQUISTA.estrela;
  if (trofeu.xp >= 250) return MOLDURAS_CONQUISTA.cristo;
  if (trofeu.xp >= 100) return MOLDURAS_CONQUISTA.louro;
  return MOLDURAS_CONQUISTA.comum;
}

// Resumo das conquistas para aparecer fora da tela de conquistas:
// perfil proprio e card publico do proprio perfil, a partir do
// cache local sincronizado com a conta. Perfil de outra pessoa
// usa o bloco que vem do servidor (GET /perfis/{nome}), nunca
// este estado local.

export function useEstadoConquistas(): EstadoConquistas {
  const [estado, setEstado] = useState<EstadoConquistas>(
    estadoConquistasAtual,
  );
  useEffect(() => {
    let ativo = true;
    const atualizar = () => {
      if (ativo) setEstado(estadoConquistasAtual());
    };
    const desassinar = assinarEstadoConquistas(atualizar);
    void carregarEstadoConquistas().then(atualizar);
    return () => {
      ativo = false;
      desassinar();
    };
  }, []);
  // Voltar para a tela (ex.: Conquistas -> Perfil, com o Perfil
  // congelado fora de foco) recarrega do armazenamento: nivel,
  // destaque e trofeus refletem o que mudou sem reiniciar o app.
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      void carregarEstadoConquistas().then((e) => {
        if (ativo) setEstado(e);
      });
      return () => {
        ativo = false;
      };
    }, []),
  );
  return estado;
}

// Estado da sincronizacao com a conta (status, XP/nivel do
// servidor e raridade por id), para as telas mostrarem raridade
// real e um aviso honesto quando esta so neste aparelho.
export function useSincronizacaoConquistas(): EstadoSincronizacaoConquistas {
  const [estado, setEstado] = useState<EstadoSincronizacaoConquistas>(
    estadoSincronizacaoConquistas,
  );
  useEffect(() => {
    let ativo = true;
    const atualizar = () => {
      if (ativo) setEstado(estadoSincronizacaoConquistas());
    };
    const desassinar = assinarSincronizacaoConquistas(atualizar);
    atualizar();
    return () => {
      ativo = false;
      desassinar();
    };
  }, []);
  return estado;
}

// Toast da celebracao: garantia minima de que a conquista foi
// vista, alem do modal. Insignia a esquerda, nome e +XP, por
// cerca de 15s. Ele dispara assim que o trofeu entra na cabeca
// da fila (se outra janela atrasar o modal, o toast ja avisa) e
// de novo ao fechar o modal, porque atras dele o tempo do toast
// correria sem a pessoa ver: assim os 15s inteiros ficam
// visiveis depois da celebracao grande.
function mostrarToastCelebracao(trofeu: Trofeu) {
  const faixa = faixaCelebracao(trofeu);
  mostrarToast({
    titulo: trofeu.nome,
    descricao: `${faixa.rotulo} · +${trofeu.xp} XP`,
    duracaoMs: 15000,
    // Mesma arte sincronizada da grade; reserva local so sem site.
    imagemEsquerdaUri: trofeu.imagem
      ? (uriPrateleira(`insignia-${trofeu.imagem}`) ??
        imagensInsignias[trofeu.imagem])
      : undefined,
    imagemEsquerdaSincronizada: trofeu.imagem
      ? !!uriPrateleira(`insignia-${trofeu.imagem}`)
      : false,
    contornoEsquerdaUri:
      uriPrateleira(`moldura-conquista-${codigoMolduraConquista(trofeu)}`) ??
      molduraConquista(trofeu),
  });
}

// Hospedeiro global da celebracao: montado uma vez no layout, mostra
// a fila de trofeus recem-ganhos venha o desbloqueio de onde vier
// (favoritar no mapa, avaliar em Linhas, conta no Perfil...).
export function CelebracaoConquistasHost() {
  const [, setVersao] = useState(0);
  useEffect(() => {
    const atualizar = () => setVersao((v) => v + 1);
    const desassinar = assinarCelebracoes(atualizar);
    const desassinarEstado = assinarEstadoConquistas(atualizar);
    const carregar = () =>
      void carregarEstadoConquistas().then(atualizar).catch(() => {});
    carregar();
    // Abrir o app ja logado, entrar/criar conta e voltar ao app
    // sincronizam as conquistas com a conta: e aqui, no
    // hospedeiro global, que o login vira sincronizacao sem
    // depender de abrir o Perfil. Sem conta ou offline, a
    // chamada so marca o status e mantem o estado local.
    void sincronizarConquistasConta();
    const desassinarSessao = assinarMudancaSessaoConta(() => {
      void sincronizarConquistasConta();
    });
    // Voltar ao app tambem reapresenta pendentes: nada fica preso
    // atras da abertura ou de outra janela.
    const sub = AppState.addEventListener("change", (estadoApp) => {
      if (estadoApp === "active") {
        carregar();
        void sincronizarConquistasConta();
      }
    });
    return () => {
      desassinar();
      desassinarEstado();
      desassinarSessao();
      sub.remove();
    };
  }, []);
  const trofeu = celebracaoAtual();
  const trofeuId = trofeu?.id ?? null;
  const toastMostradoRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!trofeu || toastMostradoRef.current === trofeu.id) return;
    toastMostradoRef.current = trofeu.id;
    mostrarToastCelebracao(trofeu);
    // So a cabeca da fila importa; o objeto troca a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trofeuId]);
  return (
    <CelebracaoConquista
      trofeu={trofeu}
      // Fecha so o trofeu exibido: toque duplo nao drena o proximo.
      aoFechar={() => {
        if (!trofeu) return;
        fecharCelebracaoAtual(trofeu.id);
        mostrarToastCelebracao(trofeu);
      }}
    />
  );
}

export function TagNivel({
  estado,
  centralizada = false,
}: {
  estado: EstadoConquistas;
  // Card do perfil publico e centralizado; a tag acompanha em vez de
  // ficar presa na esquerda pelo alignSelf padrao.
  centralizada?: boolean;
}) {
  const { cores } = useVisualDemo();
  const nivel = progressoNivel(xpDosConquistados(estado.conquistados));
  return (
    <View
      accessibilityLabel={`Nível ${nivel.atual.nivel}, ${nivel.atual.titulo}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        alignSelf: centralizada ? "center" : "flex-start",
        maxWidth: "100%",
        justifyContent: "center",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: "#FFC107",
      }}
    >
      <Trophy size={13} color={cores.textoSobrePrimario} />
      <Text
        style={{
          flexShrink: 1,
          color: cores.textoSobrePrimario,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "800",
          textAlign: "center",
        }}
      >
        Nível {nivel.atual.nivel} · {nivel.atual.titulo}
      </Text>
    </View>
  );
}


// Arte da insignia dentro da moldura da categoria, geometria
// v6 (geometriaMoldura): canvas 768, centro 384, disco/abertura
// de 450 (0,5859375 da caixa, centro 0,5/0,5). Arte do site e
// moldura na mesma caixa quadrada, mesmo tamanho e centro,
// insignia atras e moldura por cima, sem zoom nem recorte extra;
// a reserva local entra recortada no mesmo disco visivel. Oculta anima degrade na
// borda (quadros de cor em crossfade), salvo movimento reduzido.
// Ciclo unico compartilhado por todas as bordas ocultas: uma so
// animacao nativa para a grade inteira, em vez de uma por insignia.
const cicloOculto = new Animated.Value(0);
let cicloOcultoRodando = false;
function garantirCicloOculto() {
  if (cicloOcultoRodando) return;
  cicloOcultoRodando = true;
  Animated.loop(
    Animated.timing(cicloOculto, {
      toValue: 1,
      duration: 3600,
      easing: Easing.linear,
      useNativeDriver: true,
    }),
  ).start();
}

export function InsigniaArte({ trofeu, tamanho = 92, conquistado = true }: {
  trofeu: Trofeu; tamanho?: number; conquistado?: boolean;
}) {
  const { cores } = useVisualDemo();
  const reduzido = useMovimentoReduzido();
  const raridade = raridadeTrofeu(trofeu);
  const oculta = raridade === "oculto";
  useEffect(() => {
    if (oculta && !reduzido) garantirCicloOculto();
  }, [oculta, reduzido]);
  const imagemLocal = trofeu.imagem ? imagensInsignias[trofeu.imagem] : undefined;
  const { uri: imagem, sincronizada } = useImagemPrateleiraOrigem(
    trofeu.imagem ? `insignia-${trofeu.imagem}` : undefined,
    imagemLocal,
  );
  const molduraUri = useImagemPrateleira(`moldura-conquista-${codigoMolduraConquista(trofeu)}`, molduraConquista(trofeu));
  const geometria = useGeometriaPadraoPrateleira();
  const encaixe = encaixeCirculoMoldura(tamanho, sincronizada, geometria);
  const lado = encaixe.diametro;
  const esquerda = (tamanho - lado) / 2;
  const topo = (tamanho - lado) / 2;
  const misteriosa = oculta && !conquistado;
  const contorno = (uri: string, opacidade?: Animated.AnimatedInterpolation<number>) => (
    <Animated.Image source={{ uri }} accessibilityIgnoresInvertColors
      style={{ position: "absolute", width: tamanho, height: tamanho, opacity: opacidade }}
      resizeMode="contain" />
  );
  return (
    <View style={{
      width: tamanho, height: tamanho, opacity: conquistado ? 1 : 0.72,
      // Relevo 3D leve: sombra projetada da peca inteira, sem custo
      // de animacao. O brilho vem das camadas do contorno abaixo.
      shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: tamanho * 0.06,
      shadowOffset: { width: 0, height: tamanho * 0.045 }, elevation: 5,
    }}>
      {imagem ? (
        <View style={{ position: "absolute",
          width: encaixe.ladoImagem, height: encaixe.ladoImagem,
          left: encaixe.esquerda, top: encaixe.topo,
          borderRadius: encaixe.semRecorte ? 0 : lado / 2,
          overflow: encaixe.semRecorte ? "visible" : "hidden",
          opacity: misteriosa ? 0.16 : 1 }}>
          <Image source={{ uri: imagem }} accessibilityIgnoresInvertColors
            style={{ position: "absolute",
              width: encaixe.ladoImagem, height: encaixe.ladoImagem,
              left: 0, top: 0 }}
            resizeMode="cover" />
        </View>
      ) : (
        <View style={{ position: "absolute", width: lado, height: lado,
          left: esquerda, top: topo, borderRadius: lado / 2,
          backgroundColor: cores.fundoCard, alignItems: "center", justifyContent: "center" }}>
          <Trophy size={tamanho * 0.3} color="#B48200" />
        </View>
      )}
      {misteriosa ? (
        <View style={{ position: "absolute", width: lado, height: lado,
          left: esquerda, top: topo, borderRadius: lado / 2,
          backgroundColor: "rgba(24,8,48,.45)", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontSize: tamanho * 0.24, fontWeight: "900" }}>?</Text>
        </View>
      ) : null}
      {contorno(molduraUri ?? molduraConquista(trofeu), oculta && !reduzido ? cicloOculto.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.82, 1, 0.82] }) : undefined)}
    </View>
  );
}

export function BarraNivel({ estado }: { estado: EstadoConquistas }) {
  const { cores, texto, secundario } = useVisualDemo();
  const xp = xpDosConquistados(estado.conquistados);
  const nivel = progressoNivel(xp);
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <Text style={[texto, { fontSize: 15, fontWeight: "800" }]}>
          Nível {nivel.atual.nivel} · {nivel.atual.titulo}
        </Text>
        <Text style={[texto, { fontWeight: "800" }]}>{xp} XP</Text>
      </View>
      <View
        accessibilityLabel={`Progresso de XP: ${Math.round(nivel.fracao * 100)} por cento`}
        style={{
          height: 12,
          borderRadius: 999,
          backgroundColor: cores.fundoSecundario,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${Math.round(nivel.fracao * 100)}%`,
            backgroundColor: "#FFC107",
            borderRadius: 999,
          }}
        />
      </View>
      <Text style={secundario}>
        {nivel.proximo
          ? `Faltam ${nivel.proximo.xpMinimo - xp} XP para o nível ${nivel.proximo.nivel}, ${nivel.proximo.titulo}.`
          : "Nível máximo. A cidade inteira conhece você."}
      </Text>
    </View>
  );
}

export function DestaqueConquistas({
  estado,
  tamanho = 76,
}: {
  estado: EstadoConquistas;
  tamanho?: number;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const destaques = estado.destaque
    .map((id) => trofeus.find((t) => t.id === id))
    .filter((t): t is Trofeu => !!t);
  if (destaques.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={[texto, { fontSize: 15, fontWeight: "800" }]}>
        Conquistas em destaque
      </Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {destaques.map((trofeu) => {
          const imagem = trofeu.imagem
            ? imagensInsignias[trofeu.imagem]
            : undefined;
          return (
            <View
              key={trofeu.id}
              accessibilityLabel={`Conquista em destaque: ${trofeu.nome}`}
              style={{ alignItems: "center", gap: 4, flex: 1, minWidth: 0 }}
            >
              {imagem ? (
                <InsigniaArte trofeu={trofeu} tamanho={tamanho} />
              ) : (
                <View
                  style={{
                    width: tamanho,
                    height: tamanho,
                    borderRadius: tamanho / 2,
                    borderWidth: 4,
                    borderColor: "#FFC107",
                    backgroundColor: cores.fundoCard,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Trophy size={28} color="#B48200" />
                </View>
              )}
              <Text
                numberOfLines={2}
                style={[
                  secundario,
                  {
                    fontSize: 11,
                    lineHeight: 14,
                    minHeight: 28,
                    textAlign: "center",
                    alignSelf: "stretch",
                  },
                ]}
              >
                {trofeu.nome}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Celebracao ao ganhar conquista: modal global com a insignia
// entrando e girando, confetes leves e cor pela faixa do trofeu.
// Oculta tem visual proprio roxo. Fila um de cada vez, fecha so
// no botao, para nao sumir sem a pessoa ver.
const CONFETES = [
  { x: -120, y: -90, cor: "#FFC107", atraso: 0 },
  { x: -70, y: -130, cor: "#2563EB", atraso: 60 },
  { x: 0, y: -145, cor: "#15803D", atraso: 30 },
  { x: 75, y: -125, cor: "#E63946", atraso: 90 },
  { x: 125, y: -85, cor: "#7C3AED", atraso: 45 },
  { x: -135, y: -20, cor: "#38BDF8", atraso: 110 },
  { x: 140, y: -15, cor: "#FFC107", atraso: 75 },
  { x: -100, y: 55, cor: "#E63946", atraso: 130 },
  { x: 105, y: 60, cor: "#15803D", atraso: 100 },
];

export function CelebracaoConquista({
  trofeu,
  aoFechar,
}: {
  trofeu: Trofeu | null;
  aoFechar: () => void;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const movimentoReduzido = useMovimentoReduzido();
  const entrada = React.useRef(new Animated.Value(0)).current;
  // Apresentacao confirmada pelo onShow do Modal. Sem isso, um Modal
  // que nasce com outra janela na frente pode nunca ser apresentado
  // (visible continua true e nada tenta de novo): a fila ficava
  // pendente atras de tudo e a pessoa nao via celebracao nenhuma.
  // Se o onShow nao vem, remontar o Modal (key nova) tenta
  // apresentar de novo ate conseguir; a fila so anda no botao.
  const [tentativa, setTentativa] = useState(0);
  const apresentadoRef = React.useRef(false);
  const trofeuId = trofeu?.id ?? null;
  const animouRef = React.useRef(false);
  const iniciarEntrada = useCallback(() => {
    animouRef.current = !movimentoReduzido;
    entrada.setValue(movimentoReduzido ? 1 : 0);
    if (movimentoReduzido) return;
    Animated.timing(entrada, {
      toValue: 1,
      duration: 750,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start();
  }, [entrada, movimentoReduzido]);
  const entradaIniciadaRef = React.useRef(false);
  useEffect(() => {
    apresentadoRef.current = false;
    entradaIniciadaRef.current = false;
    animouRef.current = false;
    setTentativa(0);
  }, [trofeuId]);
  // O movimento reduzido comeca como true e resolve depois: se a
  // janela ja apresentou estatica e o aparelho nao pede reducao,
  // roda a entrada uma vez em vez de ficar sem animacao.
  useEffect(() => {
    if (
      trofeuId &&
      apresentadoRef.current &&
      !movimentoReduzido &&
      !animouRef.current
    ) {
      iniciarEntrada();
    }
  }, [trofeuId, movimentoReduzido, iniciarEntrada]);
  useEffect(() => {
    if (!trofeuId || tentativa >= 6) return;
    // Tenta rapido no comeco e espacado depois, com teto: remontar
    // o Modal para sempre disputava a apresentacao com as telas e
    // podia deixar a aba vazia atras dele. Depois do teto, a fila
    // continua persistida e volta na proxima abertura do app; o
    // toast de 15s ja avisou a conquista.
    const timer = setTimeout(
      () => {
        if (apresentadoRef.current) return;
        if (!entradaIniciadaRef.current) {
          entradaIniciadaRef.current = true;
          iniciarEntrada();
        }
        setTentativa((t) => t + 1);
      },
      tentativa < 4 ? 900 : 2500,
    );
    return () => clearTimeout(timer);
  }, [trofeuId, tentativa, iniciarEntrada]);
  // Voltar ao app com a celebracao ainda nao apresentada tambem
  // forca uma nova tentativa, sem esperar o proximo ciclo.
  useEffect(() => {
    if (!trofeuId) return;
    const sub = AppState.addEventListener("change", (estadoApp) => {
      if (estadoApp === "active" && !apresentadoRef.current) {
        setTentativa((t) => t + 1);
      }
    });
    return () => sub.remove();
  }, [trofeuId]);
  if (!trofeu) return null;
  const imagem = trofeu.imagem ? imagensInsignias[trofeu.imagem] : undefined;
  const faixa = faixaCelebracao(trofeu);
  const giro = entrada.interpolate({
    inputRange: [0, 1],
    outputRange: ["-160deg", "0deg"],
  });
  return (
    <Modal
      // Key por trofeu e tentativa: avancar a fila ou tentar de novo
      // remonta o Modal, em vez de trocar o conteudo de um Modal que
      // talvez nunca tenha sido apresentado.
      key={`${trofeu.id}:${tentativa}`}
      transparent
      animationType="fade"
      visible
      presentationStyle="overFullScreen"
      statusBarTranslucent
      hardwareAccelerated
      onShow={() => {
        // Apresentou de verdade: para de tentar e roda a entrada
        // agora, nao atras da janela que estava na frente.
        apresentadoRef.current = true;
        entradaIniciadaRef.current = true;
        iniciarEntrada();
      }}
      onRequestClose={aoFechar}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: trofeu.oculto
            ? "rgba(24,8,48,.72)"
            : "rgba(0,0,0,.55)",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <Animated.View
          accessibilityRole="alert"
          style={{
            width: "100%",
            maxWidth: 360,
            borderRadius: 24,
            borderWidth: 3,
            borderColor: faixa.cor,
            backgroundColor: cores.fundoCard,
            alignItems: "center",
            gap: 10,
            padding: 24,
            opacity: entrada,
            transform: [
              {
                scale: entrada.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.82, 1],
                }),
              },
            ],
          }}
        >
          <Text style={{ color: faixa.cor, fontWeight: "900" }}>
            {faixa.rotulo}
          </Text>
          <View
            style={{
              width: 170,
              height: 170,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {CONFETES.map((confete, i) => (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: 9,
                  height: 14,
                  borderRadius: 2,
                  backgroundColor: confete.cor,
                  opacity: entrada,
                  transform: [
                    {
                      translateX: entrada.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, confete.x],
                      }),
                    },
                    {
                      translateY: entrada.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, confete.y],
                      }),
                    },
                    {
                      rotate: entrada.interpolate({
                        inputRange: [0, 1],
                        outputRange: ["0deg", `${140 + i * 35}deg`],
                      }),
                    },
                  ],
                }}
              />
            ))}
            <Animated.View
              style={{
                transform: [{ perspective: 800 }, { rotateY: giro }],
              }}
            >
              <InsigniaArte trofeu={trofeu} tamanho={150} />
            </Animated.View>
          </View>
          <Text
            style={[
              texto,
              { fontSize: 24, fontWeight: "800", textAlign: "center" },
            ]}
          >
            {trofeu.nome}
          </Text>
          <Text style={[secundario, { textAlign: "center", lineHeight: 20 }]}>
            {trofeu.descricao}
          </Text>
          <Text
            style={{
              color: faixa.cor,
              fontSize: 20,
              fontWeight: "900",
            }}
          >
            +{trofeu.xp} XP
          </Text>
          <View style={{ alignSelf: "stretch" }}>
            <BotaoDemo onPress={aoFechar}>Boa!</BotaoDemo>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
