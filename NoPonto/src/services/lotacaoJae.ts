import type { TipoDiaFrequencia } from "./frequencia";

// Lotacao tipica inferida dos pagamentos do Jae, na aba propria do
// card de frequencia da linha. O Jae mede embarque (validacao paga), nao
// ocupacao do veiculo: a lotacao aqui e tendencia inferida de
// embarques por viagem na linha ou na estacao, nunca percentual e
// nunca tempo real (a base validada do Jae e D-1). Por isso a tela
// rotula "inferida dos embarques Jae" e mostra a data da base.
//
// Contrato do backend (perfil por hora e tipo de dia):
//   GET /jae/perfil-lotacao/por-padrao-versao/{padraoVersaoId}?paradaId={paradaId}
//   {
//     padraoVersaoId: string,
//     paradaId: string,
//     atualizadoEmUtc: string,
//     baseAte: string,            // ultimo dia validado, "2026-12-22"
//     tiposDia: [{
//       tipoDia: "util" | "sabado" | "domingo",
//       horas: [{
//         hora: number,                 // 0 a 23, hora local
//         embarquesPorHora: number | null,
//         embarquesPorViagem: number | null, // embarques / viagens observadas
//         nivelLotacao: "tranquilo" | "moderado" | "movimentado" | "cheio" | null,
//         amostraDias: number | null,
//         medindo: boolean              // sem amostra minima: numeros nulos
//       }]
//     }]
//   }
// O nivel e calculado no backend (embarques por viagem contra limiares
// calibrados); o front nao inventa faixa. Sem o endpoint, sem base ou
// fora do BRT, a secao simplesmente nao aparece e o grafico de
// frequencia segue como esta. Mesmo desenho da flag da frequencia:
// ligado por padrao; EXPO_PUBLIC_LOTACAO_JAE_ENABLED=false desliga e
// a tela nem chama o endpoint.
export const LOTACAO_JAE_ENABLED =
  process.env.EXPO_PUBLIC_LOTACAO_JAE_ENABLED !== "false";

export type NivelLotacao =
  | "tranquilo"
  | "moderado"
  | "movimentado"
  | "cheio";

export interface HoraLotacaoJae {
  hora: number;
  embarquesPorHora: number | null;
  embarquesPorViagem: number | null;
  nivel: NivelLotacao | null;
  amostraDias: number | null;
  medindo: boolean;
}

export interface PerfilLotacaoJae {
  padraoVersaoId: string;
  paradaId: string;
  // "estacao": catraca da estacao BRT selecionada; "linha": perfil
  // da linha aberta. O texto da tela segue o escopo, nunca chama
  // perfil de linha de leitura da parada.
  escopo: "linha" | "estacao";
  tipoDia: TipoDiaFrequencia;
  atualizadoEm: string | null;
  baseAte: string | null;
  horas: HoraLotacaoJae[];
}

// Busca onde o Jae tem perfil casavel com a tela: onibus e BRT pela
// linha do padrao e, no BRT com estacao escolhida, pela catraca da
// estacao (o backend resolve pelo nome da parada). Sem estacao no
// BRT, cai no perfil da linha. Trem, metro, VLT e barca nao entram:
// o codigo do servico no Jae nao casa com o da linha no app.
// O perfil da linha soma os dois sentidos no backend: e a mesma
// serie nos dois sentidos da tela, nunca leitura so deste sentido,
// e o texto diz "nesta linha" por isso.
export function deveBuscarLotacaoJae(
  habilitado: boolean,
  modal: string | null | undefined,
  padraoVersaoId: string | null | undefined,
  paradaId: string | null | undefined,
): boolean {
  void paradaId;
  return habilitado && (modal === "onibus" || modal === "brt") && !!padraoVersaoId;
}

