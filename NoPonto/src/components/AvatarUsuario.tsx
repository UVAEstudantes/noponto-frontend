import React from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { iniciaisPerfil } from "@/src/features/perfil/perfilLocal";
import type {
  AvatarOpcao,
  AvatarTipo,
} from "@/src/services/perfilPublico";

// Avatar de quem aparece no NoPonto: iniciais sobre a cor escolhida
// ou uma das cinco carinhas de transporte desenhadas aqui dentro
// (SVG interno, sem imagem externa nem emoji). O fundo é sempre a
// cor escolhida, então a prévia no editor é o que aparece no
// comentário e no perfil.

function Carinha({ opcao }: { opcao: AvatarOpcao }) {
  const olho = "#263238";
  const bochecha = "#FFAB91";
  const olhos = (
    <>
      <Circle cx="38" cy="52" r="4" fill={olho} />
      <Circle cx="62" cy="52" r="4" fill={olho} />
      <Circle cx="39.5" cy="50.5" r="1.3" fill="#FFFFFF" />
      <Circle cx="63.5" cy="50.5" r="1.3" fill="#FFFFFF" />
      <Path
        d="M42 62 Q50 69 58 62"
        stroke={olho}
        strokeWidth="3.4"
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx="29" cy="60" r="4.4" fill={bochecha} opacity="0.75" />
      <Circle cx="71" cy="60" r="4.4" fill={bochecha} opacity="0.75" />
    </>
  );
  switch (opcao) {
    case "vlt":
      return (
        <>
          <Path d="M50 8 L38 24 M50 8 L62 24" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
          <Rect x="22" y="24" width="56" height="48" rx="14" fill="#FFFFFF" />
          <Rect x="22" y="24" width="56" height="15" rx="7.5" fill="#FFC107" />
          {olhos}
          <Circle cx="34" cy="78" r="5" fill="#263238" />
          <Circle cx="66" cy="78" r="5" fill="#263238" />
        </>
      );
    case "trem":
      return (
        <>
          <Rect x="24" y="16" width="52" height="58" rx="12" fill="#FFFFFF" />
          <Rect x="24" y="16" width="52" height="14" rx="7" fill="#159875" />
          <Rect x="24" y="66" width="52" height="8" fill="#159875" />
          {olhos}
          <Path d="M34 82 L26 92 M66 82 L74 92" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
        </>
      );
    case "barca":
      return (
        <>
          <Rect x="34" y="22" width="32" height="26" rx="6" fill="#FFFFFF" />
          <Rect x="34" y="22" width="32" height="9" rx="4.5" fill="#315AA0" />
          <Path d="M16 52 L84 52 L74 74 L28 74 Z" fill="#FFC107" />
          <Circle cx="41" cy="60" r="3.6" fill={olho} />
          <Circle cx="59" cy="60" r="3.6" fill={olho} />
          <Path d="M44 67 Q50 71.5 56 67" stroke={olho} strokeWidth="3" strokeLinecap="round" fill="none" />
          <Path d="M12 84 Q22 78 32 84 T52 84 T72 84 T92 84" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" fill="none" opacity="0.9" />
        </>
      );
    case "ponto":
      return (
        <>
          <Path
            d="M50 90 C50 90 22 62 22 40 a28 28 0 1 1 56 0 C78 62 50 90 50 90 Z"
            fill="#FFC107"
          />
          <Circle cx="50" cy="40" r="17" fill="#FFFFFF" />
          <Circle cx="44" cy="38" r="3" fill={olho} />
          <Circle cx="56" cy="38" r="3" fill={olho} />
          <Path d="M44.5 45 Q50 49.5 55.5 45" stroke={olho} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </>
      );
    default:
      return (
        <>
          <Rect x="18" y="24" width="64" height="46" rx="13" fill="#FFFFFF" />
          <Rect x="18" y="24" width="64" height="14" rx="7" fill="#FFC107" />
          <Rect x="18" y="62" width="64" height="8" fill="#FFC107" />
          {olhos}
          <Circle cx="32" cy="76" r="6" fill="#263238" />
          <Circle cx="68" cy="76" r="6" fill="#263238" />
          <Circle cx="32" cy="76" r="2.4" fill="#FFFFFF" />
          <Circle cx="68" cy="76" r="2.4" fill="#FFFFFF" />
        </>
      );
  }
}

export default function AvatarUsuario({
  nome,
  avatarTipo = "iniciais",
  avatarCor,
  avatarOpcao = "onibus",
  tamanho = 44,
}: {
  nome: string;
  avatarTipo?: AvatarTipo;
  avatarCor: string;
  avatarOpcao?: AvatarOpcao;
  tamanho?: number;
}) {
  return (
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
        <Svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
          <Carinha opcao={avatarOpcao} />
        </Svg>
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
}
