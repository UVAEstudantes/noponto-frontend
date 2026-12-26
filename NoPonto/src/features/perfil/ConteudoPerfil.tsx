import React from "react";
import { Text, View } from "react-native";
import { useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import { iniciaisPerfil, PerfilLocal } from "./perfilLocal";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";
import TextoDeslizante from "@/src/components/ui/TextoDeslizante";
import EstrelaFavorito from "@/src/components/ui/EstrelaFavorito";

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
