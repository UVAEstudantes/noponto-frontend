export type OpcaoTecladoLinha = { rotulo: string; busca: string; cor: string };

export const LINHAS_METRO_TECLADO: OpcaoTecladoLinha[][] = [
  [
    { rotulo: "Linha 1 Azul", busca: "Linha 1 Azul", cor: "#2563EB" },
    { rotulo: "Linha 2 Verde", busca: "Linha 2 Verde", cor: "#16A34A" },
  ],
  [
    { rotulo: "Linha 4 Amarela", busca: "Linha 4 Amarela", cor: "#EAB308" },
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