// Numero do servidor pode vir como texto; vazio, negativo ou nao
// finito nao e medida, e ausencia de medida. Zero embarque medido e
// medida legitima (madrugada vazia), entao aqui zero fica.
function numeroNaoNegativo(valor: unknown): number | null {
  const numero =
    typeof valor === "number"
      ? valor
      : typeof valor === "string" && valor.trim()
        ? Number(valor)
        : NaN;
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function horaValida(valor: unknown): number | null {
  const numero =
    typeof valor === "number"
      ? valor
      : typeof valor === "string"
        ? Number.parseInt(valor, 10)
        : NaN;
  return Number.isInteger(numero) && numero >= 0 && numero <= 23
    ? numero
    : null;
}

function nivelValido(valor: unknown): NivelLotacao | null {
  return valor === "tranquilo" ||
    valor === "moderado" ||
    valor === "movimentado" ||
    valor === "cheio"
    ? valor
    : null;
}

// Resposta do servidor nao e confiavel por si: seleciona o tipo de
// dia pedido dentro de tiposDia, hora fora do dia ou repetida fica de
// fora, campo invalido vira null e a lista sai em ordem de hora.
// Celula medindo nao afirma lotacao mesmo se vier numero junto.
// Qualquer formato inesperado, ou perfil sem nenhuma hora com medida,
// vira null e a secao some da tela sem quebrar o grafico.
export function normalizarPerfilLotacaoJae(
  resposta: unknown,
  tipoDiaEsperado: TipoDiaFrequencia,
): PerfilLotacaoJae | null {
  if (!resposta || typeof resposta !== "object") return null;
  const dados = resposta as Record<string, unknown>;
  if (!Array.isArray(dados.tiposDia)) return null;

  const doTipoDia = dados.tiposDia.find(
    (bruto): bruto is Record<string, unknown> =>
      !!bruto &&
      typeof bruto === "object" &&
      (bruto as Record<string, unknown>).tipoDia === tipoDiaEsperado,
  );
  if (!doTipoDia || !Array.isArray(doTipoDia.horas)) return null;

  const porHora = new Map<number, HoraLotacaoJae>();
  for (const bruto of doTipoDia.horas) {
    if (!bruto || typeof bruto !== "object") continue;
    const item = bruto as Record<string, unknown>;
    const hora = horaValida(item.hora);
    if (hora === null || porHora.has(hora)) continue;
    const medindo = item.medindo === true;
    const embarquesPorHora = medindo
      ? null
      : numeroNaoNegativo(item.embarquesPorHora);
    const embarquesPorViagem = medindo
      ? null
      : numeroNaoNegativo(item.embarquesPorViagem);
    porHora.set(hora, {
      hora,
      embarquesPorHora,
      embarquesPorViagem,
      // Nivel sem numero que o sustente nao afirma nada.
      nivel:
        medindo || (embarquesPorHora === null && embarquesPorViagem === null)
          ? null
          : nivelValido(item.nivelLotacao),
      amostraDias: numeroNaoNegativo(item.amostraDias),
      medindo,
    });
  }

  const horas = [...porHora.values()].sort((a, b) => a.hora - b.hora);
  if (!horas.some((item) => medidaDaHora(item) !== null)) return null;

  return {
    padraoVersaoId:
      typeof dados.padraoVersaoId === "string" ? dados.padraoVersaoId : "",
    paradaId: typeof dados.paradaId === "string" ? dados.paradaId : "",
    escopo: dados.escopo === "estacao" ? "estacao" : "linha",
    tipoDia: tipoDiaEsperado,
    atualizadoEm:
      typeof dados.atualizadoEmUtc === "string" && dados.atualizadoEmUtc
        ? dados.atualizadoEmUtc
        : null,
    baseAte:
      typeof dados.baseAte === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dados.baseAte)
        ? dados.baseAte
        : null,
    horas,
  };
}

// Altura da hora na serie de lotacao: embarques por viagem, que ja
// divide a demanda pela oferta. Sem ele, embarques por hora ainda
// mostram o movimento da estacao, mas o texto nao chama de lotacao.
export function medidaDaHora(item: HoraLotacaoJae): number | null {
  return item.embarquesPorViagem ?? item.embarquesPorHora;
}

