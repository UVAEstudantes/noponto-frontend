import { Bus, BusFront, TrainTrack, TrainFrontTunnel, TramFront, Layers, Star } from "lucide-react-native";

// sobreCor: texto/icone legivel quando a cor do modal vira fundo (item
// ativo do menu). Branco sobre ambar/azul/verde ficava ilegivel.
const IDENTIDADE_MODAL = {
  todos: { Icon: Layers, cor: "#64748B", texto: "#475569", sobreCor: "#FFFFFF" },
  favoritos: { Icon: Star, cor: "#F59E0B", texto: "#A65D00", sobreCor: "#1E1E1E" },
  onibus: { Icon: BusFront, cor: "#F59E0B", texto: "#A65D00", sobreCor: "#1E1E1E" },
  brt: { Icon: Bus, cor: "#0EA5E9", texto: "#036A99", sobreCor: "#1E1E1E" },
  trem: { Icon: TrainTrack, cor: "#A855F7", texto: "#7E22CE", sobreCor: "#FFFFFF" },
  metro: { Icon: TrainFrontTunnel, cor: "#14B8A6", texto: "#0F766E", sobreCor: "#1E1E1E" },
  vlt: { Icon: TramFront, cor: "#EC4899", texto: "#BE185D", sobreCor: "#FFFFFF" },
};

export function identidadeModalMapa(id?: string | null) {
  return IDENTIDADE_MODAL[id as keyof typeof IDENTIDADE_MODAL] ?? IDENTIDADE_MODAL.onibus;
}
