import React, { useEffect, useState } from "react";
import {
  Linking,
  Modal,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CalendarDays,
  ChevronLeft,
  Flag,
  Instagram,
  Lock,
  MessageCircle,
  Trophy,
} from "lucide-react-native";
import AvatarUsuario from "@/src/components/AvatarUsuario";
import DenunciaPainel from "@/src/components/DenunciaPainel";
import {
  BotaoDemo,
  useVisualDemo,
} from "@/src/components/demo/InterfaceDemo";
import PressablePadrao from "@/src/components/ui/PressablePadrao";
import Skeleton from "@/src/components/ui/Skeleton";
import { mostrarToast } from "@/src/components/ui/ToastAcao";
import {
  CabecalhoPerfilBanner,
  CHAVE_BANNER_PERFIL,
  CHAVE_COR_BANNER_PERFIL,
  ehBannerPerfilId,
  ehCorBannerPerfilId,
  FavoritaPerfil,
  type BannerPerfilId,
  type CorBannerPerfilId,
} from "@/src/features/perfil/ConteudoPerfil";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";
import {
  DestaqueConquistas,
  useEstadoConquistas,
} from "@/src/features/conquistas/ResumoConquistas";
import { assinarBannerCorPerfil } from "@/src/features/conquistas/sincronizarConquistas";
import {
  progressoNivel,
  xpDosConquistados,
} from "@/src/features/conquistas/catalogoConquistas";
import { contaSessaoAparelho } from "@/src/services/contaSessaoAparelho";
import {
  ErroPerfilPublico,
  perfilPublicoApi,
  type PerfilUsuario,
} from "@/src/services/perfilPublico";

// Perfil de outra pessoa em tela propria, aberto ao tocar no avatar
// ou no @ do comentario. Privado mostra so avatar, @ e o aviso de
// privacidade. Publico mostra apenas informacoes seguras: Instagram
// (se a pessoa colocou), desde quando usa, quantas avaliacoes fez,
// as linhas favoritas, se ela ligou a chave de favoritos publicos,
// e as conquistas reais da conta dela (banner, cor, nivel, XP e
// destaque do bloco conquistas de GET /perfis/{nome}). Login e
// localizacao nunca aparecem aqui. O proprio perfil nao mostra o
// botao de denunciar.

