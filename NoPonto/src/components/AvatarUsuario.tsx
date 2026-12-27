import React from "react";
import { Image, Text, View } from "react-native";
import { iniciaisPerfil } from "@/src/features/perfil/perfilLocal";
import type {
  AvatarOpcao,
  AvatarTipo,
} from "@/src/services/perfilPublico";
import { AVATAR_OPCAO_IMAGENS } from "./avatarOpcoesImagens";
import { AvatarComBorda, useColecaoBordaPerfil, type ColecaoBordaPerfil } from "@/src/features/perfil/bordasPerfil";

// Avatar de quem aparece no NoPonto: iniciais sobre a cor escolhida
// ou uma das cinco imagens NoPonto. A mesma imagem aparece no
// seletor, nos comentários e no perfil.

export default function AvatarUsuario({
  nome,
  avatarTipo = "iniciais",
  avatarCor,
  avatarOpcao = "onibus",
  tamanho = 44,
  nivelBorda,
  colecaoBorda,
}: {
  nome: string;
  avatarTipo?: AvatarTipo;
  avatarCor: string;
  avatarOpcao?: AvatarOpcao;
  tamanho?: number;
  nivelBorda?: number;
  colecaoBorda?: ColecaoBordaPerfil;
}) {
  const colecaoSalva = useColecaoBordaPerfil();
  const avatar = (
    <View
      accessible
      accessibilityLabel={`Avatar de @${nome}`}
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        backgroundColor: avatarCor,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {avatarTipo === "opcao" ? (
        <Image
          source={{ uri: AVATAR_OPCAO_IMAGENS[avatarOpcao] }}
          resizeMode="cover"
          style={{ width: tamanho, height: tamanho }}
        />
      ) : (
        <Text
          maxFontSizeMultiplier={1.4}
          style={{
            color: "#FFFFFF",
            fontSize: tamanho / 2.7,
            fontWeight: "800",
          }}
        >
          {iniciaisPerfil(nome.replace(/_/g, " "))}
        </Text>
      )}
    </View>
  );
  if (!nivelBorda) return avatar;
  return <AvatarComBorda tamanho={tamanho} nivel={nivelBorda} colecao={colecaoBorda ?? colecaoSalva}>{avatar}</AvatarComBorda>;
}
