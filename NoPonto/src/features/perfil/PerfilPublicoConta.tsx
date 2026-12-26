import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Eye, Instagram, Lock } from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import {
  BotaoDemo,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import CheckSelecao from "@/src/components/ui/CheckSelecao";
import Interruptor from "@/src/components/ui/Interruptor";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Segmentado from "@/src/components/ui/Segmentado";
import Skeleton from "@/src/components/ui/Skeleton";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import type { SessaoConta } from "@/src/services/contaSessao";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import {
  CORES_AVATAR,
  ErroPerfilPublico,
  normalizarInstagram,
  OPCOES_AVATAR,
  PERFIL_PUBLICO_PADRAO,
  perfilPublicoApi,
  validarPerfilPublico,
  type PerfilPublicoConta as PerfilPublico,
} from "@/src/services/perfilPublico";
import { hapticConfirmacao } from "@/src/utils/haptics";

// Editor do perfil que outras pessoas veem. Nasce privado; público
// exige nome de perfil. Instagram é opcional e só aparece no perfil
// público. A prévia é o mesmo avatar do comentário, nos dois temas.

function CampoPerfil({
  label,
  ajuda,
  erro,
  prefixo,
  ...props
}: React.ComponentProps<typeof TextInput> & {
  label: string;
  ajuda?: string;
  erro?: string;
  prefixo?: string;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const [focado, setFocado] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[texto, { fontWeight: "700" }]}>{label}</Text>
      <View
        style={{
          minHeight: 54,
          borderRadius: 14,
          borderWidth: focado || erro ? 1.5 : 1,
          borderColor: erro
            ? cores.perigo
            : focado
              ? cores.textoDestaque
              : cores.borda,
          backgroundColor: cores.fundoInput,
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: prefixo ? 14 : 0,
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
          accessibilityLabel={label}
          accessibilityHint={erro ?? ajuda}
          placeholderTextColor={cores.textoSecundario}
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

export default function PerfilPublicoConta() {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [perfil, setPerfil] = useState<PerfilPublico>(PERFIL_PUBLICO_PADRAO);
  const [salvo, setSalvo] = useState<PerfilPublico>(PERFIL_PUBLICO_PADRAO);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [leitura, setLeitura] = useState(0);
  const lock = useRef(false);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");
    void (async () => {
      const resultado = await contaSessaoAparelho
        .restaurar()
        .catch(() => null);
      if (!ativo) return;
      const atual = resultado?.sessao ?? null;
      setSessao(atual);
      if (!atual) {
        setCarregando(false);
        return;
      }
      try {
        const remoto = await perfilPublicoApi.obter(atual.token);
        if (!ativo) return;
        const comNome = {
          ...remoto,
          nomePerfil: remoto.nomePerfil || atual.nomeExibicao || "",
        };
        setPerfil(comNome);
        setSalvo(comNome);
      } catch (falha) {
        if (ativo) {
          setErro(
            falha instanceof ErroPerfilPublico
              ? falha.message
              : "Não foi possível carregar seu perfil agora.",
          );
        }
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [leitura]);

  const alterado = JSON.stringify(perfil) !== JSON.stringify(salvo);

  const salvar = async () => {
    if (!sessao || lock.current) return;
    const invalido = validarPerfilPublico(perfil);
    if (invalido) {
      setErro(invalido);
      mostrarToast({ tipo: "erro", titulo: "Confira seu perfil", descricao: invalido });
      return;
    }
    lock.current = true;
    setSalvando(true);
    setErro("");
    Keyboard.dismiss();
    try {
      const confirmado = await perfilPublicoApi.salvar(sessao.token, perfil);
      setPerfil(confirmado);
      setSalvo(confirmado);
      mostrarToast({
        tipo: "sucesso",
        titulo: confirmado.publico
          ? "Perfil público salvo"
          : "Perfil privado salvo",
        descricao: confirmado.publico
          ? `Outras pessoas já veem o perfil ${confirmado.nomePerfil}.`
          : "Só você vê suas informações.",
      });
      hapticConfirmacao();
    } catch (falha) {
      const mensagem =
        falha instanceof ErroPerfilPublico
          ? falha.message
          : "Não foi possível salvar seu perfil agora. Tente de novo em instantes.";
      setErro(mensagem);
      mostrarToast({ tipo: "erro", titulo: "Perfil não salvo", descricao: mensagem });
    } finally {
      lock.current = false;
      setSalvando(false);
    }
  };

  if (carregando) {
    return (
      <View style={card} accessibilityLabel="Carregando seu perfil público">
        <Skeleton style={{ width: "52%", height: 18, borderRadius: 6 }} />
        <Skeleton style={{ width: "84%", height: 13, borderRadius: 6 }} />
        <Text style={secundario}>Carregando seu perfil…</Text>
      </View>
    );
  }

  if (!sessao) {
    return (
      <View style={card}>
        <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
          Seu perfil no NoPonto
        </Text>
        <Text style={secundario}>
          Com uma conta você escolhe avatar, nome de perfil e se ele é
          público ou privado. Sem conta, nada seu aparece para outras
          pessoas.
        </Text>
        <BotaoDemo onPress={() => router.navigate("/configuracao")}>
          Criar conta ou entrar
        </BotaoDemo>
      </View>
    );
  }

  return (
    <View style={card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <AvatarUsuario
          nome={perfil.nomePerfil || sessao.nomeExibicao || "voce"}
          avatarTipo={perfil.avatarTipo}
          avatarCor={perfil.avatarCor}
          avatarOpcao={perfil.avatarOpcao}
          tamanho={72}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[texto, { fontSize: 20, fontWeight: "800" }]}>
            {perfil.nomePerfil ? `@${perfil.nomePerfil}` : "Seu perfil"}
          </Text>
          <Text style={secundario}>
            {perfil.publico
              ? "Público: outras pessoas veem avatar, nome e o que você colocar aqui."
              : "Privado: outras pessoas veem só avatar e nome nos comentários."}
          </Text>
        </View>
      </View>

      <PressablePadrao
        accessibilityRole="switch"
        accessibilityLabel="Perfil público"
        accessibilityHint={
          perfil.publico
            ? "Toque para deixar privado"
            : "Toque para deixar público. Precisa de um nome de perfil."
        }
        accessibilityState={{ checked: perfil.publico }}
        onPress={() =>
          setPerfil((atual) => ({ ...atual, publico: !atual.publico }))
        }
        android_ripple={{ color: "rgba(127,127,127,.14)" }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight: 60,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 10,
          backgroundColor: perfil.publico
            ? escuro
              ? "rgba(255,193,7,.12)"
              : "#FFF7D6"
            : cores.fundoInput,
          borderWidth: 1,
          borderColor: perfil.publico
            ? escuro
              ? "rgba(255,193,7,.35)"
              : "#F2D675"
            : cores.bordaSuave,
        }}
      >
        {perfil.publico ? (
          <Eye size={23} color={cores.textoDestaque} />
        ) : (
          <Lock size={23} color={cores.textoSecundario} />
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[texto, { fontWeight: "800" }]}>
            {perfil.publico ? "Perfil público" : "Perfil privado"}
          </Text>
          <Text style={[secundario, { fontSize: 13, lineHeight: 17 }]}>
            {perfil.publico
              ? "Quem tocar no seu @ vê suas informações públicas."
              : "Padrão do NoPonto. Ligue só se quiser aparecer."}
          </Text>
        </View>
        <Interruptor
          valor={perfil.publico}
          rotulo="Perfil público"
          somenteVisual
        />
      </PressablePadrao>

      <CampoPerfil
        label={perfil.publico ? "Nome de perfil (obrigatório)" : "Nome de perfil"}
        prefixo="@"
        value={perfil.nomePerfil}
        maxLength={41}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="next"
        placeholder="como_voce_aparece"
        ajuda="É o nome do seu perfil público, de 2 a 40 caracteres. Diferente do seu login, que continua privado."
        editable={!salvando}
        onChangeText={(nomePerfil) =>
          setPerfil((atual) => ({
            ...atual,
            nomePerfil: nomePerfil.replace(/^@+/, ""),
          }))
        }
      />
      <CampoPerfil
        label="Instagram (opcional)"
        prefixo="@"
        value={perfil.instagram}
        maxLength={31}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="done"
        placeholder="seu.instagram"
        ajuda="Só aparece se o perfil estiver público. Deixe vazio para não mostrar."
        editable={!salvando}
        onChangeText={(instagram) =>
          setPerfil((atual) => ({
            ...atual,
            instagram: normalizarInstagram(instagram),
          }))
        }
        onSubmitEditing={() => void salvar()}
      />
      {perfil.instagram ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Instagram size={17} color={cores.textoDestaque} />
          <Text style={[secundario, { fontSize: 13 }]}>
            No perfil público aparece como @{perfil.instagram}.
          </Text>
        </View>
      ) : null}

      <Text style={[texto, { fontWeight: "800" }]}>Avatar</Text>
      <Segmentado
        rotuloGrupo="Tipo de avatar"
        opcoes={[
          { valor: "iniciais", rotulo: "Iniciais" },
          { valor: "opcao", rotulo: "Carinha NoPonto" },
        ]}
        valor={perfil.avatarTipo}
        aoEscolher={(avatarTipo) =>
          setPerfil((atual) => ({ ...atual, avatarTipo }))
        }
      />
      {perfil.avatarTipo === "opcao" ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Carinha do avatar"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
        >
          {OPCOES_AVATAR.map((opcao) => {
            const escolhida = perfil.avatarOpcao === opcao.id;
            return (
              <PressablePadrao
                key={opcao.id}
                accessibilityRole="radio"
                accessibilityLabel={opcao.rotulo}
                accessibilityState={{ selected: escolhida }}
                onPress={() =>
                  setPerfil((atual) => ({ ...atual, avatarOpcao: opcao.id }))
                }
                android_ripple={{ color: "rgba(127,127,127,.16)", borderless: true }}
                style={{
                  borderRadius: 999,
                  padding: 3,
                  borderWidth: escolhida ? 3 : 1,
                  borderColor: escolhida ? cores.textoDestaque : cores.bordaSuave,
                }}
              >
                <AvatarUsuario
                  nome={perfil.nomePerfil || "voce"}
                  avatarTipo="opcao"
                  avatarCor={perfil.avatarCor}
                  avatarOpcao={opcao.id}
                  tamanho={56}
                />
              </PressablePadrao>
            );
          })}
        </View>
      ) : null}
      <Text style={[texto, { fontWeight: "700" }]}>Cor de fundo do avatar</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Cor de fundo do avatar"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {CORES_AVATAR.map((cor, indice) => (
          <PressablePadrao
            key={cor}
            accessibilityRole="radio"
            accessibilityLabel={`Cor do avatar ${indice + 1}`}
            accessibilityState={{ selected: perfil.avatarCor === cor }}
            onPress={() => setPerfil((atual) => ({ ...atual, avatarCor: cor }))}
            android_ripple={{ color: "#FFFFFF50", borderless: true }}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: cor,
              borderWidth: perfil.avatarCor === cor ? 3 : 0,
              borderColor: cores.textoPrimario,
            }}
          >
            <CheckSelecao
              selecionado={perfil.avatarCor === cor}
              tamanho={20}
              mostrarVazio={false}
            />
          </PressablePadrao>
        ))}
      </View>

      {!!erro && (
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="alert" style={{ color: cores.perigo, lineHeight: 21 }}>
            {erro}
          </Text>
          {!alterado ? (
            <BotaoDemo secundario onPress={() => setLeitura((v) => v + 1)}>
              Tentar carregar de novo
            </BotaoDemo>
          ) : null}
        </View>
      )}
      <BotaoDemo
        disabled={salvando || !alterado}
        onPress={() => void salvar()}
      >
        {salvando
          ? "Salvando…"
          : alterado
            ? "Salvar perfil"
            : "Perfil salvo"}
      </BotaoDemo>
    </View>
  );
}
