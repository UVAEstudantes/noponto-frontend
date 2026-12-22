import Svg, { Circle, Path } from "react-native-svg";
import { TrainTrack } from "lucide-react-native";

type PropsIconeModal = { color?: any; size?: any; strokeWidth?: any };

function base({ color = "currentColor", size = 24, strokeWidth = 2 }: PropsIconeModal) {
  return { width: Number(size), height: Number(size), viewBox: "0 0 24 24", fill: "none", stroke: color as string, strokeWidth: Number(strokeWidth), strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
}

// Trem: icone original do Lucide, sem redesenho.
export const IconeTrem = TrainTrack;

// Metro: frente arredondada saindo do arco do tunel, para-brisa panoramico.
export function IconeMetro(props: PropsIconeModal) {
  return (
    <Svg {...base(props)}>
      <Path d="M3.5 20.5v-7.2C3.5 7.6 7.3 3.5 12 3.5s8.5 4.1 8.5 9.8v7.2" />
      <Path d="M7 20.5v-8.1c0-2.8 2.2-5 5-5s5 2.2 5 5v8.1" />
      <Path d="M7.6 12.4c1.3-1 2.8-1.5 4.4-1.5s3.1.5 4.4 1.5M7 16h10" />
      <Circle cx="9.3" cy="18.1" r=".7" fill={(props.color as string) ?? "currentColor"} stroke="none" />
      <Circle cx="14.7" cy="18.1" r=".7" fill={(props.color as string) ?? "currentColor"} stroke="none" />
      <Path d="M2.8 20.5h18.4" />
    </Svg>
  );
}

// VLT carioca: bonde baixo e articulado, pantografo e trilho embutido na rua.
export function IconeVlt(props: PropsIconeModal) {
  return (
    <Svg {...base(props)}>
      <Path d="M7.5 3h9M9 3l3 2.4L15 3M10 6.2h4" />
      <Path d="M5.2 19V10c0-2.1 1.7-3.8 3.8-3.8h6c2.1 0 3.8 1.7 3.8 3.8v9" />
      <Path d="M5.2 19h13.6M5.8 11.8h12.4M12 6.2v12.8" />
      <Path d="M7.2 15.4h2.5M14.3 15.4h2.5" />
      <Path d="M3 21h18M6.5 19l-1 2M17.5 19l1 2" />
    </Svg>
  );
}
