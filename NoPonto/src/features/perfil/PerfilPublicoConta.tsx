import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Image, Keyboard, Text, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CircleHelp,
  Eye,
  Instagram,
  Lock,
  Pencil,
  Star,
} from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import {
  BotaoDemo,
  PainelDemo,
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
import { assinarMudancaSessaoConta } from "./sessaoContaEventos";
import {
  BarraNivel,
  DestaqueConquistas,
  TagNivel,
  useEstadoConquistas,
} from "@/src/features/conquistas/ResumoConquistas";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";

// Personalizar perfil: no Perfil fica o card de resumo (avatar,
// nome, publico/privado e o que aparece para outras pessoas); o
// botao Editar perfil abre o editor com todas as opcoes. Nasce
// privado; publico exige nome de perfil. Instagram e favoritos so
// aparecem com o perfil publico (favoritos ainda pedem a chave
// propria). A previa e o mesmo avatar do comentario, nos dois temas.

function CampoPerfil({
  label,
  ajuda,
  ajudaNoInterrogacao = false,
  erro,
  prefixo,
  ...props
}: React.ComponentProps<typeof TextInput> & {
  label: string;
  ajuda?: string;
  // Texto de ajuda atras do "?" ao lado do rotulo, em vez de texto
  // solto embaixo do campo.
  ajudaNoInterrogacao?: boolean;
  erro?: string;
  prefixo?: string;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const [focado, setFocado] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={[texto, { fontWeight: "700", lineHeight: 20 }]}>
          {label}
        </Text>
        {ajuda && ajudaNoInterrogacao ? (
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel={`Ajuda sobre ${label}`}
            accessibilityState={{ expanded: ajudaAberta }}
            onPress={() => setAjudaAberta((atual) => !atual)}
            hitSlop={8}
            android_ripple={{ color: "rgba(127,127,127,.16)", borderless: true }}
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CircleHelp
              size={18}
              color={ajudaAberta ? cores.textoDestaque : cores.textoSecundario}
            />
          </PressablePadrao>
        ) : null}
      </View>
      {ajuda && ajudaNoInterrogacao && ajudaAberta ? (
        <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
          {ajuda}
        </Text>
      ) : null}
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
              lineHeight: 21,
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
              lineHeight: 21,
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
      ) : ajuda && !ajudaNoInterrogacao ? (
        <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
          {ajuda}
        </Text>
      ) : null}
    </View>
  );
}

function LinhaChave({
  icone,
  titulo,
  apoio,
  valor,
  desabilitado = false,
  aoAlternar,
}: {
  icone: React.ReactNode;
  titulo: string;
  apoio: string;
  valor: boolean;
  desabilitado?: boolean;
  aoAlternar: () => void;
}) {
  const { cores, texto, secundario, escuro } = useVisualDemo();
  return (
    <PressablePadrao
      accessibilityRole="switch"
      accessibilityLabel={titulo}
      accessibilityState={{ checked: valor, disabled: desabilitado }}
      disabled={desabilitado}
      onPress={aoAlternar}
      android_ripple={{ color: "rgba(127,127,127,.14)" }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 62,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor:
          valor && !desabilitado
            ? escuro
              ? "rgba(255,193,7,.12)"
              : "#FFF7D6"
            : cores.fundoInput,
        borderWidth: 1,
        borderColor:
          valor && !desabilitado
            ? escuro
              ? "rgba(255,193,7,.35)"
              : "#F2D675"
            : cores.bordaSuave,
        opacity: desabilitado ? 0.55 : 1,
      }}
    >
      {icone}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={[texto, { fontWeight: "800", lineHeight: 20 }]}>
          {titulo}
        </Text>
        <Text style={[secundario, { fontSize: 13, lineHeight: 17 }]}>
          {apoio}
        </Text>
      </View>
      <Interruptor valor={valor} rotulo={titulo} somenteVisual />
    </PressablePadrao>
  );
}

// Banner do card do perfil: 5 artes reaproveitando as insignias,
// so atras da parte do nome/nivel. Escolha salva neste aparelho.
export const BANNERS_PERFIL = [
  { id: "baia", rotulo: "Baía", imagem: "barcas" },
  { id: "ceu", rotulo: "Céu de nota 5", imagem: "ceuNota5" },
  { id: "busao", rotulo: "Busão", imagem: "onibus" },
  { id: "trilhos", rotulo: "Trilhos", imagem: "trem" },
  { id: "farol", rotulo: "Farol", imagem: "vigilante" },
] as const;
export type BannerPerfilId = (typeof BANNERS_PERFIL)[number]["id"];
const CHAVE_BANNER = "@noponto/banner-perfil-v1";

