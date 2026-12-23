import type { TipoDiaFrequencia } from "./frequencia";

// Movimento tipico inferido dos pagamentos do Jae, na aba Movimento
// do card Frequencia e movimento. O Jae mede embarque (validacao
// paga), nao ocupacao do veiculo: a tela fala de movimento, nunca de
// lotacao, veiculo cheio ou percentual de ocupacao, e nunca em tempo
// real (a base validada do Jae e D-1, numa janela de semanas).
//
// Um indice so por perfil, para altura e cor do grafico dizerem a
// mesma coisa: embarques por viagem quando o backend cruza os
// embarques com a frequencia observada; sem esse cruzamento (catraca
// da estacao BRT, linha sem frequencia na celula), embarques por
// hora. A faixa de cor sai desse mesmo indice, nao do nivel que o
// backend manda, que pode ter sido calculado no outro indice.
//
// Contrato do backend (perfil por hora e tipo de dia):
//   GET /jae/perfil-lotacao/por-padrao-versao/{padraoVersaoId}?paradaId={paradaId}
//   {
//     padraoVersaoId: string,
//     paradaId: string | null,
//     escopo: "linha" | "estacao",  // backend antigo nao manda
//     atualizadoEmUtc: string,
//     janelaInicio: string,         // backend antigo nao manda
//     baseAte: string,              // ultimo dia validado, "2026-12-22"
//     tiposDia: [{
//       tipoDia: "util" | "sabado" | "domingo",
//       horas: [{
//         hora: number,                 // 0 a 23, hora local
//         embarquesPorHora: number | null,
//         embarquesPorViagem: number | null,
//         nivelLotacao: string | null,  // lido por compatibilidade;
//                                       // a tela nao usa
//         amostraDias: number | null,
//         medindo: boolean
//       }]
//     }]
//   }
// Backend antigo so tinha estacao BRT e nao mandava escopo nem
// janelaInicio: sem escopo, paradaId presente e leitura da estacao.
// Sem o endpoint, sem base ou fora de onibus/BRT, a aba Movimento
// diz que ainda esta medindo e a frequencia segue como esta. Mesmo
// desenho da flag da frequencia: ligado por padrao;
// EXPO_PUBLIC_LOTACAO_JAE_ENABLED=false desliga e a tela nem chama
// o endpoint.
export const LOTACAO_JAE_ENABLED =
  process.env.EXPO_PUBLIC_LOTACAO_JAE_ENABLED !== "false";

export type EscopoMovimentoJae = "linha" | "estacao";
export type IndiceMovimentoJae = "embarquesPorViagem" | "embarquesPorHora";
export type FaixaMovimento = "tranquilo" | "moderado" | "alto" | "forte";

export interface HoraLotacaoJae {
  hora: number;
  embarquesPorHora: number | null;
  embarquesPorViagem: number | null;
  amostraDias: number | null;
  medindo: boolean;
}

export interface PerfilLotacaoJae {
  padraoVersaoId: string;
  paradaId: string;
  // "estacao": catraca da estacao BRT selecionada; "linha": perfil
  // da linha aberta. O texto da tela segue o escopo, nunca chama
  // perfil de linha de leitura da parada.
  escopo: EscopoMovimentoJae;
  // Indice unico do perfil: altura, cor e faixa saem dele.
  indice: IndiceMovimentoJae;
  tipoDia: TipoDiaFrequencia;
  atualizadoEm: string | null;
  janelaInicio: string | null;
  baseAte: string | null;
  horas: HoraLotacaoJae[];
}

// Busca onde o Jae tem perfil casavel com a tela: onibus e BRT pela
// linha do padrao e, no BRT com estacao escolhida, pela catraca da
// estacao (o backend resolve pelo nome da parada). Sem estacao no
// BRT, cai no perfil da linha. O perfil da linha soma os dois
// sentidos no backend: e a mesma serie nos dois sentidos da tela,
// nunca leitura so deste sentido, e o texto diz "nesta linha".
// Trem, metro, VLT e barca nao entram:
// o codigo do servico no Jae nao casa com o da linha no app.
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

function dataValida(valor: unknown): string | null {
  return typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? valor
    : null;
}

