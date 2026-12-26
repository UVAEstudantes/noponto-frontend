import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Clipboard,
  Keyboard,
  Share,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import {
  Activity,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UserRoundPlus,
} from "lucide-react-native";
import { PainelDemo, useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { ErroConta } from "@/src/services/contaApi";
import type { SessaoConta } from "@/src/services/contaSessao";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import {
  avaliarForcaSenha,
  NICK_MAXIMO,
  normalizarNick,
  SENHA_MAXIMA,
  validarCodigoRecuperacao,
  validarNick,
  validarNomeExibicao,
  validarSenha,
} from "@/src/services/contaValidacao";
import { sincronizadorFavoritos } from "@/src/services/favoritosAparelho";
import type { EstadoFavoritosSync } from "@/src/services/favoritosSync";
import { hapticConfirmacao } from "@/src/utils/haptics";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import { registrarAcaoConquista } from "@/src/features/conquistas/acoesConquistas";
import {
  assinarMudancaSessaoConta,
  avisarMudancaSessaoConta,
} from "./sessaoContaEventos";

type PainelConta =
  | "opcoes"
  | "criar"
  | "pendenteAprovacao"
  | "nomeExibicao"
  | "entrar"
  | "recuperar"
  | "codigo"
  | "regenerar"
  | "trocarSenha"
  | "sair"
  | "apagar"
  | null;
type ErrosCampos = {
  nick?: string;
  nomeExibicao?: string;
  senha?: string;
  novaSenha?: string;
  confirmacao?: string;
  codigo?: string;
};
type CodigoGerado = {
  codigo: string;
  origem: "criar" | "entrar" | "recuperar" | "regenerar" | "trocarSenha";
  // Conta antiga sem codigo: depois de guardar o primeiro codigo,
  // volta para a acao que pediu o codigo.
  voltarPara?: "apagar" | "trocarSenha";
};

function BotaoConta({
  children,
  onPress,
  variante = "primario",
  ocupado = false,
  disabled = false,
  label,
}: {
  children: string;
  onPress: () => void;
  variante?: "primario" | "secundario" | "perigo";
  ocupado?: boolean;
  disabled?: boolean;
  label?: string;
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
      accessibilityLabel={label ?? children}
      accessibilityState={{ disabled: disabled || ocupado, busy: ocupado }}
      disabled={disabled || ocupado}
      onPress={() => {
        // Com o teclado aberto, o toque executa e fecha o teclado
        // junto, sem precisar de um primeiro toque so para fechar.
        Keyboard.dismiss();
        onPress();
      }}
      android_ripple={{
        color:
          variante === "perigo"
            ? "rgba(180,35,50,.18)"
            : "rgba(127,127,127,.18)",
      }}
      style={{
        flex: 1,
        minHeight: 50,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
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

function CampoConta({
  label,
  ajuda,
  erro,
  senha = false,
  mostrarSenha,
  onAlternarSenha,
  prefixo,
  inputRef,
  ...props
}: TextInputProps & {
  label: string;
  ajuda?: string;
  erro?: string;
  senha?: boolean;
  mostrarSenha?: boolean;
  onAlternarSenha?: () => void;
  prefixo?: string;
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const [focado, setFocado] = useState(false);
  const borda = erro
    ? cores.perigo
    : focado
      ? cores.textoDestaque
      : cores.borda;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[texto, { fontWeight: "700" }]}>{label}</Text>
      <View
        style={{
          minHeight: 54,
          borderRadius: 14,
          borderWidth: focado || erro ? 1.5 : 1,
          borderColor: borda,
          backgroundColor: cores.fundoInput,
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: prefixo ? 14 : 0,
          paddingRight: senha ? 4 : 0,
        }}
      >
        {prefixo ? (
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{
              color: cores.textoSecundario,
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            {prefixo}
          </Text>
        ) : null}
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={label}
          accessibilityHint={erro ?? ajuda}
          placeholderTextColor={cores.textoSecundario}
          secureTextEntry={senha && !mostrarSenha}
          onFocus={(evento) => {
            setFocado(true);
            props.onFocus?.(evento);
          }}
          onBlur={(evento) => {
            setFocado(false);
            props.onBlur?.(evento);
          }}
          style={[
            texto,
            {
              flex: 1,
              minHeight: 52,
              paddingHorizontal: prefixo ? 4 : 14,
              paddingVertical: 12,
              fontSize: 16,
            },
          ]}
        />
        {senha && onAlternarSenha ? (
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel={
              mostrarSenha
                ? `Ocultar ${label.toLowerCase()}`
                : `Mostrar ${label.toLowerCase()}`
            }
            accessibilityState={{ selected: !!mostrarSenha }}
            onPress={onAlternarSenha}
            android_ripple={{
              color: "rgba(127,127,127,.18)",
              borderless: true,
            }}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {mostrarSenha ? (
              <EyeOff size={22} color={cores.textoSecundario} />
            ) : (
              <Eye size={22} color={cores.textoSecundario} />
            )}
          </PressablePadrao>
        ) : null}
      </View>
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ color: cores.perigo, fontSize: 13, lineHeight: 18 }}
        >
          {erro}
        </Text>
      ) : ajuda ? (
        <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
          {ajuda}
        </Text>
      ) : null}
    </View>
  );
}

function MedidorForcaSenha({ senha, nick }: { senha: string; nick: string }) {
  const { cores, secundario } = useVisualDemo();
  const forca = avaliarForcaSenha(senha, nick);
  const coresNivel = ["#C81E1E", "#D97706", "#65A30D", "#027A0D"];
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={forca.rotulo}
        accessibilityValue={{ min: 0, max: 4, now: forca.nivel }}
        style={{ flexDirection: "row", gap: 6 }}
      >
        {[1, 2, 3, 4].map((nivel) => (
          <View
            key={nivel}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 3,
              backgroundColor:
                nivel <= forca.nivel
                  ? coresNivel[forca.nivel - 1]
                  : cores.bordaSuave,
            }}
          />
        ))}
      </View>
      <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
        <Text style={{ fontWeight: "700", color: cores.textoPrimario }}>
          {forca.rotulo}.{" "}
        </Text>
        {forca.dica}
      </Text>
    </View>
  );
}

// Linha de ação do card logado: ícone, título, apoio curto e seta.
function LinhaAcaoConta({
  icone,
  titulo,
  apoio,
  onPress,
}: {
  icone: React.ReactNode;
  titulo: string;
  apoio: string;
  onPress: () => void;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  return (
    <PressablePadrao
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityHint={apoio}
      onPress={onPress}
      android_ripple={{ color: "rgba(127,127,127,.14)" }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: cores.fundoInput,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
      }}
    >
      {icone}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={[texto, { fontWeight: "700" }]}>{titulo}</Text>
        <Text style={[secundario, { fontSize: 13, lineHeight: 17 }]}>
          {apoio}
        </Text>
      </View>
      <ChevronRight size={20} color={cores.textoSecundario} />
    </PressablePadrao>
  );
}

function InfoCompacta({
  icone,
  children,
}: {
  icone: React.ReactNode;
  children: string;
}) {
  const { secundario } = useVisualDemo();
  return (
    <View style={{ flexDirection: "row", gap: 9, alignItems: "flex-start" }}>
      <View style={{ paddingTop: 1 }}>{icone}</View>
      <Text style={[secundario, { flex: 1, fontSize: 13, lineHeight: 18 }]}>
        {children}
      </Text>
    </View>
  );
}

