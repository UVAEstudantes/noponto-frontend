import type { TipoDiaFrequencia } from "./frequencia";

// Movimento tipico inferido dos pagamentos do Jae, na aba Movimento
// do card Frequencia e movimento. O Jae mede embarque (validacao
// paga), nao ocupacao do veiculo: a tela fala de movimento, nunca de
// lotacao, veiculo cheio ou percentual de ocupacao, e nunca em tempo
// real (a base validada do Jae e D-1, numa janela de semanas).
//
// A faixa e do backend, nao da tela: ele cruza os embarques da
// janela so com viagens GPS das mesmas datas e classifica com
// limiares absolutos congelados por modal. Sem viagens nessas
// datas, sem amostra ou com cobertura baixa, a celula vem sem
// indice e sem faixa, com o motivo em motivoSemIndice, e a tela
// mostra so embarques por hora, em cor neutra. Nao ha faixa
// relativa ao pico da propria linha: o pico so escala a altura do
// eixo, nunca vira cor nem rotulo. Base "movimento" e o perfil com
// alguma celula fechando o indice; base "embarques" e so embarque.
//
// Contrato do backend (perfil por hora e tipo de dia):
//   GET /jae/perfil-lotacao/por-padrao-versao/{padraoVersaoId}?paradaId={paradaId}
//   {
//     padraoVersaoId: string,
//     paradaId: string | null,
//     modal: string,
//     escopo: "linha" | "estacao",  // backend antigo nao manda
//     atualizadoEmUtc: string,
//     janelaInicio: string,         // backend antigo nao manda
//     baseAte: string,              // ultimo dia validado, "2026-12-22"
//     base: "movimento" | "embarques",
//     limiaresVersao: string,       // versao dos limiares congelados
//     limiarModeradoMovimento: number | null,  // quando o backend manda
//     limiarMuitoMovimento: number | null,
//     tiposDia: [{
//       tipoDia: "util" | "sabado" | "domingo",
//       horas: [{
//         hora: number,                 // 0 a 23, hora local
//         embarquesPorHora: number | null,
//         embarquesPorViagem: number | null,  // so com o indice fechado
//         faixaMovimento: "pouco_movimento" | "moderado_movimento"
//           | "muito_movimento" | null,
//         coberturaGps: number | null,  // fracao das datas com viagem
//         amostraViagens: number,
//         amostraDiasGps: number,
//         motivoSemIndice: string | null,  // sem_viagens_mesmas_datas,
//           // amostra_insuficiente, cobertura_gps_baixa,
//           // sem_limiar_modal
//         nivelLotacao: string | null,  // nome antigo; a tela nao usa
//         amostraDias: number | null,
//         medindo: boolean
//       }]
//     }]
//   }
// Backend antigo so tinha estacao BRT e nao mandava escopo,
// janelaInicio, base nem faixaMovimento: sem escopo, paradaId
// presente e leitura da estacao; sem faixa, a tela nao inventa uma
// a partir dos embarques, mostra embarques por hora em cor neutra.
// Sem o endpoint, sem base ou fora de onibus/BRT, a aba Movimento
// diz que ainda esta medindo e a frequencia segue como esta. Mesmo
// desenho da flag da frequencia: ligado por padrao;
// EXPO_PUBLIC_LOTACAO_JAE_ENABLED=false desliga e a tela nem chama
// o endpoint.
export const LOTACAO_JAE_ENABLED =
  process.env.EXPO_PUBLIC_LOTACAO_JAE_ENABLED !== "false";

export type EscopoMovimentoJae = "linha" | "estacao";
export type IndiceMovimentoJae = "embarquesPorViagem" | "embarquesPorHora";
export type BaseMovimentoJae = "movimento" | "embarques";
export type FaixaMovimento =
  | "pouco_movimento"
  | "moderado_movimento"
  | "muito_movimento";
export type MotivoSemIndiceJae =
  | "sem_viagens_mesmas_datas"
  | "amostra_insuficiente"
  | "cobertura_gps_baixa"
  | "sem_limiar_modal";