function membroDesdeTexto(valor?: string): string | null {
  if (!valor) return null;
  // O servidor manda só mês e ano ("2026-02"): montar a data no dia
  // 15 evita o fuso empurrar para o mês anterior.
  const mesAno = /^(\d{4})-(\d{2})$/.exec(valor.trim());
  const data = mesAno
    ? new Date(Number(mesAno[1]), Number(mesAno[2]) - 1, 15)
    : new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  return data.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

export default function PerfilUsuarioPainel({
  nomeExibicao,
  avatarInicial,
  onFechar,
}: {
  nomeExibicao: string;
  avatarInicial?: {
    avatarTipo: PerfilUsuario["avatarTipo"];
    avatarCor: string;
    avatarOpcao: PerfilUsuario["avatarOpcao"];
  };
  onFechar: () => void;
}) {
  const { cores, texto, secundario, card, escuro } = useVisualDemo();
  const insets = useSafeAreaInsets();
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [erro, setErro] = useState("");
  const [leitura, setLeitura] = useState(0);
  const [denunciando, setDenunciando] = useState(false);
  const [meuNome, setMeuNome] = useState<string | null>(null);
  const conquistas = useEstadoConquistas();
  // Banner/cor salvos neste aparelho: so valem quando o card e o
  // do proprio perfil e o servidor nao mandou o bloco de
  // conquistas. Outra pessoa mostra o banner/cor reais da conta
  // dela, vindos no bloco; sem bloco (servidor antigo), o padrao.
  const [bannerSalvo, setBannerSalvo] = useState<BannerPerfilId>("baia");
  const [corBannerSalva, setCorBannerSalva] =
    useState<CorBannerPerfilId>("dourado");

  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_BANNER_PERFIL)
      .then((valor) => {
        if (ehBannerPerfilId(valor)) setBannerSalvo(valor);
      })
      .catch(() => {});
    void AsyncStorage.getItem(CHAVE_COR_BANNER_PERFIL)
      .then((valor) => {
        if (ehCorBannerPerfilId(valor)) setCorBannerSalva(valor);
      })
      .catch(() => {});
  }, []);

  useEffect(
    () =>
      assinarBannerCorPerfil((bannerServidor, corServidor) => {
        if (ehBannerPerfilId(bannerServidor)) setBannerSalvo(bannerServidor);
        if (ehCorBannerPerfilId(corServidor)) setCorBannerSalva(corServidor);
      }),
    [],
  );

  useEffect(() => {
    let ativo = true;
    setErro("");
    void (async () => {
      const { sessao } = await contaSessaoAparelho
        .restaurar()
        .catch(() => ({ sessao: null }));
      if (ativo) setMeuNome(sessao?.nomeExibicao ?? null);
      try {
        const resultado = await perfilPublicoApi.perfilDe(
          nomeExibicao,
          sessao?.token,
        );
        if (ativo) setPerfil(resultado);
      } catch (falha) {
        if (ativo) {
          setErro(
            falha instanceof ErroPerfilPublico
              ? falha.message
              : "Não foi possível abrir esse perfil agora.",
          );
        }
      }
    })();
    return () => {
      ativo = false;
    };
  }, [nomeExibicao, leitura]);

  if (denunciando) {
    return (
      <DenunciaPainel
        alvo={{ tipo: "perfil", nomeExibicao }}
        onFechar={() => setDenunciando(false)}
      />
    );
  }

  const normalizar = (nome: string) =>
    nome.replace(/^@+/, "").toLocaleLowerCase("pt-BR");
  const ehMeuPerfil =
    !!meuNome && normalizar(meuNome) === normalizar(nomeExibicao);

  // No privado/indisponível vale o avatar já visto no comentário; a
  // resposta 404 não traz avatar nenhum para mostrar.
  const avatar = perfil?.publico ? perfil : (avatarInicial ?? perfil);
  const desde = membroDesdeTexto(perfil?.membroDesde);
  const favoritos = perfil?.publico ? (perfil.favoritos ?? []) : [];
  // Conquistas reais da conta mostrada, quando o servidor manda
  // o bloco. Sem bloco, so o proprio perfil mostra nivel/destaque
  // (do cache local sincronizado); de outra pessoa, nada e
  // inventado a partir do estado deste aparelho.
  const conquistasServidor = perfil?.publico
    ? perfil.conquistas
    : undefined;
  const nivelProprio = progressoNivel(
    xpDosConquistados(conquistas.conquistados),
  );
  const nivelMostrado = conquistasServidor
    ? {
        nivel: conquistasServidor.nivel,
        titulo: conquistasServidor.tituloNivel,
      }
    : ehMeuPerfil
      ? {
          nivel: nivelProprio.atual.nivel,
          titulo: nivelProprio.atual.titulo,
        }
      : null;
  const bannerMostrado: BannerPerfilId =
    conquistasServidor && ehBannerPerfilId(conquistasServidor.banner)
      ? conquistasServidor.banner
      : ehMeuPerfil
        ? bannerSalvo
        : "baia";
  const corMostrada: CorBannerPerfilId =
    conquistasServidor && ehCorBannerPerfilId(conquistasServidor.corBanner)
      ? conquistasServidor.corBanner
      : ehMeuPerfil
        ? corBannerSalva
        : "dourado";
  const estadoDestaqueMostrado = conquistasServidor
    ? {
        conquistados: conquistasServidor.conquistadas.map((c) => c.id),
        destaque: conquistasServidor.destaque,
        celebrar: [],
      }
    : ehMeuPerfil
      ? conquistas
      : null;

  return (
    <Modal
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onFechar}
    >
      <StatusBar barStyle={escuro ? "light-content" : "dark-content"} />
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{ flex: 1, backgroundColor: cores.fundoApp }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 8,
          }}
        >
          <PressablePadrao
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={onFechar}
            hitSlop={6}
            android_ripple={{
              color: "rgba(127,127,127,.16)",
              borderless: true,
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ChevronLeft size={27} color={cores.textoPrimario} />
          </PressablePadrao>
          <Text
            accessibilityRole="header"
            style={[texto, { fontSize: 20, fontWeight: "800" }]}
          >
            Perfil
          </Text>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 18,
            paddingTop: 6,
            paddingBottom: insets.bottom + 28,
            gap: 16,
          }}
        >
          <View style={[card, { padding: 0, overflow: "hidden" }]}>
            {/* Linha avatar a esquerda + nome/nivel/status a
                direita. A arte do banner e um circulo de 136 dp
                ancorado a direita com -24 de sangria (112 dp
                visiveis); o paddingRight de 100 mais o padding de
                16 do cabecalho reservam exatamente esse espaco,
                entao texto nenhum passa por cima da arte. Nome e
                pilulas quebram de linha (e o nome encolhe um
                pouco) em vez de cortar, nos dois temas: o fundo
                vem da paleta do banner e o texto, do tema. */}
            <CabecalhoPerfilBanner
              banner={bannerMostrado}
              cor={corMostrada}
              style={{ borderRadius: 0, paddingVertical: 20 }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingRight: 100,
                }}
              >
                <AvatarUsuario
                  nome={nomeExibicao}
                  avatarTipo={avatar?.avatarTipo ?? "iniciais"}
                  avatarCor={avatar?.avatarCor ?? "#14634C"}
                  avatarOpcao={avatar?.avatarOpcao ?? "onibus"}
                  tamanho={68}
                  // Perfil publico com a borda escolhida. No proprio
                  // perfil a escolha e local e entra aqui; no de
                  // outra pessoa o servidor ainda nao manda nivel nem
                  // borda em GET /perfis, entao nao inventamos uma.
                  nivelBorda={
                    ehMeuPerfil ? nivelProprio.atual.nivel : undefined
                  }
                />
                <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
                  <Text
                    accessibilityRole="header"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                    style={[
                      texto,
                      { fontSize: 22, fontWeight: "800", lineHeight: 27 },
                    ]}
                  >
                    @{perfil?.nomeExibicao ?? nomeExibicao}
                  </Text>
                  {perfil?.publico &&
                  perfil.nomePerfil &&
                  perfil.nomePerfil !== perfil.nomeExibicao ? (
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={secundario}>
                      {perfil.nomePerfil}
                    </Text>
                  ) : null}
                  {nivelMostrado && perfil?.publico ? (
                    // Mesma pilula dourada da TagNivel, mas com
                    // quebra de linha: titulo longo ("Lenda do
                    // transporte") nao cabe numa linha na coluna
                    // ao lado da arte e a TagNivel cortaria/
                    // sobreporia. Aqui ela cresce para baixo.
                    <View
                      accessibilityLabel={`Nível ${nivelMostrado.nivel}, ${nivelMostrado.titulo}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        alignSelf: "flex-start",
                        maxWidth: "100%",
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        backgroundColor: "#FFC107",
                      }}
                    >
                      <Trophy size={13} color="#302600" />
                      <Text
                        style={{
                          flexShrink: 1,
                          color: "#302600",
                          fontSize: 12,
                          lineHeight: 16,
                          fontWeight: "800",
                        }}
                      >
                        Nível {nivelMostrado.nivel} · {nivelMostrado.titulo}
                      </Text>
                    </View>
                  ) : null}
                  {perfil ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        alignSelf: "flex-start",
                        maxWidth: "100%",
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        backgroundColor: perfil.publico
                          ? escuro
                            ? "rgba(21,152,117,.18)"
                            : "#E2F4EC"
                          : cores.fundoInput,
                        borderWidth: 1,
                        borderColor: cores.bordaSuave,
                      }}
                    >
                      {perfil.publico ? null : (
                        <Lock size={14} color={cores.textoSecundario} />
                      )}
                      <Text
                        style={{
                          flexShrink: 1,
                          color: cores.textoPrimario,
                          fontSize: 13,
                          lineHeight: 17,
                          fontWeight: "700",
                        }}
                      >
                        {perfil.publico
                          ? "Perfil público"
                          : "Perfil privado ou indisponível"}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </CabecalhoPerfilBanner>
          </View>

          {!perfil && !erro ? (
            <View style={card} accessibilityLabel="Carregando perfil">
              <Skeleton style={{ width: "62%", height: 15, borderRadius: 6 }} />
              <Skeleton style={{ width: "84%", height: 13, borderRadius: 6 }} />
              <Text style={secundario}>Carregando perfil…</Text>
            </View>
          ) : erro ? (
            <View style={card}>
              <Text
                accessibilityRole="alert"
                style={{ color: cores.perigo, lineHeight: 21 }}
              >
                {erro}
              </Text>
              <BotaoDemo secundario onPress={() => setLeitura((v) => v + 1)}>
                Tentar novamente
              </BotaoDemo>
            </View>
          ) : perfil && !perfil.publico ? (
            <View style={card}>
              <Text style={[secundario, { lineHeight: 22 }]}>
                Este perfil é privado ou não está disponível. Você vê só o
                avatar e o nome que a pessoa usa nos comentários; o resto
                fica só para ela.
              </Text>
            </View>
          ) : perfil ? (
            <>
              {perfil.instagram ? (
                <PressablePadrao
                  accessibilityRole="link"
                  accessibilityLabel={`Instagram de @${perfil.nomeExibicao}: @${perfil.instagram}`}
                  onPress={() => {
                    void Linking.openURL(
                      `https://instagram.com/${perfil.instagram}`,
                    ).catch(() =>
                      mostrarToast({
                        tipo: "erro",
                        titulo: "Não foi possível abrir o Instagram",
                      }),
                    );
                  }}
                  android_ripple={{ color: "rgba(127,127,127,.14)" }}
                  style={[
                    card,
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      minHeight: 64,
                    },
                  ]}
                >
                  <Instagram size={24} color={cores.textoDestaque} />
                  <View style={{ flex: 1 }}>
                    <Text style={[texto, { fontWeight: "800", fontSize: 16 }]}>
                      @{perfil.instagram}
                    </Text>
                    <Text style={[secundario, { fontSize: 13 }]}>Instagram</Text>
                  </View>
                </PressablePadrao>
              ) : null}
              <View style={{ flexDirection: "row", gap: 12 }}>
                {perfil.totalAvaliacoes !== undefined ? (
                  <View style={[card, { flex: 1, gap: 5 }]}>
                    <MessageCircle size={21} color={cores.textoDestaque} />
                    <Text style={[texto, { fontSize: 24, fontWeight: "800" }]}>
                      {perfil.totalAvaliacoes}
                    </Text>
                    <Text style={[secundario, { fontSize: 13 }]}>
                      {perfil.totalAvaliacoes === 1
                        ? "avaliação no NoPonto"
                        : "avaliações no NoPonto"}
                    </Text>
                  </View>
                ) : null}
                {desde ? (
                  <View style={[card, { flex: 1, gap: 5 }]}>
                    <CalendarDays size={21} color={cores.textoDestaque} />
                    <Text style={[texto, { fontSize: 17, fontWeight: "800" }]}>
                      {desde}
                    </Text>
                    <Text style={[secundario, { fontSize: 13 }]}>
                      usando o NoPonto desde
                    </Text>
                  </View>
                ) : null}
              </View>
              {conquistasServidor ? (
                <View style={card}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Trophy size={20} color="#B48200" />
                    <Text
                      style={[texto, { fontSize: 18, fontWeight: "800" }]}
                    >
                      Conquistas
                    </Text>
                  </View>
                  <Text style={secundario}>
                    Nível {conquistasServidor.nivel} ·{" "}
                    {conquistasServidor.tituloNivel} ·{" "}
                    {conquistasServidor.xp} XP ·{" "}
                    {conquistasServidor.conquistadas.length}{" "}
                    {conquistasServidor.conquistadas.length === 1
                      ? "conquista"
                      : "conquistas"}
                  </Text>
                  {estadoDestaqueMostrado &&
                  estadoDestaqueMostrado.destaque.length > 0 ? (
                    <DestaqueConquistas estado={estadoDestaqueMostrado} />
                  ) : null}
                </View>
              ) : ehMeuPerfil && conquistas.destaque.length > 0 ? (
                <View style={card}>
                  <DestaqueConquistas estado={conquistas} />
                </View>
              ) : null}
              {favoritos.length > 0 ? (
                <View style={card}>
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                  >
                    <EstrelaFavorito marcada tamanho={20} />
                    <Text style={[texto, { fontSize: 18, fontWeight: "800" }]}>
                      Linhas favoritas
                    </Text>
                  </View>
                  <View style={{ gap: 10 }}>
                    {favoritos.map((favorita, indice) => (
                      <FavoritaPerfil
                        key={`${favorita.modal}-${favorita.codigo}-${indice}`}
                        codigo={favorita.codigo}
                        nome={favorita.nome}
                        modal={favorita.modal}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {!perfil.instagram &&
              perfil.totalAvaliacoes === undefined &&
              !desde &&
              !conquistasServidor &&
              favoritos.length === 0 ? (
                <View style={card}>
                  <Text style={secundario}>
                    Essa pessoa ainda não colocou informações públicas aqui.
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}

          {!ehMeuPerfil ? (
            <PressablePadrao
              accessibilityRole="button"
              accessibilityLabel={`Denunciar perfil @${nomeExibicao}`}
              onPress={() => setDenunciando(true)}
              android_ripple={{ color: "rgba(180,35,50,.12)" }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                minHeight: 50,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: cores.borda,
                backgroundColor: cores.fundoCard,
              }}
            >
              <Flag size={18} color={cores.textoSecundario} />
              <Text
                style={{
                  color: cores.textoPrimario,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                Denunciar perfil
              </Text>
            </PressablePadrao>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
