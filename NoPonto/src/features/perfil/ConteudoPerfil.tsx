import React from "react";
import {
  Image,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";
import {
  useGeometriaPadraoPrateleira,
  useImagemPrateleiraOrigem,
} from "@/src/features/prateleira/prateleiraAparelho";
import { encaixeBanner } from "./geometriaMoldura";
import { iniciaisPerfil, PerfilLocal } from "./perfilLocal";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";
import {
  CHAVE_BANNER_PERFIL,
  CHAVE_COR_BANNER_PERFIL,
} from "@/src/services/conquistasConta";

// Banner do cabecalho do perfil, compartilhado pelo perfil proprio
// e pelo perfil publico de outra pessoa: as 5 artes reaproveitam as
// insignias, que sao circulares, com fundo transparente e so
// 192x192 px. Esticar uma arte dessas pela largura toda do card
// (cover em ~330 dp) amplia a imagem umas 4-5x na tela do aparelho
// e ainda corta o topo e a base da cena; somando opacidade e um
// veu branco/preto por cima, o resultado era o banner lavado e com
// cara de desfocado. Aqui a arte fica num circulo de 136 dp
// ancorado na direita, sem opacidade nem veu: amplia bem menos,
// a cena aparece inteira e o nome/nivel ficam sobre o fundo solido
// do tema, legiveis nos dois temas. Quem nao tem banner (perfil
// de outra pessoa sem o bloco do servidor) cai no padrao "baia".
export const BANNERS_PERFIL = [
  { id: "baia", rotulo: "Baía", imagem: "barcas" },
  { id: "ceu", rotulo: "Céu de nota 5", imagem: "ceuNota5" },
  { id: "busao", rotulo: "Busão", imagem: "onibus" },
  { id: "trilhos", rotulo: "Trilhos", imagem: "trem" },
  { id: "farol", rotulo: "Farol", imagem: "vigilante" },
] as const;
export type BannerPerfilId = (typeof BANNERS_PERFIL)[number]["id"];

// Codigo do banner na prateleira do site. Editar perfil, cabecalho
// e card de compartilhar leem a arte sincronizada por este codigo;
// a reserva local (imagensInsignias) so entra sem site/cache.
export function codigoBannerPerfil(id: BannerPerfilId): string {
  return {
    baia: "banner-barcas",
    ceu: "banner-ceuNota5",
    busao: "banner-onibus",
    trilhos: "banner-trem",
    farol: "banner-porSolBaia",
  }[id];
}

// Cor do fundo do banner, escolhida junto da arte em Editar
// perfil. Cada cor tem par claro/escuro proprio (fundo, mancha
// atras do texto e borda/fundo do circulo da arte) para o nome e
// o nivel continuarem legiveis nos dois temas: no claro o fundo e
// pastel e o texto do tema e escuro; no escuro o fundo e profundo
// e o texto do tema e claro. A primeira e o dourado que ja era o
// padrao, entao quem nunca escolheu nao ve mudanca.
export const CORES_BANNER_PERFIL = [
  {
    id: "dourado",
    rotulo: "Dourado",
    amostra: "#FFC107",
    claro: {
      fundo: "#FFF3CF",
      mancha: "rgba(255,193,7,.38)",
      bordaArte: "#E8A90C",
      fundoArte: "#FFFDF4",
    },
    escuro: {
      fundo: "#17212D",
      mancha: "rgba(255,193,7,.13)",
      bordaArte: "rgba(255,193,7,.85)",
      fundoArte: "#101820",
    },
  },
  {
    id: "azul",
    rotulo: "Azul da baía",
    amostra: "#2563EB",
    claro: {
      fundo: "#DCEEFF",
      mancha: "rgba(37,99,235,.20)",
      bordaArte: "#2563EB",
      fundoArte: "#F4F9FF",
    },
    escuro: {
      fundo: "#101E33",
      mancha: "rgba(96,165,250,.18)",
      bordaArte: "rgba(96,165,250,.9)",
      fundoArte: "#0B1626",
    },
  },
  {
    id: "verde",
    rotulo: "Verde serra",
    amostra: "#159875",
    claro: {
      fundo: "#DDF2E4",
      mancha: "rgba(21,152,117,.22)",
      bordaArte: "#159875",
      fundoArte: "#F3FBF6",
    },
    escuro: {
      fundo: "#10241E",
      mancha: "rgba(52,199,154,.16)",
      bordaArte: "rgba(52,199,154,.9)",
      fundoArte: "#0A1A15",
    },
  },
  {
    id: "turquesa",
    rotulo: "Turquesa",
    amostra: "#0D9488",
    claro: {
      fundo: "#D8F4F2",
      mancha: "rgba(13,148,136,.20)",
      bordaArte: "#0D9488",
      fundoArte: "#F2FCFB",
    },
    escuro: {
      fundo: "#0F2526",
      mancha: "rgba(45,212,191,.16)",
      bordaArte: "rgba(45,212,191,.9)",
      fundoArte: "#0A1B1C",
    },
  },
  {
    id: "roxo",
    rotulo: "Roxo do entardecer",
    amostra: "#7C3AED",
    claro: {
      fundo: "#EAE3FF",
      mancha: "rgba(124,58,237,.18)",
      bordaArte: "#7C3AED",
      fundoArte: "#F8F5FF",
    },
    escuro: {
      fundo: "#1E1833",
      mancha: "rgba(167,139,250,.20)",
      bordaArte: "rgba(167,139,250,.9)",
      fundoArte: "#150F26",
    },
  },
  {
    id: "coral",
    rotulo: "Coral",
    amostra: "#E85D3F",
    claro: {
      fundo: "#FFE3D9",
      mancha: "rgba(232,93,63,.20)",
      bordaArte: "#D94F30",
      fundoArte: "#FFF7F3",
    },
    escuro: {
      fundo: "#2B1A16",
      mancha: "rgba(255,138,101,.18)",
      bordaArte: "rgba(255,138,101,.9)",
      fundoArte: "#1E120E",
    },
  },
] as const;
export type CorBannerPerfilId = (typeof CORES_BANNER_PERFIL)[number]["id"];
export type PaletaBannerPerfil =
  (typeof CORES_BANNER_PERFIL)[number]["claro"];

export function resolverCorBannerPerfil(
  cor?: CorBannerPerfilId | null,
): (typeof CORES_BANNER_PERFIL)[number] {
  return CORES_BANNER_PERFIL.find((c) => c.id === cor) ?? CORES_BANNER_PERFIL[0];
}

export function ehBannerPerfilId(valor: unknown): valor is BannerPerfilId {
  return BANNERS_PERFIL.some((b) => b.id === valor);
}

export function ehCorBannerPerfilId(
  valor: unknown,
): valor is CorBannerPerfilId {
  return CORES_BANNER_PERFIL.some((c) => c.id === valor);
}

// Arte e cor do banner sao escolha da conta, sincronizada com o
// servidor; neste aparelho ficam nas chaves abaixo (definidas no
// servico de conquistas da conta, reexportadas aqui para quem ja
// importava desta tela). Perfil de outra pessoa mostra o banner
// que veio no bloco de conquistas do perfil publico dela; sem o
// bloco (servidor antigo), cai no padrao baia/dourado.
export { CHAVE_BANNER_PERFIL, CHAVE_COR_BANNER_PERFIL };

const LADO_ARTE_BANNER = 136;

export function FundoBannerPerfil({
  banner = "baia",
  cor = "dourado",
}: {
  banner?: BannerPerfilId;
  cor?: CorBannerPerfilId;
}) {
  const { escuro } = useVisualDemo();
  const opcao =
    BANNERS_PERFIL.find((b) => b.id === banner) ?? BANNERS_PERFIL[0];
  const { uri: bannerUri, sincronizada } = useImagemPrateleiraOrigem(
    codigoBannerPerfil(opcao.id),
    imagensInsignias[opcao.imagem],
  );
  const geometria = useGeometriaPadraoPrateleira();
  const encaixe = encaixeBanner(LADO_ARTE_BANNER, sincronizada, geometria);
  const paleta = escuro
    ? resolverCorBannerPerfil(cor).escuro
    : resolverCorBannerPerfil(cor).claro;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        overflow: "hidden",
        backgroundColor: paleta.fundo,
      }}
    >
      {/* Mancha suave atras do texto, so para o fundo nao ficar chapado. */}
      <View
        style={{
          position: "absolute",
          left: -72,
          top: -96,
          width: 196,
          height: 196,
          borderRadius: 98,
          backgroundColor: paleta.mancha,
        }}
      />
      <View
        style={{
          position: "absolute",
          right: -24,
          top: "50%",
          marginTop: -LADO_ARTE_BANNER / 2,
          width: LADO_ARTE_BANNER,
          height: LADO_ARTE_BANNER,
          borderRadius: LADO_ARTE_BANNER / 2,
          borderWidth: 3,
          borderColor: paleta.bordaArte,
          backgroundColor: paleta.fundoArte,
          // Arte do site ja vem em disco transparente (708/768):
          // sem recorte extra. Reserva local recorta no circulo.
          overflow: encaixe.semRecorte ? "visible" : "hidden",
        }}
      >
        {/* Disco do banner preenchendo o circulo fixo de 136,
            centrado; reserva local no mesmo circulo visivel. */}
        <Image
          source={{ uri: bannerUri }}
          accessibilityIgnoresInvertColors
          accessible={false}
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

