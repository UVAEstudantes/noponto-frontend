import { AVATAR_OPCAO_IMAGENS } from "@/src/components/avatarOpcoesImagens";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";
import { BORDAS_PERFIL, MOLDURAS_CONQUISTA } from "@/src/features/perfil/bordasImagens";
import type { ItemPrateleira, TipoPrateleira } from "./catalogoPrateleira";

export type ItemReservaPrateleira = { item: ItemPrateleira; uri: string };

function entrada(codigo: string, nome: string, tipo: TipoPrateleira, uri: string, nivel = 1, colecao = "local"): ItemReservaPrateleira {
  return { item: { codigo, nome, tipo, nivel, colecao, versao: 1, link: "", ativo: true, formato: "webp", largura: 512, altura: 512 }, uri };
}

// Reserva real embutida: as artes que o app ja usa, nunca tela vazia
// sem rede/cache. A prateleira do site substitui pelo mesmo codigo.
export const RESERVA_PRATELEIRA: ItemReservaPrateleira[] = [
  ...Object.entries(AVATAR_OPCAO_IMAGENS).map(([codigo, uri]) =>
    entrada(`avatar-${codigo}`, codigo, "avatar", uri)),
  entrada("banner-barcas", "Baía", "banner", imagensInsignias.barcas),
  entrada("banner-ceuNota5", "Céu de nota 5", "banner", imagensInsignias.ceuNota5),
  entrada("banner-onibus", "Busão", "banner", imagensInsignias.onibus),
  entrada("banner-trem", "Trilhos", "banner", imagensInsignias.trem),
  entrada("banner-porSolBaia", "Farol", "banner", imagensInsignias.vigilante),
  ...(["a", "b"] as const).flatMap((colecao) =>
    BORDAS_PERFIL[colecao].map((uri, i) =>
      entrada(`moldura-perfil-${colecao}-${i + 1}`, `Nível ${i + 1}`, "moldura-perfil", uri, i + 1, `colecao-${colecao.toUpperCase()}`))),
  ...Object.entries(MOLDURAS_CONQUISTA).map(([codigo, uri]) =>
    entrada(`moldura-conquista-${codigo}`, codigo, "moldura-conquista", uri)),
  ...Object.entries(imagensInsignias).map(([codigo, uri]) =>
    entrada(`insignia-${codigo}`, codigo, "insignia", uri)),
];
