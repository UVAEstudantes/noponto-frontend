import { fontesIndicadores } from "./indicadoresSvg.generated";

export const modaisIndicadores = [
  { id: "onibus", nome: "Ônibus" },
  { id: "brt", nome: "BRT" },
  { id: "trem", nome: "Trem" },
  { id: "metro", nome: "Metrô" },
  { id: "vlt", nome: "VLT" },
  { id: "barca", nome: "Barcas" },
] as const;
export type ModalIndicador = (typeof modaisIndicadores)[number]["id"];

type AssetIndicador = {
  svg: string;
  largura: number;
  altura: number;
  /** Ponto GPS em pixels de apresentacao. */
  ancoraY: number;
  orientacao: number;
};
function asset(
  caminho: string,
  dimensoes: { largura: number; altura: number } = { largura: 14, altura: 42 },
): AssetIndicador {
  const svg = fontesIndicadores[caminho];
  if (!svg) throw new Error(`Indicador ausente: ${caminho}`);
  return {
    svg,
    largura: dimensoes.largura,
    altura: dimensoes.altura,
    ancoraY: dimensoes.altura / 2,
    orientacao: 0,
  };
}
// Barca curta e larga no mapa. O desenho ocupa so o meio do canvas
// 80x240 (corpo de x=17 a x=63, quase toda a altura), entao a caixa
// precisa ser bem mais larga que alta para o corpo visivel ler largo
// e curto: em 54x40 ele aparece com ~31x38 px no mapa e ~43x54 na
// previa de Configuracoes (1.4x), em vez dos ~24x42 de antes, que
// liam finos e compridos como um trem na agua. VLT e metro so um
// pouco mais largos que o padrao, sem exagerar.
const dimensoesBarca = { largura: 54, altura: 40 };
const dimensoesLargo = { largura: 16, altura: 42 };
const pin: AssetIndicador = {
  ...asset("classico/pin.svg", { largura: 20, altura: 23 }),
  ancoraY: 10,
  orientacao: 180,
};
export const familiasIndicadores = {
  classico: { nome: "Clássico", assets: { onibus: pin, brt: pin, trem: pin, metro: pin, vlt: pin, barca: pin } },
  padrao: {
    nome: "Padrão",
    assets: {
      onibus: asset("padrao/onibus.svg"),
      brt: asset("padrao/brt.svg"),
      trem: asset("padrao/trem.svg"),
      metro: asset("padrao/metro.svg", dimensoesLargo),
      vlt: asset("padrao/vlt.svg", dimensoesLargo),
      barca: asset("padrao/barca.svg", dimensoesBarca),
    },
  },
  realista: {
    nome: "Realista",
    assets: {
      onibus: asset("realista/onibus.svg"),
      brt: asset("realista/brt.svg"),
      trem: asset("realista/trem.svg"),
      metro: asset("realista/metro.svg", dimensoesLargo),
      vlt: asset("realista/vlt.svg", dimensoesLargo),
      barca: asset("realista/barca.svg", dimensoesBarca),
    },
  },
};
export type EstiloIndicador = keyof typeof familiasIndicadores;
export const estilosIndicadores = Object.entries(familiasIndicadores).map(
  ([id, familia]) => ({
    id: id as EstiloIndicador,
    nome: familia.nome,
  }),
);
export type PreferenciasIndicadores = {
  mostrarDirecao: boolean;
  global: boolean;
  estiloGlobal: EstiloIndicador;
  individuais: Record<ModalIndicador, EstiloIndicador>;
};
export const indicadoresPadrao: PreferenciasIndicadores = {
  mostrarDirecao: true,
  global: true,
  estiloGlobal: "padrao",
  individuais: { onibus: "padrao", brt: "padrao", trem: "padrao", metro: "padrao", vlt: "padrao", barca: "padrao" },
};
export function validarPreferenciasIndicadores(
  valor: unknown,
): PreferenciasIndicadores {
  const dados = valor as Partial<PreferenciasIndicadores> | null;
  const estilo = (v: unknown): EstiloIndicador => {
    if (typeof v === "string" && Object.prototype.hasOwnProperty.call(familiasIndicadores, v))
      return v as EstiloIndicador;
    console.warn("[Indicadores] Estilo inválido; usando Padrão:", v);
    return "padrao";
  };
  return {
    mostrarDirecao: typeof dados?.mostrarDirecao === "boolean" ? dados.mostrarDirecao : true,
    global: typeof dados?.global === "boolean" ? dados.global : true,
    estiloGlobal: estilo(dados?.estiloGlobal),
    individuais: Object.fromEntries(
      modaisIndicadores.map(({ id }) => [id, estilo(dados?.individuais?.[id])]),
    ) as PreferenciasIndicadores["individuais"],
  };
}
export function estilosEfetivos(preferencias: PreferenciasIndicadores) {
  return Object.fromEntries(
    modaisIndicadores.map(({ id }) => [
      id,
      preferencias.global
        ? preferencias.estiloGlobal
        : preferencias.individuais[id],
    ]),
  ) as PreferenciasIndicadores["individuais"];
}