// Cabecalho com o banner atras do conteudo (avatar, nome, nivel):
// altura minima para a arte respirar, cantos arredondados e linha
// na cor do banner embaixo separando do resto do card. O `style`
// de quem chama pode sangrar ate as bordas do card (margens
// negativas iguais ao padding do card) e zerar os raios de baixo.
export function CabecalhoPerfilBanner({
  banner = "baia",
  cor = "dourado",
  style,
  children,
}: {
  banner?: BannerPerfilId;
  cor?: CorBannerPerfilId;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { escuro } = useVisualDemo();
  const paleta = escuro
    ? resolverCorBannerPerfil(cor).escuro
    : resolverCorBannerPerfil(cor).claro;
  return (
    <View
      style={[
        {
          position: "relative",
          overflow: "hidden",
          minHeight: 160,
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 18,
          borderRadius: 18,
          borderBottomWidth: 3,
          borderBottomColor: paleta.bordaArte,
        },
        style,
      ]}
    >
      <FundoBannerPerfil banner={banner} cor={cor} />
      <View style={{ position: "relative", zIndex: 1 }}>{children}</View>
    </View>
  );
}

export function AvatarIniciais({
  perfil,
  tamanho = 62,
}: {
  perfil: PerfilLocal;
  tamanho?: number;
}) {
  return (
    <View
      accessibilityLabel={`Avatar ${iniciaisPerfil(perfil.nome)}`}
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: perfil.cor,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{ color: "#FFFFFF", fontSize: tamanho / 3, fontWeight: "800" }}
        maxFontSizeMultiplier={1.4}
      >
        {iniciaisPerfil(perfil.nome)}
      </Text>
    </View>
  );
}

