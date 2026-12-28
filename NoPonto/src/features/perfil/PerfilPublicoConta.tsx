import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CircleHelp,
  Eye,
  Instagram,
  Lock,
  Pencil,
  Share2,
  Star,
} from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import {
  imagemBordaPerfil,
  nivelBordaResolvido,
  salvarEscolhaBordaPerfil,
  useEscolhaBordaPerfil,
} from "./bordasPerfil";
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
import {
  contaSessaoAparelho,
  lerSessaoGuardada,
} from "@/src/services/contaSessaoAparelho";
import {
  lerPerfilCacheDoAparelho,
  limparPerfilCacheDoAparelho,
  salvarPerfilCacheDoAparelho,
} from "@/src/services/perfilCacheAparelho";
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
import {
  assinarMudancaSessaoConta,
  avisarMudancaAvatarConta,
} from "./sessaoContaEventos";
import {
  BarraNivel,
  DestaqueConquistas,
  TagNivel,
  codigoMolduraConquista,
  molduraConquista,
  useEstadoConquistas,
} from "@/src/features/conquistas/ResumoConquistas";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";
import {
  niveis,
  progressoNivel,
  trofeus,
  xpDosConquistados,
} from "@/src/features/conquistas/catalogoConquistas";
import { registrarAcaoConquista } from "@/src/features/conquistas/acoesConquistas";
import {
  assinarBannerCorPerfil,
  registrarEscolhaBannerCor,
} from "@/src/features/conquistas/sincronizarConquistas";
import {
  BANNERS_PERFIL,
  CabecalhoPerfilBanner,
  codigoBannerPerfil,
  CHAVE_BANNER_PERFIL,
  CHAVE_COR_BANNER_PERFIL,
  CORES_BANNER_PERFIL,
  ehBannerPerfilId,
  ehCorBannerPerfilId,
  resolverCorBannerPerfil,
  type BannerPerfilId,
  type CorBannerPerfilId,
} from "./ConteudoPerfil";
import {
  CartaoPerfilCompartilhavel,
  compartilharPerfil,
  ESTILOS_CARTAO_PERFIL,
  PreviaCartaoPerfil,
  type DadosPerfilCompartilhavel,
  type EstiloCartaoPerfil,
} from "./compartilharPerfil";
import {
  uriPrateleira,
  useGeometriaPadraoPrateleira,
  useImagemPrateleiraOrigem,
  useVersaoPrateleira,
} from "@/src/features/prateleira/prateleiraAparelho";
import { encaixeBanner } from "./geometriaMoldura";

// O banner mora no ConteudoPerfil (compartilhado com o perfil
// publico de outra pessoa); reexportado aqui para quem ja importava
// desta tela nao quebrar.
export { BANNERS_PERFIL, CORES_BANNER_PERFIL } from "./ConteudoPerfil";
export type {
  BannerPerfilId,
  CorBannerPerfilId,
} from "./ConteudoPerfil";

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

// Banner do card do perfil: artes, cores e desenho em
// ConteudoPerfil (CabecalhoPerfilBanner), atras do nome/nivel.
// Arte e cor sao escolha da conta: ficam nas chaves locais
// (CHAVE_BANNER_PERFIL e CHAVE_COR_BANNER_PERFIL) e sincronizam
// pelo PUT /conta/conquistas, entao outra pessoa ve o banner
// escolhido no perfil publico. Sem conta ou offline, a escolha
// fica neste aparelho e vai na proxima sincronizacao.


// Previas do editor na arte sincronizada do site (prateleira),
// com a reserva local so enquanto nao sincronizou: trocar a arte
// no site muda o seletor sem APK, igual ao perfil e ao card.
function PreviaMolduraPerfil({
  nivel,
  colecao,
}: {
  nivel: number;
  colecao: "a" | "b";
}) {
  const { uri } = useImagemPrateleiraOrigem(
    `moldura-perfil-${colecao}-${nivel}`,
    imagemBordaPerfil(nivel, colecao),
  );
  return (
    <Image
      source={{ uri }}
      accessibilityIgnoresInvertColors
      style={{ width: 64, height: 64 }}
      resizeMode="contain"
    />
  );
}

