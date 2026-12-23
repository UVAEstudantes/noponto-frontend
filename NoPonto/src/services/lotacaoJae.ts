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
  // Presenca de embarques na base infere aceitacao do Jae como
  // pagamento nesta linha/estacao; nao e cadastro curado e a tela
  // rotula como inferido. Backend antigo nao manda: false.
  aceitaJaeInferido: boolean;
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
    aceitaJaeInferido: dados.aceitaJaeInferido === true,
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
function agruparMilhar(inteiro: number): string {
  return String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatarEmbarques(valor: number): string {
  const arredondado = Math.round(valor);
  return arredondado < 1 && valor > 0
    ? "menos de 1"
    : `~${agruparMilhar(arredondado)}`;
}

// Valor do eixo e do resumo, em forma curta: embarque por hora de
// linha movimentada passa de mil, e "1282" no eixo e precisao que
// nao ajuda a ler de relance. "1,3 mil" diz a ordem de grandeza; o
// numero inteiro fica no detalhe da ajuda. Abaixo de mil, inteiro.
export function formatarValorIndice(valor: number): string {
  const arredondado = Math.round(valor);
  if (arredondado < 1000) return String(arredondado);
  const mil = arredondado / 1000;
  if (mil >= 10) return `${Math.round(mil)} mil`;
  const umaCasa = Math.round(mil * 10) / 10;
  return `${String(umaCasa).replace(".", ",")} mil`;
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
    return "Na estação, são os embarques da catraca, sem índice por viagem.";
  }
  if (item.motivoSemIndice === "sem_viagens_mesmas_datas") {
    return "Ainda sem viagens observadas nas mesmas datas da base para fechar o índice por viagem.";
  }
  if (item.motivoSemIndice === "amostra_insuficiente") {
    return "Ainda sem viagens observadas o bastante nas datas da base para fechar o índice por viagem.";
  }
  if (item.motivoSemIndice === "cobertura_gps_baixa") {
    return "A cobertura das viagens observadas nas datas da base ainda é baixa para fechar o índice por viagem.";
  }
  if (item.motivoSemIndice === "sem_limiar_modal") {
    return "Este modal ainda não tem limiar de movimento calibrado.";
  }
  return "Sem índice por viagem nesta hora.";
}

// Resumo da hora selecionada, em tres partes para a coluna de
// relance: rotulo (o que e onde), valor (faixa do backend ou, sem
// indice, a posicao no pico do dia) e complemento (hora e pico).
// Sem faixa, embarque por hora sozinho e vago: o valor diz se e
// horario de pico da propria linha, sem inventar faixa nem
// afirmar veiculo cheio; o numero fica no detalhe. O titulo junta as partes numa frase,
// para acessibilidade; numero inteiro e amostra ficam no "?".
// Hora sem embarques diz ainda medindo.
export function textoMovimentoHora(
  perfil: PerfilLotacaoJae,
  hora: number,
): {
  titulo: string;
  detalhe: string;
  faixa: FaixaMovimento | null;
  rotulo: string;
  valor: string;
  complemento: string;
} {
  const item = horaLotacao(perfil, hora);
  const escopo = onde(perfil.escopo);
  if (
    !item ||
    (item.embarquesPorHora === null && item.embarquesPorViagem === null)
  ) {
    return {
      titulo: `Ainda medindo o movimento às ${hora}h ${escopo}`,
      detalhe:
        "Ainda não há embarques o bastante neste horário para afirmar o movimento típico.",
      faixa: null,
      rotulo: `Movimento · ${escopo}`,
      valor: "Ainda medindo",
      complemento: `às ${hora}h, sem base ainda`,
    };
  }
  if (item.faixaMovimento === null || perfil.indice !== "embarquesPorViagem") {
    // Sem indice por viagem, o relance e a posicao no dia da
    // propria linha/estacao: "horario de pico" responde o que o
    // usuario quer saber sem afirmar veiculo cheio. O numero de
    // embarques, que sozinho e vago, fica no detalhe do ?. A
    // comparacao e com o pico dela mesma, e o detalhe diz isso:
    // linha fraca no pico continua sendo so o pico dela.
    const embarques = item.embarquesPorHora;
    // Pico sempre em embarques por hora aqui, mesmo se o perfil
    // fechou o indice por viagem em outras horas: misturar as
    // duas medidas na razao daria posicao errada.
    let picoEmbarques: { hora: number; valor: number } | null = null;
    for (const outra of perfil.horas) {
      if (outra.embarquesPorHora !== null &&
          (picoEmbarques === null || outra.embarquesPorHora > picoEmbarques.valor)) {
        picoEmbarques = { hora: outra.hora, valor: outra.embarquesPorHora };
      }
    }
    const razao =
      embarques === null || picoEmbarques === null || picoEmbarques.valor <= 0
        ? null
        : embarques / picoEmbarques.valor;
    const valor =
      razao === null
        ? "Ainda medindo"
        : hora === picoEmbarques!.hora
          ? "Horário de pico"
          : razao >= 0.8
            ? "Perto do pico"
            : razao >= 0.45
              ? "Fora do pico"
              : "Bem fora do pico";
    const complemento =
      razao === null || picoEmbarques === null
        ? `às ${hora}h · sem base ainda`
        : hora === picoEmbarques.hora
          ? `às ${hora}h · maior movimento ${rotuloTipoDia(perfil.tipoDia)}`
          : `às ${hora}h · pico às ${picoEmbarques.hora}h`;
    return {
      titulo:
        embarques === null
          ? `Movimento às ${hora}h ${escopo}, ainda sem faixa`
          : `${valor} às ${hora}h ${escopo}: embarques típicos de ~${formatarValorIndice(embarques)} por hora, ainda sem faixa de movimento`,
      detalhe: `${textoMotivoSemIndice(perfil, item)} A posição de pico compara só com o maior horário ${rotuloTipoDia(perfil.tipoDia)} ${escopo}, não mede ocupação do veículo.`,
      faixa: null,
      rotulo: `Movimento · ${escopo}`,
      valor,
      complemento,
    };
  }
  const valorIndice = item.embarquesPorViagem;
  const pico = picoMovimento(perfil);
  const detalhe =
    valorIndice === null || pico === null
      ? textoMotivoSemIndice(perfil, item)
      : hora === pico.hora
        ? `É o horário de maior movimento ${rotuloTipoDia(perfil.tipoDia)} ${escopo}.`
        : valorIndice >= pico.valor * 0.8
          ? `Perto do pico das ${pico.hora}h ${escopo}.`
          : valorIndice >= pico.valor * 0.4
            ? `Abaixo do pico das ${pico.hora}h ${escopo}.`
            : `Bem abaixo do pico das ${pico.hora}h ${escopo}.`;
  const faixaTexto = rotuloFaixaMovimento(item.faixaMovimento);
  return {
    titulo: `${faixaTexto} às ${hora}h ${escopo}`,
    detalhe,
    faixa: item.faixaMovimento,
    rotulo: `Movimento · ${escopo}`,
    // "Muito", "Moderado" ou "Pouco": a palavra da faixa sozinha le
    // de relance, o rotulo ja diz que e movimento.
    valor: faixaTexto
      .replace(" movimento", "")
      .replace("Movimento moderado", "Moderado"),
    complemento:
      valorIndice === null || pico === null
        ? `às ${hora}h`
        : hora === pico.hora
          ? `às ${hora}h · pico ${rotuloTipoDia(perfil.tipoDia)}`
          : valorIndice >= pico.valor * 0.8
            ? `às ${hora}h · perto do pico das ${pico.hora}h`
            : valorIndice >= pico.valor * 0.4
              ? `às ${hora}h · abaixo do pico das ${pico.hora}h`
              : `às ${hora}h · bem abaixo do pico das ${pico.hora}h`,
  };
}

