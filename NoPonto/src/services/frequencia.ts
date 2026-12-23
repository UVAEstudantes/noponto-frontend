// Frequencia e movimento da tela da linha: contrato do backend
// (GET /frequencia/por-padrao-versao/{id}, sem query: a resposta traz
// os tres tipos de dia em tiposDia, intervalos em minutos e
// atualizadoEmUtc; celula sem amostra minima vem medindo=true com os
// numeros de ritmo nulos).
// Mesmo desenho da flag dos POIs: ligado por padrao em qualquer
// build, inclusive producao; EXPO_PUBLIC_FREQUENCIA_LINHA_ENABLED=false
// desliga. Com a flag desligada a tela nem chama o endpoint.
export const FREQUENCIA_LINHA_ENABLED =
  process.env.EXPO_PUBLIC_FREQUENCIA_LINHA_ENABLED !== "false";

export type TipoDiaFrequencia = "util" | "sabado" | "domingo";

export const TIPOS_DIA_FREQUENCIA: {
  tipoDia: TipoDiaFrequencia;
  rotulo: string;
}[] = [
  { tipoDia: "util", rotulo: "Dia útil" },
  { tipoDia: "sabado", rotulo: "Sábado" },
  { tipoDia: "domingo", rotulo: "Domingo" },
];

// Uma hora do dia neste sentido, ja convertida do contrato (minutos)
// para segundos, que e a unidade do destaque e do grafico. Campo que
// o backend ainda nao tem base para afirmar vem null, nunca zero
// inventado: zero diria que nao passa onibus, null diz que ainda esta
// medindo.
export interface HoraFrequencia {
  hora: number;
  passagens: number | null;
  amostraIntervalos: number | null;
  medindo: boolean;
  intervaloTipicoSegundos: number | null;
  faixaMinSegundos: number | null;
  faixaMaxSegundos: number | null;
  viagensPorHora: number | null;
}

export interface FrequenciaPorPadraoVersao {
  padraoVersaoId: string;
  tipoDia: TipoDiaFrequencia;
  atualizadoEm: string | null;
  horas: HoraFrequencia[];
}

// So busca com a flag ligada e uma versao do padrao escolhida. E a
// trava que garante que, desligada, a tela nem chama o endpoint.
export function deveBuscarFrequencia(
  habilitado: boolean,
  padraoVersaoId: string | null | undefined,
): boolean {
  return habilitado && !!padraoVersaoId;
}

export function tipoDiaDeHoje(data: Date = new Date()): TipoDiaFrequencia {
  const dia = data.getDay();
  if (dia === 0) return "domingo";
  if (dia === 6) return "sabado";
  return "util";
}