function PreviaBannerPerfil({
  opcao,
}: {
  opcao: (typeof BANNERS_PERFIL)[number];
}) {
  const { uri, sincronizada } = useImagemPrateleiraOrigem(
    codigoBannerPerfil(opcao.id),
    imagensInsignias[opcao.imagem],
  );
  // Mesmo enquadramento do cabecalho, arte do site (editar
  // perfil le a prateleira sincronizada): disco de 708/768
  // preenchendo o circulo fixo, sem recorte extra.
  const diametro = 62;
  const geometria = useGeometriaPadraoPrateleira();
  const encaixe = encaixeBanner(diametro, sincronizada, geometria);
  return (
    <View
      style={{
        height: 68,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: diametro,
          height: diametro,
          borderRadius: diametro / 2,
          overflow: encaixe.semRecorte ? "visible" : "hidden",
        }}
      >
        <Image
          source={{ uri }}
          accessibilityIgnoresInvertColors
          style={{
            position: "absolute",
            width: encaixe.ladoImagem,
            height: encaixe.ladoImagem,
            left: encaixe.deslocamento,
            top: encaixe.deslocamento,
          }}
          resizeMode="cover"
        />
      </View>
    </View>
  );
}

export default function PerfilPublicoConta() {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  // Rele as artes do site quando a prateleira sincroniza, para o
  // editor e os dados do card trocarem da reserva para o site.
  useVersaoPrateleira();
  const [sessao, setSessao] = useState<SessaoConta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvo, setSalvo] = useState<PerfilPublico>(PERFIL_PUBLICO_PADRAO);
  // false enquanto o card mostra o cache local sem o servidor
  // confirmar: editar fica bloqueado para não salvar por cima de
  // dado mais novo (o cache nem guarda o Instagram).
  const [perfilConfirmado, setPerfilConfirmado] = useState(false);
  const [rascunho, setRascunho] = useState<PerfilPublico | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [leitura, setLeitura] = useState(0);
  const lock = useRef(false);
  const conquistas = useEstadoConquistas();
  const escolhaBorda = useEscolhaBordaPerfil();
  const [banner, setBanner] = useState<BannerPerfilId>("baia");
  const [corBanner, setCorBanner] = useState<CorBannerPerfilId>("dourado");
  const [compartilhando, setCompartilhando] = useState(false);
  // Escolha do desenho do card antes de compartilhar: a previa de
  // cada estilo fica visivel no painel e so o escolhido vai para
  // a folha de compartilhamento.
  const [escolhendoCartao, setEscolhendoCartao] = useState(false);
  const [estiloCartao, setEstiloCartao] =
    useState<EstiloCartaoPerfil>("classico");
  const { width: larguraTela } = useWindowDimensions();
  const lockCompartilhar = useRef(false);
  const svgCompartilharRef = useRef<any>(null);
  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_BANNER_PERFIL).then((valor) => {
      if (ehBannerPerfilId(valor)) setBanner(valor);
    }).catch(() => {});
    void AsyncStorage.getItem(CHAVE_COR_BANNER_PERFIL).then((valor) => {
      if (ehCorBannerPerfilId(valor)) setCorBanner(valor);
    }).catch(() => {});
  }, []);
  // Banner/cor adotados do servidor (troca feita em outro
  // aparelho) atualizam o card sem remontar a tela.
  useEffect(
    () =>
      assinarBannerCorPerfil((bannerServidor, corServidor) => {
        if (ehBannerPerfilId(bannerServidor)) setBanner(bannerServidor);
        if (ehCorBannerPerfilId(corServidor)) setCorBanner(corServidor);
      }),
    [],
  );
  const escolherBanner = (id: BannerPerfilId) => {
    setBanner(id);
    registrarEscolhaBannerCor({ banner: id });
  };
  const escolherCorBanner = (id: CorBannerPerfilId) => {
    setCorBanner(id);
    registrarEscolhaBannerCor({ cor: id });
  };

  useEffect(() => {
    let ativo = true;
    setErro("");
    setPerfilConfirmado(false);
    void (async () => {
      // Cache local primeiro: sessão guardada (SecureStore, sem
      // rede) + perfil guardado da mesma conta abrem o card na
      // hora. Restaurar a sessão e buscar o perfil no servidor
      // continuam logo depois e substituem o cache.
      const guardada = await lerSessaoGuardada().catch(() => null);
      if (!ativo) return;
      let mostrouCache = false;
      if (guardada) {
        const cache = await lerPerfilCacheDoAparelho(guardada.nick).catch(() => null);
        if (!ativo) return;
        if (cache) {
          mostrouCache = true;
          setSessao({
            ...guardada,
            nomeExibicao: cache.nomeExibicao ?? null,
          });
          setSalvo({
            ...cache,
            nomePerfil: cache.nomePerfil || cache.nomeExibicao || "",
          });
          setCarregando(false);
        }
      }
      if (!mostrouCache) setCarregando(true);
      const resultado = await contaSessaoAparelho
        .restaurar()
        .catch(() => null);
      if (!ativo) return;
      const atual = resultado?.sessao ?? null;
      setSessao(atual);
      if (!atual) {
        // Sem sessão confirmada, cache de conta anterior não fica
        // no aparelho nem na tela.
        void limparPerfilCacheDoAparelho();
        setSalvo(PERFIL_PUBLICO_PADRAO);
        setRascunho(null);
        setCarregando(false);
        return;
      }
      try {
        const remoto = await perfilPublicoApi.obter(atual.token);
        if (!ativo) return;
        const confirmado = {
          ...remoto,
          nomePerfil: remoto.nomePerfil || atual.nomeExibicao || "",
        };
        setSalvo(confirmado);
        setPerfilConfirmado(true);
        void salvarPerfilCacheDoAparelho(atual.nick, confirmado);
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
      setPerfilConfirmado(true);
      void salvarPerfilCacheDoAparelho(sessao.nick, confirmado);
      // A barra inferior mostra o avatar da conta: avisa para ela
      // reler sem precisar fechar e abrir o app.
      avisarMudancaAvatarConta();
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

  // Dados do card compartilhável: só o que já aparece no perfil
  // (@ salvo, avatar, banner da conta, nível e destaque das
  // conquistas). Login, Instagram e favoritos não entram na
  // imagem nem na mensagem, mesmo com o perfil público.
  const xpCompartilhar = xpDosConquistados(conquistas.conquistados);
  const nivelCompartilhar = progressoNivel(xpCompartilhar);
  const bannerCompartilhar =
    BANNERS_PERFIL.find((b) => b.id === banner) ?? BANNERS_PERFIL[0];
  const opcaoAvatarCompartilhar = OPCOES_AVATAR.find(
    (opcao) => opcao.id === salvo.avatarOpcao,
  ) as unknown as
    | { imagem?: unknown; imagemUri?: unknown; uri?: unknown }
    | undefined;
  const imagemOpcaoAvatar = [
    opcaoAvatarCompartilhar?.imagem,
    opcaoAvatarCompartilhar?.imagemUri,
    opcaoAvatarCompartilhar?.uri,
  ].find((v): v is string => typeof v === "string" && !!v);
  const dadosCompartilhar: DadosPerfilCompartilhavel = {
    nomePerfil: salvo.nomePerfil,
    avatarTipo: salvo.avatarTipo,
    avatarCor: salvo.avatarCor,
    avatarOpcao: salvo.avatarOpcao,
    avatarImagem: imagemOpcaoAvatar ?? null,
    bannerImagem:
      uriPrateleira(codigoBannerPerfil(bannerCompartilhar.id)) ??
      imagensInsignias[bannerCompartilhar.imagem],
    bannerSincronizada: !!uriPrateleira(
      codigoBannerPerfil(bannerCompartilhar.id),
    ),
    corBanner,
    nivel: nivelCompartilhar.atual.nivel,
    tituloNivel: nivelCompartilhar.atual.titulo,
    xp: xpCompartilhar,
    fracaoNivel: nivelCompartilhar.fracao,
    textoProximoNivel: nivelCompartilhar.proximo
      ? `Faltam ${nivelCompartilhar.proximo.xpMinimo - xpCompartilhar} XP para o nível ${nivelCompartilhar.proximo.nivel}, ${nivelCompartilhar.proximo.titulo}.`
      : "Nível máximo. A cidade inteira conhece você.",
    totalConquistas: conquistas.conquistados.length,
    destaques: conquistas.destaque
      .map((id) => trofeus.find((t) => t.id === id))
      .filter((t): t is (typeof trofeus)[number] => !!t)
      .map((trofeu) => ({
        nome: trofeu.nome,
        xp: trofeu.xp,
        imagem: trofeu.imagem
          ? (uriPrateleira(`insignia-${trofeu.imagem}`) ??
            imagensInsignias[trofeu.imagem])
          : undefined,
        imagemSincronizada: trofeu.imagem
          ? !!uriPrateleira(`insignia-${trofeu.imagem}`)
          : false,
        contorno:
          uriPrateleira(
            `moldura-conquista-${codigoMolduraConquista(trofeu)}`,
          ) ?? molduraConquista(trofeu),
      })),
    escuro,
    cores,
  };

  const aoCompartilharPerfil = async () => {
    if (lockCompartilhar.current) return;
    lockCompartilhar.current = true;
    setCompartilhando(true);
    try {
      const resultado = await compartilharPerfil(
        dadosCompartilhar,
        svgCompartilharRef,
      );
      if (resultado.compartilhado) {
        setEscolhendoCartao(false);
        void registrarAcaoConquista({ tipo: "compartilhar" });
        if (resultado.imagemFalhou) {
          mostrarToast({
            tipo: "neutro",
            titulo: "Compartilhado sem a imagem",
            descricao:
              "A imagem do perfil não pôde ser gerada agora, então foi só o texto com o link do NoPonto.",
          });
        }
      }
    } catch {
      mostrarToast({
        tipo: "erro",
        titulo: "Não foi possível compartilhar",
        descricao: "Tente de novo em instantes.",
      });
    } finally {
      lockCompartilhar.current = false;
      setCompartilhando(false);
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
        {/* Banner sangrando ate as bordas do card (padding 16, raio
            20): nada de retangulo flutuando com margem torta dentro
            do card. Igual ao perfil publico: a arte e um circulo de
            136 dp ancorado a direita com -24 de sangria (112 dp
            visiveis) e o paddingRight de 100 mais o padding de 16
            do cabecalho reservam esse espaco, entao nome, nivel e
            status nao ficam por cima da imagem. O nome continua
            numa linha so, encolhendo se precisar. */}
        <CabecalhoPerfilBanner
          banner={banner}
          cor={corBanner}
          style={{
            marginTop: -16,
            marginHorizontal: -16,
            borderTopLeftRadius: 19,
            borderTopRightRadius: 19,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          }}
        >
        <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingRight: 100 }}>
          <AvatarUsuario
            nome={salvo.nomePerfil || sessao.nomeExibicao || "voce"}
            avatarTipo={salvo.avatarTipo}
            avatarCor={salvo.avatarCor}
            avatarOpcao={salvo.avatarOpcao}
            tamanho={64}
            nivelBorda={nivelCompartilhar.atual.nivel}
          />
          <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
            <Text
              style={[texto, { fontSize: 20, fontWeight: "800", lineHeight: 25 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.55}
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
                maxWidth: "100%",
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
                  flexShrink: 1,
                  color: cores.textoPrimario,
                  fontSize: 12,
                  lineHeight: 16,
                  fontWeight: "700",
                }}
              >
                {salvo.publico ? "Perfil público" : "Perfil privado"}
              </Text>
            </View>
          </View>
        </View>
        {/* Apoio embaixo da linha, sem passar por cima da arte. */}
        <Text
          style={[secundario, { fontSize: 13, lineHeight: 18, maxWidth: "62%" }]}
        >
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
        </CabecalhoPerfilBanner>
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
        {/* Personalizar e compartilhar lado a lado, limpos: dois
            botoes da mesma altura, sem texto explicativo embaixo. */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Editar perfil"
            accessibilityHint={perfilConfirmado ? undefined : "Aguardando o servidor confirmar seu perfil"}
            disabled={!perfilConfirmado}
            onPress={() => {
              setErro("");
              setRascunho({ ...salvo });
            }}
            android_ripple={{ color: "rgba(127,127,127,.18)" }}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 48,
              borderRadius: 14,
              backgroundColor: "#FFC107",
              paddingHorizontal: 12,
              paddingVertical: 11,
              opacity: perfilConfirmado ? 1 : 0.55,
            }}
          >
            <Pencil size={17} color="#302600" />
            <Text
              numberOfLines={1}
              style={{
                color: "#302600",
                fontSize: 14,
                lineHeight: 19,
                fontWeight: "800",
              }}
            >
              Editar perfil
            </Text>
          </PressablePadrao>
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Compartilhar perfil"
            accessibilityHint="Abre a escolha do desenho da imagem do seu perfil, com nível e conquistas, para compartilhar com o link do NoPonto"
            accessibilityState={{ disabled: compartilhando }}
            disabled={compartilhando}
            onPress={() => setEscolhendoCartao(true)}
            android_ripple={{ color: "rgba(127,127,127,.18)" }}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 48,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: cores.borda,
              backgroundColor: cores.fundoCard,
              paddingHorizontal: 12,
              paddingVertical: 11,
              opacity: compartilhando ? 0.65 : 1,
            }}
          >
            {compartilhando ? (
              <ActivityIndicator size="small" color={cores.textoDestaque} />
            ) : (
              <Share2 size={17} color={cores.textoDestaque} />
            )}
            <Text
              numberOfLines={1}
              style={{
                color: cores.textoPrimario,
                fontSize: 14,
                lineHeight: 19,
                fontWeight: "800",
              }}
            >
              Compartilhar
            </Text>
          </PressablePadrao>
        </View>
        {/* Card em SVG fora da tela, so para gerar o PNG do
            compartilhamento (ver compartilharPerfil.tsx). */}
        <CartaoPerfilCompartilhavel
          dados={dadosCompartilhar}
          svgRef={svgCompartilharRef}
          estilo={estiloCartao}
        />
      </View>

      {escolhendoCartao && (
        <PainelDemo
          titulo="Compartilhar perfil"
          amplo
          onFechar={() => {
            if (!compartilhando) setEscolhendoCartao(false);
          }}
          rodape={
            <View style={{ gap: 8 }}>
              <BotaoDemo
                disabled={compartilhando}
                onPress={() => void aoCompartilharPerfil()}
              >
                {compartilhando
                  ? "Gerando imagem…"
                  : "Compartilhar esta imagem"}
              </BotaoDemo>
              <BotaoDemo
                secundario
                disabled={compartilhando}
                onPress={() => setEscolhendoCartao(false)}
              >
                Cancelar
              </BotaoDemo>
            </View>
          }
        >
          <Text style={secundario}>
            Escolha o desenho do card. A imagem vai com seu @, nível,
            XP e conquistas, e o link do NoPonto vai junto no texto.
          </Text>
          {/* Previa grande do desenho escolhido e grade com os
              seis: e o mesmo SVG que vira o PNG, entao o que
              aparece aqui e o que compartilha. Nada cortado na
              lateral como no carrossel antigo. */}
          {(() => {
            const larguraConteudo = Math.min(520, larguraTela - 20) - 36;
            const larguraMini = Math.floor((larguraConteudo - 16) / 3);
            const escolhidoAtual =
              ESTILOS_CARTAO_PERFIL.find((e) => e.id === estiloCartao) ??
              ESTILOS_CARTAO_PERFIL[0];
            return (
              <View style={{ gap: 12 }}>
                <View style={{ alignItems: "center", gap: 6 }}>
                  <PreviaCartaoPerfil
                    dados={dadosCompartilhar}
                    estilo={estiloCartao}
                    largura={larguraConteudo}
                  />
                  <Text style={[texto, { fontWeight: "800" }]}>
                    {escolhidoAtual.rotulo}
                  </Text>
                  <Text
                    style={[
                      secundario,
                      { fontSize: 13, lineHeight: 18, textAlign: "center" },
                    ]}
                  >
                    {escolhidoAtual.descricao}
                  </Text>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {ESTILOS_CARTAO_PERFIL.map((estilo) => {
                    const escolhido = estiloCartao === estilo.id;
                    return (
                      <PressablePadrao
                        key={estilo.id}
                        accessibilityRole="radio"
                        accessibilityLabel={`Card ${estilo.rotulo}. ${estilo.descricao}`}
                        accessibilityState={{
                          selected: escolhido,
                          disabled: compartilhando,
                        }}
                        disabled={compartilhando}
                        onPress={() => setEstiloCartao(estilo.id)}
                        android_ripple={{ color: "rgba(127,127,127,.18)" }}
                        style={{
                          width: larguraMini,
                          gap: 6,
                          padding: 6,
                          borderRadius: 14,
                          borderWidth: escolhido ? 3 : 1,
                          borderColor: escolhido ? "#FFC107" : cores.bordaSuave,
                          backgroundColor: escolhido
                            ? escuro
                              ? "rgba(255,193,7,.10)"
                              : "#FFF7D6"
                            : cores.fundoCard,
                        }}
                      >
                        <PreviaCartaoPerfil
                          dados={dadosCompartilhar}
                          estilo={estilo.id}
                          largura={larguraMini - 12}
                        />
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <CheckSelecao selecionado={escolhido} tamanho={17} />
                          <Text
                            numberOfLines={1}
                            style={[
                              texto,
                              { fontSize: 12, fontWeight: "800", flex: 1 },
                            ]}
                          >
                            {estilo.rotulo}
                          </Text>
                        </View>
                      </PressablePadrao>
                    );
                  })}
                </View>
              </View>
            );
          })()}
        </PainelDemo>
      )}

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
              tamanho={76}
              nivelBorda={nivelCompartilhar.atual.nivel}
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

          <Text style={[texto, { fontWeight: "800", lineHeight: 20 }]}>Borda do perfil</Text>
          <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
            Coleção A tem a placa com o nome do nível; a B, só a
            moldura. A borda do seu nível acompanha você ao subir.
            Se preferir uma de nível abaixo já desbloqueado, toque
            nela e ela fica fixa até você trocar.
          </Text>
          {(
            [
              ["a", "Coleção A · com placa"],
              ["b", "Coleção B · sem placa"],
            ] as const
          ).map(([colecao, rotuloColecao]) => (
            <View key={colecao} style={{ gap: 8 }}>
              <Text style={[texto, { fontWeight: "700", lineHeight: 20 }]}>
                {rotuloColecao}
              </Text>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={`Bordas da coleção ${colecao.toUpperCase()}`}
                style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
              >
                {niveis.map((nivelOpcao) => {
                  const desbloqueada =
                    nivelOpcao.nivel <= nivelCompartilhar.atual.nivel;
                  const escolhida =
                    desbloqueada &&
                    escolhaBorda.colecao === colecao &&
                    nivelBordaResolvido(
                      escolhaBorda,
                      nivelCompartilhar.atual.nivel,
                    ) === nivelOpcao.nivel;
                  return (
                    <PressablePadrao
                      key={nivelOpcao.nivel}
                      accessibilityRole="radio"
                      accessibilityLabel={
                        desbloqueada
                          ? `Borda nível ${nivelOpcao.nivel}, ${nivelOpcao.titulo}, coleção ${colecao.toUpperCase()}`
                          : `Borda nível ${nivelOpcao.nivel}, ${nivelOpcao.titulo}, coleção ${colecao.toUpperCase()}, bloqueada`
                      }
                      accessibilityState={{
                        selected: escolhida,
                        disabled: !desbloqueada,
                      }}
                      disabled={!desbloqueada}
                      onPress={() =>
                        salvarEscolhaBordaPerfil({
                          colecao,
                          // A do nivel atual volta a acompanhar o
                          // nivel; as de baixo ficam fixas.
                          nivel:
                            nivelOpcao.nivel ===
                            nivelCompartilhar.atual.nivel
                              ? null
                              : nivelOpcao.nivel,
                        })
                      }
                      style={{
                        width: "23%",
                        alignItems: "center",
                        gap: 2,
                        paddingVertical: 8,
                        paddingHorizontal: 2,
                        borderRadius: 16,
                        borderWidth: 3,
                        borderColor: escolhida
                          ? "#FFC107"
                          : cores.bordaSuave,
                        backgroundColor: cores.fundoCard,
                        opacity: desbloqueada ? 1 : 0.45,
                      }}
                    >
                      <PreviaMolduraPerfil
                        nivel={nivelOpcao.nivel}
                        colecao={colecao}
                      />
                      <Text
                        numberOfLines={2}
                        style={[
                          secundario,
                          {
                            fontSize: 11,
                            lineHeight: 14,
                            minHeight: 28,
                            textAlign: "center",
                            fontWeight: escolhida ? "800" : "600",
                          },
                        ]}
                      >
                        Nível {nivelOpcao.nivel} · {nivelOpcao.titulo}
                      </Text>
                      {desbloqueada ? (
                        <CheckSelecao selecionado={escolhida} tamanho={18} />
                      ) : (
                        <Lock size={16} color={cores.textoSecundario} />
                      )}
                    </PressablePadrao>
                  );
                })}
              </View>
            </View>
          ))}

          <Text style={[texto, { fontWeight: "800", lineHeight: 20 }]}>
            Banner do perfil
          </Text>
          <Text style={[secundario, { fontSize: 13, lineHeight: 18 }]}>
            Aparece atrás do seu nome e nível no card do perfil. A
            arte e a cor ficam guardadas na sua conta: com o perfil
            público, outras pessoas veem o banner que você escolheu.
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Banner do perfil"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {BANNERS_PERFIL.map((opcao) => {
              const escolhida = banner === opcao.id;
              // Previa ja na cor escolhida, no par do tema atual:
              // trocar a cor abaixo repinta estas previas na hora.
              const paletaPrevia = escuro
                ? resolverCorBannerPerfil(corBanner).escuro
                : resolverCorBannerPerfil(corBanner).claro;
              return (
                <PressablePadrao key={opcao.id} accessibilityRole="radio"
                  accessibilityLabel={`Banner ${opcao.rotulo}`}
                  accessibilityState={{ selected: escolhida }}
                  onPress={() => escolherBanner(opcao.id)}
                  android_ripple={{ color: "rgba(127,127,127,.16)" }}
                  style={{ width: "31%", borderRadius: 14, overflow: "hidden",
                    borderWidth: 3, borderColor: escolhida ? paletaPrevia.bordaArte : "transparent",
                    backgroundColor: paletaPrevia.fundo }}>
                  <PreviaBannerPerfil opcao={opcao} />
                  <Text style={[secundario, { fontSize: 11, textAlign: "center", paddingVertical: 4,
                    fontWeight: escolhida ? "800" : "600" }]}>{opcao.rotulo}</Text>
                </PressablePadrao>
              );
            })}
          </View>

          <Text style={[texto, { fontWeight: "700", lineHeight: 20 }]}>
            Cor do banner
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Cor do banner"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
          >
            {CORES_BANNER_PERFIL.map((opcao) => {
              const escolhida = corBanner === opcao.id;
              const paleta = escuro ? opcao.escuro : opcao.claro;
              return (
                <PressablePadrao
                  key={opcao.id}
                  accessibilityRole="radio"
                  accessibilityLabel={`Cor do banner ${opcao.rotulo}`}
                  accessibilityState={{ selected: escolhida }}
                  onPress={() => escolherCorBanner(opcao.id)}
                  android_ripple={{ color: "rgba(127,127,127,.16)" }}
                  style={{
                    width: "31%",
                    borderRadius: 14,
                    alignItems: "center",
                    gap: 6,
                    paddingVertical: 10,
                    paddingHorizontal: 4,
                    // Fundo do swatch e o fundo real do banner no
                    // tema atual; a borda marca a escolha sem
                    // deslocar a grade (espessura sempre igual).
                    backgroundColor: paleta.fundo,
                    borderWidth: 3,
                    borderColor: escolhida
                      ? paleta.bordaArte
                      : cores.bordaSuave,
                  }}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: opcao.amostra,
                      borderWidth: 2,
                      borderColor: paleta.bordaArte,
                    }}
                  >
                    <CheckSelecao
                      selecionado={escolhida}
                      tamanho={18}
                      mostrarVazio={false}
                    />
                  </View>
                  <Text
                    numberOfLines={2}
                    style={{
                      color: cores.textoPrimario,
                      fontSize: 12,
                      lineHeight: 15,
                      textAlign: "center",
                      fontWeight: escolhida ? "800" : "600",
                    }}
                  >
                    {opcao.rotulo}
                  </Text>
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
