// Rotina de rota: origem e destino guardados com horario e dias,
// no mesmo desenho da programacao do Radar (hora local + dias da
// semana, 0 = domingo). A persistencia fica em rotinas.ts; aqui so
// as regras puras, para teste sem aparelho.
export interface PontoRotina {
  nome: string;
  latitude: number;
  longitude: number;
  detalhe?: string | null;
  tipo?: string | null;
}

// Como o percurso guiado avisa: clima so quando ha chuva, nunca
// ou tudo (chuva, sol forte e calor); descida so na parada de
// descer ou ja tres paradas antes.
export type AvisoClimaRotina = "chuva" | "nunca" | "tudo";
export type AvisoDescerRotina = "descida" | "tresAntes";
// Voz do percurso: desligada, so veiculos proximos do embarque,
// so descida e chegada, so problemas da rota, guia completo
// (pegar onde, descer onde, proximo trecho) ou tudo.
export type VozPercursoRotina =
  | "desligada" | "veiculos" | "descida" | "problemas" | "guia" | "tudo";

export interface RotinaRota {
  id: string;
  nome: string;
  origem: PontoRotina;
  destino: PontoRotina;
  // Saida planejada. Quando chegadaAlvoLocal existe, ela manda e a
  // saida vira calculo (alvo - tempo da rota - margem); horaLocal
  // fica como a ultima saida conhecida, para card e compatibilidade.
  horaLocal: string;
  chegadaAlvoLocal?: string | null;
  margemMinutos?: number;
  clima?: AvisoClimaRotina;
  avisoDescer?: AvisoDescerRotina;
  voz?: boolean;
  vozModo?: VozPercursoRotina;
  notificacao?: boolean;
  dias: number[];
  ativa: boolean;
}

export const ROTINA_PADRAO = {
  margemMinutos: 5,
  clima: "chuva" as AvisoClimaRotina,
  avisoDescer: "tresAntes" as AvisoDescerRotina,
  voz: false,
  vozModo: "desligada" as VozPercursoRotina,
  notificacao: true,
};

function pontoValido(valor: unknown): PontoRotina | null {
  if (!valor || typeof valor !== "object") return null;
  const ponto = valor as Record<string, unknown>;
  const nome = typeof ponto.nome === "string" ? ponto.nome.trim() : "";
  const latitude = Number(ponto.latitude);
  const longitude = Number(ponto.longitude);
  if (!nome || !Number.isFinite(latitude) || !Number.isFinite(longitude))
    return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180)
    return null;
  return {
    nome,
    latitude,
    longitude,
    detalhe: typeof ponto.detalhe === "string" ? ponto.detalhe : null,
    tipo: typeof ponto.tipo === "string" ? ponto.tipo : null,
  };
}

// Nome padrao quando a pessoa nao batiza a rotina: o destino manda,
// que e como ela reconhece o caminho na lista.
export function nomePadraoRotina(origem: PontoRotina, destino: PontoRotina) {
  return `Para ${destino.nome}`.slice(0, 80);
}

// Aceita so rotina completa e coerente; registro antigo ou quebrado
// no aparelho nao entra na lista nem quebra a tela.
export function normalizarRotina(valor: unknown): RotinaRota | null {
  if (!valor || typeof valor !== "object") return null;
  const bruto = valor as Record<string, unknown>;
  const origem = pontoValido(bruto.origem);
  const destino = pontoValido(bruto.destino);
  if (!origem || !destino) return null;
  const horaValida = (valor: unknown) =>
    typeof valor === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(valor)
      ? valor : null;
  const horaLocal = horaValida(bruto.horaLocal) ?? "08:00";
  const margem = Number(bruto.margemMinutos);
  const dias = Array.isArray(bruto.dias)
    ? [...new Set(bruto.dias.filter(
        (dia): dia is number =>
          Number.isInteger(dia) && (dia as number) >= 0 && (dia as number) <= 6,
      ))].sort((a, b) => a - b)
    : [];
  const nome =
    typeof bruto.nome === "string" && bruto.nome.trim()
      ? bruto.nome.trim().slice(0, 80)
      : nomePadraoRotina(origem, destino);
  return {
    id: typeof bruto.id === "string" && bruto.id ? bruto.id : "",
    nome,
    origem,
    destino,
    horaLocal,
    chegadaAlvoLocal: horaValida(bruto.chegadaAlvoLocal),
    margemMinutos: Number.isFinite(margem)
      ? Math.max(0, Math.min(60, Math.round(margem)))
      : ROTINA_PADRAO.margemMinutos,
    clima: bruto.clima === "nunca" || bruto.clima === "tudo"
      ? bruto.clima : ROTINA_PADRAO.clima,
    avisoDescer: bruto.avisoDescer === "descida"
      ? "descida" : ROTINA_PADRAO.avisoDescer,
    voz: bruto.voz === true
      || (bruto.vozModo != null && bruto.vozModo !== "desligada"),
    vozModo: bruto.vozModo === "veiculos" || bruto.vozModo === "descida"
      || bruto.vozModo === "problemas" || bruto.vozModo === "guia"
      || bruto.vozModo === "tudo"
      ? bruto.vozModo
      : bruto.voz === true ? "tudo" : "desligada",
    notificacao: bruto.notificacao !== false,
    dias: dias.length ? dias : [1, 2, 3, 4, 5],
    ativa: bruto.ativa !== false,
  };
}

const mesmoPonto = (a: PontoRotina, b: PontoRotina) =>
  Math.abs(a.latitude - b.latitude) < 0.00001 &&
  Math.abs(a.longitude - b.longitude) < 0.00001;

// Mesma origem e mesmo destino e a mesma rotina: salvar de novo pelo
// modo rotas atualiza a existente em vez de duplicar o card.
export function mesmaRotina(a: RotinaRota, b: RotinaRota) {
  return mesmoPonto(a.origem, b.origem) && mesmoPonto(a.destino, b.destino);
}

// Aplica a rotina na lista sem duplicar: casa pelo id quando ele
// existe, senao pela origem e destino, mantendo o id antigo.
export function aplicarRotina(
  lista: readonly RotinaRota[],
  rotina: RotinaRota,
): RotinaRota[] {
  const indice = lista.findIndex(
    (item) => (rotina.id && item.id === rotina.id) || mesmaRotina(item, rotina),
  );
  if (indice < 0) return [rotina, ...lista];
  const atualizada = { ...rotina, id: lista[indice].id || rotina.id };
  return lista.map((item, i) => (i === indice ? atualizada : item));
}