// Numero do servidor pode vir como texto; vazio, negativo ou nao
// finito nao e medida, e ausencia de medida.
function numeroPositivo(valor: unknown): number | null {
  const numero =
    typeof valor === "number"
      ? valor
      : typeof valor === "string" && valor.trim()
        ? Number(valor)
        : NaN;
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

// Intervalo do contrato vem em minutos (uma casa decimal); por
// dentro, segundos inteiros para o destaque e o grafico.
function minutosParaSegundos(valor: unknown): number | null {
  const minutos = numeroPositivo(valor);
  return minutos === null ? null : Math.round(minutos * 60);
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

// Resposta do servidor nao e confiavel por si: seleciona o tipo de
// dia pedido dentro de tiposDia, hora fora do dia ou repetida fica de
// fora, campo invalido vira null e a lista sai em ordem de hora.
// Celula medindo nao afirma ritmo mesmo se vier numero junto: os
// campos de intervalo e viagens viram null e so as contagens ficam.
// Qualquer formato inesperado vira null, que a tela mostra como
// "ainda medindo" sem quebrar.
export function normalizarFrequencia(
  resposta: unknown,
  tipoDiaEsperado: TipoDiaFrequencia,
): FrequenciaPorPadraoVersao | null {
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

  const porHora = new Map<number, HoraFrequencia>();
  for (const bruto of doTipoDia.horas) {
    if (!bruto || typeof bruto !== "object") continue;
    const item = bruto as Record<string, unknown>;
    const hora = horaValida(item.hora);
    if (hora === null || porHora.has(hora)) continue;
    const medindo = item.medindo === true;
    const faixaMin = medindo
      ? null
      : minutosParaSegundos(item.intervaloP25Minutos);
    const faixaMax = medindo
      ? null
      : minutosParaSegundos(item.intervaloP75Minutos);
    // Faixa invertida nao e faixa: descarta os dois lados.
    const faixaValida =
      faixaMin !== null && faixaMax !== null && faixaMin <= faixaMax;
    porHora.set(hora, {
      hora,
      passagens: numeroPositivo(item.passagens),
      amostraIntervalos: numeroPositivo(item.amostraIntervalos),
      medindo,
      intervaloTipicoSegundos: medindo
        ? null
        : minutosParaSegundos(item.intervaloTipicoMinutos),
      faixaMinSegundos: faixaValida ? faixaMin : null,
      faixaMaxSegundos: faixaValida ? faixaMax : null,
      viagensPorHora: medindo ? null : numeroPositivo(item.viagensPorHora),
    });
  }

  const horas = [...porHora.values()].sort((a, b) => a.hora - b.hora);
  if (!horas.some((item) => movimentoDaHora(item) !== null)) return null;

  return {
    padraoVersaoId:
      typeof dados.padraoVersaoId === "string" ? dados.padraoVersaoId : "",
    tipoDia: tipoDiaEsperado,
    atualizadoEm:
      typeof dados.atualizadoEmUtc === "string" && dados.atualizadoEmUtc
        ? dados.atualizadoEmUtc
        : null,
    horas,
  };
}

// Altura da hora no grafico: viagens por hora quando o backend
// afirma; sem ela, deriva do intervalo tipico. Passagens sozinhas
// nao dizem o ritmo (dependem de quantos dias foram medidos).
export function movimentoDaHora(item: HoraFrequencia): number | null {
  if (item.viagensPorHora !== null) return item.viagensPorHora;
  if (item.intervaloTipicoSegundos !== null) {
    return 3600 / item.intervaloTipicoSegundos;
  }
  return null;
}

// Intervalo tipico da hora, derivado das viagens por hora quando o
// campo direto nao veio.
export function intervaloDaHora(item: HoraFrequencia): number | null {
  if (item.intervaloTipicoSegundos !== null) {
    return item.intervaloTipicoSegundos;
  }
  if (item.viagensPorHora !== null) return 3600 / item.viagensPorHora;
  return null;
}

export function horaDaFrequencia(
  frequencia: FrequenciaPorPadraoVersao | null,
  hora: number,
): HoraFrequencia | null {
  return frequencia?.horas.find((item) => item.hora === hora) ?? null;
}

// "8 min", "1 min", "menos de 1 min", "1h10" para intervalo longo de
// linha rara: numero que a pessoa le de relance, sem decimal.
export function formatarIntervalo(segundos: number): string {
  const minutos = Math.round(segundos / 60);
  if (minutos < 1) return "menos de 1 min";
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas}h` : `${horas}h${String(resto).padStart(2, "0")}`;
}

export function rotuloHora(hora: number): string {
  return `${hora}h`;
}

// Frase principal do card. "Agora" so quando e o tipo de dia de hoje
// e a hora atual; tocando outra hora ou outro dia, a frase nomeia a
// hora para nao parecer previsao do momento. O topo do card mostra
// so titulo e faixa, que se leem de relance; viagens e passagens sao
// detalhe e ficam na ajuda do card. Numero de relance e inteiro:
// decimal de media nao ajuda a decidir nada na parada.
export function textoDestaqueFrequencia(opcoes: {
  tipoDia: TipoDiaFrequencia;
  tipoDiaHoje: TipoDiaFrequencia;
  horaSelecionada: number;
  horaAtual: number;
  item: HoraFrequencia | null;
}): { titulo: string; faixa: string | null; detalhe: string } {
  const { tipoDia, tipoDiaHoje, horaSelecionada, horaAtual, item } = opcoes;
  const intervalo = item ? intervaloDaHora(item) : null;
  const ehAgora = tipoDia === tipoDiaHoje && horaSelecionada === horaAtual;
  const quando = ehAgora
    ? "Agora"
    : tipoDia === "util"
      ? `Às ${rotuloHora(horaSelecionada)} em dia útil`
      : tipoDia === "sabado"
        ? `Às ${rotuloHora(horaSelecionada)} no sábado`
        : `Às ${rotuloHora(horaSelecionada)} no domingo`;

  if (!item || intervalo === null) {
    return {
      titulo: `${quando}, ainda medindo`,
      faixa: null,
      detalhe:
        "Ainda não há viagens observadas o bastante neste horário para afirmar o intervalo.",
    };
  }

  const faixa =
    item.faixaMinSegundos !== null && item.faixaMaxSegundos !== null
      ? `Faixa usual: ${formatarIntervalo(item.faixaMinSegundos)} a ${formatarIntervalo(item.faixaMaxSegundos)}`
      : null;
  const partes: string[] = [];
  if (faixa) partes.push(faixa);
  const viagens = movimentoDaHora(item);
  if (viagens !== null) {
    const arredondado = Math.round(viagens);
    partes.push(
      arredondado < 1
        ? "menos de 1 viagem por hora"
        : `~${arredondado} ${arredondado === 1 ? "viagem" : "viagens"} por hora`,
    );
  }
  if (item.passagens !== null) {
    const passagens = Math.round(item.passagens);
    partes.push(
      `${passagens} ${passagens === 1 ? "passagem observada" : "passagens observadas"}`,
    );
  }

  return {
    titulo: `${quando}, a cada ~${formatarIntervalo(intervalo)}`,
    faixa,
    detalhe: partes.join(" · "),
  };
}

export interface PontoGraficoFrequencia {
  hora: number;
  x: number;
  y: number;
  movimento: number;
}

// Geometria do grafico de area em coordenadas do desenho: uma coluna
// por hora do dia (0 a 23), altura proporcional ao movimento e teto
// com folga para o pico nao encostar na borda. Hora sem medida nao
// vira ponto; a area liga as horas medidas vizinhas.
export function pontosGraficoFrequencia(
  horas: readonly HoraFrequencia[],
  largura: number,
  altura: number,
): { pontos: PontoGraficoFrequencia[]; caminhoArea: string; caminhoLinha: string } {
  const medidas = horas
    .map((item) => ({ hora: item.hora, movimento: movimentoDaHora(item) }))
    .filter(
      (item): item is { hora: number; movimento: number } =>
        item.movimento !== null,
    )
    .sort((a, b) => a.hora - b.hora);
  if (medidas.length === 0 || largura <= 0 || altura <= 0) {
    return { pontos: [], caminhoArea: "", caminhoLinha: "" };
  }

  const coluna = largura / 24;
  const teto = Math.max(...medidas.map((item) => item.movimento)) * 1.15;
  const pontos = medidas.map((item) => ({
    hora: item.hora,
    x: coluna * (item.hora + 0.5),
    y: altura - (item.movimento / teto) * altura,
    movimento: item.movimento,
  }));

  const linha = pontos
    .map((ponto, indice) => `${indice === 0 ? "M" : "L"}${ponto.x.toFixed(1)},${ponto.y.toFixed(1)}`)
    .join(" ");
  const primeiro = pontos[0];
  const ultimo = pontos[pontos.length - 1];
  const area =
    pontos.length === 1
      ? ""
      : `${linha} L${ultimo.x.toFixed(1)},${altura} L${primeiro.x.toFixed(1)},${altura} Z`;

  return { pontos, caminhoArea: area, caminhoLinha: linha };
}