// Como a faixa e decidida, para a ajuda do "?": limiares fixos por
// modal, com os valores quando a resposta os traz. Sem os valores,
// a frase nao inventa numero nem expoe a versao interna da tabela.
export function textoLimiaresMovimento(perfil: PerfilLotacaoJae): string {
  if (perfil.base !== "movimento") {
    return "Ainda sem índice por viagem: as barras são embarques por hora, sem faixa, até fechar com viagens das mesmas datas da base.";
  }
  const moderado = perfil.limiarModeradoMovimento;
  const muito = perfil.limiarMuitoMovimento;
  if (moderado !== null && muito !== null && muito > moderado) {
    return `Faixa pelos limiares fixos do modal: moderado a partir de ${formatarValorIndice(moderado)} e muito a partir de ${formatarValorIndice(muito)} embarques por viagem.`;
  }
  return "Faixa pelos limiares fixos de embarques por viagem do modal: pouco, moderado e muito movimento.";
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

// Resumo rapido da lista da linha, no padrao "horarios de pico":
// frase curta primeiro e comparacao com a media do proprio dia
// depois. A media usa so horas com embarques registrados, para a
// madrugada sem operacao nao inflar o percentual. E comparacao
// dentro da linha/estacao, nao ocupacao nem comparacao com outras
// linhas; a ajuda da tela diz isso. Percentual arredonda de 5 em 5
// porque a base e media de janela longa, nao medida exata.
export function resumoMovimentoRapido(
  perfil: PerfilLotacaoJae,
  hora: number,
): { titulo: string; apoio: string } | null {
  const item = horaLotacao(perfil, hora);
  const valor = item?.embarquesPorHora ?? null;
  const valores = perfil.horas
    .map((h) => h.embarquesPorHora)
    .filter((v): v is number => v !== null && v > 0);
  if (valor === null || valores.length < 4) return null;
  const media = valores.reduce((a, b) => a + b, 0) / valores.length;
  if (media <= 0) return null;
  const percentual = Math.round(((valor / media - 1) * 100) / 5) * 5;
  const pico = perfil.horas.reduce<HoraLotacaoJae | null>(
    (maior, h) =>
      h.embarquesPorHora !== null &&
      (maior === null || h.embarquesPorHora > (maior.embarquesPorHora ?? 0))
        ? h
        : maior,
    null,
  );
  const titulo =
    item?.faixaMovimento && perfil.indice === "embarquesPorViagem"
      ? rotuloFaixaMovimento(item.faixaMovimento)
      : percentual >= 40
        ? "Horário de pico"
        : percentual >= 15
          ? "Movimento alto"
          : percentual > -15
            ? "Movimento típico"
            : "Movimento baixo";
  // Texto de apoio em linguagem simples: percentual solto com
  // "vs" nao diz nada de relance; dizer mais/menos embarques que
  // a media do dia responde direto. Perto da media, a frase e
  // qualitativa em vez de percentual pequeno sem significado.
  const comparacao =
    Math.abs(percentual) <= 5
      ? "quase igual à média do dia"
      : percentual > 0
        ? `${percentual}% mais embarques que a média do dia`
        : `${-percentual}% menos embarques que a média do dia`;
  const apoio =
    pico && pico.hora !== hora && percentual >= 15
      ? `${comparacao} · pico às ${pico.hora}h`
      : comparacao;
  return { titulo, apoio };
}