export function horaLotacao(
  perfil: PerfilLotacaoJae | null,
  hora: number,
): HoraLotacaoJae | null {
  return perfil?.horas.find((item) => item.hora === hora) ?? null;
}

export function rotuloNivel(nivel: NivelLotacao): string {
  if (nivel === "cheio") return "Costuma encher";
  if (nivel === "movimentado") return "Movimentado";
  if (nivel === "moderado") return "Moderado";
  return "Tranquilo";
}

// Frase do resumo no topo do card, concordando com "lotacao": a
// pessoa le "costuma estar cheia/moderada/tranquila" de relance, sem
// precisar traduzir o nivel tecnico.
export function fraseNivelLotacao(nivel: NivelLotacao): string {
  if (nivel === "cheio") return "costuma estar cheia";
  if (nivel === "movimentado") return "costuma estar movimentada";
  if (nivel === "moderado") return "costuma estar moderada";
  return "costuma estar tranquila";
}

// Embarque e media de janela longa: inteiro basta para ler de
// relance, decimal so polui ("13,4 embarques"). Media abaixo de
// meio embarque nao vira zero, que diria que ninguem embarca.
function formatarNumero(valor: number): string {
  const arredondado = Math.round(valor);
  return arredondado < 1 && valor > 0 ? "menos de 1" : `~${arredondado}`;
}

// Frase da hora selecionada. "Costuma" sempre: e perfil tipico da
// base do Jae, nao o veiculo de agora. Sem nivel do backend, so os
// embarques sao afirmados, sem faixa inventada no front. O topo do
// card mostra so o titulo; o detalhe com embarques e base fica na
// ajuda do card.
export function textoLotacaoHora(
  item: HoraLotacaoJae | null,
  escopo: "linha" | "estacao" = "linha",
): { titulo: string; detalhe: string } | null {
  if (!item || medidaDaHora(item) === null) return null;

  const partes: string[] = [];
  if (item.embarquesPorViagem !== null) {
    partes.push(
      `${formatarNumero(item.embarquesPorViagem)} embarques por viagem${escopo === "estacao" ? " nesta estação" : " nesta linha"}`,
    );
  }
  if (item.embarquesPorHora !== null) {
    partes.push(`${formatarNumero(item.embarquesPorHora)} embarques por hora`);
  }
  if (item.amostraDias !== null && item.amostraDias > 0) {
    const dias = Math.round(item.amostraDias);
    partes.push(`base de ${dias} ${dias === 1 ? "dia" : "dias"}`);
  }

  return {
    titulo: item.nivel
      ? `${rotuloNivel(item.nivel)} neste horário`
      : "Embarques típicos neste horário",
    detalhe: partes.join(" · "),
  };
}

export interface BarraGraficoLotacao {
  hora: number;
  x: number;
  y: number;
  nivel: NivelLotacao;
}

// Altura da barra e o proprio nivel, em degraus: tranquilo baixo,
// cheio alto, e a cor repete o mesmo nivel. Um dado so na aba de
// lotacao; embarques por viagem sao detalhe da ajuda, nao uma
// segunda escala escondida na altura da barra. Hora sem nivel nao
// vira barra, fica o vao honesto.
const DEGRAU_NIVEL: Record<NivelLotacao, number> = {
  tranquilo: 1,
  moderado: 2,
  movimentado: 3,
  cheio: 4,
};

export function barrasGraficoLotacao(
  horas: readonly HoraLotacaoJae[],
  largura: number,
  altura: number,
): BarraGraficoLotacao[] {
  if (largura <= 0 || altura <= 0) return [];
  const coluna = largura / 24;
  return horas
    .filter(
      (item): item is HoraLotacaoJae & { nivel: NivelLotacao } =>
        item.nivel !== null,
    )
    .sort((a, b) => a.hora - b.hora)
    .map((item) => ({
      hora: item.hora,
      x: coluna * (item.hora + 0.5),
      // Folga no topo para a barra cheia nao encostar na borda.
      y: altura - (DEGRAU_NIVEL[item.nivel] / 4) * altura * 0.92,
      nivel: item.nivel,
    }));
}