// Resposta do servidor nao e confiavel por si: seleciona o tipo de
// dia pedido dentro de tiposDia, hora fora do dia ou repetida fica
// de fora, campo invalido vira null e a lista sai em ordem de hora.
// Celula medindo nao afirma movimento mesmo se vier numero junto.
// Qualquer formato inesperado, ou perfil sem nenhuma hora com
// medida, vira null e a aba diz que ainda esta medindo.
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
    porHora.set(hora, {
      hora,
      embarquesPorHora: medindo
        ? null
        : numeroNaoNegativo(item.embarquesPorHora),
      embarquesPorViagem: medindo
        ? null
        : numeroNaoNegativo(item.embarquesPorViagem),
      amostraDias: numeroNaoNegativo(item.amostraDias),
      medindo,
    });
  }

  const horas = [...porHora.values()].sort((a, b) => a.hora - b.hora);
  if (
    !horas.some(
      (item) =>
        item.embarquesPorViagem !== null || item.embarquesPorHora !== null,
    )
  ) {
    return null;
  }

  const paradaId = typeof dados.paradaId === "string" ? dados.paradaId : "";
  return {
    padraoVersaoId:
      typeof dados.padraoVersaoId === "string" ? dados.padraoVersaoId : "",
    paradaId,
    // Backend antigo nao mandava escopo e so respondia estacao BRT
    // com paradaId; sem nenhum dos dois, e perfil da linha.
    escopo:
      dados.escopo === "estacao" || dados.escopo === "linha"
        ? dados.escopo
        : paradaId
          ? "estacao"
          : "linha",
    indice: horas.some((item) => item.embarquesPorViagem !== null)
      ? "embarquesPorViagem"
      : "embarquesPorHora",
    tipoDia: tipoDiaEsperado,
    atualizadoEm:
      typeof dados.atualizadoEmUtc === "string" && dados.atualizadoEmUtc
        ? dados.atualizadoEmUtc
        : null,
    janelaInicio: dataValida(dados.janelaInicio),
    baseAte: dataValida(dados.baseAte),
    horas,
  };
}

// Valor da hora no indice do perfil. Hora sem o indice nao entra no
// grafico nem ganha faixa emprestada do outro indice: ela esta
// ainda medindo naquele indice.
export function medidaDaHora(
  item: HoraLotacaoJae,
  indice: IndiceMovimentoJae,
): number | null {
  return indice === "embarquesPorViagem"
    ? item.embarquesPorViagem
    : item.embarquesPorHora;
}

export function horaLotacao(
  perfil: PerfilLotacaoJae | null,
  hora: number,
): HoraLotacaoJae | null {
  return perfil?.horas.find((item) => item.hora === hora) ?? null;
}

// Faixa do mesmo indice da altura. Embarques por viagem usa os
// limiares que o backend ja calibrou (15/35/60); embarques por hora
// nao tem limiar absoluto que sirva para toda estacao, entao a faixa
// e a posicao no pico do proprio perfil. O topo e "forte": embarque
// nao prova veiculo cheio, entao a tela nunca diz isso.
export function faixaMovimento(
  valor: number,
  pico: number,
  indice: IndiceMovimentoJae,
): FaixaMovimento {
  if (indice === "embarquesPorViagem") {
    if (valor < 15) return "tranquilo";
    if (valor < 35) return "moderado";
    if (valor < 60) return "alto";
    return "forte";
  }
  if (pico <= 0) return "tranquilo";
  const relativo = valor / pico;
  if (relativo < 0.25) return "tranquilo";
  if (relativo < 0.5) return "moderado";
  if (relativo < 0.8) return "alto";
  return "forte";
}

export function rotuloFaixaMovimento(faixa: FaixaMovimento): string {
  if (faixa === "forte") return "Movimento forte";
  if (faixa === "alto") return "Movimento alto";
  if (faixa === "moderado") return "Movimento moderado";
  return "Movimento tranquilo";
}

export function picoMovimento(
  perfil: PerfilLotacaoJae,
): { hora: number; valor: number } | null {
  let pico: { hora: number; valor: number } | null = null;
  for (const item of perfil.horas) {
    const valor = medidaDaHora(item, perfil.indice);
    if (valor !== null && (pico === null || valor > pico.valor)) {
      pico = { hora: item.hora, valor };
    }
  }
  return pico;
}

// Embarque e media de janela longa: inteiro basta para ler de
// relance, decimal so polui. Media abaixo de meio embarque nao vira
// zero, que diria que ninguem embarca.
function formatarEmbarques(valor: number): string {
  const arredondado = Math.round(valor);
  return arredondado < 1 && valor > 0 ? "menos de 1" : `~${arredondado}`;
}

export function formatarValorIndice(valor: number): string {
  return String(Math.round(valor));
}

function onde(escopo: EscopoMovimentoJae): string {
  return escopo === "estacao" ? "nesta estação" : "nesta linha";
}

function rotuloTipoDia(tipoDia: TipoDiaFrequencia): string {
  if (tipoDia === "sabado") return "no sábado";
  if (tipoDia === "domingo") return "no domingo";
  return "em dia útil";
}