function FundoBanner({ banner, escuro }: { banner: BannerPerfilId; escuro: boolean }) {
  const opcao = BANNERS_PERFIL.find((b) => b.id === banner) ?? BANNERS_PERFIL[0];
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 18, overflow: "hidden" }}>
      <Image source={{ uri: imagensInsignias[opcao.imagem] }} accessibilityIgnoresInvertColors
        style={{ width: "100%", height: "100%", opacity: escuro ? 0.5 : 0.62 }} resizeMode="cover" />
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0,
        backgroundColor: escuro ? "rgba(10,14,20,.55)" : "rgba(255,255,255,.48)" }} />
    </View>
  );
}

export default function PerfilPublicoConta() {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvo, setSalvo] = useState<PerfilPublico>(PERFIL_PUBLICO_PADRAO);
  const [rascunho, setRascunho] = useState<PerfilPublico | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [leitura, setLeitura] = useState(0);
  const lock = useRef(false);
  const conquistas = useEstadoConquistas();
  const [banner, setBanner] = useState<BannerPerfilId>("baia");
  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_BANNER).then((valor) => {
      if (BANNERS_PERFIL.some((b) => b.id === valor)) setBanner(valor as BannerPerfilId);
    }).catch(() => {});
  }, []);
  const escolherBanner = (id: BannerPerfilId) => {
    setBanner(id);
    void AsyncStorage.setItem(CHAVE_BANNER, id).catch(() => {});
  };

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
        setSalvo({
          ...remoto,
          nomePerfil: remoto.nomePerfil || atual.nomeExibicao || "",
        });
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

  // Voltar para o Perfil relê sessao e perfil publico; sair/entrar
  // na conta (inclusive pelo botao no fim da tela) tambem, na hora.
  const primeiraLeitura = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeiraLeitura.current) {
        primeiraLeitura.current = false;
        return;
      }
      setLeitura((v) => v + 1);
    }, []),
  );
  useEffect(
    () => assinarMudancaSessaoConta(() => setLeitura((v) => v + 1)),
    [],
  );

  const perfil = rascunho ?? salvo;
  const alterado =
    rascunho !== null &&
    JSON.stringify(rascunho) !== JSON.stringify(salvo);
  const atualizar = (mudanca: Partial<PerfilPublico>) =>
    setRascunho((atual) => (atual ? { ...atual, ...mudanca } : atual));

  const salvar = async () => {
    if (!sessao || !rascunho || lock.current) return;
    const invalido = validarPerfilPublico(rascunho);
    if (invalido) {
      setErro(invalido);
      mostrarToast({
        tipo: "erro",
        titulo: "Confira seu perfil",
        descricao: invalido,
      });
      return;
    }
    lock.current = true;
    setSalvando(true);
    setErro("");
    Keyboard.dismiss();
    try {
      const confirmado = await perfilPublicoApi.salvar(sessao.token, rascunho);
      setSalvo(confirmado);
      setRascunho(null);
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
      mostrarToast({
        tipo: "erro",
        titulo: "Perfil não salvo",
        descricao: mensagem,
      });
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
          pessoas. Crie a conta ou entre logo abaixo.
        </Text>
      </View>
    );
  }

  return (
    <>
      <View style={card}>
        <View style={{ position: "relative", borderRadius: 18, padding: 12, margin: -6 }}>
          <FundoBanner banner={banner} escuro={escuro} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <AvatarUsuario
            nome={salvo.nomePerfil || sessao.nomeExibicao || "voce"}
            avatarTipo={salvo.avatarTipo}
            avatarCor={salvo.avatarCor}
            avatarOpcao={salvo.avatarOpcao}
            tamanho={72}
          />
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text
              style={[texto, { fontSize: 20, fontWeight: "800", lineHeight: 25 }]}
              numberOfLines={1}
            >
              {salvo.nomePerfil ? `@${salvo.nomePerfil}` : "Seu perfil"}
            </Text>
            <TagNivel estado={conquistas} />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                alignSelf: "flex-start",
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 4,
                backgroundColor: salvo.publico
                  ? escuro
                    ? "rgba(21,152,117,.18)"
                    : "#E2F4EC"
                  : cores.fundoInput,
                borderWidth: 1,
                borderColor: cores.bordaSuave,
              }}
            >
              {salvo.publico ? (
                <Eye size={13} color={cores.textoDestaque} />
              ) : (
                <Lock size={13} color={cores.textoSecundario} />
              )}
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 12,
                  lineHeight: 16,
                  fontWeight: "700",
                }}
              >
                {salvo.publico ? "Perfil público" : "Perfil privado"}
              </Text>
            </View>
            <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
              {salvo.publico
                ? [
                    salvo.instagram ? `@${salvo.instagram}` : null,
                    salvo.mostrarFavoritosPublico
                      ? "favoritos visíveis"
                      : "favoritos ocultos",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Outras pessoas veem só avatar e nome nos comentários."}
            </Text>
          </View>
        </View>
        </View>
        <BarraNivel estado={conquistas} />
        <DestaqueConquistas estado={conquistas} />
        {!!erro && !rascunho && (
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="alert"
              style={{ color: cores.perigo, lineHeight: 21 }}
            >
              {erro}
            </Text>
            <BotaoDemo secundario onPress={() => setLeitura((v) => v + 1)}>
              Tentar carregar de novo
            </BotaoDemo>
          </View>
        )}
        <PressablePadrao
          accessibilityRole="button"
          accessibilityLabel="Editar perfil"
          onPress={() => {
            setErro("");
            setRascunho({ ...salvo });
          }}
          android_ripple={{ color: "rgba(127,127,127,.18)" }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            minHeight: 50,
            borderRadius: 14,
            backgroundColor: "#FFC107",
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        >
          <Pencil size={18} color="#302600" />
          <Text
            style={{
              color: "#302600",
              fontSize: 15,
              lineHeight: 20,
              fontWeight: "800",
            }}
          >
            Editar perfil
          </Text>
        </PressablePadrao>
      </View>

      {rascunho && (
        <PainelDemo
          titulo="Editar perfil"
          amplo
          onFechar={() => {
            if (!lock.current) setRascunho(null);
          }}
          rodape={
            <View style={{ gap: 8 }}>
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
              <BotaoDemo
                secundario
                disabled={salvando}
                onPress={() => setRascunho(null)}
              >
                Cancelar
              </BotaoDemo>
            </View>
          }
        >
          <View style={{ alignItems: "center", gap: 8 }}>
            <AvatarUsuario
              nome={perfil.nomePerfil || sessao.nomeExibicao || "voce"}
              avatarTipo={perfil.avatarTipo}
              avatarCor={perfil.avatarCor}
              avatarOpcao={perfil.avatarOpcao}
              tamanho={84}
            />
            <Text style={[secundario, { fontSize: 13 }]}>
              É assim que você aparece nos comentários e no perfil.
            </Text>
          </View>

          <LinhaChave
            icone={
              perfil.publico ? (
                <Eye size={23} color={cores.textoDestaque} />
              ) : (
                <Lock size={23} color={cores.textoSecundario} />
              )
            }
            titulo={perfil.publico ? "Perfil público" : "Perfil privado"}
            apoio={
              perfil.publico
                ? "Quem tocar no seu @ vê suas informações públicas."
                : "Padrão do NoPonto. Ligue só se quiser aparecer."
            }
            valor={perfil.publico}
            aoAlternar={() => atualizar({ publico: !perfil.publico })}
          />
          <LinhaChave
            icone={
              <Star
                size={23}
                color={
                  perfil.mostrarFavoritosPublico && perfil.publico
                    ? cores.textoDestaque
                    : cores.textoSecundario
                }
              />
            }
            titulo="Mostrar favoritos no perfil público"
            apoio={
              perfil.publico
                ? "Suas linhas favoritas aparecem para quem abrir seu perfil."
                : "Ligue o perfil público para mostrar suas linhas favoritas."
            }
            valor={perfil.mostrarFavoritosPublico}
            desabilitado={!perfil.publico}
            aoAlternar={() =>
              atualizar({
                mostrarFavoritosPublico: !perfil.mostrarFavoritosPublico,
              })
            }
          />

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
            ajuda="É o nome do seu perfil público, de 2 a 40 caracteres: letras, números, espaço, ponto, hífen e _. Diferente do seu login, que continua privado e nunca aparece para outras pessoas."
            ajudaNoInterrogacao
            editable={!salvando}
            onChangeText={(nomePerfil) =>
              atualizar({ nomePerfil: nomePerfil.replace(/^@+/, "") })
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
              atualizar({ instagram: normalizarInstagram(instagram) })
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

          <Text style={[texto, { fontWeight: "800", lineHeight: 20 }]}>
            Avatar
          </Text>
          <Segmentado
            rotuloGrupo="Tipo de avatar"
            opcoes={[
              { valor: "iniciais", rotulo: "Iniciais" },
              { valor: "opcao", rotulo: "Imagem NoPonto" },
            ]}
            valor={perfil.avatarTipo}
            aoEscolher={(avatarTipo) => atualizar({ avatarTipo })}
          />
          {perfil.avatarTipo === "opcao" ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Imagem do avatar"
              style={{ flexDirection: "row", flexWrap: "wrap" }}
            >
              {OPCOES_AVATAR.map((opcao) => {
                const escolhida = perfil.avatarOpcao === opcao.id;
                return (
                  <View
                    key={opcao.id}
                    style={{
                      width: "20%",
                      alignItems: "center",
                      paddingVertical: 4,
                      paddingHorizontal: 2,
                    }}
                  >
                    <PressablePadrao
                      accessibilityRole="radio"
                      accessibilityLabel={opcao.rotulo}
                      accessibilityState={{ selected: escolhida }}
                      onPress={() => atualizar({ avatarOpcao: opcao.id })}
                      android_ripple={{
                        color: "rgba(127,127,127,.16)",
                        borderless: true,
                      }}
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: 32,
                        alignItems: "center",
                        justifyContent: "center",
                        // Borda sempre com a mesma espessura: trocar so
                        // a cor nao desloca os circulos da grade.
                        borderWidth: 3,
                        borderColor: escolhida
                          ? cores.textoDestaque
                          : "transparent",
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
                    <Text
                      numberOfLines={2}
                      style={[
                        secundario,
                        {
                          fontSize: 11,
                          lineHeight: 14,
                          textAlign: "center",
                          fontWeight: escolhida ? "800" : "600",
                          color: escolhida
                            ? cores.textoPrimario
                            : cores.textoSecundario,
                        },
                      ]}
                    >
                      {opcao.rotulo}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <>
              <Text style={[texto, { fontWeight: "700", lineHeight: 20 }]}>
                Cor de fundo do avatar
              </Text>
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
                    onPress={() => atualizar({ avatarCor: cor })}
                    android_ripple={{ color: "#FFFFFF50", borderless: true }}
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: cor,
                      borderWidth: 3,
                      borderColor:
                        perfil.avatarCor === cor
                          ? cores.textoPrimario
                          : "transparent",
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
              <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
                A cor vale para o avatar de iniciais. Com imagem NoPonto,
                quem aparece é a imagem escolhida.
              </Text>
            </>
          )}

          <Text style={[texto, { fontWeight: "800", lineHeight: 20 }]}>
            Banner do perfil
          </Text>
          <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
            Aparece atrás do seu nome e nível no card do perfil.
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Banner do perfil"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {BANNERS_PERFIL.map((opcao) => {
              const escolhida = banner === opcao.id;
              return (
                <PressablePadrao key={opcao.id} accessibilityRole="radio"
                  accessibilityLabel={`Banner ${opcao.rotulo}`}
                  accessibilityState={{ selected: escolhida }}
                  onPress={() => escolherBanner(opcao.id)}
                  android_ripple={{ color: "rgba(127,127,127,.16)" }}
                  style={{ width: "31%", borderRadius: 14, overflow: "hidden",
                    borderWidth: 3, borderColor: escolhida ? "#FFC107" : "transparent" }}>
                  <Image source={{ uri: imagensInsignias[opcao.imagem] }} accessibilityIgnoresInvertColors
                    style={{ width: "100%", height: 54 }} resizeMode="cover" />
                  <Text style={[secundario, { fontSize: 11, textAlign: "center", paddingVertical: 4,
                    fontWeight: escolhida ? "800" : "600" }]}>{opcao.rotulo}</Text>
                </PressablePadrao>
              );
            })}
          </View>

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
