import React, { useEffect, useRef } from "react";
import { Animated, type ViewStyle } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { useTema } from "@/src/hooks/useTema";
import { useMovimentoReduzido } from "@/src/components/demo/InterfaceDemo";

// Skeleton com cara de mapa enquanto a WebView carrega: ruas,
// quarteiroes, parque, agua e um tracado, desenhados em SVG estatico
// leve, sem imagem e sem atrasar o mapa real. Um pulso so no desenho
// inteiro, parado com movimento reduzido. As cores acompanham o tema
// para a troca pelo mapa de verdade nao piscar.
const PALETAS = {
  claro: {
    fundo: "#F1EFE7",
    quarteirao: "#E6E1D3",
    quarteiraoSuave: "#ECE8DC",
    parque: "#D9E7CC",
    agua: "#C9DFEC",
    ruaBorda: "#D8D1BE",
    rua: "#FFFFFF",
    avenida: "#F8D488",
    rotulo: "#D9D3C2",
    tracado: "#E8A90C",
    parada: "#FFFFFF",
    local: "#38BDF8",
  },
  escuro: {
    fundo: "#171A1E",
    quarteirao: "#20242A",
    quarteiraoSuave: "#1C2026",
    parque: "#1C2B23",
    agua: "#15242F",
    ruaBorda: "#101216",
    rua: "#2E343D",
    avenida: "#6E5626",
    rotulo: "#2A3038",
    tracado: "#FFC107",
    parada: "#1B1F24",
    local: "#7DD3FC",
  },
} as const;

// Ruas principais e secundarias do desenho, em coordenadas do viewBox.
const RUAS = [
  "M-20 92 L420 58",
  "M-20 188 L420 214",
  "M-20 318 L420 286",
  "M-20 438 L420 470",
  "M58 -20 L96 540",
  "M168 -20 L146 540",
  "M282 -20 L318 540",
  "M-20 252 L180 128 L420 150",
  "M84 540 L214 330 L420 356",
];
const AVENIDA = "M-30 402 L150 268 L292 150 L430 36";
const TRACADO = "M36 486 L118 392 L146 300 L226 236 L282 150 L352 84";

export default function SkeletonMapa({ style }: { style?: ViewStyle }) {
  const { temaAtual } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const cores = PALETAS[temaAtual === "escuro" ? "escuro" : "claro"];
  const opacidade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (movimentoReduzido) {
      opacidade.stopAnimation();
      opacidade.setValue(1);
      return;
    }
    const animacao = Animated.loop(
      Animated.sequence([
        Animated.timing(opacidade, {
          toValue: 0.72,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(opacidade, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    animacao.start();
    return () => animacao.stop();
  }, [movimentoReduzido, opacidade]);

  return (
    <Animated.View
      accessibilityLabel="Carregando mapa"
      style={[{ flex: 1, backgroundColor: cores.fundo, opacity: opacidade }, style]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 400 520" preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={400} height={520} fill={cores.fundo} />
        {/* Agua entrando pelo canto, como a baia no mapa de verdade. */}
        <Path
          d="M400 330 C330 356 356 420 400 448 L400 520 L252 520 C292 462 268 402 318 362 C348 338 376 330 400 330 Z"
          fill={cores.agua}
        />
        {/* Parque e quarteiroes entre as ruas. */}
        <Path d="M18 108 L128 96 L138 172 L24 178 Z" fill={cores.parque} />
        <G fill={cores.quarteirao}>
          <Rect x={176} y={22} width={82} height={52} rx={5} transform="rotate(-4 217 48)" />
          <Rect x={18} y={206} width={104} height={84} rx={5} />
          <Rect x={176} y={232} width={92} height={66} rx={5} transform="rotate(3 222 265)" />
          <Rect x={112} y={344} width={96} height={72} rx={5} />
          <Rect x={24} y={452} width={118} height={54} rx={5} />
        </G>
        <G fill={cores.quarteiraoSuave}>
          <Rect x={306} y={96} width={76} height={58} rx={5} />
          <Rect x={196} y={118} width={70} height={54} rx={5} transform="rotate(-3 231 145)" />
          <Rect x={330} y={226} width={58} height={44} rx={5} />
          <Rect x={236} y={404} width={84} height={48} rx={5} transform="rotate(-4 278 428)" />
        </G>
        {/* Ruas: contorno primeiro, miolo claro por cima. */}
        <G fill="none" strokeLinecap="round">
          {RUAS.map((d) => (
            <Path key={`borda-${d}`} d={d} stroke={cores.ruaBorda} strokeWidth={13} />
          ))}
          {RUAS.map((d) => (
            <Path key={`rua-${d}`} d={d} stroke={cores.rua} strokeWidth={9} />
          ))}
          <Path d={AVENIDA} stroke={cores.ruaBorda} strokeWidth={19} />
          <Path d={AVENIDA} stroke={cores.avenida} strokeWidth={14} />
        </G>
        {/* Rotulos de rua como barras curtas, sem texto inventado. */}
        <G fill={cores.rotulo}>
          <Rect x={196} y={66} width={64} height={7} rx={3.5} transform="rotate(-4 228 70)" />
          <Rect x={36} y={292} width={52} height={7} rx={3.5} transform="rotate(3 62 296)" />
          <Rect x={300} y={300} width={58} height={7} rx={3.5} transform="rotate(-5 329 304)" />
        </G>
        {/* Tracado de uma linha com paradas, no ambar do app. */}
        <Path
          d={TRACADO}
          fill="none"
          stroke={cores.tracado}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1 10"
          opacity={0.85}
        />
        <G fill={cores.parada} stroke={cores.tracado} strokeWidth={2.5}>
          <Circle cx={118} cy={392} r={6} />
          <Circle cx={188} cy={266} r={6} />
          <Circle cx={282} cy={150} r={6} />
          <Circle cx={352} cy={84} r={6} />
        </G>
        {/* Posicao do usuario, parada, sem anel pulsando. */}
        <Circle cx={214} cy={356} r={17} fill={cores.local} opacity={0.18} />
        <Circle cx={214} cy={356} r={7} fill={cores.local} stroke={cores.parada} strokeWidth={2.5} />
      </Svg>
    </Animated.View>
  );
}