// Frase de relance da hora selecionada: faixa e relacao com o pico,
// sem numero de embarques (o detalhe fica no "?"). "Costuma" esta
// implicito no tipico do rodape e da ajuda; aqui a frase e direta
// para ler de relance. Hora sem medida no indice diz ainda medindo,
// sem faixa inventada.
export function textoMovimentoHora(
  perfil: PerfilLotacaoJae,
  hora: number,
): { titulo: string; detalhe: string; faixa: FaixaMovimento | null } {
  const item = horaLotacao(perfil, hora);
  const valor = item ? medidaDaHora(item, perfil.indice) : null;
  const pico = picoMovimento(perfil);
  if (valor === null || pico === null) {
    return {
      titulo: `Ainda medindo o movimento às ${hora}h`,
      detalhe:
        "Ainda não há embarques o bastante neste horário para afirmar o movimento típico.",
      faixa: null,
    };
  }
  const faixa = faixaMovimento(valor, pico.valor, perfil.indice);
  const detalhe =
    hora === pico.hora
      ? `É o horário de maior movimento ${rotuloTipoDia(perfil.tipoDia)} ${onde(perfil.escopo)}.`
      : valor >= pico.valor * 0.8
        ? `Perto do pico das ${pico.hora}h ${onde(perfil.escopo)}.`
        : valor >= pico.valor * 0.4
          ? `Abaixo do pico das ${pico.hora}h ${onde(perfil.escopo)}.`
          : `Bem abaixo do pico das ${pico.hora}h ${onde(perfil.escopo)}.`;
  return {
    titulo: `${rotuloFaixaMovimento(faixa)} às ${hora}h ${onde(perfil.escopo)}`,
    detalhe,
    faixa,
  };
}

// Detalhe numerico, so na ajuda do "?": embarques da hora
// selecionada e tamanho da base dela.
export function detalheEmbarquesHora(
  perfil: PerfilLotacaoJae,
  hora: number,
): string {
  const item = horaLotacao(perfil, hora);
  if (!item || (item.embarquesPorViagem === null && item.embarquesPorHora === null)) {
    return `Às ${hora}h ainda estamos medindo: sem embarques o bastante na base para mostrar número.`;
  }
  const partes: string[] = [];
  if (item.embarquesPorViagem !== null) {
    partes.push(
      `${formatarEmbarques(item.embarquesPorViagem)} embarques por viagem`,
    );
  }
  if (item.embarquesPorHora !== null) {
    partes.push(`${formatarEmbarques(item.embarquesPorHora)} embarques por hora`);
  }
  if (item.amostraDias !== null && item.amostraDias > 0) {
    const dias = Math.round(item.amostraDias);
    partes.push(`base de ${dias} ${dias === 1 ? "dia" : "dias"}`);
  }
  return `Às ${hora}h ${onde(perfil.escopo)}: ${partes.join(" · ")}.`;
}

function diaMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

// Janela e base exibidas no rodape da aba. Backend novo manda a
// janela inteira; o antigo so a data final, e a frase segue o que
// veio, sem inventar o comeco.
export function textoJanelaBase(perfil: PerfilLotacaoJae): string | null {
  const dias = Math.max(
    0,
    ...perfil.horas.map((item) => item.amostraDias ?? 0),
  );
  const base =
    dias > 0
      ? `base de até ${Math.round(dias)} ${Math.round(dias) === 1 ? "dia" : "dias"} por tipo de dia`
      : null;
  const janela =
    perfil.janelaInicio && perfil.baseAte
      ? `Janela de ${diaMes(perfil.janelaInicio)} a ${diaMes(perfil.baseAte)}`
      : perfil.baseAte
        ? `Base de embarques até ${diaMes(perfil.baseAte)}`
        : null;
  if (janela && base) return `${janela} · ${base}`;
  return janela ?? (base ? `Base: ${base}` : null);
}

export interface BarraGraficoMovimento {
  hora: number;
  x: number;
  y: number;
  largura: number;
  altura: number;
  valor: number;
  faixa: FaixaMovimento;
}

// Barras do movimento: uma coluna por hora, altura e cor do mesmo
// indice do perfil, pico encostando no topo do eixo (o rotulo do
// eixo e o valor do pico). Hora sem o indice nao vira barra.
export function barrasGraficoMovimento(
  perfil: PerfilLotacaoJae,
  largura: number,
  altura: number,
): { barras: BarraGraficoMovimento[]; picoValor: number } {
  const pico = picoMovimento(perfil);
  if (pico === null || largura <= 0 || altura <= 0) {
    return { barras: [], picoValor: 0 };
  }
  const coluna = largura / 24;
  const barras: BarraGraficoMovimento[] = [];
  for (const item of perfil.horas) {
    const valor = medidaDaHora(item, perfil.indice);
    if (valor === null) continue;
    const alturaBarra =
      pico.valor > 0 ? Math.max(2, (valor / pico.valor) * altura) : 2;
    barras.push({
      hora: item.hora,
      x: coluna * item.hora + coluna * 0.19,
      y: altura - alturaBarra,
      largura: coluna * 0.62,
      altura: alturaBarra,
      valor,
      faixa: faixaMovimento(valor, pico.valor, perfil.indice),
    });
  }
  return { barras, picoValor: pico.valor };
}
