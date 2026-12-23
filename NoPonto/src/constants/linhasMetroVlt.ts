export type OpcaoTecladoLinha = { rotulo: string; busca: string; cor: string };

export const LINHAS_METRO_TECLADO: OpcaoTecladoLinha[][] = [
  [
    { rotulo: "Linha 1 Azul", busca: "Linha 1", cor: "#2563EB" },
    { rotulo: "Linha 2 Verde", busca: "Linha 2", cor: "#16A34A" },
  ],
  [
    { rotulo: "Linha 4 Amarela", busca: "Linha 4", cor: "#EAB308" },
  ],
];

export const LINHAS_BARCA_TECLADO: OpcaoTecladoLinha[][] = [
  [
    { rotulo: "Arariboia", busca: "Arariboia", cor: "#0284C7" },
    { rotulo: "Charitas", busca: "Charitas", cor: "#0D9488" },
  ],
  [
    { rotulo: "Paquetá", busca: "Paquetá", cor: "#7C3AED" },
    { rotulo: "Cocotá", busca: "Cocotá", cor: "#EA580C" },
  ],
  // Costa Verde (turisticas): a tecla busca pela origem; o selo
  // "Turistica" aparece no resultado.
  [
    { rotulo: "Mangaratiba", busca: "Mangaratiba", cor: "#0F766E" },
    { rotulo: "Angra dos Reis", busca: "Angra dos Reis", cor: "#15803D" },
  ],
];

export const LINHAS_VLT_TECLADO: OpcaoTecladoLinha[][] = [
  [
    { rotulo: "Linha 1 Azul", busca: "Linha 1 Azul", cor: "#2563EB" },
    { rotulo: "Linha 2 Verde", busca: "Linha 2 Verde", cor: "#16A34A" },
  ],
  [
    { rotulo: "Linha 3 Amarela", busca: "Linha 3 Amarela", cor: "#EAB308" },
    { rotulo: "Linha 4 Laranja", busca: "Linha 4 Laranja", cor: "#F97316" },
  ],
];
