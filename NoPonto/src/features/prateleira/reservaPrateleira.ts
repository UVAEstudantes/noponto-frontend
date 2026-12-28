import type { ItemPrateleira } from "./catalogoPrateleira";
export type ItemReservaPrateleira={item:ItemPrateleira;svg:string};
// Sem arte inventada de reserva: sem rede/cache a tela mostra vazio honesto.
export const RESERVA_PRATELEIRA: ItemReservaPrateleira[]=[];
