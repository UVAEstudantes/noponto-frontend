import React from "react";
import { Image, Text, View } from "react-native";
import { iniciaisPerfil } from "@/src/features/perfil/perfilLocal";
import type {
  AvatarOpcao,
  AvatarTipo,
} from "@/src/services/perfilPublico";
import { AVATAR_OPCAO_IMAGENS } from "./avatarOpcoesImagens";
import {
  useGeometriaPadraoPrateleira,
  useImagemPrateleiraOrigem,
} from "@/src/features/prateleira/prateleiraAparelho";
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
// Tamanho fixo, geometria do catalogo v6 (canvas 768, centro
// 384, disco de 450 = 0,5859375 da caixa, transparente fora):
// com borda, avatar e moldura ocupam a mesma caixa quadrada, no
// mesmo tamanho e centro, avatar atras e moldura por cima, sem
// zoom de respiro e sem recorte extra. Sem borda, o disco visivel
// mede o tamanho pedido. A reserva local (cena cheia) entra
// recortada no mesmo disco.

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
  const geometria = useGeometriaPadraoPrateleira();
  const { uri: avatarUri, sincronizada } = useImagemPrateleiraOrigem(
    `avatar-${avatarOpcao}`,
    AVATAR_OPCAO_IMAGENS[avatarOpcao],
  );
  // Com borda, a caixa e a da moldura (externoAvatar x tamanho) e
  // o disco visivel e 450/768 dela; sem borda, o disco e o
  // tamanho pedido. Arte do site com borda: a imagem ocupa a
  // caixa inteira da moldura, atras dela, sem recorte.
  const caixaMoldura = tamanho * GEOMETRIA_MOLDURA.externoAvatar;
  const fracaoDisco = geometria?.fracaoDisco ?? GEOMETRIA_MOLDURA.disco;
  const diametro = nivelBorda ? caixaMoldura * fracaoDisco : tamanho;
  const mesmaCaixa = !!nivelBorda && avatarTipo === "opcao" && sincronizada;
  const encaixe = encaixeAvatarSolto(diametro, sincronizada, geometria);
  const avatar = (
    <View
      accessible
      accessibilityLabel={`Avatar de @${nome}`}
      style={
        mesmaCaixa
          ? {
              width: caixaMoldura,
              height: caixaMoldura,
              alignItems: "center",
              justifyContent: "center",
            }
          : {
              width: diametro,
              height: diametro,
              borderRadius: diametro / 2,
              backgroundColor: avatarCor,
              alignItems: "center",
              justifyContent: "center",
              // Arte do site ja vem em disco transparente: sem
              // recorte extra. Reserva/iniciais recortam redondo.
              overflow:
                avatarTipo === "opcao" && sincronizada
                  ? "visible"
                  : "hidden",
            }
      }
    >
      {avatarTipo === "opcao" ? (
        <Image
          source={{ uri: avatarUri }}
          resizeMode="cover"
          style={
            mesmaCaixa
              ? {
                  position: "absolute",
                  width: caixaMoldura,
                  height: caixaMoldura,
                  left: 0,
                  top: 0,
                }
              : {
                  position: "absolute",
                  width: encaixe.ladoImagem,
                  height: encaixe.ladoImagem,
                  left: encaixe.deslocamento,
                  top: encaixe.deslocamento,
                }
          }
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