const ROTULO_MODAL: Record<string, string> = {
  onibus: "Ônibus",
  brt: "BRT",
  trem: "Trem",
  metro: "Metrô",
  vlt: "VLT",
  barca: "Barca",
};

// Linha favorita no Perfil (proprio e publico de outra pessoa):
// icone do modal na cor dele, titulo amigavel em pilula, subtitulo
// deslizando se cortar e estrela marcando o favorito. O codigo cru
// (TREM-SANTA-CRUZ, BRT-TRANSCARIOCA) e identificador interno e
// nunca aparece: quem manda no texto e apresentarIdentidadeLinha,
// a mesma fonte das listas e da busca. Codigo curto de verdade
// (838, 10) continua sendo o titulo, com o nome no subtitulo.
export function FavoritaPerfil({
  codigo,
  nome,
  modal,
}: {
  codigo: string;
  nome: string;
  modal: string;
}) {
  const { cores, texto, secundario, escuro } = useVisualDemo();
  const identidadeModal = identidadeModalMapa(modal);
  const Icon = identidadeModal.Icon;
  const identidade = apresentarIdentidadeLinha({ codigo, nome, modal });
  const rotuloModal = ROTULO_MODAL[modal] ?? modal;
  return (
    <View
      accessibilityLabel={`Linha ${identidade.titulo}, ${rotuloModal}, favorita`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 68,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: cores.bordaSuave,
        backgroundColor: cores.fundoInput,
        paddingHorizontal: 12,
        paddingVertical: 10,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: escuro
            ? "rgba(255,255,255,.07)"
            : "rgba(0,0,0,.05)",
          borderWidth: 1,
          borderColor: identidadeModal.cor,
        }}
      >
        <Icon size={23} color={identidadeModal.texto} />
      </View>
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <View
            style={{
              borderRadius: 999,
              paddingHorizontal: 9,
              paddingVertical: 3,
              backgroundColor: identidadeModal.cor,
            }}
          >
            <Text
              style={{
                color: identidadeModal.sobreCor,
                fontSize: 13,
                fontWeight: "800",
                lineHeight: 16,
              }}
            >
              {identidade.titulo}
            </Text>
          </View>
          {identidade.turistica ? <SeloTuristica /> : null}
          <Text style={[secundario, { fontSize: 12, fontWeight: "700" }]}>
            {rotuloModal}
          </Text>
        </View>
        {!!identidade.subtitulo &&
        identidade.subtitulo !== identidade.titulo ? (
          <TextoDeslizante
            texto={identidade.subtitulo}
            style={[texto, { fontWeight: "700", fontSize: 14 }]}
          />
        ) : null}
      </View>
      <EstrelaFavorito marcada tamanho={19} />
    </View>
  );
}
