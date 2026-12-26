import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from "react-native";
import { router } from "expo-router";
import {
  ArrowUpDown,
  Check,
  Flag,
  ChevronDown,
  CircleHelp,
  Plus,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import DenunciaPainel from "@/src/components/DenunciaPainel";
import PerfilUsuarioPainel from "@/src/components/PerfilUsuarioPainel";
import EstrelasNota from "@/src/components/ui/EstrelasNota";
import Segmentado from "@/src/components/ui/Segmentado";
import { useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import Skeleton from "@/src/components/ui/Skeleton";
import {
  avaliacoesApi,
  COMENTARIO_MAXIMO,
  ErroAvaliacao,
  ETIQUETA_PERSONALIZADA_MAXIMO,
  etiquetasDoAlvo,
  MAXIMO_ETIQUETAS,
  mesAnoAvaliacao,
  MINIMO_PARA_RESUMO,
  normalizarEtiquetaPersonalizada,
  ORDENACOES_AVALIACOES,
  rotuloEtiqueta,
  validarAvaliacao,
  validarEtiquetaPersonalizada,
  type AvaliacaoPublica,
  type EtiquetaAvaliacao,
  type OrdenacaoAvaliacoes,
  type PaginaAvaliacoes,
  type TipoAlvoAvaliacao,
} from "@/src/services/avaliacoes";
import type { SessaoConta } from "@/src/services/contaSessao";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import { hapticConfirmacao } from "@/src/utils/haptics";
import { registrarAcaoConquista } from "@/src/features/conquistas/acoesConquistas";

// Seção de avaliações reutilizada na tela da linha e na folha da
// parada/estação. Quem avalia aparece só pelo nome de exibição; o
// login nunca é pedido nem mostrado aqui.

function BotaoAvaliacao({
  children,
  onPress,
  variante = "primario",
  ocupado = false,
  disabled = false,
}: {
  children: string;
  onPress: () => void;
  variante?: "primario" | "secundario" | "perigo";
  ocupado?: boolean;
  disabled?: boolean;
}) {
  const { cores, escuro } = useVisualDemo();
  const fundo =
    variante === "primario"
      ? "#FFC107"
      : variante === "perigo"
        ? escuro
          ? "rgba(248,113,113,.16)"
          : "#FDECEC"
        : cores.fundoCard;
  const corTexto =
    variante === "primario"
      ? "#302600"
      : variante === "perigo"
        ? escuro
          ? "#FCA5A5"
          : "#B42332"
        : cores.textoPrimario;
  return (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityState={{ disabled: disabled || ocupado, busy: ocupado }}
      disabled={disabled || ocupado}
      onPress={() => {
        // Executa e fecha o teclado junto (comentario, filtros).
        Keyboard.dismiss();
        onPress();
      }}
      android_ripple={{ color: "rgba(127,127,127,.18)" }}
      style={{
        flex: 1,
        minHeight: 48,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 11,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 8,
        backgroundColor: fundo,
        borderWidth: variante === "primario" ? 0 : 1,
        borderColor: variante === "perigo" ? cores.perigo : cores.borda,
        opacity: disabled || ocupado ? 0.62 : 1,
      }}
    >
      {ocupado ? <ActivityIndicator size="small" color={corTexto} /> : null}
      <Text
        style={{
          color: corTexto,
          fontSize: 15,
          fontWeight: "800",
          textAlign: "center",
        }}
      >
        {children}
      </Text>
    </PressablePadrao>
  );
}

// Etiqueta da avaliacao: chip compacto. Escolhida acende no
// amarelo cheio da marca com check e texto escuro nos dois temas,
// para o contador (2/3) bater com o que se ve escolhido.
function ChipEtiqueta({
  rotulo,
  escolhida,
  bloqueada = false,
  personalizada = false,
  onPress,
}: {
  rotulo: string;
  escolhida: boolean;
  bloqueada?: boolean;
  personalizada?: boolean;
  onPress: () => void;
}) {
  const { cores } = useVisualDemo();
  return (
    <PressablePadrao
      accessibilityRole="checkbox"
      accessibilityLabel={
        personalizada && escolhida
          ? `Etiqueta ${rotulo}, escolhida. Toque para tirar.`
          : rotulo
      }
      accessibilityState={{ checked: escolhida, disabled: bloqueada }}
      onPress={onPress}
      android_ripple={{ color: "rgba(127,127,127,.14)" }}
      hitSlop={4}
      style={{
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        borderRadius: 999,
        borderWidth: escolhida ? 1.5 : 1,
        borderColor: escolhida ? "#B48200" : cores.borda,
        backgroundColor: escolhida ? "#FFC107" : cores.fundoInput,
        paddingHorizontal: 12,
        paddingVertical: 7,
        opacity: bloqueada ? 0.45 : 1,
      }}
    >
      {escolhida && !personalizada ? (
        <Check size={14} color="#302600" strokeWidth={3.2} />
      ) : null}
      <Text
        style={{
          color: escolhida ? "#302600" : cores.textoPrimario,
          fontSize: 13,
          fontWeight: escolhida ? "800" : "600",
        }}
      >
        {rotulo}
      </Text>
      {personalizada && escolhida ? (
        <X size={13} color="#302600" strokeWidth={2.8} />
      ) : null}
    </PressablePadrao>
  );
}


// Folha de ordenar e filtrar: ordenacao e nota sao escolhas
// separadas, aplicadas na hora; a distribuicao do resumo continua
// clicavel e sincronizada com o filtro escolhido aqui.
function FolhaOrdenarFiltrar({
  visivel,
  fechar,
  ordenacao,
  notaFiltro,
  distribuicao,
  aoOrdenar,
  aoFiltrar,
}: {
  visivel: boolean;
  fechar: () => void;
  ordenacao: OrdenacaoAvaliacoes;
  notaFiltro: number | null;
  distribuicao: { nota: number; total: number }[] | null;
  aoOrdenar: (nova: OrdenacaoAvaliacoes) => void;
  aoFiltrar: (nova: number | null) => void;
}) {
  const { cores, texto, secundario, escuro } = useVisualDemo();
  const fundoEscolhida = escuro ? "rgba(255,193,7,.16)" : "#FFF3C4";
  const linha = (
    rotulo: string,
    escolhida: boolean,
    onPress: () => void,
    extra?: React.ReactNode,
  ) => (
    <PressablePadrao
      key={rotulo}
      accessibilityRole="radio"
      accessibilityLabel={rotulo}
      accessibilityState={{ selected: escolhida }}
      onPress={onPress}
      android_ripple={{ color: "rgba(127,127,127,.14)" }}
      style={{
        minHeight: 48,
        borderRadius: 12,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: escolhida ? fundoEscolhida : "transparent",
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 999,
          borderWidth: 2,
          borderColor: escolhida
            ? escuro
              ? "#FFC107"
              : "#B48200"
            : cores.borda,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {escolhida && (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              backgroundColor: "#FFC107",
            }}
          />
        )}
      </View>
      <Text
        style={[
          texto,
          { flex: 1, fontSize: 15, fontWeight: escolhida ? "800" : "600" },
        ]}
      >
        {rotulo}
      </Text>
      {extra}
    </PressablePadrao>
  );
  const rotuloSecao = (rotulo: string) => (
    <Text
      style={[
        secundario,
        { fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
      ]}
    >
      {rotulo}
    </Text>
  );
  return (
    <Modal
      visible={visivel}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={fechar}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: cores.overlay,
        }}
      >
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Fechar ordenar e filtrar"
          onPress={fechar}
          style={{ flex: 1 }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: cores.fundoPainel,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderTopWidth: 1,
            borderColor: cores.bordaSuave,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: 28,
            gap: 12,
          }}
        >
          <View
            style={{
              alignSelf: "center",
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: cores.borda,
            }}
          />
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <Text style={[texto, { flex: 1, fontSize: 17, fontWeight: "800" }]}>
              Ordenar e filtrar
            </Text>
            <PressablePadrao
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              onPress={fechar}
              android_ripple={{
                color: "rgba(127,127,127,.16)",
                borderless: true,
              }}
              hitSlop={8}
              style={{
                width: 36,
                height: 36,
                borderRadius: 999,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={19} color={cores.textoSecundario} />
            </PressablePadrao>
          </View>
          {rotuloSecao("ORDENAR POR")}
          <View style={{ gap: 2 }}>
            {ORDENACOES_AVALIACOES.map((item) =>
              linha(item.rotulo, ordenacao === item.valor, () =>
                aoOrdenar(item.valor),
              ),
            )}
          </View>
          {rotuloSecao("FILTRAR POR NOTA")}
          <View style={{ gap: 2 }}>
            {linha("Todas as notas", notaFiltro === null, () =>
              aoFiltrar(null),
            )}
            {[5, 4, 3, 2, 1].map((valor) => {
              const totalNota = distribuicao?.find(
                (item) => item.nota === valor,
              )?.total;
              return linha(
                `${valor} ${valor === 1 ? "estrela" : "estrelas"}`,
                notaFiltro === valor,
                () => aoFiltrar(valor),
                <>
                  <Star size={15} color="#B48200" fill="#FFC107" />
                  {totalNota !== undefined && (
                    <Text style={[secundario, { fontSize: 13 }]}>
                      {totalNota}
                    </Text>
                  )}
                </>,
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
            {notaFiltro !== null && (
              <BotaoAvaliacao
                variante="secundario"
                onPress={() => aoFiltrar(null)}
              >
                Limpar filtro
              </BotaoAvaliacao>
            )}
            <BotaoAvaliacao onPress={fechar}>Pronto</BotaoAvaliacao>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function AvaliacoesSecao({
  tipoAlvo,
  alvoId,
  rotuloAlvo,
  modal,
  codigoLinha,
  cabecalho,
  style,
}: {
  tipoAlvo: TipoAlvoAvaliacao;
  alvoId: string;
  modal?: string;
  // Codigo exibido da linha avaliada, so para a conquista oculta do
  // numero repetido; o alvo da API continua sendo o alvoId estavel.
  codigoLinha?: string;
  // Como chamar o alvo nas frases, por exemplo "esta linha".
  rotuloAlvo: string;
  cabecalho?: React.ReactNode;
  style?: ViewStyle;
}) {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [dados, setDados] = useState<PaginaAvaliacoes | null>(null);
  const [comentarios, setComentarios] = useState<AvaliacaoPublica[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState("");
  const [formularioAberto, setFormularioAberto] = useState(false);
  const [nota, setNota] = useState(0);
  const [etiquetas, setEtiquetas] = useState<EtiquetaAvaliacao[]>([]);
  const [comentario, setComentario] = useState("");
  const [erroFormulario, setErroFormulario] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const [ordenacao, setOrdenacao] = useState<OrdenacaoAvaliacoes>("recentes");
  const [notaFiltro, setNotaFiltro] = useState<number | null>(null);
  const [ajudaMediaAberta, setAjudaMediaAberta] = useState(false);
  // Comentarios comecam recolhidos: resumo visivel, lista so ao pedir.
  const [listaAberta, setListaAberta] = useState(false);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState<AvaliacaoPublica | null>(null);
  const [denunciaAberta, setDenunciaAberta] = useState<AvaliacaoPublica | null>(null);
  const [etiquetaPersonalizada, setEtiquetaPersonalizada] = useState("");
  const [etiquetaEditando, setEtiquetaEditando] = useState(false);
  const [erroEtiqueta, setErroEtiqueta] = useState("");
  const ordenacaoRef = useRef<OrdenacaoAvaliacoes>("recentes");
  const notaFiltroRef = useRef<number | null>(null);
  const lock = useRef(false);
  const geracao = useRef(0);

  const carregar = useCallback(
    async (pagina: number, tokenAtual?: string) => {
      const minhaGeracao = ++geracao.current;
      if (pagina === 1) setCarregando(true);
      else setCarregandoMais(true);
      setErro("");
      try {
        const resultado = await avaliacoesApi.listar(
          tipoAlvo,
          alvoId,
          pagina,
          tokenAtual,
          modal,
          { ordenacao: ordenacaoRef.current, nota: notaFiltroRef.current },
        );
        if (geracao.current !== minhaGeracao) return;
        setDados(resultado);
        setComentarios((atuais) =>
          pagina === 1
            ? resultado.comentarios
            : [
                ...atuais,
                ...resultado.comentarios.filter(
                  (novo) =>
                    !atuais.some(
                      (atual) =>
                        atual.id && novo.id && atual.id === novo.id,
                    ),
                ),
              ],
        );
      } catch (falha) {
        if (geracao.current !== minhaGeracao) return;
        setErro(
          falha instanceof ErroAvaliacao
            ? falha.message
            : "Não foi possível carregar as avaliações agora.",
        );
      } finally {
        if (geracao.current === minhaGeracao) {
          setCarregando(false);
          setCarregandoMais(false);
        }
      }
    },
    [tipoAlvo, alvoId, modal],
  );

  useEffect(() => {
    let ativo = true;
    setFormularioAberto(false);
    setConfirmandoApagar(false);
    setOrdenacao("recentes");
    ordenacaoRef.current = "recentes";
    setNotaFiltro(null);
    notaFiltroRef.current = null;
    setAjudaMediaAberta(false);
    setPerfilAberto(null);
    setDenunciaAberta(null);
    setListaAberta(false);
    setFolhaAberta(false);
    void (async () => {
      let token: string | undefined;
      try {
        const resultado = await contaSessaoAparelho.restaurar();
        if (!ativo) return;
        setSessao(resultado.sessao);
        token = resultado.sessao?.token;
      } catch {
        if (ativo) setSessao(null);
      }
      if (ativo) await carregar(1, token);
    })();
    return () => {
      ativo = false;
      geracao.current += 1;
    };
  }, [carregar]);

  const minha = dados?.minhaAvaliacao ?? null;

  const abrirFormulario = () => {
    setNota(minha?.nota ?? 0);
    setEtiquetas(minha?.etiquetas ?? []);
    setComentario(minha?.comentario ?? "");
    setErroFormulario("");
    setEtiquetaPersonalizada("");
    setEtiquetaEditando(false);
    setErroEtiqueta("");
    setConfirmandoApagar(false);
    setFormularioAberto(true);
  };

  const trocarOrdenacao = (nova: OrdenacaoAvaliacoes) => {
    setListaAberta(true);
    if (nova === ordenacaoRef.current) return;
    ordenacaoRef.current = nova;
    setOrdenacao(nova);
    void carregar(1, sessao?.token);
  };

  const trocarNotaFiltro = (nova: number | null) => {
    setListaAberta(true);
    if (nova === notaFiltroRef.current) return;
    notaFiltroRef.current = nova;
    setNotaFiltro(nova);
    void carregar(1, sessao?.token);
  };

  const alternarEtiqueta = (etiqueta: EtiquetaAvaliacao) => {
    setErroEtiqueta("");
    setEtiquetas((atuais) => {
      if (atuais.includes(etiqueta)) {
        return atuais.filter((item) => item !== etiqueta);
      }
      if (atuais.length >= MAXIMO_ETIQUETAS) {
        setErroEtiqueta(
          `Você já escolheu ${MAXIMO_ETIQUETAS} etiquetas. Toque em uma escolhida para tirar e liberar espaço.`,
        );
        return atuais;
      }
      return [...atuais, etiqueta];
    });
  };

  const adicionarEtiquetaPersonalizada = () => {
    Keyboard.dismiss();
    const invalida = validarEtiquetaPersonalizada(etiquetaPersonalizada);
    if (invalida) {
      setErroEtiqueta(invalida);
      return;
    }
    const nova = normalizarEtiquetaPersonalizada(etiquetaPersonalizada)!;
    const jaTem = etiquetas.some(
      (item) =>
        item.toLocaleLowerCase("pt-BR") === nova.toLocaleLowerCase("pt-BR") ||
        rotuloEtiqueta(item).toLocaleLowerCase("pt-BR") ===
          nova.toLocaleLowerCase("pt-BR"),
    );
    if (jaTem) {
      setErroEtiqueta("Essa etiqueta já está escolhida.");
      return;
    }
    if (etiquetas.length >= MAXIMO_ETIQUETAS) {
      setErroEtiqueta(
        `Você já escolheu ${MAXIMO_ETIQUETAS} etiquetas. Toque em uma escolhida para tirar e liberar espaço.`,
      );
      return;
    }
    setEtiquetas((atuais) => [...atuais, nova]);
    setEtiquetaPersonalizada("");
    setEtiquetaEditando(false);
    setErroEtiqueta("");
    hapticConfirmacao();
  };

  const salvar = async () => {
    if (!sessao || lock.current) return;
    const invalido = validarAvaliacao(nota, comentario, etiquetas);
    if (invalido) {
      setErroFormulario(invalido);
      return;
    }
    lock.current = true;
    setSalvando(true);
    setErroFormulario("");
    try {
      const salva = await avaliacoesApi.salvar(sessao.token, {
        tipoAlvo,
        alvoId,
        nota,
        etiquetas,
        comentario,
        modal,
      });
      // Avaliacao salva de verdade: conquistas de avaliar entram
      // sozinhas (primeira, modal, nota 5, numero da sorte).
      void registrarAcaoConquista({
        tipo: "avaliar",
        modal: tipoAlvo === "linha" ? modal : null,
        nota,
        codigoLinha: tipoAlvo === "linha" ? codigoLinha : null,
        alvoId,
        tipoAlvo,
        nova: !minha,
        publicada: !salva?.oculta,
      });
      setFormularioAberto(false);
      setListaAberta(true);
      // Sucesso vai no toast padrao do app; erro continua no
      // formulario, sem duplicar aviso.
      if (salva?.oculta) {
        mostrarToast({
          tipo: "neutro",
          titulo: "Avaliação salva",
          descricao:
            "Ela está oculta pela moderação e não aparece para outras pessoas.",
        });
      } else if (minha) {
        mostrarToast({ tipo: "sucesso", titulo: "Avaliação atualizada" });
      } else {
        mostrarToast({
          tipo: "sucesso",
          titulo: "Avaliação publicada",
          descricao: "Obrigado por ajudar outras pessoas.",
        });
      }
      hapticConfirmacao();
      await carregar(1, sessao.token);
    } catch (falha) {
      setErroFormulario(
        falha instanceof ErroAvaliacao
          ? falha.message
          : "Não foi possível salvar sua avaliação agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setSalvando(false);
    }
  };

  const apagar = async () => {
    if (!sessao || lock.current) return;
    lock.current = true;
    setSalvando(true);
    setErroFormulario("");
    try {
      await avaliacoesApi.apagar(sessao.token, tipoAlvo, alvoId, modal);
      setConfirmandoApagar(false);
      setFormularioAberto(false);
      mostrarToast({ tipo: "neutro", titulo: "Avaliação apagada" });
      hapticConfirmacao();
      await carregar(1, sessao.token);
    } catch (falha) {
      setErroFormulario(
        falha instanceof ErroAvaliacao
          ? falha.message
          : "Não foi possível apagar sua avaliação agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setSalvando(false);
    }
  };

  const resumo = dados?.resumo;
  // A propria avaliacao aparece na lista mesmo sem comentario e
  // mesmo se a lista publica nao trouxer o item: nome, estrelas,
  // etiquetas e mes/ano, marcada como sua. Se ja estiver na lista
  // (mesmo nome de exibicao), nao duplica.
  const comentariosExibidos = (() => {
    const nome = sessao?.nomeExibicao;
    if (
      !minha ||
      minha.oculta ||
      !nome ||
      (notaFiltro !== null && minha.nota !== notaFiltro) ||
      comentarios.some(
        (item) =>
          item.nomeExibicao.toLocaleLowerCase("pt-BR") ===
          nome.toLocaleLowerCase("pt-BR"),
      )
    ) {
      return comentarios;
    }
    const propria: AvaliacaoPublica = {
      ...minha,
      nomeExibicao: nome,
      minha: true,
    };
    if (ordenacao === "antigas") return [...comentarios, propria];
    if (ordenacao === "nota_maior" || ordenacao === "nota_menor") {
      const ordenados = [...comentarios, propria].sort((a, b) =>
        ordenacao === "nota_maior" ? b.nota - a.nota : a.nota - b.nota,
      );
      return ordenados;
    }
    return [propria, ...comentarios];
  })();
  // Propria tambem pelo nome de exibicao da sessao: a lista publica
  // pode trazer o item sem a marca "minha" e com outro id, e mesmo
  // assim nao se denuncia a propria avaliacao.
  const ehMinha = (item: AvaliacaoPublica) =>
    item.minha === true ||
    (!!minha && !!item.id && item.id === minha.id) ||
    (!!sessao?.nomeExibicao &&
      item.nomeExibicao.replace(/^@+/, "").toLocaleLowerCase("pt-BR") ===
        sessao.nomeExibicao.replace(/^@+/, "").toLocaleLowerCase("pt-BR"));
  return (
    <View style={[card, style]}>
      <Text style={[texto, { fontSize: 19, fontWeight: "800" }]}>
        Avaliações
      </Text>
      {cabecalho}

      {carregando && !dados ? (
        <View accessibilityLabel="Carregando avaliações" style={{ gap: 10 }}>
          <Skeleton style={{ width: "52%", height: 16, borderRadius: 6 }} />
          <Skeleton style={{ width: "84%", height: 13, borderRadius: 6 }} />
          <Text style={secundario}>Carregando avaliações…</Text>
        </View>
      ) : erro && !dados ? (
        <View style={{ gap: 10 }}>
          <Text
            accessibilityRole="alert"
            style={{ color: cores.perigo, lineHeight: 21 }}
          >
            {erro}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <BotaoAvaliacao
              variante="secundario"
              onPress={() => void carregar(1, sessao?.token)}
            >
              Tentar novamente
            </BotaoAvaliacao>
          </View>
        </View>
      ) : resumo ? (
        <>
          {resumo.total === 0 ? (
            <Text style={secundario}>
              Ainda não há avaliações de {rotuloAlvo}. A sua pode ser a
              primeira.
            </Text>
          ) : resumo.media === null ? (
            <View style={{ gap: 6 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Text style={[secundario, { flex: 1 }]}>
                  {resumo.total}{" "}
                  {resumo.total === 1 ? "avaliação" : "avaliações"} até
                  agora. Ainda há poucas para mostrar a média.
                </Text>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Por que a média ainda não aparece?"
                  accessibilityState={{ expanded: ajudaMediaAberta }}
                  onPress={() => setAjudaMediaAberta((valor) => !valor)}
                  android_ripple={{
                    color: "rgba(127,127,127,.16)",
                    borderless: true,
                  }}
                  hitSlop={8}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CircleHelp size={20} color={cores.textoSecundario} />
                </PressablePadrao>
              </View>
              {ajudaMediaAberta && (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[
                    secundario,
                    {
                      fontSize: 13,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: cores.bordaSuave,
                      backgroundColor: cores.fundoInput,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                    },
                  ]}
                >
                  A média e as etiquetas mais citadas só aparecem a partir
                  de {MINIMO_PARA_RESUMO} avaliações, para uma ou duas
                  notas não representarem {rotuloAlvo} inteiro. Os
                  comentários já aparecem abaixo.
                </Text>
              )}
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <Text style={[texto, { fontSize: 26, fontWeight: "800" }]}>
                  {resumo.media.toLocaleString("pt-BR", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </Text>
                <View style={{ gap: 2 }}>
                  <EstrelasNota nota={Math.round(resumo.media)} tamanho={18} />
                  <Text style={[secundario, { fontSize: 13 }]}>
                    {resumo.total} avaliações
                  </Text>
                </View>
              </View>
              {resumo.distribuicao && (
                <View style={{ gap: 3 }}>
                  {resumo.distribuicao.map((item) => (
                    <PressablePadrao
                      key={item.nota}
                      accessibilityRole="radio"
                      accessibilityLabel={`Filtrar avaliações de ${item.nota} ${item.nota === 1 ? "estrela" : "estrelas"}`}
                      accessibilityState={{
                        selected: notaFiltro === item.nota,
                      }}
                      onPress={() =>
                        trocarNotaFiltro(
                          notaFiltro === item.nota ? null : item.nota,
                        )
                      }
                      android_ripple={{ color: "rgba(127,127,127,.14)" }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        minHeight: 30,
                        borderRadius: 8,
                        paddingHorizontal: 6,
                        backgroundColor:
                          notaFiltro === item.nota
                            ? escuro
                              ? "rgba(255,193,7,.16)"
                              : "#FFF3C4"
                            : "transparent",
                      }}
                    >
                      <Text style={[secundario, { fontSize: 12, width: 52 }]}>
                        {item.nota} {item.nota === 1 ? "estrela" : "estrelas"}
                      </Text>
                      <View
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: cores.bordaSuave,
                          overflow: "hidden",
                        }}
                      >
                        <View
                          style={{
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: "#FFC107",
                            width: `${
                              resumo.total > 0
                                ? Math.round((item.total / resumo.total) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </View>
                      <Text style={[secundario, { fontSize: 12, width: 28, textAlign: "right" }]}>
                        {item.total}
                      </Text>
                    </PressablePadrao>
                  ))}
                </View>
              )}
              {resumo.etiquetas.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {resumo.etiquetas.map((item) => (
                    <View
                      key={item.etiqueta}
                      style={{
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: cores.bordaSuave,
                        backgroundColor: cores.fundoInput,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                    >
                      <Text style={[texto, { fontSize: 13, fontWeight: "600" }]}>
                        {rotuloEtiqueta(item.etiqueta)} · {item.total}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {resumo.total > 0 && !listaAberta && (
            <View style={{ gap: 8 }}>
              {notaFiltro !== null && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    alignSelf: "flex-start",
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: escuro
                      ? "rgba(255,193,7,.55)"
                      : "#D9A400",
                    backgroundColor: escuro
                      ? "rgba(255,193,7,.18)"
                      : "#FFF3C4",
                    paddingLeft: 12,
                    paddingRight: 4,
                    minHeight: 36,
                  }}
                >
                  <Star size={14} color="#B48200" fill="#FFC107" />
                  <Text
                    style={[
                      texto,
                      { fontSize: 13, fontWeight: "800", marginLeft: 4 },
                    ]}
                  >
                    {notaFiltro}{" "}
                    {notaFiltro === 1 ? "estrela" : "estrelas"}
                  </Text>
                  <PressablePadrao
                    accessibilityRole="button"
                    accessibilityLabel="Limpar filtro de nota"
                    onPress={() => {
                      notaFiltroRef.current = null;
                      setNotaFiltro(null);
                      void carregar(1, sessao?.token);
                    }}
                    android_ripple={{
                      color: "rgba(127,127,127,.16)",
                      borderless: true,
                    }}
                    hitSlop={6}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 999,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <X size={15} color={cores.textoPrimario} strokeWidth={2.4} />
                  </PressablePadrao>
                </View>
              )}
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel={`Ver avaliações, ${dados?.total ?? resumo.total} no total`}
                accessibilityState={{ expanded: false }}
                onPress={() => setListaAberta(true)}
                android_ripple={{ color: "rgba(127,127,127,.16)" }}
                style={{
                  minHeight: 48,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: cores.borda,
                  backgroundColor: cores.fundoCard,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingHorizontal: 14,
                }}
              >
                <Text
                  style={[
                    texto,
                    { fontSize: 15, fontWeight: "800", textAlign: "center" },
                  ]}
                >
                  Ver avaliações ({dados?.total ?? resumo.total})
                </Text>
                <ChevronDown size={18} color={cores.textoSecundario} />
              </PressablePadrao>
            </View>
          )}

          {resumo.total > 0 && listaAberta && (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel={`Ordenar avaliações. Atual: ${
                  ORDENACOES_AVALIACOES.find((item) => item.valor === ordenacao)
                    ?.rotulo ?? "Mais recentes"
                }`}
                onPress={() => setFolhaAberta(true)}
                android_ripple={{ color: "rgba(127,127,127,.14)" }}
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: cores.borda,
                  backgroundColor: cores.fundoInput,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  paddingHorizontal: 14,
                }}
              >
                <ArrowUpDown size={16} color={cores.textoSecundario} />
                <Text
                  numberOfLines={1}
                  style={[texto, { flex: 1, fontSize: 13, fontWeight: "700" }]}
                >
                  Ordenar:{" "}
                  {ORDENACOES_AVALIACOES.find(
                    (item) => item.valor === ordenacao,
                  )?.rotulo ?? "Mais recentes"}
                </Text>
                {carregando ? (
                  <ActivityIndicator size="small" color={cores.textoDestaque} />
                ) : (
                  <ChevronDown size={16} color={cores.textoSecundario} />
                )}
              </PressablePadrao>
              {notaFiltro === null ? (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Filtrar avaliações por nota"
                  onPress={() => setFolhaAberta(true)}
                  android_ripple={{ color: "rgba(127,127,127,.14)" }}
                  style={{
                    minHeight: 44,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: cores.borda,
                    backgroundColor: cores.fundoInput,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 14,
                  }}
                >
                  <SlidersHorizontal size={16} color={cores.textoSecundario} />
                  <Text style={[texto, { fontSize: 13, fontWeight: "700" }]}>
                    Nota
                  </Text>
                </PressablePadrao>
              ) : (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: escuro
                      ? "rgba(255,193,7,.55)"
                      : "#D9A400",
                    backgroundColor: escuro
                      ? "rgba(255,193,7,.18)"
                      : "#FFF3C4",
                    minHeight: 44,
                    paddingLeft: 12,
                    paddingRight: 4,
                  }}
                >
                  <PressablePadrao
                    accessibilityRole="button"
                    accessibilityLabel={`Filtro ativo: ${notaFiltro} ${
                      notaFiltro === 1 ? "estrela" : "estrelas"
                    }. Toque para trocar.`}
                    onPress={() => setFolhaAberta(true)}
                    android_ripple={{
                      color: "rgba(127,127,127,.16)",
                      borderless: true,
                    }}
                    hitSlop={4}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      minHeight: 44,
                      paddingRight: 2,
                    }}
                  >
                    <Star size={15} color="#B48200" fill="#FFC107" />
                    <Text
                      style={[texto, { fontSize: 14, fontWeight: "800" }]}
                    >
                      {notaFiltro}
                    </Text>
                  </PressablePadrao>
                  <PressablePadrao
                    accessibilityRole="button"
                    accessibilityLabel="Limpar filtro de nota"
                    onPress={() => trocarNotaFiltro(null)}
                    android_ripple={{
                      color: "rgba(127,127,127,.16)",
                      borderless: true,
                    }}
                    hitSlop={6}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 999,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <X size={15} color={cores.textoPrimario} strokeWidth={2.4} />
                  </PressablePadrao>
                </View>
              )}
            </View>
          )}

          {listaAberta && resumo.total > 0 && comentariosExibidos.length === 0 && !carregando && (
            <View style={{ gap: 10 }}>
              <Text style={secundario}>
                {notaFiltro
                  ? `Nenhuma avaliação de ${notaFiltro} ${notaFiltro === 1 ? "estrela" : "estrelas"} por aqui ainda.`
                  : "Nenhuma avaliação para mostrar agora."}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {notaFiltro !== null && (
                  <BotaoAvaliacao
                    variante="secundario"
                    onPress={() => trocarNotaFiltro(null)}
                  >
                    Limpar filtro
                  </BotaoAvaliacao>
                )}
                <BotaoAvaliacao
                  variante="secundario"
                  onPress={() => setListaAberta(false)}
                >
                  Recolher
                </BotaoAvaliacao>
              </View>
            </View>
          )}

          {listaAberta && comentariosExibidos.length > 0 && (
            <View style={{ gap: 14 }}>
              {comentariosExibidos.map((item, indice) => (
                <View
                  key={item.id || `${item.nomeExibicao}-${indice}`}
                  style={{
                    gap: 4,
                    borderTopWidth: indice === 0 ? 0 : 1,
                    borderTopColor: cores.bordaSuave,
                    paddingTop: indice === 0 ? 0 : 12,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <PressablePadrao
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir perfil de @${item.nomeExibicao}`}
                      onPress={() => setPerfilAberto(item)}
                      android_ripple={{ color: "rgba(127,127,127,.16)" }}
                      hitSlop={4}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        borderRadius: 999,
                        paddingRight: 8,
                        minHeight: 44,
                      }}
                    >
                      <AvatarUsuario
                        nome={item.nomeExibicao}
                        avatarTipo={item.avatar.avatarTipo}
                        avatarCor={item.avatar.avatarCor}
                        avatarOpcao={item.avatar.avatarOpcao}
                        tamanho={38}
                      />
                      <Text style={[texto, { fontWeight: "800" }]}>
                        @{item.nomeExibicao}
                      </Text>
                    </PressablePadrao>
                    {ehMinha(item) ? (
                      <Text
                        style={{
                          color: cores.textoDestaque,
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Sua avaliação
                      </Text>
                    ) : null}
                    {mesAnoAvaliacao(item.mesAno ?? item.criadoEm) ? (
                      <Text style={[secundario, { fontSize: 12 }]}>
                        {mesAnoAvaliacao(item.mesAno ?? item.criadoEm)}
                      </Text>
                    ) : null}
                    {!ehMinha(item) && item.id ? (
                      <PressablePadrao
                        accessibilityRole="button"
                        accessibilityLabel={`Denunciar comentário de @${item.nomeExibicao}`}
                        onPress={() => setDenunciaAberta(item)}
                        android_ripple={{ color: "rgba(127,127,127,.16)", borderless: true }}
                        hitSlop={6}
                        style={{
                          marginLeft: "auto",
                          width: 40,
                          height: 40,
                          borderRadius: 20,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Flag size={18} color={cores.textoSecundario} />
                      </PressablePadrao>
                    ) : null}
                  </View>
                  <EstrelasNota nota={item.nota} tamanho={16} />
                  {item.etiquetas.length > 0 && (
                    <View
                      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                    >
                      {item.etiquetas.map((etiqueta) => (
                        <View
                          key={etiqueta}
                          style={{
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: escuro
                              ? "rgba(255,193,7,.35)"
                              : "#E3B505",
                            backgroundColor: escuro
                              ? "rgba(255,193,7,.12)"
                              : "#FFF7D6",
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}
                        >
                          <Text
                            style={[
                              texto,
                              { fontSize: 12, fontWeight: "700" },
                            ]}
                          >
                            {rotuloEtiqueta(etiqueta)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {!!item.comentario && (
                    <Text style={[texto, { lineHeight: 21 }]}>
                      {item.comentario}
                    </Text>
                  )}
                </View>
              ))}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {dados?.temMais && (
                  <BotaoAvaliacao
                    variante="secundario"
                    ocupado={carregandoMais}
                    onPress={() =>
                      void carregar((dados?.pagina ?? 1) + 1, sessao?.token)
                    }
                  >
                    {carregandoMais
                      ? "Carregando…"
                      : `Carregar mais (${comentariosExibidos.length} de ${dados.total})`}
                  </BotaoAvaliacao>
                )}
                <BotaoAvaliacao
                  variante="secundario"
                  onPress={() => setListaAberta(false)}
                >
                  Recolher
                </BotaoAvaliacao>
              </View>
            </View>
          )}
          {!!erro && (
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, lineHeight: 21 }}
            >
              {erro}
            </Text>
          )}
          <FolhaOrdenarFiltrar
            visivel={folhaAberta}
            fechar={() => setFolhaAberta(false)}
            ordenacao={ordenacao}
            notaFiltro={notaFiltro}
            distribuicao={resumo.distribuicao}
            aoOrdenar={trocarOrdenacao}
            aoFiltrar={trocarNotaFiltro}
          />
        </>
      ) : null}

      {!formularioAberto ? (
        sessao?.nomeExibicao ? (
          <View style={{ gap: 10 }}>
            {minha?.oculta && (
              <Text style={secundario}>
                Sua avaliação está oculta pela moderação e não aparece
                para outras pessoas. Editar não volta a mostrar; você
                pode apagar quando quiser.
              </Text>
            )}
            <View style={{ flexDirection: "row" }}>
              <BotaoAvaliacao onPress={abrirFormulario}>
                {minha ? "Editar minha avaliação" : `Avaliar ${rotuloAlvo}`}
              </BotaoAvaliacao>
            </View>
          </View>
        ) : sessao ? (
          <View style={{ gap: 10 }}>
            <Text style={secundario}>
              Para avaliar, defina seu nome de exibição no Perfil. É esse
              nome público que aparece na avaliação; seu login continua
              privado.
            </Text>
            <View style={{ flexDirection: "row" }}>
              <BotaoAvaliacao onPress={() => router.navigate("/perfil")}>
                Definir nome de exibição
              </BotaoAvaliacao>
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={secundario}>
              Entre na sua conta para avaliar {rotuloAlvo}. Você aparece
              só pelo nome de perfil que escolher.
            </Text>
            <View style={{ flexDirection: "row" }}>
              <BotaoAvaliacao onPress={() => router.navigate("/configuracao")}>
                Criar conta ou entrar
              </BotaoAvaliacao>
            </View>
          </View>
        )
      ) : (
        <View style={{ gap: 12 }}>
          <Text style={[texto, { fontWeight: "800" }]}>
            {minha ? "Editar sua avaliação" : `Avaliar ${rotuloAlvo}`}
          </Text>
          <Text style={secundario}>
            Você aparece como @{sessao?.nomeExibicao}. Escolha a nota e, se
            quiser, etiquetas e um comentário curto.
          </Text>
          <EstrelasNota nota={nota} tamanho={32} onEscolher={setNota} />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Text style={[secundario, { fontSize: 13, flex: 1 }]}>
              Etiquetas (opcional)
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                secundario,
                {
                  fontSize: 12,
                  fontWeight: "800",
                  color:
                    etiquetas.length >= MAXIMO_ETIQUETAS
                      ? cores.textoDestaque
                      : cores.textoSecundario,
                },
              ]}
            >
              {etiquetas.length}/{MAXIMO_ETIQUETAS}
            </Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {etiquetasDoAlvo(tipoAlvo).map((etiqueta) => {
              const escolhida = etiquetas.includes(etiqueta.valor);
              return (
                <ChipEtiqueta
                  key={etiqueta.valor}
                  rotulo={etiqueta.rotulo}
                  escolhida={escolhida}
                  bloqueada={!escolhida && etiquetas.length >= MAXIMO_ETIQUETAS}
                  onPress={() => alternarEtiqueta(etiqueta.valor)}
                />
              );
            })}
            {etiquetas
              .filter(
                (item) =>
                  !etiquetasDoAlvo(tipoAlvo).some(
                    (sugerida) => sugerida.valor === item,
                  ),
              )
              .map((item) => (
                <ChipEtiqueta
                  key={item}
                  rotulo={item}
                  escolhida
                  personalizada
                  onPress={() => alternarEtiqueta(item)}
                />
              ))}
            {etiquetaEditando ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  flexGrow: 1,
                  minWidth: 210,
                }}
              >
                <TextInput
                  accessibilityLabel="Etiqueta personalizada, até 2 palavras"
                  value={etiquetaPersonalizada}
                  onChangeText={(valor) => {
                    setEtiquetaPersonalizada(valor);
                    setErroEtiqueta("");
                  }}
                  maxLength={ETIQUETA_PERSONALIZADA_MAXIMO}
                  placeholder="Sua etiqueta (até 2 palavras)"
                  placeholderTextColor={cores.textoSecundario}
                  editable={!salvando}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={adicionarEtiquetaPersonalizada}
                  style={[
                    texto,
                    {
                      flex: 1,
                      minHeight: 36,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: erroEtiqueta
                        ? cores.perigo
                        : escuro
                          ? "rgba(255,193,7,.55)"
                          : "#D9A400",
                      backgroundColor: cores.fundoInput,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      fontSize: 13,
                    },
                  ]}
                />
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Adicionar etiqueta personalizada"
                  disabled={salvando}
                  onPress={adicionarEtiquetaPersonalizada}
                  android_ripple={{ color: "rgba(127,127,127,.18)" }}
                  hitSlop={4}
                  style={{
                    minHeight: 36,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 999,
                    backgroundColor: "#FFC107",
                    paddingHorizontal: 12,
                  }}
                >
                  <Text
                    style={{ color: "#302600", fontSize: 13, fontWeight: "800" }}
                  >
                    Adicionar
                  </Text>
                </PressablePadrao>
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar etiqueta personalizada"
                  onPress={() => {
                    setEtiquetaEditando(false);
                    setEtiquetaPersonalizada("");
                    setErroEtiqueta("");
                  }}
                  android_ripple={{
                    color: "rgba(127,127,127,.16)",
                    borderless: true,
                  }}
                  hitSlop={6}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={16} color={cores.textoSecundario} />
                </PressablePadrao>
              </View>
            ) : (
              <PressablePadrao
                accessibilityRole="button"
                accessibilityLabel="Adicionar sua etiqueta"
                accessibilityState={{
                  disabled: etiquetas.length >= MAXIMO_ETIQUETAS,
                }}
                onPress={() => {
                  if (etiquetas.length >= MAXIMO_ETIQUETAS) {
                    setErroEtiqueta(
                      `Você já escolheu ${MAXIMO_ETIQUETAS} etiquetas. Toque em uma escolhida para tirar e liberar espaço.`,
                    );
                    return;
                  }
                  setErroEtiqueta("");
                  setEtiquetaEditando(true);
                }}
                android_ripple={{ color: "rgba(127,127,127,.14)" }}
                hitSlop={4}
                style={{
                  minHeight: 36,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderStyle: "dashed",
                  borderColor: cores.borda,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  opacity: etiquetas.length >= MAXIMO_ETIQUETAS ? 0.45 : 1,
                }}
              >
                <Plus size={14} color={cores.textoSecundario} strokeWidth={2.4} />
                <Text
                  style={{
                    color: cores.textoSecundario,
                    fontSize: 13,
                    fontWeight: "700",
                  }}
                >
                  Sua etiqueta
                </Text>
              </PressablePadrao>
            )}
          </View>
          {!!erroEtiqueta && (
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, fontSize: 13, lineHeight: 18 }}
            >
              {erroEtiqueta}
            </Text>
          )}
          <View style={{ gap: 6 }}>
            <TextInput
              accessibilityLabel="Comentário da avaliação"
              value={comentario}
              onChangeText={(valor) => {
                setComentario(valor.slice(0, COMENTARIO_MAXIMO));
                setErroFormulario("");
              }}
              multiline
              maxLength={COMENTARIO_MAXIMO}
              placeholder="Conte como foi sua experiência (opcional)"
              placeholderTextColor={cores.textoSecundario}
              editable={!salvando}
              style={[
                texto,
                {
                  minHeight: 84,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: cores.borda,
                  backgroundColor: cores.fundoInput,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 15,
                  textAlignVertical: "top",
                },
              ]}
            />
            <Text
              style={[
                secundario,
                { fontSize: 12, textAlign: "right" },
              ]}
            >
              {comentario.length}/{COMENTARIO_MAXIMO}
            </Text>
          </View>
          {!!erroFormulario && (
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, lineHeight: 21 }}
            >
              {erroFormulario}
            </Text>
          )}
          {confirmandoApagar ? (
            <View style={{ gap: 10 }}>
              <Text style={secundario}>
                Apagar sua avaliação de {rotuloAlvo}? Ela sai da lista e
                não dá para desfazer.
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <BotaoAvaliacao
                  variante="secundario"
                  disabled={salvando}
                  onPress={() => setConfirmandoApagar(false)}
                >
                  Manter avaliação
                </BotaoAvaliacao>
                <BotaoAvaliacao
                  variante="perigo"
                  ocupado={salvando}
                  onPress={() => void apagar()}
                >
                  {salvando ? "Apagando…" : "Apagar avaliação"}
                </BotaoAvaliacao>
              </View>
            </View>
          ) : (
            <>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <BotaoAvaliacao
                  variante="secundario"
                  disabled={salvando}
                  onPress={() => setFormularioAberto(false)}
                >
                  Cancelar
                </BotaoAvaliacao>
                <BotaoAvaliacao
                  ocupado={salvando}
                  onPress={() => void salvar()}
                >
                  {salvando
                    ? "Salvando…"
                    : minha
                      ? "Salvar alterações"
                      : "Publicar avaliação"}
                </BotaoAvaliacao>
              </View>
              {minha && (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Apagar minha avaliação"
                  disabled={salvando}
                  onPress={() => setConfirmandoApagar(true)}
                  android_ripple={{
                    color: "rgba(180,35,50,.14)",
                    borderless: true,
                  }}
                  style={{
                    alignSelf: "center",
                    minHeight: 44,
                    paddingHorizontal: 14,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: escuro ? "#FCA5A5" : "#B42332",
                      fontSize: 14,
                      fontWeight: "700",
                    }}
                  >
                    Apagar minha avaliação
                  </Text>
                </PressablePadrao>
              )}
            </>
          )}
        </View>
      )}
      {perfilAberto && (
        <PerfilUsuarioPainel
          nomeExibicao={perfilAberto.nomeExibicao}
          avatarInicial={perfilAberto.avatar}
          onFechar={() => setPerfilAberto(null)}
        />
      )}
      {denunciaAberta && (
        <DenunciaPainel
          alvo={{
            tipo: "comentario",
            avaliacaoId: denunciaAberta.id,
            nomeExibicao: denunciaAberta.nomeExibicao,
          }}
          onFechar={() => setDenunciaAberta(null)}
        />
      )}
    </View>
  );
}

// Abas Linha | Parada atual no fim da tela Linhas: a aba da linha
// avalia a linha pelo linhaId estável e a aba da parada avalia a
// parada observada na própria tela, trocando de alvo junto com ela.
export function AvaliacoesLinhaParada({
  linhaAlvoId,
  modal,
  codigoLinha,
  paradaAtual,
  style,
}: {
  linhaAlvoId: string;
  modal?: string;
  codigoLinha?: string;
  paradaAtual?: { paradaId: string; nome: string } | null;
  style?: ViewStyle;
}) {
  const { texto, secundario, card } = useVisualDemo();
  const [aba, setAba] = useState<"linha" | "parada">("linha");
  const abas = (
    <Segmentado
      rotuloGrupo="Avaliações da linha ou da parada atual"
      opcoes={[
        { valor: "linha", rotulo: "Linha" },
        { valor: "parada", rotulo: "Parada atual" },
      ]}
      valor={aba}
      aoEscolher={setAba}
    />
  );

  if (aba === "parada" && !paradaAtual?.paradaId) {
    return (
      <View style={[card, style]}>
        <Text style={[texto, { fontSize: 19, fontWeight: "800" }]}>
          Avaliações
        </Text>
        {abas}
        <Text style={secundario}>
          Escolha uma parada na lista de paradas ou no mapa para ver e
          fazer avaliações dela aqui.
        </Text>
      </View>
    );
  }

  return aba === "linha" ? (
    <AvaliacoesSecao
      key={`linha-${linhaAlvoId}`}
      tipoAlvo="linha"
      alvoId={linhaAlvoId}
      rotuloAlvo="esta linha"
      modal={modal}
      codigoLinha={codigoLinha}
      cabecalho={abas}
      style={style}
    />
  ) : (
    <AvaliacoesSecao
      key={`parada-${paradaAtual!.paradaId}`}
      tipoAlvo="parada"
      alvoId={paradaAtual!.paradaId}
      rotuloAlvo="esta parada"
      cabecalho={
        <>
          {abas}
          <Text style={[secundario, { fontSize: 13 }]}>
            Parada atual: {paradaAtual!.nome}
          </Text>
        </>
      }
      style={style}
    />
  );
}
