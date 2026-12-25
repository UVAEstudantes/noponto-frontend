import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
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
  validarNick,
  validarSenha,
} from "@/src/services/contaValidacao";
import { hapticConfirmacao } from "@/src/utils/haptics";

type PainelConta = "criar" | "entrar" | "sair" | "apagar" | null;
type ErrosCampos = {
  nick?: string;
  senha?: string;
  confirmacao?: string;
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
      onPress={onPress}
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

function AvisoDadosLocais() {
  const { cores, secundario, escuro } = useVisualDemo();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        borderRadius: 14,
        padding: 12,
        backgroundColor: escuro ? "rgba(255,193,7,.10)" : "#FFF7D6",
        borderWidth: 1,
        borderColor: escuro ? "rgba(255,193,7,.28)" : "#F2D675",
      }}
    >
      <KeyRound size={20} color={cores.textoDestaque} />
      <Text style={[secundario, { flex: 1, fontSize: 13, lineHeight: 19 }]}>
        Nesta etapa, favoritos e métricas continuam só neste aparelho, com ou
        sem conta. Se você trocar de celular, desinstalar o app ou limpar os
        dados, eles se perdem.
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

export default function ContaPerfil() {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [naoConfirmada, setNaoConfirmada] = useState(false);
  const [erroLeitura, setErroLeitura] = useState("");
  const [feedback, setFeedback] = useState("");
  const [painel, setPainel] = useState<PainelConta>(null);
  const [nick, setNick] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [erros, setErros] = useState<ErrosCampos>({});
  const [erroFormulario, setErroFormulario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const lock = useRef(false);
  const senhaRef = useRef<TextInput>(null);
  const confirmacaoRef = useRef<TextInput>(null);

  const restaurar = async () => {
    setCarregando(true);
    setErroLeitura("");
    try {
      const resultado = await contaSessaoAparelho.restaurar();
      setSessao(resultado.sessao);
      setNaoConfirmada(resultado.naoConfirmada);
      if (resultado.expirou) {
        setFeedback(
          "Sua sessão expirou. Entre de novo para continuar conectado.",
        );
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

  useEffect(() => {
    void restaurar();
    // Restaura uma vez ao abrir o Perfil; tentar de novo é ação da tela.
  }, []);

  const limparSenhas = () => {
    setSenha("");
    setConfirmacao("");
    setMostrarSenha(false);
    setMostrarConfirmacao(false);
  };

  const abrirPainel = (proximo: Exclude<PainelConta, null>) => {
    setFeedback("");
    setErroFormulario("");
    setErros({});
    limparSenhas();
    if (proximo === "criar" || proximo === "entrar") {
      setNick((atual) => normalizarNick(atual));
    }
    setPainel(proximo);
  };

  const fecharPainel = () => {
    if (lock.current) return;
    setPainel(null);
    setErroFormulario("");
    setErros({});
    limparSenhas();
  };

  const trocarNick = (valor: string) => {
    setNick(
      valor.replace(/\s/g, "").replace(/^@+/, "").toLocaleLowerCase("pt-BR"),
    );
    setErros((atual) => ({ ...atual, nick: undefined }));
    setErroFormulario("");
  };

  const trocarSenha = (valor: string) => {
    setSenha(valor);
    setErros((atual) => ({
      ...atual,
      senha: undefined,
      confirmacao: undefined,
    }));
    setErroFormulario("");
  };

  const trocarConfirmacao = (valor: string) => {
    setConfirmacao(valor);
    setErros((atual) => ({ ...atual, confirmacao: undefined }));
    setErroFormulario("");
  };

  const validarFormulario = (): boolean => {
    if (painel !== "criar" && painel !== "entrar" && painel !== "apagar") {
      return true;
    }
    const proximos: ErrosCampos = {};
    if (painel !== "apagar") {
      const erroNick = validarNick(nick, { criacao: painel === "criar" });
      if (erroNick) proximos.nick = erroNick;
    }
    const erroSenha = validarSenha(senha, {
      criacao: painel === "criar",
      nick,
    });
    if (erroSenha) proximos.senha = erroSenha;
    if (painel === "criar" && !proximos.senha && confirmacao !== senha) {
      proximos.confirmacao = "As senhas não são iguais. Confira as duas.";
    }
    setErros(proximos);
    return Object.keys(proximos).length === 0;
  };

  const enviarConta = async () => {
    if ((painel !== "criar" && painel !== "entrar") || lock.current) return;
    if (!validarFormulario()) return;
    const acao = painel;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const novaSessao =
        acao === "criar"
          ? await contaSessaoAparelho.criar(nick, senha)
          : await contaSessaoAparelho.entrar(nick, senha);
      setSessao(novaSessao);
      setNaoConfirmada(false);
      setPainel(null);
      limparSenhas();
      setFeedback(
        acao === "criar"
          ? `Conta criada. Você entrou como @${novaSessao.nick}.`
          : `Você entrou como @${novaSessao.nick}.`,
      );
      hapticConfirmacao();
    } catch (erro) {
      if (
        erro instanceof ErroConta &&
        erro.codigo === "sessao_nao_guardada" &&
        acao === "criar"
      ) {
        setPainel("entrar");
        limparSenhas();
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

  const sair = async () => {
    if (!sessao || lock.current) return;
    lock.current = true;
    setOcupado(true);
    setErroFormulario("");
    try {
      const resultado = await contaSessaoAparelho.sair(sessao);
      setSessao(null);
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
      await contaSessaoAparelho.apagarConta(sessao, senha);
      setSessao(null);
      setNaoConfirmada(false);
      setPainel(null);
      limparSenhas();
      setFeedback(
        "Sua conta foi apagada. Você pode continuar usando o NoPonto sem conta.",
      );
      hapticConfirmacao();
    } catch (erro) {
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

  const tituloPainel =
    painel === "criar"
      ? "Criar conta"
      : painel === "entrar"
        ? "Entrar na conta"
        : painel === "sair"
          ? "Sair da conta?"
          : "Apagar conta";

  return (
    <>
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
              Conta NoPonto
            </Text>
            <Text style={secundario}>
              Opcional · só nick e senha, sem e-mail
            </Text>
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
              <BotaoConta
                variante="secundario"
                onPress={() => void restaurar()}
              >
                Tentar novamente
              </BotaoConta>
            </View>
          </View>
        ) : sessao ? (
          <>
            <View style={{ gap: 4 }}>
              <Text style={[texto, { fontSize: 17, fontWeight: "800" }]}>
                Você entrou como @{sessao.nick}
              </Text>
              {dataCriacao(sessao.criadoEm) ? (
                <Text style={secundario}>
                  Conta criada em {dataCriacao(sessao.criadoEm)}.
                </Text>
              ) : null}
              {naoConfirmada ? (
                <Text style={secundario}>
                  Não foi possível confirmar a sessão agora. Você continua
                  conectado neste aparelho.
                </Text>
              ) : null}
            </View>
            <AvisoDadosLocais />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <BotaoConta
                variante="secundario"
                onPress={() => abrirPainel("sair")}
              >
                Sair
              </BotaoConta>
              <BotaoConta
                variante="perigo"
                onPress={() => abrirPainel("apagar")}
              >
                Apagar conta
              </BotaoConta>
            </View>
          </>
        ) : (
          <>
            <Text style={secundario}>
              Você pode usar o NoPonto sem conta. Criar uma conta só guarda seu
              nick e sua senha para você entrar neste e em outros aparelhos.
            </Text>
            <AvisoDadosLocais />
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
          </>
        )}
      </View>

      {painel && (
        <PainelDemo
          titulo={tituloPainel}
          onFechar={fecharPainel}
          rodape={
            <View style={{ gap: 8 }}>
              {painel === "criar" || painel === "entrar" ? (
                <View style={{ flexDirection: "row" }}>
                  <BotaoConta
                    ocupado={ocupado}
                    onPress={() => void enviarConta()}
                  >
                    {ocupado
                      ? painel === "criar"
                        ? "Criando conta…"
                        : "Entrando…"
                      : painel === "criar"
                        ? "Criar conta"
                        : "Entrar"}
                  </BotaoConta>
                </View>
              ) : painel === "sair" ? (
                <View style={{ flexDirection: "row" }}>
                  <BotaoConta ocupado={ocupado} onPress={() => void sair()}>
                    {ocupado ? "Saindo…" : "Sair da conta"}
                  </BotaoConta>
                </View>
              ) : (
                <View style={{ flexDirection: "row" }}>
                  <BotaoConta
                    variante="perigo"
                    ocupado={ocupado}
                    onPress={() => void apagarConta()}
                  >
                    {ocupado ? "Apagando conta…" : "Apagar minha conta"}
                  </BotaoConta>
                </View>
              )}
              <View style={{ flexDirection: "row" }}>
                <BotaoConta
                  variante="secundario"
                  disabled={ocupado}
                  onPress={fecharPainel}
                >
                  Cancelar
                </BotaoConta>
              </View>
            </View>
          }
        >
          {painel === "criar" || painel === "entrar" ? (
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
                    ? "Escolha um nick que você não se importe de mostrar. Não pedimos e-mail, nome ou telefone."
                    : "Use o nick e a senha da sua conta. Não pedimos e-mail."}
                </Text>
              </View>
              <CampoConta
                label="Nick"
                prefixo="@"
                value={nick}
                // Um caractere a mais para colar "@nick" sem perder o fim.
                maxLength={NICK_MAXIMO + 1}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                returnKeyType="next"
                placeholder="seu_nick"
                ajuda="De 3 a 20 caracteres: letras sem acento, números e _."
                erro={erros.nick}
                editable={!ocupado}
                onChangeText={trocarNick}
                onBlur={() => {
                  if (nick) {
                    const erro = validarNick(nick, {
                      criacao: painel === "criar",
                    });
                    setErros((atual) => ({
                      ...atual,
                      nick: erro ?? undefined,
                    }));
                  }
                }}
                onSubmitEditing={() => senhaRef.current?.focus()}
              />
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
                textContentType={
                  painel === "criar" ? "newPassword" : "password"
                }
                returnKeyType={painel === "criar" ? "next" : "done"}
                placeholder="Digite sua senha"
                erro={erros.senha}
                editable={!ocupado}
                onChangeText={trocarSenha}
                onBlur={() => {
                  if (senha) {
                    const erro = validarSenha(senha, {
                      criacao: painel === "criar",
                      nick,
                    });
                    setErros((atual) => ({
                      ...atual,
                      senha: erro ?? undefined,
                    }));
                  }
                }}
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
                    Guarde bem a senha. Nesta etapa ainda não há recuperação: se
                    você esquecer, não conseguimos devolver o acesso à conta.
                  </Text>
                </>
              ) : null}
            </>
          ) : painel === "sair" ? (
            <>
              <LogOut size={30} color={cores.textoDestaque} />
              <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
                Sair de @{sessao?.nick}?
              </Text>
              <Text style={secundario}>
                A conta continua existindo e você pode entrar de novo com nick e
                senha. Favoritos, métricas e perfil local deste aparelho não são
                apagados ao sair.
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
                  Apagar a conta é definitivo. Você perde o acesso a @
                  {sessao?.nick} e não dá para desfazer.
                </Text>
              </View>
              <Text style={secundario}>
                Favoritos, métricas e perfil local guardados só neste aparelho
                continuam aqui. Para confirmar, digite a senha atual da conta.
              </Text>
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
                returnKeyType="done"
                placeholder="Digite sua senha atual"
                erro={erros.senha}
                editable={!ocupado}
                onChangeText={trocarSenha}
                onSubmitEditing={() => void apagarConta()}
              />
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
            <View
              style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
            >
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