function dataCriacao(criadoEm?: string): string | null {
  if (!criadoEm) return null;
  const data = new Date(criadoEm);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function textoSyncFavoritos(estado: EstadoFavoritosSync, nick: string): string {
  if (estado.nick !== nick) return "Favoritos sincronizados com a conta";
  switch (estado.status) {
    case "sincronizando":
      return "Sincronizando favoritos…";
    case "pendente":
      return "Favoritos aguardando conexão para sincronizar";
    case "erro":
      return "Não foi possível sincronizar os favoritos agora";
    default:
      return "Favoritos sincronizados";
  }
}

// A conta mora nas Configurações (login, senha, código, sair e
// apagar). No Perfil entra só o resumo com o atalho, para a tela
// ficar sobre quem a pessoa é no NoPonto, não sobre credenciais.
export default function ContaPerfil({
  local = "configuracoes",
}: {
  local?: "perfil" | "configuracoes";
} = {}) {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [naoConfirmada, setNaoConfirmada] = useState(false);
  const [erroLeitura, setErroLeitura] = useState("");
  const [feedback, setFeedback] = useState("");
  const [painel, setPainel] = useState<PainelConta>(null);
  const [nick, setNick] = useState("");
  const [nomeExibicao, setNomeExibicao] = useState("");
  const [nomeIndisponivel, setNomeIndisponivel] = useState(false);
  const disponibilidadeRef = useRef("");
  const [senha, setSenha] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [codigoInput, setCodigoInput] = useState("");
  const [codigoGerado, setCodigoGerado] = useState<CodigoGerado | null>(null);
  const [confirmouCodigo, setConfirmouCodigo] = useState(false);
  const [avisoCodigo, setAvisoCodigo] = useState("");
  const [apagarSemCodigo, setApagarSemCodigo] = useState(false);
  const [trocarSenhaSemCodigo, setTrocarSenhaSemCodigo] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [erros, setErros] = useState<ErrosCampos>({});
  const [erroFormulario, setErroFormulario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [estadoSync, setEstadoSync] = useState<EstadoFavoritosSync>(() =>
    sincronizadorFavoritos.getEstado(),
  );
  const lock = useRef(false);
  const nomeExibicaoRef = useRef<TextInput>(null);
  const senhaRef = useRef<TextInput>(null);
  const novaSenhaRef = useRef<TextInput>(null);
  const confirmacaoRef = useRef<TextInput>(null);
  const codigoRef = useRef<TextInput>(null);

  useEffect(
    () =>
      sincronizadorFavoritos.subscribe(() =>
        setEstadoSync(sincronizadorFavoritos.getEstado()),
      ),
    [],
  );

  const restaurar = async () => {
    setCarregando(true);
    setErroLeitura("");
    try {
      const resultado = await contaSessaoAparelho.restaurar();
      setSessao(resultado.sessao);
      setNaoConfirmada(resultado.naoConfirmada);
      if (resultado.sessao) {
        const estado = sincronizadorFavoritos.getEstado();
        if (estado.nick !== resultado.sessao.nick) {
          void sincronizadorFavoritos.conectar(
            resultado.sessao.token,
            resultado.sessao.nick,
          );
        } else if (
          estado.status === "pendente" ||
          estado.status === "erro"
        ) {
          // Abrir o Perfil retoma na hora: fila pendente ou erro não
          // fica preso no status esperando só o timer de retry.
          void sincronizadorFavoritos.sincronizarAgora();
        }
      }
      if (resultado.expirou) {
        sincronizadorFavoritos.desconectar();
        setFeedback("Sua sessão expirou. Entre de novo para continuar conectado.");
      }
    } catch (erro) {
      setErroLeitura(
        erro instanceof ErroConta
          ? erro.message
          : "Não foi possível ler a sessão guardada neste aparelho.",
      );
    } finally {
      setCarregando(false);
    }
  };

  // Quem agiu ja atualizou o proprio estado; o aviso e para as
  // outras telas/cards montados (Perfil, Configuracoes, card
  // publico, botao de sair) relerem a sessao sem reiniciar o app.
  const ignorarProximoAviso = useRef(false);
  const avisarSessaoMudou = () => {
    ignorarProximoAviso.current = true;
    avisarMudancaSessaoConta();
  };

  useEffect(() => {
    void restaurar();
    // Restaura uma vez ao abrir o Perfil; tentar de novo é ação da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () =>
      assinarMudancaSessaoConta(() => {
        if (ignorarProximoAviso.current) {
          ignorarProximoAviso.current = false;
          return;
        }
        void restaurar();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Voltar para a tela relê a sessao (ex.: saiu pela outra aba).
  const primeiraLeitura = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeiraLeitura.current) {
        primeiraLeitura.current = false;
        return;
      }
      void restaurar();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const limparSegredos = () => {
    setSenha("");
    setNovaSenha("");
    setConfirmacao("");
    setCodigoInput("");
    setMostrarSenha(false);
    setMostrarNovaSenha(false);
    setMostrarConfirmacao(false);
  };

  const abrirPainel = (proximo: Exclude<PainelConta, null>) => {
    setFeedback("");
    setErroFormulario("");
    setErros({});
    limparSegredos();
    if (proximo === "criar" || proximo === "entrar" || proximo === "recuperar") {
      setNick((atual) => normalizarNick(atual));
    }
    if (proximo === "nomeExibicao") {
      setNomeExibicao(sessao?.nomeExibicao ?? "");
    }
    setNomeIndisponivel(false);
    disponibilidadeRef.current = "";
    setPainel(proximo);
  };

  const fecharPainel = () => {
    if (lock.current) return;
    // O código só aparece uma vez: fechar exige confirmar que guardou.
    if (painel === "codigo" && !confirmouCodigo) {
      setErroFormulario("Confirme que você guardou o código para continuar.");
      return;
    }
    if (painel === "codigo" && codigoGerado?.voltarPara) {
      const destino = codigoGerado.voltarPara;
      setCodigoGerado(null);
      setConfirmouCodigo(false);
      setAvisoCodigo("");
      setErroFormulario("");
      setErros({});
      limparSegredos();
      setFeedback(
        destino === "apagar"
          ? "Código guardado. Agora digite a senha atual e o código para apagar a conta."
          : "Código guardado. Agora digite a senha atual, o código que você acabou de guardar e a nova senha.",
      );
      setPainel(destino);
      return;
    }
    if (painel === "pendenteAprovacao") {
      setFeedback(
        "Solicitação enviada. Aguarde a aprovação da conta e tente entrar depois.",
      );
    }
    setPainel(null);
    setCodigoGerado(null);
    setConfirmouCodigo(false);
    setAvisoCodigo("");
    setApagarSemCodigo(false);
    setTrocarSenhaSemCodigo(false);
    setErroFormulario("");
    setErros({});
    limparSegredos();
  };

  const trocarNick = (valor: string) => {
    setNick(
      valor.replace(/\s/g, "").replace(/^@+/, "").toLocaleLowerCase("pt-BR"),
    );
    setErros((atual) => ({ ...atual, nick: undefined }));
    setNomeIndisponivel(false);
    setErroFormulario("");
  };

  const trocarNomeExibicao = (valor: string) => {
    setNomeExibicao(
      valor.replace(/\s/g, "").replace(/^@+/, "").toLocaleLowerCase("pt-BR"),
    );
    setErros((atual) => ({ ...atual, nomeExibicao: undefined }));
    setNomeIndisponivel(false);
    setErroFormulario("");
  };

  // Disponibilidade com espera curta e uma chamada por combinação:
  // a resposta é genérica e nunca diz qual nome está ocupado. Falha
  // de rede aqui não bloqueia; o cadastro confirma no envio.
  useEffect(() => {
    const criar = painel === "criar";
    const definir = painel === "nomeExibicao";
    if (!criar && !definir) return;
    const login = criar ? nick : (sessao?.nick ?? "");
    if (criar && validarNick(nick, { criacao: true })) return;
    if (validarNomeExibicao(nomeExibicao, login)) return;
    if (definir && nomeExibicao === (sessao?.nomeExibicao ?? "")) return;
    const chave = `${painel}:${login}:${nomeExibicao}`;
    if (disponibilidadeRef.current === chave) return;
    const timer = setTimeout(() => {
      disponibilidadeRef.current = chave;
      void contaSessaoAparelho
        .disponibilidade(
          criar ? { nick, nomeExibicao } : { nomeExibicao },
        )
        .then((disponivel) => {
          if (disponibilidadeRef.current === chave) {
            setNomeIndisponivel(!disponivel);
          }
        })
        .catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [painel, nick, nomeExibicao, sessao]);

  const campoSenha = (
    campo: "senha" | "novaSenha" | "confirmacao",
    setter: (valor: string) => void,
  ) => (valor: string) => {
    setter(valor);
    setErros((atual) => ({ ...atual, [campo]: undefined, confirmacao: undefined }));
    setErroFormulario("");
  };
  const trocarSenha = campoSenha("senha", setSenha);
  const trocarNovaSenha = campoSenha("novaSenha", setNovaSenha);
  const trocarConfirmacao = campoSenha("confirmacao", setConfirmacao);

  const trocarCodigoInput = (valor: string) => {
    setCodigoInput(valor.toUpperCase());
    setErros((atual) => ({ ...atual, codigo: undefined }));
    setErroFormulario("");
  };

  const validarFormulario = (): boolean => {
    const proximos: ErrosCampos = {};
    if (painel === "criar" || painel === "entrar" || painel === "recuperar") {
      const erroNick = validarNick(nick, { criacao: painel === "criar" });
      if (erroNick) proximos.nick = erroNick;
    }
    if (painel === "criar" || painel === "nomeExibicao") {
      const erroNome = validarNomeExibicao(
        nomeExibicao,
        painel === "criar" ? nick : (sessao?.nick ?? ""),
      );
      if (erroNome) proximos.nomeExibicao = erroNome;
      else if (nomeIndisponivel) {
        proximos.nomeExibicao = "Esse nome está indisponível.";
      }
    }
    if (painel === "criar" || painel === "entrar") {
      // Login com senha menor que o mínimo nem chama o servidor.
      const erroSenha = validarSenha(senha, {
        criacao: painel === "criar",
        nick,
      });
      if (erroSenha) proximos.senha = erroSenha;
    }
    if (painel === "recuperar" || painel === "trocarSenha") {
      const erroNova = validarSenha(novaSenha, {
        criacao: true,
        nick: sessao?.nick ?? nick,
      });
      if (erroNova) proximos.novaSenha = erroNova;
      else if (confirmacao !== novaSenha) {
        proximos.confirmacao = "As senhas não são iguais. Confira as duas.";
      }
    }
    if (painel === "criar" && !proximos.senha && confirmacao !== senha) {
      proximos.confirmacao = "As senhas não são iguais. Confira as duas.";
    }
    if (
      painel === "regenerar" ||
      painel === "trocarSenha" ||
      painel === "apagar"
    ) {
      const erroAtual = validarSenha(senha);
      if (erroAtual) proximos.senha = erroAtual;
    }
    if (painel === "trocarSenha" && !proximos.novaSenha && novaSenha === senha) {
      proximos.novaSenha = "A nova senha precisa ser diferente da atual.";
    }
    if (
      painel === "recuperar" ||
      painel === "apagar" ||
      painel === "trocarSenha"
    ) {
      const erroCodigo = validarCodigoRecuperacao(codigoInput);
      if (erroCodigo) proximos.codigo = erroCodigo;
    }
    setErros(proximos);
    return Object.keys(proximos).length === 0;
  };

  const mostrarCodigoGerado = (
    codigo: string,
    origem: CodigoGerado["origem"],
    voltarPara?: CodigoGerado["voltarPara"],
  ) => {
    limparSegredos();
    setCodigoGerado({ codigo, origem, voltarPara });
    setConfirmouCodigo(false);
    setAvisoCodigo("");
    setErroFormulario("");
    setErros({});
    setPainel("codigo");
  };

  const enviarConta = async () => {
    if ((painel !== "criar" && painel !== "entrar") || lock.current) return;
    if (!validarFormulario()) return;
    const acao = painel;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      if (acao === "criar") {
        const criacao = await contaSessaoAparelho.criar(
          nick,
          senha,
          nomeExibicao,
        );
        if (criacao.pendenteAprovacao) {
          // Limite do beta atingido: solicitação enviada, sem
          // sessão. A senha sai da tela e o login fica para a
          // tentativa de entrar depois da aprovação.
          limparSegredos();
          setErroFormulario("");
          setErros({});
          setFeedback("");
          setPainel("pendenteAprovacao");
          return;
        }
        setSessao(criacao.sessao);
        setNaoConfirmada(false);
        avisarSessaoMudou();
        void registrarAcaoConquista({ tipo: "conta" });
        void sincronizadorFavoritos.conectar(
          criacao.sessao.token,
          criacao.sessao.nick,
          { unirLocais: true },
        );
        hapticConfirmacao();
        if (criacao.codigoRecuperacao) {
          setFeedback("Conta criada.");
          mostrarCodigoGerado(criacao.codigoRecuperacao, "criar");
        } else {
          setPainel(null);
          limparSegredos();
          setFeedback("Conta criada.");
        }
        return;
      }
      const resultado = await contaSessaoAparelho.entrar(nick, senha);
      setSessao(resultado.sessao);
      setNaoConfirmada(false);
      avisarSessaoMudou();
      void registrarAcaoConquista({ tipo: "conta" });
      void sincronizadorFavoritos.conectar(
        resultado.sessao.token,
        resultado.sessao.nick,
      );
      hapticConfirmacao();
      if (resultado.codigoRecuperacao) {
        // Primeiro login depois da aprovação (ou conta antiga ainda
        // sem código): o código nasce aqui e aparece uma única vez,
        // com copiar/compartilhar e confirmação de que guardou.
        setFeedback("");
        mostrarCodigoGerado(resultado.codigoRecuperacao, "entrar");
      } else {
        setPainel(null);
        limparSegredos();
        setFeedback("");
      }
    } catch (erro) {
      if (
        erro instanceof ErroConta &&
        erro.codigo === "sessao_nao_guardada" &&
        acao === "criar"
      ) {
        setPainel("entrar");
        limparSegredos();
      }
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível concluir agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const salvarNomeExibicao = async () => {
    if (!sessao || painel !== "nomeExibicao" || lock.current) return;
    if (!validarFormulario()) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const atualizada = await contaSessaoAparelho.definirNomeExibicao(
        sessao,
        nomeExibicao,
      );
      setSessao(atualizada);
      avisarSessaoMudou();
      setPainel(null);
      setFeedback(
        `Nome de exibição salvo. Você aparece como @${atualizada.nomeExibicao}.`,
      );
      hapticConfirmacao();
    } catch (erro) {
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível salvar agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const recuperarConta = async () => {
    if (painel !== "recuperar" || lock.current) return;
    if (!validarFormulario()) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const resultado = await contaSessaoAparelho.recuperar(
        nick,
        codigoInput,
        novaSenha,
      );
      setSessao(resultado.sessao);
      setNaoConfirmada(false);
      avisarSessaoMudou();
      void registrarAcaoConquista({ tipo: "conta" });
      void sincronizadorFavoritos.conectar(
        resultado.sessao.token,
        resultado.sessao.nick,
      );
      hapticConfirmacao();
      setFeedback("Conta recuperada e senha trocada.");
      if (resultado.codigoRecuperacao) {
        mostrarCodigoGerado(resultado.codigoRecuperacao, "recuperar");
      } else {
        setPainel(null);
        limparSegredos();
      }
    } catch (erro) {
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível recuperar a conta agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const regenerarCodigo = async (voltarPara?: CodigoGerado["voltarPara"]) => {
    if (!sessao || painel !== "regenerar" || lock.current) return;
    if (!validarFormulario()) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const codigo = await contaSessaoAparelho.regenerarCodigoRecuperacao(
        sessao,
        senha,
      );
      hapticConfirmacao();
      setApagarSemCodigo(false);
      setTrocarSenhaSemCodigo(false);
      mostrarCodigoGerado(codigo, "regenerar", voltarPara);
    } catch (erro) {
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível gerar o código agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const trocarSenhaConta = async () => {
    if (!sessao || painel !== "trocarSenha" || lock.current) return;
    if (!validarFormulario()) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const resultado = await contaSessaoAparelho.trocarSenha(
        sessao,
        senha,
        codigoInput,
        novaSenha,
      );
      setSessao(resultado.sessao);
      if (resultado.sessao.token !== sessao.token) {
        void sincronizadorFavoritos.conectar(
          resultado.sessao.token,
          resultado.sessao.nick,
        );
      }
      setFeedback("Senha trocada. As outras sessões foram encerradas.");
      hapticConfirmacao();
      if (resultado.codigoRecuperacao) {
        // O código usado deixa de valer: o novo aparece uma única vez.
        mostrarCodigoGerado(resultado.codigoRecuperacao, "trocarSenha");
      } else {
        setPainel(null);
        limparSegredos();
      }
    } catch (erro) {
      if (erro instanceof ErroConta && erro.codigo === "codigo_necessario") {
        // Conta antiga, sem codigo: excecao clara para criar o primeiro.
        setTrocarSenhaSemCodigo(true);
      }
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível trocar a senha agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const sair = async () => {
    if (!sessao || lock.current) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const resultado = await contaSessaoAparelho.sair(sessao);
      sincronizadorFavoritos.desconectar();
      setSessao(null);
      avisarSessaoMudou();
      setNaoConfirmada(false);
      setPainel(null);
      setFeedback(
        resultado.revogouNoServidor
          ? "Você saiu da conta neste aparelho."
          : "Você saiu neste aparelho. O servidor não confirmou o encerramento da sessão agora.",
      );
      hapticConfirmacao();
    } catch {
      setErroFormulario(
        "Não foi possível apagar a sessão guardada neste aparelho. Tente sair de novo.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const apagarConta = async () => {
    if (!sessao || lock.current || !validarFormulario()) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      await contaSessaoAparelho.apagarConta(sessao, senha, codigoInput);
      sincronizadorFavoritos.desconectar();
      setSessao(null);
      avisarSessaoMudou();
      setNaoConfirmada(false);
      setPainel(null);
      setApagarSemCodigo(false);
      limparSegredos();
      setFeedback(
        "Sua conta foi apagada. Você pode continuar usando o NoPonto sem conta.",
      );
      hapticConfirmacao();
    } catch (erro) {
      if (erro instanceof ErroConta && erro.codigo === "codigo_necessario") {
        // Conta antiga, sem código: guia gerar um primeiro.
        setApagarSemCodigo(true);
      }
      setErroFormulario(
        erro instanceof ErroConta
          ? erro.erros.join("\n")
          : "Não foi possível apagar a conta agora. Tente de novo em instantes.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  const copiarCodigo = () => {
    if (!codigoGerado) return;
    try {
      Clipboard.setString(codigoGerado.codigo);
      setAvisoCodigo("Código copiado. Guarde em um lugar seguro.");
    } catch {
      setAvisoCodigo("Não foi possível copiar. Segure o código para copiar.");
    }
  };

  const compartilharCodigo = () => {
    if (!codigoGerado) return;
    void Share.share({
      message: `Código de recuperação da minha conta NoPonto: ${codigoGerado.codigo}\nGuarde em um lugar seguro. Quem tiver este código pode recuperar a conta.`,
    }).catch(() => {});
  };

  const tituloPainel =
    painel === "opcoes"
      ? "Configurações da conta"
      : painel === "pendenteAprovacao"
      ? "Solicitação enviada"
      : painel === "criar"
        ? "Criar conta"
        : painel === "nomeExibicao"
          ? sessao?.nomeExibicao
            ? "Alterar nome de exibição"
            : "Definir nome de exibição"
          : painel === "entrar"
            ? "Entrar na conta"
            : painel === "recuperar"
              ? "Recuperar conta"
              : painel === "codigo"
                ? "Guarde seu código"
                : painel === "regenerar"
                  ? "Criar código de segurança"
                  : painel === "trocarSenha"
                    ? "Trocar senha"
                    : painel === "sair"
                      ? "Sair da conta?"
                      : "Apagar conta";

  // Opcoes da conta: mesmas linhas no card das Configuracoes e na
  // folha propria aberta pelo Perfil, sem trocar de aba.
  const listaOpcoesConta = sessao ? (
    <>
      <View style={{ gap: 8 }}>
        <InfoCompacta
          icone={<Heart size={17} color={cores.textoDestaque} />}
        >
          Favoritos sincronizados: entre na conta em outro aparelho para
          recuperar suas linhas.
        </InfoCompacta>
        <InfoCompacta
          icone={<Activity size={17} color={cores.textoDestaque} />}
        >
          Métricas pessoais continuam só neste aparelho por enquanto.
        </InfoCompacta>
      </View>
      {!sessao.nomeExibicao ? (
        <View
          style={{
            gap: 10,
            borderRadius: 14,
            padding: 12,
            backgroundColor: escuro
              ? "rgba(255,193,7,.10)"
              : "#FFF7D6",
            borderWidth: 1,
            borderColor: escuro ? "rgba(255,193,7,.28)" : "#F2D675",
          }}
        >
          <Text style={secundario}>
            Você ainda não tem um nome de exibição. Ele é o nome
            público que outras pessoas veem, por exemplo em
            avaliações. Seu login continua privado. Você pode
            definir agora ou continuar usando o NoPonto normalmente.
          </Text>
          <View style={{ flexDirection: "row" }}>
            <BotaoConta onPress={() => abrirPainel("nomeExibicao")}>
              Definir nome de exibição
            </BotaoConta>
          </View>
        </View>
      ) : null}
      <View style={{ gap: 8 }}>
        <LinhaAcaoConta
          icone={<UserRoundPlus size={22} color={cores.textoDestaque} />}
          titulo="Nome de exibição"
          apoio={
            sessao.nomeExibicao
              ? `Você aparece como @${sessao.nomeExibicao}. Toque para alterar.`
              : "Definir o nome público que outras pessoas veem"
          }
          onPress={() => abrirPainel("nomeExibicao")}
        />
        <LinhaAcaoConta
          icone={<Lock size={22} color={cores.textoDestaque} />}
          titulo="Trocar senha"
          apoio="Pede senha atual e código de segurança; gera um código novo"
          onPress={() => abrirPainel("trocarSenha")}
        />
        <LinhaAcaoConta
          icone={<KeyRound size={22} color={cores.textoDestaque} />}
          titulo="Código de segurança"
          apoio="Criar um código novo com sua senha atual; o antigo deixa de valer"
          onPress={() => abrirPainel("regenerar")}
        />
        <LinhaAcaoConta
          icone={<LogOut size={22} color={cores.textoDestaque} />}
          titulo="Sair"
          apoio="Favoritos continuam neste aparelho e na conta"
          onPress={() => abrirPainel("sair")}
        />
      </View>
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel="Apagar conta"
        onPress={() => abrirPainel("apagar")}
        android_ripple={{ color: "rgba(180,35,50,.14)", borderless: true }}
        style={{
          alignSelf: "center",
          minHeight: 40,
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
          Apagar conta
        </Text>
      </PressablePadrao>
    </>
  ) : null;
  const campoNick = (
    <CampoConta
      label="Login"
      value={nick}
      maxLength={NICK_MAXIMO + 1}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="username"
      textContentType="username"
      returnKeyType="next"
      placeholder="seu_login"
      ajuda={
        painel === "criar"
          ? "Só para entrar na conta. O login é privado e não aparece para outras pessoas. De 3 a 20 caracteres: letras sem acento, números e _."
          : "O login é privado e serve só para entrar na sua conta."
      }
      erro={erros.nick}
      editable={!ocupado}
      onChangeText={trocarNick}
      onBlur={() => {
        if (nick) {
          const erro = validarNick(nick, { criacao: painel === "criar" });
          setErros((atual) => ({ ...atual, nick: erro ?? undefined }));
        }
      }}
      onSubmitEditing={() =>
        painel === "recuperar"
          ? codigoRef.current?.focus()
          : painel === "criar"
            ? nomeExibicaoRef.current?.focus()
            : senhaRef.current?.focus()
      }
    />
  );

  const campoNomeExibicao = (
    <CampoConta
      label="Nome de exibição"
      prefixo="@"
      inputRef={nomeExibicaoRef}
      value={nomeExibicao}
      maxLength={NICK_MAXIMO + 1}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      returnKeyType="next"
      placeholder="como_voce_aparece"
      ajuda="É como você aparece para outras pessoas, por exemplo em avaliações. Pode ter acento e precisa ser diferente do login."
      erro={
        erros.nomeExibicao ??
        (nomeIndisponivel ? "Esse nome está indisponível." : undefined)
      }
      editable={!ocupado}
      onChangeText={trocarNomeExibicao}
      onBlur={() => {
        if (nomeExibicao) {
          const erro = validarNomeExibicao(
            nomeExibicao,
            painel === "criar" ? nick : (sessao?.nick ?? ""),
          );
          setErros((atual) => ({
            ...atual,
            nomeExibicao: erro ?? undefined,
          }));
        }
      }}
      onSubmitEditing={() =>
        painel === "nomeExibicao"
          ? void salvarNomeExibicao()
          : senhaRef.current?.focus()
      }
    />
  );

  const campoCodigo = (label: string, proximo?: () => void) => (
    <CampoConta
      label={label}
      value={codigoInput}
      inputRef={codigoRef}
      maxLength={24}
      autoCapitalize="characters"
      autoCorrect={false}
      autoComplete="off"
      returnKeyType={proximo ? "next" : "done"}
      placeholder="XXXX-XXXX-XXXX-XXXX"
      ajuda="16 caracteres, em 4 blocos. Pode colar com ou sem os traços."
      erro={erros.codigo}
      editable={!ocupado}
      onChangeText={trocarCodigoInput}
      onSubmitEditing={proximo}
    />
  );

  const campoSenhaAtual = (proximo?: () => void) => (
    <CampoConta
      label="Senha atual"
      senha
      mostrarSenha={mostrarSenha}
      onAlternarSenha={() => setMostrarSenha((valor) => !valor)}
      inputRef={senhaRef}
      value={senha}
      maxLength={SENHA_MAXIMA}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="current-password"
      textContentType="password"
      returnKeyType={proximo ? "next" : "done"}
      placeholder="Digite sua senha atual"
      erro={erros.senha}
      editable={!ocupado}
      onChangeText={trocarSenha}
      onSubmitEditing={proximo}
    />
  );

  const camposNovaSenha = (nickReferencia: string) => (
    <>
      <CampoConta
        label="Nova senha"
        senha
        mostrarSenha={mostrarNovaSenha}
        onAlternarSenha={() => setMostrarNovaSenha((valor) => !valor)}
        inputRef={novaSenhaRef}
        value={novaSenha}
        maxLength={SENHA_MAXIMA}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        placeholder="Digite a nova senha"
        erro={erros.novaSenha}
        editable={!ocupado}
        onChangeText={trocarNovaSenha}
        onSubmitEditing={() => confirmacaoRef.current?.focus()}
      />
      <MedidorForcaSenha senha={novaSenha} nick={nickReferencia} />
      <CampoConta
        label="Repita a nova senha"
        senha
        mostrarSenha={mostrarConfirmacao}
        onAlternarSenha={() => setMostrarConfirmacao((valor) => !valor)}
        inputRef={confirmacaoRef}
        value={confirmacao}
        maxLength={SENHA_MAXIMA}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        placeholder="Digite a nova senha de novo"
        erro={erros.confirmacao}
        editable={!ocupado}
        onChangeText={trocarConfirmacao}
        onSubmitEditing={() =>
          painel === "recuperar"
            ? void recuperarConta()
            : void trocarSenhaConta()
        }
      />
    </>
  );

  // No Perfil, acesso limpo: sem card de escudo, sem login privado
  // e sem status de sincronizacao. Logado, uma linha leva as
  // Configuracoes da conta; sem conta, criar/entrar direto. O card
  // completo continua nas Configuracoes do app.
  const acessoPerfil = (
    <View style={{ gap: 10 }}>
      {!!feedback && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: cores.sucesso, lineHeight: 21, fontWeight: "700" }}
        >
          {feedback}
        </Text>
      )}
      {carregando ? (
        <View accessibilityLabel="Conferindo sua conta" style={{ gap: 8 }}>
          <Skeleton style={{ width: "58%", height: 16, borderRadius: 6 }} />
          <Text style={secundario}>Conferindo sua conta neste aparelho…</Text>
        </View>
      ) : erroLeitura ? (
        <View style={{ gap: 8 }}>
          <Text
            accessibilityRole="alert"
            style={{ color: cores.perigo, lineHeight: 21 }}
          >
            {erroLeitura}
          </Text>
          <View style={{ flexDirection: "row" }}>
            <BotaoConta variante="secundario" onPress={() => void restaurar()}>
              Tentar novamente
            </BotaoConta>
          </View>
        </View>
      ) : sessao ? (
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Configurações da conta"
          onPress={() => abrirPainel("opcoes")}
          android_ripple={{ color: "rgba(127,127,127,.14)" }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            minHeight: 60,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: cores.bordaSuave,
            backgroundColor: cores.fundoCard,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Settings size={22} color={cores.textoDestaque} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[texto, { fontSize: 16, fontWeight: "800" }]}>
              Configurações da conta
            </Text>
            <Text style={[secundario, { fontSize: 13 }]}>
              Nome de exibição, senha e código de segurança
            </Text>
          </View>
          <ChevronRight size={20} color={cores.textoSecundario} />
        </PressablePadrao>
      ) : (
        <View style={card}>
          <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
            Conta NoPonto
          </Text>
          <Text style={secundario}>
            Opcional. Com conta, suas linhas favoritas voltam ao entrar
            em outro aparelho.
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <BotaoConta onPress={() => abrirPainel("criar")}>
              Criar conta
            </BotaoConta>
            <BotaoConta
              variante="secundario"
              onPress={() => abrirPainel("entrar")}
            >
              Entrar
            </BotaoConta>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <>
      {local === "perfil" ? acessoPerfil : (
      <View style={card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: escuro ? "rgba(255,193,7,.14)" : "#FFF3C4",
            }}
          >
            <ShieldCheck size={26} color={cores.textoDestaque} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
              {sessao
                ? sessao.nomeExibicao
                  ? `@${sessao.nomeExibicao}`
                  : "Conta NoPonto"
                : "Conta NoPonto"}
            </Text>
            <Text style={secundario}>
              {sessao
                ? textoSyncFavoritos(estadoSync, sessao.nick)
                : "Opcional · login e senha, sem e-mail"}
            </Text>
            {sessao ? (
              <Text style={[secundario, { fontSize: 13 }]}>
                Login privado: {sessao.nick}
              </Text>
            ) : null}
          </View>
        </View>

        {!!feedback && (
          <View
            accessibilityLiveRegion="polite"
            style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}
          >
            <Check size={19} color={cores.sucesso} />
            <Text style={[texto, { flex: 1, lineHeight: 21 }]}>{feedback}</Text>
          </View>
        )}

        {carregando ? (
          <View accessibilityLabel="Conferindo sua conta" style={{ gap: 10 }}>
            <Skeleton style={{ width: "58%", height: 16, borderRadius: 6 }} />
            <Skeleton style={{ width: "86%", height: 13, borderRadius: 6 }} />
            <Text style={secundario}>Conferindo sua conta neste aparelho…</Text>
          </View>
        ) : erroLeitura ? (
          <View style={{ gap: 10 }}>
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, lineHeight: 21 }}
            >
              {erroLeitura}
            </Text>
            <View style={{ flexDirection: "row" }}>
              <BotaoConta variante="secundario" onPress={() => void restaurar()}>
                Tentar novamente
              </BotaoConta>
            </View>
          </View>
        ) : sessao && local === "perfil" ? (
          <>
            <Text style={secundario}>
              Nome de exibição, senha, código de segurança, sair e
              apagar a conta, sem sair do Perfil.
            </Text>
            <View style={{ flexDirection: "row" }}>
              <BotaoConta
                variante="secundario"
                onPress={() => abrirPainel("opcoes")}
              >
                Configurações da conta
              </BotaoConta>
            </View>
          </>
        ) : sessao ? (
          <>
            {dataCriacao(sessao.criadoEm) || naoConfirmada ? (
              <Text style={secundario}>
                {dataCriacao(sessao.criadoEm)
                  ? `Conta criada em ${dataCriacao(sessao.criadoEm)}. `
                  : ""}
                {naoConfirmada
                  ? "Não foi possível confirmar a sessão agora; você continua conectado neste aparelho."
                  : ""}
              </Text>
            ) : null}
            {listaOpcoesConta}
          </>
        ) : (
          <>
            <Text style={secundario}>
              Entre para recuperar seus favoritos em outro aparelho. Sem conta,
              favoritos e métricas ficam só aqui e se perdem ao trocar de
              celular.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
                <BotaoConta onPress={() => abrirPainel("criar")}>
                  Criar conta
                </BotaoConta>
                <BotaoConta variante="secundario" onPress={() => abrirPainel("entrar")}>
                  Entrar
                </BotaoConta>
            </View>
          </>
        )}
      </View>
      )}

      {painel && (
        <PainelDemo
          titulo={tituloPainel}
          onFechar={fecharPainel}
          rodape={
            <View style={{ gap: 8 }}>
              {painel === "opcoes" ? (
                <View style={{ flexDirection: "row" }}>
                  <BotaoConta variante="secundario" onPress={fecharPainel}>
                    Voltar
                  </BotaoConta>
                </View>
              ) : painel === "pendenteAprovacao" ? (
                <>
                  <View style={{ flexDirection: "row" }}>
                    <BotaoConta onPress={fecharPainel}>Entendi</BotaoConta>
                  </View>
                  <View style={{ flexDirection: "row" }}>
                    <BotaoConta
                      variante="secundario"
                      onPress={() => abrirPainel("entrar")}
                    >
                      Tentar entrar
                    </BotaoConta>
                  </View>
                </>
              ) : painel === "codigo" ? (
                <View style={{ flexDirection: "row" }}>
                  <BotaoConta
                    disabled={!confirmouCodigo}
                    onPress={fecharPainel}
                  >
                    {codigoGerado?.voltarPara
                      ? "Guardei, continuar"
                      : "Pronto, guardei o código"}
                  </BotaoConta>
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: "row" }}>
                    {painel === "nomeExibicao" ? (
                      <BotaoConta
                        ocupado={ocupado}
                        onPress={() => void salvarNomeExibicao()}
                      >
                        {ocupado ? "Salvando…" : "Salvar nome de exibição"}
                      </BotaoConta>
                    ) : painel === "criar" || painel === "entrar" ? (
                      <BotaoConta ocupado={ocupado} onPress={() => void enviarConta()}>
                        {ocupado
                          ? painel === "criar"
                            ? "Criando conta…"
                            : "Entrando…"
                          : painel === "criar"
                            ? "Criar conta"
                            : "Entrar"}
                      </BotaoConta>
                    ) : painel === "recuperar" ? (
                      <BotaoConta ocupado={ocupado} onPress={() => void recuperarConta()}>
                        {ocupado ? "Recuperando…" : "Recuperar e trocar a senha"}
                      </BotaoConta>
                    ) : painel === "regenerar" ? (
                      <BotaoConta
                        ocupado={ocupado}
                        onPress={() =>
                          void regenerarCodigo(
                            apagarSemCodigo
                              ? "apagar"
                              : trocarSenhaSemCodigo
                                ? "trocarSenha"
                                : undefined,
                          )
                        }
                      >
                        {ocupado ? "Gerando código…" : "Criar meu código"}
                      </BotaoConta>
                    ) : painel === "trocarSenha" ? (
                      <BotaoConta ocupado={ocupado} onPress={() => void trocarSenhaConta()}>
                        {ocupado ? "Trocando senha…" : "Trocar senha"}
                      </BotaoConta>
                    ) : painel === "sair" ? (
                      <BotaoConta ocupado={ocupado} onPress={() => void sair()}>
                        {ocupado ? "Saindo…" : "Sair da conta"}
                      </BotaoConta>
                    ) : (
                      <BotaoConta
                        variante="perigo"
                        ocupado={ocupado}
                        onPress={() => void apagarConta()}
                      >
                        {ocupado ? "Apagando conta…" : "Apagar minha conta"}
                      </BotaoConta>
                    )}
                  </View>
                  <View style={{ flexDirection: "row" }}>
                    <BotaoConta
                      variante="secundario"
                      disabled={ocupado}
                      onPress={fecharPainel}
                    >
                      Cancelar
                    </BotaoConta>
                  </View>
                </>
              )}
            </View>
          }
        >
          {painel === "opcoes" && sessao ? (
            <>
              <Text style={secundario}>
                Você está conectado como{" "}
                {sessao.nomeExibicao ? `@${sessao.nomeExibicao}` : "sua conta"}.
                O login {sessao.nick} continua privado.
              </Text>
              {listaOpcoesConta}
            </>
          ) : painel === "pendenteAprovacao" ? (
            <>
              <View
                style={{
                  flexDirection: "row",
                  gap: 10,
                  alignItems: "flex-start",
                }}
              >
                <Clock3 size={24} color={cores.textoDestaque} />
                <Text style={[secundario, { flex: 1 }]}>
                  O NoPonto ainda está em beta e libera até 3 contas
                  novas por dia neste aparelho. Esse limite é só deste
                  aparelho, não um limite geral para todo mundo, e o de
                  hoje já foi atingido aqui.
                </Text>
              </View>
              <Text style={secundario}>
                Sua solicitação para aprovar a conta foi enviada. Aguarde a
                aprovação e tente entrar depois com o login e a senha que
                você acabou de criar.
              </Text>
              <Text style={secundario}>
                Enquanto isso, você não está conectado, mas pode continuar
                usando o app normalmente sem conta.
              </Text>
            </>
          ) : painel === "criar" || painel === "entrar" ? (
            <>
              <View
                style={{
                  flexDirection: "row",
                  gap: 10,
                  alignItems: "flex-start",
                }}
              >
                {painel === "criar" ? (
                  <UserRoundPlus size={24} color={cores.textoDestaque} />
                ) : (
                  <LogIn size={24} color={cores.textoDestaque} />
                )}
                <Text style={[secundario, { flex: 1 }]}>
                  {painel === "criar"
                    ? "O login é privado e serve só para entrar. O nome de exibição é como você aparece para outras pessoas. Não pedimos e-mail, nome ou telefone. Ao criar, você recebe um código de recuperação para guardar."
                    : "Use seu login e a senha da sua conta. Não pedimos e-mail."}
                </Text>
              </View>
              {campoNick}
              {painel === "criar" ? (
                <>
                  {campoNomeExibicao}
                </>
              ) : null}
              <CampoConta
                label="Senha"
                senha
                mostrarSenha={mostrarSenha}
                onAlternarSenha={() => setMostrarSenha((valor) => !valor)}
                inputRef={senhaRef}
                value={senha}
                maxLength={SENHA_MAXIMA}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={
                  painel === "criar" ? "new-password" : "current-password"
                }
                textContentType={painel === "criar" ? "newPassword" : "password"}
                returnKeyType={painel === "criar" ? "next" : "done"}
                placeholder="Digite sua senha"
                ajuda={
                  painel === "criar"
                    ? "Pelo menos 10 caracteres. Uma frase que só você sabe funciona bem."
                    : undefined
                }
                erro={erros.senha}
                editable={!ocupado}
                onChangeText={trocarSenha}
                onSubmitEditing={() => {
                  if (painel === "criar") confirmacaoRef.current?.focus();
                  else void enviarConta();
                }}
              />
              {painel === "criar" ? (
                <>
                  <MedidorForcaSenha senha={senha} nick={nick} />
                  <CampoConta
                    label="Repita a senha"
                    senha
                    mostrarSenha={mostrarConfirmacao}
                    onAlternarSenha={() =>
                      setMostrarConfirmacao((valor) => !valor)
                    }
                    inputRef={confirmacaoRef}
                    value={confirmacao}
                    maxLength={SENHA_MAXIMA}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    returnKeyType="done"
                    placeholder="Digite a senha de novo"
                    erro={erros.confirmacao}
                    editable={!ocupado}
                    onChangeText={trocarConfirmacao}
                    onSubmitEditing={() => void enviarConta()}
                  />
                  <Text style={secundario}>
                    Sem e-mail, o código de recuperação é o único jeito de
                    voltar se você esquecer a senha. Guarde o código fora do
                    celular.
                  </Text>
                </>
              ) : (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Esqueci minha senha"
                  onPress={() => abrirPainel("recuperar")}
                  android_ripple={{
                    color: "rgba(127,127,127,.14)",
                    borderless: true,
                  }}
                  style={{
                    alignSelf: "flex-start",
                    minHeight: 44,
                    paddingHorizontal: 6,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: cores.textoDestaque,
                      fontSize: 15,
                      fontWeight: "800",
                    }}
                  >
                    Esqueci minha senha
                  </Text>
                </PressablePadrao>
              )}
            </>
          ) : painel === "nomeExibicao" ? (
            <>
              <Text style={secundario}>
                O nome de exibição é público e aparece para outras
                pessoas, por exemplo em avaliações. Seu login continua
                privado e não aparece para ninguém.
              </Text>
              {campoNomeExibicao}
            </>
          ) : painel === "recuperar" ? (
            <>
              <Text style={secundario}>
                Digite seu login, o código de recuperação que você guardou e uma
                nova senha. O código usado deixa de valer e você recebe um
                novo para guardar.
              </Text>
              {campoNick}
              {campoCodigo("Código de recuperação", () =>
                novaSenhaRef.current?.focus(),
              )}
              {camposNovaSenha(nick)}
            </>
          ) : painel === "codigo" && codigoGerado ? (
            <>
              <Text style={secundario}>
                {codigoGerado.origem === "criar"
                  ? "Sua conta foi criada. Este código aparece uma única vez e é o único jeito de recuperar a conta se você esquecer a senha."
                  : codigoGerado.origem === "entrar"
                    ? "Você entrou. Este é seu código de recuperação, gerado agora: ele aparece uma única vez e é o único jeito de recuperar a conta se você esquecer a senha."
                    : codigoGerado.origem === "recuperar" ||
                        codigoGerado.origem === "trocarSenha"
                      ? "Senha trocada. Este é seu novo código de segurança; o anterior não vale mais. Ele aparece uma única vez."
                      : "Este é seu código de segurança. Ele aparece uma única vez."}
              </Text>
              <View
                style={{
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderStyle: "dashed",
                  borderColor: cores.textoDestaque,
                  backgroundColor: escuro
                    ? "rgba(255,193,7,.08)"
                    : "#FFF7D6",
                  paddingVertical: 18,
                  paddingHorizontal: 12,
                  alignItems: "center",
                }}
              >
                <Text
                  selectable
                  accessibilityLabel={`Código de recuperação ${codigoGerado.codigo}`}
                  style={{
                    color: cores.textoPrimario,
                    fontSize: 21,
                    fontWeight: "800",
                    letterSpacing: 1,
                    textAlign: "center",
                    fontFamily: "monospace",
                  }}
                >
                  {codigoGerado.codigo}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <BotaoConta variante="secundario" onPress={copiarCodigo}>
                  Copiar código
                </BotaoConta>
                <BotaoConta variante="secundario" onPress={compartilharCodigo}>
                  Compartilhar
                </BotaoConta>
              </View>
              {!!avisoCodigo && (
                <View
                  accessibilityLiveRegion="polite"
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <Copy size={17} color={cores.sucesso} />
                  <Text style={[secundario, { flex: 1 }]}>{avisoCodigo}</Text>
                </View>
              )}
              <Text style={secundario}>
                Guarde fora do celular, por exemplo em um gerenciador de senhas
                ou anotado em casa. Quem tiver este código pode recuperar sua
                conta, então não compartilhe com outras pessoas.
              </Text>
              <PressablePadrao
                accessibilityRole="checkbox"
                accessibilityLabel="Guardei meu código de recuperação"
                accessibilityState={{ checked: confirmouCodigo }}
                onPress={() => {
                  setConfirmouCodigo((valor) => !valor);
                  setErroFormulario("");
                }}
                android_ripple={{ color: "rgba(127,127,127,.14)" }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 54,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  backgroundColor: cores.fundoInput,
                  borderWidth: 1,
                  borderColor: confirmouCodigo
                    ? cores.textoDestaque
                    : cores.bordaSuave,
                }}
              >
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: confirmouCodigo ? "#FFC107" : "transparent",
                    borderWidth: confirmouCodigo ? 0 : 1.5,
                    borderColor: cores.textoSecundario,
                  }}
                >
                  {confirmouCodigo ? (
                    <Check size={18} color="#302600" />
                  ) : null}
                </View>
                <Text style={[texto, { flex: 1, fontWeight: "700" }]}>
                  Guardei meu código de recuperação
                </Text>
              </PressablePadrao>
            </>
          ) : painel === "regenerar" ? (
            <>
              <Text style={secundario}>
                {apagarSemCodigo
                  ? "Sua conta ainda não tem código de segurança. Crie o primeiro código agora com sua senha atual, guarde o código e depois volte para apagar a conta com a senha e o código."
                  : "Sua conta ainda não tem código de segurança. Crie o primeiro código agora com sua senha atual, guarde o código e depois volte para trocar a senha com a senha atual, o código e a nova senha."}
              </Text>
              {campoSenhaAtual(
                () =>
                  void regenerarCodigo(
                    apagarSemCodigo
                      ? "apagar"
                      : trocarSenhaSemCodigo
                        ? "trocarSenha"
                        : undefined,
                  ),
              )}
            </>
          ) : painel === "trocarSenha" ? (
            <>
              <Text style={secundario}>
                Digite a senha atual, seu código de segurança e a nova
                senha. Ao trocar, o código usado deixa de valer e você
                recebe um código novo para guardar. As sessões dos outros
                aparelhos serão encerradas; este aparelho continua
                conectado.
              </Text>
              {campoSenhaAtual(() => codigoRef.current?.focus())}
              {campoCodigo("Código de segurança", () =>
                novaSenhaRef.current?.focus(),
              )}
              {camposNovaSenha(sessao?.nick ?? "")}
              {trocarSenhaSemCodigo ? (
                <View
                  style={{
                    gap: 10,
                    borderRadius: 14,
                    padding: 12,
                    backgroundColor: escuro
                      ? "rgba(255,193,7,.10)"
                      : "#FFF7D6",
                    borderWidth: 1,
                    borderColor: escuro ? "rgba(255,193,7,.28)" : "#F2D675",
                  }}
                >
                  <Text style={secundario}>
                    Sua conta ainda não tem código de segurança. Crie o
                    primeiro código com sua senha atual, guarde e depois
                    volte aqui para trocar a senha.
                  </Text>
                  <View style={{ flexDirection: "row" }}>
                    <BotaoConta onPress={() => abrirPainel("regenerar")}>
                      Criar meu primeiro código
                    </BotaoConta>
                  </View>
                </View>
              ) : (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Ainda não tenho código de segurança"
                  onPress={() => {
                    setTrocarSenhaSemCodigo(true);
                    abrirPainel("regenerar");
                  }}
                  android_ripple={{
                    color: "rgba(127,127,127,.14)",
                    borderless: true,
                  }}
                  style={{
                    alignSelf: "flex-start",
                    minHeight: 44,
                    paddingHorizontal: 6,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: cores.textoDestaque,
                      fontSize: 15,
                      fontWeight: "800",
                    }}
                  >
                    Ainda não tenho código
                  </Text>
                </PressablePadrao>
              )}
            </>
          ) : painel === "sair" ? (
            <>
              <LogOut size={30} color={cores.textoDestaque} />
              <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
                {sessao?.nomeExibicao
                  ? `Sair de @${sessao.nomeExibicao}?`
                  : "Sair da conta?"}
              </Text>
              <Text style={secundario}>
                A conta continua existindo e você pode entrar de novo com seu
                login e senha. Os favoritos continuam neste aparelho e sincronizados
                na conta; métricas e perfil local também não são apagados.
              </Text>
            </>
          ) : (
            <>
              <View
                style={{
                  flexDirection: "row",
                  gap: 10,
                  borderRadius: 14,
                  padding: 12,
                  backgroundColor: escuro ? "rgba(248,113,113,.14)" : "#FDECEC",
                  borderWidth: 1,
                  borderColor: cores.perigo,
                }}
              >
                <TriangleAlert size={22} color={cores.perigo} />
                <Text style={[secundario, { flex: 1 }]}>
                  Apagar a conta é definitivo. Você perde o acesso à conta
                  {sessao?.nomeExibicao
                    ? ` @${sessao.nomeExibicao}`
                    : ""}
                  , os favoritos sincronizados e não dá para desfazer.
                </Text>
              </View>
              <Text style={secundario}>
                Para confirmar, digite a senha atual e o código de
                recuperação. Favoritos e métricas guardados só neste aparelho
                continuam aqui.
              </Text>
              {campoSenhaAtual(() => codigoRef.current?.focus())}
              {campoCodigo("Código de recuperação", () => void apagarConta())}
              {apagarSemCodigo ? (
                <View
                  style={{
                    gap: 10,
                    borderRadius: 14,
                    padding: 12,
                    backgroundColor: escuro
                      ? "rgba(255,193,7,.10)"
                      : "#FFF7D6",
                    borderWidth: 1,
                    borderColor: escuro ? "rgba(255,193,7,.28)" : "#F2D675",
                  }}
                >
                  <Text style={secundario}>
                    Sua conta ainda não tem código de segurança. Crie o
                    primeiro código, guarde e depois volte para apagar com a
                    senha e o código.
                  </Text>
                  <View style={{ flexDirection: "row" }}>
                    <BotaoConta onPress={() => abrirPainel("regenerar")}>
                      Criar meu primeiro código
                    </BotaoConta>
                  </View>
                </View>
              ) : (
                <PressablePadrao
                  accessibilityRole="button"
                  accessibilityLabel="Ainda não tenho código de recuperação"
                  onPress={() => {
                    setApagarSemCodigo(true);
                    abrirPainel("regenerar");
                  }}
                  android_ripple={{
                    color: "rgba(127,127,127,.14)",
                    borderless: true,
                  }}
                  style={{
                    alignSelf: "flex-start",
                    minHeight: 44,
                    paddingHorizontal: 6,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: cores.textoDestaque,
                      fontSize: 15,
                      fontWeight: "800",
                    }}
                  >
                    Ainda não tenho código
                  </Text>
                </PressablePadrao>
              )}
            </>
          )}

          {!!erroFormulario && (
            <View
              accessibilityRole="alert"
              style={{
                borderRadius: 14,
                padding: 12,
                backgroundColor: escuro ? "rgba(248,113,113,.14)" : "#FDECEC",
                borderWidth: 1,
                borderColor: cores.perigo,
              }}
            >
              <Text style={{ color: cores.perigo, lineHeight: 21 }}>
                {erroFormulario}
              </Text>
            </View>
          )}
          {painel === "apagar" ? (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Trash2 size={18} color={cores.perigo} />
              <Text style={[secundario, { flex: 1, fontSize: 13 }]}>
                Só apague se tiver certeza. O NoPonto continua funcionando sem
                conta.
              </Text>
            </View>
          ) : null}
        </PainelDemo>
      )}
    </>
  );
}

// Sair da conta no fim da tela de Perfil: mesmo logout e mesma
// confirmacao das Configuracoes da conta, sem duplicar regra. Sem
// sessao, nao aparece nada. Ao sair, avisa o resto do Perfil para
// reler a sessao na hora (card publico e acesso as configuracoes).
export function SairContaPerfil() {
  const { cores, texto, secundario } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const lock = useRef(false);

  const reler = useCallback(() => {
    let ativo = true;
    void contaSessaoAparelho
      .restaurar()
      .then((resultado) => {
        if (ativo) setSessao(resultado.sessao);
      })
      .catch(() => {
        if (ativo) setSessao(null);
      });
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => reler(), [reler]);
  useEffect(() => assinarMudancaSessaoConta(() => reler()), [reler]);
  useFocusEffect(
    useCallback(() => {
      reler();
    }, [reler]),
  );

  if (!sessao) return null;

  const sair = async () => {
    if (lock.current) return;
    lock.current = true;
    setOcupado(true);
    setErro("");
    try {
      const resultado = await contaSessaoAparelho.sair(sessao);
      sincronizadorFavoritos.desconectar();
      setSessao(null);
      setConfirmando(false);
      avisarMudancaSessaoConta();
      mostrarToast({
        tipo: "sucesso",
        titulo: resultado.revogouNoServidor
          ? "Você saiu da conta neste aparelho."
          : "Você saiu neste aparelho.",
        descricao: resultado.revogouNoServidor
          ? undefined
          : "O servidor não confirmou o encerramento da sessão agora.",
      });
      hapticConfirmacao();
    } catch {
      setErro(
        "Não foi possível apagar a sessão guardada neste aparelho. Tente sair de novo.",
      );
    } finally {
      lock.current = false;
      setOcupado(false);
    }
  };

  return (
    <>
      <PressablePadrao
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
        onPress={() => {
          setErro("");
          setConfirmando(true);
        }}
        android_ripple={{ color: "rgba(180,35,50,.12)" }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          minHeight: 54,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: cores.bordaSuave,
          backgroundColor: cores.fundoCard,
          paddingHorizontal: 14,
        }}
      >
        <LogOut size={20} color={cores.perigo} />
        <Text
          style={{ color: cores.perigo, fontSize: 15, fontWeight: "800" }}
        >
          Sair da conta
        </Text>
      </PressablePadrao>
      {confirmando && (
        <PainelDemo
          titulo="Sair da conta?"
          onFechar={() => {
            if (!lock.current) setConfirmando(false);
          }}
          rodape={
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row" }}>
                <BotaoConta ocupado={ocupado} onPress={() => void sair()}>
                  {ocupado ? "Saindo…" : "Sair da conta"}
                </BotaoConta>
              </View>
              <View style={{ flexDirection: "row" }}>
                <BotaoConta
                  variante="secundario"
                  disabled={ocupado}
                  onPress={() => setConfirmando(false)}
                >
                  Cancelar
                </BotaoConta>
              </View>
            </View>
          }
        >
          <LogOut size={30} color={cores.textoDestaque} />
          <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
            {sessao.nomeExibicao
              ? `Sair de @${sessao.nomeExibicao}?`
              : "Sair da conta?"}
          </Text>
          <Text style={secundario}>
            A conta continua existindo e você pode entrar de novo com seu
            login e senha. Os favoritos continuam neste aparelho e
            sincronizados na conta; métricas e perfil local também não
            são apagados.
          </Text>
          {!!erro && (
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, lineHeight: 21 }}
            >
              {erro}
            </Text>
          )}
        </PainelDemo>
      )}
    </>
  );
}
