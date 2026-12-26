import React from "react";
import { Text, View } from "react-native";
import { useVisualDemo } from "@/src/components/demo/InterfaceDemo";
import { iniciaisPerfil, PerfilLocal } from "./perfilLocal";
import { apresentarIdentidadeLinha } from "@/src/services/searchPresentation";
import SeloTuristica from "@/src/components/seloTuristica";
import { identidadeModalMapa } from "@/src/constants/modaisMapa";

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

export function FavoritaPerfil({
  codigo,
  nome,
  modal,
}: {
  codigo: string;
  nome: string;
  modal: string;
}) {
  const { cores, texto, secundario } = useVisualDemo();
  const Icon = identidadeModalMapa(modal).Icon;
  const identidade = apresentarIdentidadeLinha({ codigo, nome, modal });
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderColor: cores.bordaSuave,
      }}
    >
      <Icon size={21} color={cores.textoPrimario} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Text numberOfLines={1} style={[texto, { fontWeight: "800", flexShrink: 1 }]}>{identidade.titulo}</Text>
          {identidade.turistica && <SeloTuristica />}
        </View>
        {!!identidade.subtitulo && <Text style={secundario}>{identidade.subtitulo}</Text>}
        <Text style={secundario}>
          {(
            {
              onibus: "Ônibus",
              brt: "BRT",
              trem: "Trem",
              metro: "Metrô",
            } as Record<string, string>
          )[modal] ?? modal}
        </Text>
      </View>
    </View>
  );
}
