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
import { iniciaisPerfil, PerfilLocal } from "./perfilLocal";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";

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
// do tema, legiveis nos dois temas. Quem nao tem banner salvo
// (perfil de outra pessoa) cai no padrao "baia".
export const BANNERS_PERFIL = [
  { id: "baia", rotulo: "Baía", imagem: "barcas" },
  { id: "ceu", rotulo: "Céu de nota 5", imagem: "ceuNota5" },
  { id: "busao", rotulo: "Busão", imagem: "onibus" },
  { id: "trilhos", rotulo: "Trilhos", imagem: "trem" },
  { id: "farol", rotulo: "Farol", imagem: "vigilante" },
] as const;
export type BannerPerfilId = (typeof BANNERS_PERFIL)[number]["id"];

const LADO_ARTE_BANNER = 136;

export function FundoBannerPerfil({
  banner = "baia",
}: {
  banner?: BannerPerfilId;
}) {
  const { escuro } = useVisualDemo();
  const opcao =
    BANNERS_PERFIL.find((b) => b.id === banner) ?? BANNERS_PERFIL[0];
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
        backgroundColor: escuro ? "#17212D" : "#FFF3CF",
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
          backgroundColor: escuro
            ? "rgba(255,193,7,.13)"
            : "rgba(255,193,7,.38)",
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
          borderColor: escuro ? "rgba(255,193,7,.85)" : "#E8A90C",
          backgroundColor: escuro ? "#101820" : "#FFFDF4",
          overflow: "hidden",
        }}
      >
        {/* Quadro quadrado igual a arte: cover nao corta nada da cena. */}
        <Image
          source={{ uri: imagensInsignias[opcao.imagem] }}
          accessibilityIgnoresInvertColors
          accessible={false}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
        />
      </View>
    </View>
  );
}

// Cabecalho com o banner atras do conteudo (avatar, nome, nivel):
// altura minima para a arte respirar, cantos arredondados e linha
// dourada embaixo separando do resto do card. O `style` de quem
// chama pode sangrar ate as bordas do card (margens negativas
// iguais ao padding do card) e zerar os raios de baixo.
export function CabecalhoPerfilBanner({
  banner = "baia",
  style,
  children,
}: {
  banner?: BannerPerfilId;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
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
          borderBottomColor: "#FFC107",
        },
        style,
      ]}
    >
      <FundoBannerPerfil banner={banner} />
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
