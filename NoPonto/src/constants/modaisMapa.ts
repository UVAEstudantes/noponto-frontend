import { Layers, Star } from "lucide-react-native";
import {
  IconeBarca,
  IconeBrt,
  IconeMetro,
  IconeOnibus,
  IconeTrem,
  IconeVlt,
} from "@/src/components/iconesModais";

// sobreCor: texto/icone legivel quando a cor do modal vira fundo (item
// ativo do menu). Branco sobre ambar/azul/verde ficava ilegivel.
const IDENTIDADE_MODAL = {
  todos: { Icon: Layers, cor: "#64748B", texto: "#475569", sobreCor: "#FFFFFF" },
  favoritos: { Icon: Star, cor: "#F59E0B", texto: "#A65D00", sobreCor: "#1E1E1E" },
  onibus: { Icon: IconeOnibus, cor: "#F59E0B", texto: "#A65D00", sobreCor: "#1E1E1E" },
  brt: { Icon: IconeBrt, cor: "#0EA5E9", texto: "#036A99", sobreCor: "#1E1E1E" },
  trem: { Icon: IconeTrem, cor: "#A855F7", texto: "#7E22CE", sobreCor: "#FFFFFF" },
  metro: { Icon: IconeMetro, cor: "#14B8A6", texto: "#0F766E", sobreCor: "#1E1E1E" },
  vlt: { Icon: IconeVlt, cor: "#EC4899", texto: "#BE185D", sobreCor: "#FFFFFF" },
  barca: { Icon: IconeBarca, cor: "#0284C7", texto: "#075985", sobreCor: "#FFFFFF" },
};

export function identidadeModalMapa(id?: string | null) {
  return IDENTIDADE_MODAL[id as keyof typeof IDENTIDADE_MODAL] ?? IDENTIDADE_MODAL.onibus;
}