export interface HoraLotacaoJae {
  hora: number;
  embarquesPorHora: number | null;
  embarquesPorViagem: number | null;
  faixaMovimento: FaixaMovimento | null;
  coberturaGps: number | null;
  amostraViagens: number | null;
  amostraDiasGps: number | null;
  motivoSemIndice: MotivoSemIndiceJae | null;
  amostraDias: number | null;
  medindo: boolean;
}

export interface PerfilLotacaoJae {
  padraoVersaoId: string;
  paradaId: string;
  modal: string | null;
  // "estacao": catraca da estacao BRT selecionada; "linha": perfil
  // da linha aberta. O texto da tela segue o escopo, nunca chama
  // perfil de linha de leitura da parada.
  escopo: EscopoMovimentoJae;
  // Base que o backend fechou para o perfil inteiro, e o indice
  // deste tipo de dia: base "movimento" com alguma hora deste tipo
  // fechando o indice mostra embarques por viagem com a faixa do
  // backend; qualquer outro caso mostra embarques por hora, sem
  // faixa. Backend antigo nao manda base: null, e vale o segundo.
  base: BaseMovimentoJae | null;
  indice: IndiceMovimentoJae;
  // Limiares congelados do modal, na versao que o backend declara.
  // Os valores so aparecem quando a resposta os traz; a tela nao
  // guarda copia da tabela para nao dessincronizar da versao.
  limiaresVersao: string | null;
  limiarModeradoMovimento: number | null;
  limiarMuitoMovimento: number | null;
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

function faixaValida(valor: unknown): FaixaMovimento | null {
  return valor === "pouco_movimento" ||
    valor === "moderado_movimento" ||
    valor === "muito_movimento"
    ? valor
    : null;
}

function motivoValido(valor: unknown): MotivoSemIndiceJae | null {
  return valor === "sem_viagens_mesmas_datas" ||
    valor === "amostra_insuficiente" ||
    valor === "cobertura_gps_baixa" ||
    valor === "sem_limiar_modal"
    ? valor
    : null;
}

// Resposta do servidor nao e confiavel por si: seleciona o tipo de
// dia pedido dentro de tiposDia, hora fora do dia ou repetida fica
// de fora, campo invalido vira null e a lista sai em ordem de hora.
// Celula medindo nao afirma movimento mesmo se vier numero junto.
// Faixa sem embarques por viagem nao entra: altura, cor e frase
// leem o mesmo indice, e faixa orfa afirmaria o que o grafico nao
// mostra. Com faixa fechada o motivo some; sem faixa, o motivo do
// backend fica para a tela explicar a ausencia do indice. Qualquer
// formato inesperado, ou perfil sem nenhuma hora com embarques,
// vira null e a aba diz que ainda esta medindo.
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
    const embarquesPorViagem = medindo
      ? null
      : numeroNaoNegativo(item.embarquesPorViagem);
    const faixa =
      embarquesPorViagem === null ? null : faixaValida(item.faixaMovimento);
    const cobertura = medindo ? null : numeroNaoNegativo(item.coberturaGps);
    porHora.set(hora, {
      hora,
      embarquesPorHora: medindo
        ? null
        : numeroNaoNegativo(item.embarquesPorHora),
      embarquesPorViagem,
      faixaMovimento: faixa,
      coberturaGps: cobertura !== null && cobertura <= 1 ? cobertura : null,
      amostraViagens: medindo
        ? null
        : numeroNaoNegativo(item.amostraViagens),
      amostraDiasGps: medindo
        ? null
        : numeroNaoNegativo(item.amostraDiasGps),
      motivoSemIndice:
        medindo || faixa !== null ? null : motivoValido(item.motivoSemIndice),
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
  const base =
    dados.base === "movimento" || dados.base === "embarques"
      ? dados.base
      : null;
  return {
    padraoVersaoId:
      typeof dados.padraoVersaoId === "string" ? dados.padraoVersaoId : "",
    paradaId,
    modal: typeof dados.modal === "string" && dados.modal ? dados.modal : null,
    // Backend antigo nao mandava escopo e so respondia estacao BRT
    // com paradaId; sem nenhum dos dois, e perfil da linha.
    escopo:
      dados.escopo === "estacao" || dados.escopo === "linha"
        ? dados.escopo
        : paradaId
          ? "estacao"
          : "linha",
    base,
    // O indice por viagem so aparece quando o backend declara base
    // de movimento e este tipo de dia tem hora com o indice
    // fechado; base de movimento pode vir de outro tipo de dia, e
    // ai este mostra embarques por hora sem faixa inventada.
    indice:
      base === "movimento" && horas.some((item) => item.faixaMovimento !== null)
        ? "embarquesPorViagem"
        : "embarquesPorHora",
    limiaresVersao:
      typeof dados.limiaresVersao === "string" && dados.limiaresVersao
        ? dados.limiaresVersao
        : null,
    limiarModeradoMovimento: numeroNaoNegativo(dados.limiarModeradoMovimento),
    limiarMuitoMovimento: numeroNaoNegativo(dados.limiarMuitoMovimento),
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
// grafico nem ganha faixa emprestada do outro indice: no indice por
// viagem ela fica sem barra e a frase explica o motivo; no indice
// por hora toda hora com embarques entra, em cor neutra.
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

// Rotulo da faixa que o backend classificou pelos limiares do
// modal. A tela nao classifica nada: sem faixaMovimento na celula,
// nao ha rotulo de faixa, so embarques.
export function rotuloFaixaMovimento(faixa: FaixaMovimento): string {
  if (faixa === "muito_movimento") return "Muito movimento";
  if (faixa === "moderado_movimento") return "Movimento moderado";
  return "Pouco movimento";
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

// Por que a celula nao tem indice, em linguagem da tela. O motivo
// vem do backend; sem ele (backend antigo, ou celula fora do
// contrato), a frase fica generica em vez de chutar a causa. Na
// estacao BRT o indice por viagem nao se aplica: e catraca, e o
// motivo de viagens das mesmas datas viraria explicacao errada.
function textoMotivoSemIndice(
  perfil: PerfilLotacaoJae,
  item: HoraLotacaoJae,
): string {
  if (perfil.escopo === "estacao") {
    return "A estação mostra os embarques da catraca, sem índice por viagem.";
  }
  const grafico =
    perfil.indice === "embarquesPorViagem"
      ? "esta hora fica sem barra no índice por viagem"
      : "o gráfico mostra embarques por hora, sem faixa de cor";
  if (item.motivoSemIndice === "sem_viagens_mesmas_datas") {
    return `Ainda sem viagens observadas nas mesmas datas da base para fechar o índice por viagem; ${grafico}.`;
  }
  if (item.motivoSemIndice === "amostra_insuficiente") {
    return `Ainda sem viagens observadas o bastante nas datas da base para fechar o índice por viagem; ${grafico}.`;
  }
  if (item.motivoSemIndice === "cobertura_gps_baixa") {
    return `A cobertura das viagens observadas nas datas da base ainda é baixa para fechar o índice por viagem; ${grafico}.`;
  }
  if (item.motivoSemIndice === "sem_limiar_modal") {
    return `Este modal ainda não tem limiar de movimento calibrado; ${grafico}.`;
  }
  return `Sem índice por viagem nesta hora; ${grafico}.`;
}

// Frase de relance da hora selecionada, sem numero de embarques (o
// detalhe fica no "?"). Com faixa do backend, o titulo e a faixa e
// o detalhe situa a hora em relacao ao pico do indice. Sem faixa,
// o titulo so afirma embarques tipicos e o detalhe explica o
// motivoSemIndice: nenhuma posicao no pico vira faixa. Hora sem
// embarques diz ainda medindo.
export function textoMovimentoHora(
  perfil: PerfilLotacaoJae,
  hora: number,
): { titulo: string; detalhe: string; faixa: FaixaMovimento | null } {
  const item = horaLotacao(perfil, hora);
  if (
    !item ||
    (item.embarquesPorHora === null && item.embarquesPorViagem === null)
  ) {
    return {
      titulo: `Ainda medindo o movimento às ${hora}h`,
      detalhe:
        "Ainda não há embarques o bastante neste horário para afirmar o movimento típico.",
      faixa: null,
    };
  }
  if (item.faixaMovimento === null || perfil.indice !== "embarquesPorViagem") {
    return {
      titulo: `Embarques típicos às ${hora}h ${onde(perfil.escopo)}`,
      detalhe: textoMotivoSemIndice(perfil, item),
      faixa: null,
    };
  }
  const valor = item.embarquesPorViagem;
  const pico = picoMovimento(perfil);
  const detalhe =
    valor === null || pico === null
      ? textoMotivoSemIndice(perfil, item)
      : hora === pico.hora
        ? `É o horário de maior movimento ${rotuloTipoDia(perfil.tipoDia)} ${onde(perfil.escopo)}.`
        : valor >= pico.valor * 0.8
          ? `Perto do pico das ${pico.hora}h ${onde(perfil.escopo)}.`
          : valor >= pico.valor * 0.4
            ? `Abaixo do pico das ${pico.hora}h ${onde(perfil.escopo)}.`
            : `Bem abaixo do pico das ${pico.hora}h ${onde(perfil.escopo)}.`;
  return {
    titulo: `${rotuloFaixaMovimento(item.faixaMovimento)} às ${hora}h ${onde(perfil.escopo)}`,
    detalhe,
    faixa: item.faixaMovimento,
  };
}

// Como a faixa e decidida, para a ajuda do "?": limiares fixos por
// modal, com os valores quando a resposta os traz. Sem os valores,
// a frase nao inventa numero nem expoe a versao interna da tabela.
export function textoLimiaresMovimento(perfil: PerfilLotacaoJae): string {
  if (perfil.base !== "movimento") {
    return "Ainda sem índice por viagem neste perfil: as barras são embarques por hora, sem faixa de cor, até haver viagens observadas nas mesmas datas da base com amostra e cobertura suficientes.";
  }
  const moderado = perfil.limiarModeradoMovimento;
  const muito = perfil.limiarMuitoMovimento;
  if (moderado !== null && muito !== null && muito > moderado) {
    return `A cor da barra é a faixa do índice: pouco movimento abaixo de ${formatarValorIndice(moderado)} embarques por viagem, movimento moderado a partir de ${formatarValorIndice(moderado)} e muito movimento a partir de ${formatarValorIndice(muito)}. São limiares fixos do modal, os mesmos em toda importação.`;
  }
  return "A cor da barra é a faixa do índice, pelos limiares fixos de embarques por viagem do modal, os mesmos em toda importação: pouco movimento, movimento moderado e muito movimento.";
}

// Detalhe numerico, so na ajuda do "?": embarques da hora
// selecionada, amostra de viagens que fechou o indice e tamanho da
// base dela.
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
  if (item.amostraViagens !== null && item.amostraViagens > 0) {
    const viagens = Math.round(item.amostraViagens);
    const diasGps =
      item.amostraDiasGps !== null && item.amostraDiasGps > 0
        ? ` em ${Math.round(item.amostraDiasGps)} ${Math.round(item.amostraDiasGps) === 1 ? "dia" : "dias"}`
        : "";
    partes.push(
      `${viagens} ${viagens === 1 ? "viagem observada" : "viagens observadas"}${diasGps} nas datas da base`,
    );
  }
  if (item.coberturaGps !== null && item.amostraViagens) {
    partes.push(`cobertura de ${Math.round(item.coberturaGps * 100)}% das datas`);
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
  // Faixa do backend, so no indice por viagem; null e barra neutra
  // de embarques por hora, sem faixa.
  faixa: FaixaMovimento | null;
}

// Barras do movimento: uma coluna por hora com medida no indice do
// perfil, altura proporcional ao valor e cor da faixa que o
// backend mandou. O pico so escala o eixo (o rotulo do topo e o
// valor dele); posicao no pico nao vira faixa. Hora sem o indice
// nao vira barra.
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
      faixa:
        perfil.indice === "embarquesPorViagem" ? item.faixaMovimento : null,
    });
  }
  return { barras, picoValor: pico.valor };
}
