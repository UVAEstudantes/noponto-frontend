import React from "react";
import { Image, Text, View } from "react-native";
import { iniciaisPerfil } from "@/src/features/perfil/perfilLocal";
import type {
  AvatarOpcao,
  AvatarTipo,
} from "@/src/services/perfilPublico";
import { AVATAR_OPCAO_IMAGENS } from "./avatarOpcoesImagens";
import { useImagemPrateleiraOrigem } from "@/src/features/prateleira/prateleiraAparelho";
import {
  AvatarComBorda,
  nivelBordaResolvido,
  useEscolhaBordaPerfil,
  type ColecaoBordaPerfil,
} from "@/src/features/perfil/bordasPerfil";
import {
  GEOMETRIA_MOLDURA,
  encaixeAvatarSolto,
} from "@/src/features/perfil/geometriaMoldura";

// Avatar de quem aparece no NoPonto: iniciais sobre a cor escolhida
// ou uma das cinco imagens NoPonto. A mesma imagem aparece no
// seletor, nos comentários e no perfil.
//
// Tamanho fixo: o avatar visivel e sempre um circulo de diametro
// exato (o tamanho pedido, ou o circulo do meio da moldura quando
// tem borda), recortado redondo. A arte do site vem num quadrado
// com cantos pretos e respiro em volta da cena; o encaixe amplia
// pelo respiro e o recorte tira o canto, entao nunca aparece
// avatar quadrado nem fundo vazando atras da moldura.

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
  const escolhaSalva = useEscolhaBordaPerfil();
  const { uri: avatarUri, sincronizada } = useImagemPrateleiraOrigem(
    `avatar-${avatarOpcao}`,
    AVATAR_OPCAO_IMAGENS[avatarOpcao],
  );
  // Com borda, o circulo visivel e o do meio da moldura (60% da
  // caixa externa); sem borda, e o tamanho pedido. Nos dois casos
  // o desenho interno ja nasce nesse diametro, sem escala depois.
  const diametro = nivelBorda
    ? tamanho * GEOMETRIA_MOLDURA.externoAvatar * GEOMETRIA_MOLDURA.abertura
    : tamanho;
  const encaixe = encaixeAvatarSolto(diametro, sincronizada);
  const avatar = (
    <View
      accessible
      accessibilityLabel={`Avatar de @${nome}`}
      style={{
        width: diametro,
        height: diametro,
        borderRadius: diametro / 2,
        backgroundColor: avatarCor,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {avatarTipo === "opcao" ? (
        <Image
          source={{ uri: avatarUri }}
          resizeMode="cover"
          style={{
            position: "absolute",
            width: encaixe.ladoImagem,
            height: encaixe.ladoImagem,
            left: encaixe.deslocamento,
            top: encaixe.deslocamento,
          }}
        />
      ) : (
        <Text
          maxFontSizeMultiplier={1.4}
          style={{
            color: "#FFFFFF",
            fontSize: diametro / 2.7,
            fontWeight: "800",
          }}
        >
          {iniciaisPerfil(nome.replace(/_/g, " "))}
        </Text>
      )}
    </View>
  );
  if (!nivelBorda) return avatar;
  // nivelBorda e o nivel atual da pessoa; a borda mostrada e a
  // escolhida (colecao + nivel abaixo ja desbloqueado, se houver).
  const escolha = colecaoBorda
    ? { colecao: colecaoBorda, nivel: null }
    : escolhaSalva;
  return (
    <AvatarComBorda
      tamanho={tamanho}
      nivel={nivelBordaResolvido(escolha, nivelBorda)}
      colecao={escolha.colecao}
    >
      {avatar}
    </AvatarComBorda>
  );
}
