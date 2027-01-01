// Regras puras do percurso guiado (rotina startada e rota em
// andamento): saida calculada pela chegada alvo, inferencia de
// embarque pelo GPS, aviso de descida, clima e selecao dos
// veiculos perto do embarque. Sem aparelho nem rede, para teste.
//
// A inferencia nunca afirma certeza: ela so decide quando vale
// PERGUNTAR "voce embarcou?". Quem confirma e a pessoa.

export interface PontoPercurso {
  latitude: number;
  longitude: number;
}

export function distanciaMetros(a: PontoPercurso, b: PontoPercurso): number {
  const kx = 111320 * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(
    (b.longitude - a.longitude) * kx,
    (b.latitude - a.latitude) * 110540,
  );
}

// Distancia do ponto ao tracado (polilinha), em metros. Sem
// tracado util devolve null: sem geometria nao ha inferencia.
export function distanciaAoTracado(
  ponto: PontoPercurso,
  geometria?: PontoPercurso[] | null,
): number | null {
  const geo = (geometria ?? []).filter(
    (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude),
  );
  if (geo.length < 2) return null;
  const kx = 111320 * Math.cos((ponto.latitude * Math.PI) / 180);
  const rel = (p: PontoPercurso) => ({
    x: (p.longitude - ponto.longitude) * kx,
    y: (p.latitude - ponto.latitude) * 110540,
  });
  let melhor = Number.POSITIVE_INFINITY;
  for (let i = 0; i < geo.length - 1; i++) {
    const a = rel(geo[i]);
    const b = rel(geo[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const comp2 = dx * dx + dy * dy;
    const t = comp2
      ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / comp2))
      : 0;
    melhor = Math.min(melhor, Math.hypot(a.x + dx * t, a.y + dy * t));
  }
  return Number.isFinite(melhor) ? melhor : null;
}

const minutosDoDia = (horaLocal: string): number | null => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(horaLocal);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export const formatarHoraLocal = (minutos: number): string => {
  const total = ((Math.round(minutos) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
    total % 60,
  ).padStart(2, "0")}`;
};

export interface SaidaCalculada {
  saidaLocal: string;
  // Minutos ate a saida calculada; negativo = ja passou.
  minutosAteSaida: number;
  chegadaAlvoLocal: string;
  // Saindo agora, a chegada estimada (com a margem dentro).
  chegadaSeSairAgoraLocal: string;
  dentroDoAlvoSeSairAgora: boolean;
}

// Chegada alvo manda: saida = alvo - tempo da rota - margem.
// O alvo e a proxima ocorrencia dele (hoje, ou amanha se ja
// passou faz tempo); alvo que acabou de passar continua sendo
// hoje, para a tela dizer "ja passou" em vez de pular um dia.
export function calcularSaida(params: {
  chegadaAlvoLocal: string;
  tempoTotalMinutos: number;
  margemMinutos?: number;
  agora?: Date;
}): SaidaCalculada | null {
  const alvo = minutosDoDia(params.chegadaAlvoLocal);
  if (alvo == null || !Number.isFinite(params.tempoTotalMinutos)) return null;
  const margem = Math.max(0, params.margemMinutos ?? 5);
  const agora = params.agora ?? new Date();
  const agoraMin = agora.getHours() * 60 + agora.getMinutes()
    + agora.getSeconds() / 60;
  let alvoAbs = alvo;
  if (alvoAbs < agoraMin - 180) alvoAbs += 1440;
  const saidaAbs = alvoAbs - params.tempoTotalMinutos - margem;
  const chegadaAgoraAbs = agoraMin + params.tempoTotalMinutos + margem;
  return {
    saidaLocal: formatarHoraLocal(saidaAbs),
    minutosAteSaida: Math.round(saidaAbs - agoraMin),
    chegadaAlvoLocal: params.chegadaAlvoLocal,
    chegadaSeSairAgoraLocal: formatarHoraLocal(chegadaAgoraAbs),
    dentroDoAlvoSeSairAgora: chegadaAgoraAbs <= alvoAbs,
  };
}

// Veiculos perto do embarque no mapa: 3 vindo normalmente, ate 5
// quando mais veiculos estao perto de verdade (a menos de ~2 km
// do embarque ao longo do tracado), e no maximo 2 que ja
// passaram. Entrada: falta em metros ate o embarque (negativo =
// ja passou), ja ordenada vindo primeiro, do mais perto ao mais
// longe, e passados depois, do mais perto ao mais longe.
export const FALTA_PERTO_METROS = 2000;
export function selecionarVeiculosProximos<T extends { falta: number }>(
  ordenados: readonly T[],
): T[] {
  const vindo = ordenados.filter((v) => v.falta >= -150);
  const passados = ordenados.filter((v) => v.falta < -150);
  const perto = vindo.filter((v) => v.falta <= FALTA_PERTO_METROS).length;
  const limiteVindo = Math.min(5, Math.max(3, perto));
  return [...vindo.slice(0, limiteVindo), ...passados.slice(0, 2)];
}

export type InferenciaEmbarque = "provavel" | "possivel" | null;

// Perguntar embarque so com movimento compativel: estava perto
// do embarque, agora se afasta dele em velocidade de veiculo e
// seguindo o tracado da perna. Andando a pe, parado ou fora do
// tracado nao pergunta. O retorno e grau de suspeita, nunca
// confirmacao.
export function inferirEmbarque(params: {
  menorDistanciaEmbarqueMetros: number | null;
  distanciaEmbarqueAgoraMetros: number | null;
  velocidadeKmh: number | null;
  distanciaAoTracadoMetros: number | null;
}): InferenciaEmbarque {
  const { menorDistanciaEmbarqueMetros: menor,
    distanciaEmbarqueAgoraMetros: agora,
    velocidadeKmh: velocidade,
    distanciaAoTracadoMetros: tracado } = params;
  if (menor == null || agora == null || velocidade == null) return null;
  if (menor > 300) return null; // nunca esteve no embarque
  if (agora < 250) return null; // ainda esta no embarque
  if (velocidade < 12) return null; // a pe ou parado no transito
  if (tracado != null && tracado > 350) return null; // fora da rota
  if (velocidade >= 18 && agora >= 400 && (tracado == null || tracado <= 180))
    return "provavel";
  return "possivel";
}

// Paradas que faltam para descer, pela parada mais perto do GPS
// dentro da lista da perna (embarque..desembarque). Sem posicao
// ou sem lista, null: a tela usa o tempo estimado, sem inventar.
export function paradasRestantes(
  posicao: PontoPercurso | null,
  paradas?: readonly {
    latitude?: number | null;
    longitude?: number | null;
  }[] | null,
): number | null {
  if (!posicao || !paradas || paradas.length < 2) return null;
  let indice = -1;
  let melhor = Number.POSITIVE_INFINITY;
  paradas.forEach((parada, i) => {
    if (parada.latitude == null || parada.longitude == null) return;
    const d = distanciaMetros(posicao, {
      latitude: parada.latitude,
      longitude: parada.longitude,
    });
    if (d < melhor) {
      melhor = d;
      indice = i;
    }
  });
  if (indice < 0 || melhor > 900) return null;
  return Math.max(0, paradas.length - 1 - indice);
}

// Aviso de descida conforme a configuracao: "descida" so avisa
// na parada de descer (ou a menos de 400 m dela); "tresAntes"
// avisa ja com 3 paradas faltando, para preparar a troca.
export function deveAvisarDescer(
  config: "descida" | "tresAntes",
  restantes: number | null,
  distanciaDesembarqueMetros: number | null,
): boolean {
  if (config === "tresAntes" && restantes != null && restantes <= 3)
    return true;
  if (restantes != null && restantes <= 1) return true;
  return distanciaDesembarqueMetros != null
    && distanciaDesembarqueMetros <= 400;
}

export function chegouAoDestino(
  distanciaDestinoMetros: number | null,
): boolean {
  return distanciaDestinoMetros != null && distanciaDestinoMetros <= 140;
}

export interface ClimaResumoPercurso {
  descricao?: string | null;
  temperaturaC?: number | null;
  sensacaoC?: number | null;
  probabilidadeChuvaPercentual?: number | null;
  precipitacaoMm?: number | null;
  uv?: number | null;
  ventoKmh?: number | null;
}

export interface AvisoClima {
  tipo: "chuva" | "sol" | "calor" | "vento" | "ok";
  titulo: string;
  detalhe: string;
}

// Configuracao do clima: "nunca" nao mostra nada; "chuva" so
// aparece com chuva provavel ou caindo; "tudo" mostra tambem
// sol forte, calor, vento e o resumo quando esta tranquilo.
export function avisoClima(
  config: "chuva" | "nunca" | "tudo",
  clima: ClimaResumoPercurso | null,
): AvisoClima | null {
  if (config === "nunca" || !clima) return null;
  const prob = clima.probabilidadeChuvaPercentual ?? null;
  const precip = clima.precipitacaoMm ?? null;
  const chovendo = (precip != null && precip >= 0.2)
    || /chuva|pancada|temporal|garoa/i.test(clima.descricao ?? "");
  if (chovendo || (prob != null && prob >= 50)) {
    return {
      tipo: "chuva",
      titulo: chovendo ? "Chuva no caminho" : "Chuva provável no caminho",
      detalhe: [
        prob != null ? `${Math.round(prob)}% de chance nas próximas horas` : null,
        "leve guarda-chuva e considere sair alguns minutos antes",
      ].filter(Boolean).join(" · "),
    };
  }
  if (config === "chuva") return null;
  if (clima.uv != null && clima.uv >= 8) {
    return {
      tipo: "sol",
      titulo: "Sol forte no caminho",
      detalhe: `Índice UV ${Math.round(clima.uv)} · protetor e água ajudam na caminhada`,
    };
  }
  if (clima.sensacaoC != null && clima.sensacaoC >= 35) {
    return {
      tipo: "calor",
      titulo: "Calor forte no caminho",
      detalhe: `Sensação de ${Math.round(clima.sensacaoC)}°C · prefira sombra na caminhada`,
    };
  }
  if (clima.ventoKmh != null && clima.ventoKmh >= 40) {
    return {
      tipo: "vento",
      titulo: "Vento forte no caminho",
      detalhe: `Rajadas em torno de ${Math.round(clima.ventoKmh)} km/h`,
    };
  }
  const partes = [
    clima.descricao || null,
    clima.temperaturaC != null ? `${Math.round(clima.temperaturaC)}°C` : null,
    prob != null ? `chuva ${Math.round(prob)}%` : null,
  ].filter(Boolean);
  return partes.length
    ? { tipo: "ok", titulo: "Clima no destino", detalhe: partes.join(" · ") }
    : null;
}

export type FasePercurso =
  | "aguardando"
  | "perguntarEmbarque"
  | "emViagem"
  | "pertoDescida"
  | "caminhadaFinal"
  | "chegou"
  | "encerrado";

// Duracao como pessoa le: 131 min vira 2h11, nunca numero cru.
export function formatarDuracaoPercurso(minutos?: number | null): string | null {
  if (minutos == null || !Number.isFinite(minutos)) return null;
  const total = Math.max(0, Math.round(minutos));
  if (total < 1) return "menos de 1 min";
  if (total < 60) return `${total} min`;
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return resto ? `${horas}h${String(resto).padStart(2, "0")}` : `${horas}h`;
}

// Categoria Android/iOS da notificacao: os botoes mudam com a
// etapa, igual navegacao. Encerrar sempre disponivel, exceto na
// pergunta de embarque, onde a escolha e sim ou ainda nao.
export function categoriaNotificacaoPercurso(fase: FasePercurso): string {
  switch (fase) {
    case "aguardando": return "percurso_embarque";
    case "perguntarEmbarque": return "percurso_pergunta";
    case "emViagem":
    case "pertoDescida": return "percurso_descida";
    case "caminhadaFinal": return "percurso_chegada";
    case "chegou": return "percurso_chegou";
    default: return "percurso_encerrado";
  }
}

// Texto da notificacao persistente, no desenho do Maps: titulo e
// a proxima acao em poucas palavras, corpo traz veiculo, paradas
// e chegada. Nada de duracao crua nem instrucao repetida.
export function textoNotificacaoPercurso(params: {
  fase: FasePercurso;
  linha?: string | null;
  embarqueNome?: string | null;
  desembarqueNome?: string | null;
  destinoNome?: string | null;
  paradasRestantes?: number | null;
  proximaLinha?: string | null;
  chegadaLocal?: string | null;
  minutosRestantes?: number | null;
  veiculoMinutos?: number | null;
  sentidoNome?: string | null;
}): { titulo: string; corpo: string; subtitulo: string } {
  const chegada = params.chegadaLocal
    ? `chegada ~${params.chegadaLocal}` : null;
  const duracao = formatarDuracaoPercurso(params.minutosRestantes);
  const restante = duracao ? `${duracao} restantes` : null;
  const contexto = [restante, chegada].filter(Boolean).join(" · ");
  const subtitulo = params.destinoNome
    ? `Para ${params.destinoNome}` : "Percurso guiado";
  switch (params.fase) {
    case "aguardando": {
      const veiculo = params.veiculoMinutos != null
        && Number.isFinite(params.veiculoMinutos)
        ? params.veiculoMinutos <= 1
          ? "veículo chegando agora"
          : `veículo em ~${Math.round(params.veiculoMinutos)} min`
        : null;
      return {
        titulo: params.linha
          ? `${params.linha} · embarque em ${params.embarqueNome ?? "parada"}`
          : `Vá até ${params.embarqueNome ?? "a parada"}`,
        corpo: [veiculo,
          params.sentidoNome ? `sentido ${params.sentidoNome}` : null,
          contexto || null].filter(Boolean).join(" · ")
          || "Toque quando embarcar",
        subtitulo,
      };
    }
    case "perguntarEmbarque":
      return {
        titulo: params.linha
          ? `Você embarcou no ${params.linha}?` : "Você embarcou?",
        corpo: "Confirme para acompanhar sua descida",
        subtitulo,
      };
    case "emViagem":
      return {
        titulo: params.paradasRestantes != null
          ? `Desça em ${params.paradasRestantes} parada${params.paradasRestantes === 1 ? "" : "s"}`
          : params.desembarqueNome
            ? `Desça em ${params.desembarqueNome}` : "Em viagem",
        corpo: [params.desembarqueNome
          ? `Descida: ${params.desembarqueNome}` : null,
          contexto || null].filter(Boolean).join(" · ")
          || "Acompanhando seu percurso",
        subtitulo,
      };
    case "pertoDescida":
      return {
        titulo: params.paradasRestantes != null && params.paradasRestantes > 0
          ? `Prepare-se · desça em ${params.paradasRestantes} parada${params.paradasRestantes === 1 ? "" : "s"}`
          : "Prepare-se para descer",
        corpo: [params.desembarqueNome
          ? `Descida: ${params.desembarqueNome}` : null,
          params.proximaLinha ? `depois, ${params.proximaLinha}` : chegada,
        ].filter(Boolean).join(" · ") || "Sua descida está perto",
        subtitulo,
      };
    case "caminhadaFinal":
      return {
        titulo: `Caminhe até ${params.destinoNome ?? "o destino"}`,
        corpo: contexto || "Último trecho a pé",
        subtitulo,
      };
    case "chegou":
      return {
        titulo: `Você chegou${params.destinoNome ? ` · ${params.destinoNome}` : ""}`,
        corpo: "Toque em Encerrar para registrar a viagem",
        subtitulo,
      };
    default:
      return { titulo: "Percurso encerrado", corpo: contexto, subtitulo };
  }
}

export interface RegistroViagem {
  id: string;
  rotinaId?: string | null;
  nome: string;
  origemNome: string;
  destinoNome: string;
  inicioEm: string;
  fimEm: string;
  duracaoMinutos: number;
  valor: number | null;
  linhas: string[];
  chegou: boolean;
}

// Registro local da viagem feita: tempo real medido no aparelho
// e valor da rota escolhida. Lista curta, mais recente primeiro.
export function aplicarRegistroViagem(
  lista: readonly RegistroViagem[],
  registro: RegistroViagem,
  limite = 50,
): RegistroViagem[] {
  return [registro, ...lista.filter((item) => item.id !== registro.id)]
    .slice(0, limite);
}

export type VozPercurso =
  | "desligada" | "veiculos" | "descida" | "problemas" | "guia" | "tudo";
export type CategoriaFala =
  | "veiculo" | "embarque" | "descida" | "chegada" | "problema" | "geral";

// O que a voz fala em cada modo. "veiculos" e so o veiculo
// chegando no embarque (e a pergunta de embarque); "descida" e
// descida e chegada; "problemas" e so problema da rota.
export function deveFalar(modo: VozPercurso, categoria: CategoriaFala): boolean {
  switch (modo) {
    case "desligada": return false;
    case "tudo": return true;
    case "veiculos": return categoria === "veiculo" || categoria === "embarque";
    case "descida": return categoria === "descida" || categoria === "chegada";
    case "problemas": return categoria === "problema";
    // Guia completo: pegar onde, veiculo chegando, descer onde,
    // proximo trecho e chegada. Problema da rota fica no tudo.
    case "guia": return categoria !== "problema";
  }
}

export interface SinaisEmbarque {
  menorDistanciaEmbarqueMetros: number | null;
  distanciaEmbarqueAgoraMetros: number | null;
  velocidadeKmh: number | null;
  distanciaAoTracadoMetros: number | null;
  // Rumo do GPS compativel com o sentido da perna no tracado.
  rumoCompativel?: boolean | null;
  // Paradas do itinerario avancando depois do embarque.
  paradasAvancadas?: number | null;
  // Veiculo equivalente estava chegando (<=2 min) e sumiu ou
  // voltou a ficar longe: provavelmente passou e levou a pessoa.
  veiculoPassou?: boolean;
  // Minutos desde que a pessoa chegou na parada esperando.
  minutosEsperando?: number | null;
}

export interface AvaliacaoEmbarque {
  nivel: InferenciaEmbarque;
  pontos: number;
  metodos: string[];
}

// Embarque por varios metodos somados, nenhum sozinho confirma:
// afastamento da parada, velocidade de veiculo, seguir o
// tracado, rumo compativel, paradas do itinerario avancando e
// veiculo que chegou e passou. So decide perguntar.
export function avaliarEmbarque(sinais: SinaisEmbarque): AvaliacaoEmbarque {
  const metodos: string[] = [];
  let pontos = 0;
  const esteveNaParada = sinais.menorDistanciaEmbarqueMetros != null
    && sinais.menorDistanciaEmbarqueMetros <= 300;
  const afastou = sinais.distanciaEmbarqueAgoraMetros != null
    && sinais.distanciaEmbarqueAgoraMetros >= 250;
  if (!esteveNaParada || !afastou) return { nivel: null, pontos: 0, metodos };
  metodos.push("saiu da parada");
  pontos += 1;
  if (sinais.velocidadeKmh != null && sinais.velocidadeKmh >= 18) {
    metodos.push("velocidade de veículo"); pontos += 2;
  } else if (sinais.velocidadeKmh != null && sinais.velocidadeKmh >= 12) {
    metodos.push("movimento rápido"); pontos += 1;
  }
  if (sinais.distanciaAoTracadoMetros != null
    && sinais.distanciaAoTracadoMetros <= 180) {
    metodos.push("seguindo o traçado"); pontos += 2;
  } else if (sinais.distanciaAoTracadoMetros != null
    && sinais.distanciaAoTracadoMetros > 350) {
    return { nivel: null, pontos, metodos };
  }
  if (sinais.rumoCompativel) { metodos.push("rumo da rota"); pontos += 1; }
  if (sinais.paradasAvancadas != null && sinais.paradasAvancadas >= 1) {
    metodos.push("paradas avançando"); pontos += 2;
  }
  if (sinais.veiculoPassou) {
    metodos.push("veículo chegou e passou"); pontos += 2;
  }
  if (sinais.minutosEsperando != null && sinais.minutosEsperando >= 1
    && sinais.velocidadeKmh != null && sinais.velocidadeKmh >= 12)
    pontos += 1;
  // A pe seguindo o tracado nao e embarque: sem velocidade de
  // veiculo, paradas avancando ou veiculo que passou, nao pergunta.
  const movimentoDeVeiculo = (sinais.velocidadeKmh != null
      && sinais.velocidadeKmh >= 12)
    || (sinais.paradasAvancadas != null && sinais.paradasAvancadas >= 1)
    || sinais.veiculoPassou === true;
  const nivel = !movimentoDeVeiculo ? null
    : pontos >= 5 ? "provavel" : pontos >= 3 ? "possivel" : null;
  return { nivel, pontos, metodos };
}

// Rumo do tracado perto do ponto, para comparar com o rumo do
// GPS. Null sem geometria util.
export function rumoDoTracado(
  ponto: PontoPercurso,
  geometria?: PontoPercurso[] | null,
): number | null {
  const geo = (geometria ?? []).filter(
    (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  if (geo.length < 2) return null;
  let melhor: { dist: number; rumo: number } | null = null;
  for (let i = 0; i < geo.length - 1; i++) {
    const a = geo[i]; const b = geo[i + 1];
    const meio = { latitude: (a.latitude + b.latitude) / 2,
      longitude: (a.longitude + b.longitude) / 2 };
    const dist = distanciaMetros(ponto, meio);
    const kx = 111320 * Math.cos((a.latitude * Math.PI) / 180);
    const rumo = (Math.atan2((b.longitude - a.longitude) * kx,
      (b.latitude - a.latitude) * 110540) * 180 / Math.PI + 360) % 360;
    if (!melhor || dist < melhor.dist) melhor = { dist, rumo };
  }
  return melhor && melhor.dist <= 600 ? melhor.rumo : null;
}

export function rumoCompativel(
  rumoGps: number | null, rumoTracado: number | null,
): boolean | null {
  if (rumoGps == null || rumoTracado == null
    || !Number.isFinite(rumoGps)) return null;
  const diferenca = Math.abs(((rumoGps - rumoTracado + 540) % 360) - 180);
  return diferenca <= 60;
}

export interface ProblemaRota {
  tipo: "semVeiculo" | "foraDaRota" | "atrasoAlvo" | "semGps";
  titulo: string;
  detalhe: string;
}

// Problemas da rota que valem aviso (e voz no modo problemas):
// nenhum veiculo perto do embarque, GPS fora do tracado ja em
// viagem, chegada alvo estourando e GPS sumido.
export function detectarProblemaRota(params: {
  fase: FasePercurso;
  minutosVeiculoMaisPerto?: number | null;
  esperaEstimadaMinutos?: number | null;
  distanciaAoTracadoMetros?: number | null;
  minutosAtrasoAlvo?: number | null;
  segundosSemGps?: number | null;
}): ProblemaRota | null {
  if ((params.fase === "emViagem" || params.fase === "pertoDescida")
    && params.distanciaAoTracadoMetros != null
    && params.distanciaAoTracadoMetros > 450) {
    return {
      tipo: "foraDaRota",
      titulo: "Você parece fora da rota",
      detalhe: "O GPS está longe do traçado deste trecho. Confira se "
        + "embarcou na linha e no sentido certos.",
    };
  }
  if (params.minutosAtrasoAlvo != null && params.minutosAtrasoAlvo >= 10) {
    return {
      tipo: "atrasoAlvo",
      titulo: "Chegada alvo em risco",
      detalhe: `Pelo tempo atual, a chegada passa cerca de `
        + `${Math.round(params.minutosAtrasoAlvo)} min do alvo.`,
    };
  }
  if (params.fase === "aguardando"
    && params.minutosVeiculoMaisPerto == null
    && params.esperaEstimadaMinutos != null
    && params.esperaEstimadaMinutos >= 20) {
    return {
      tipo: "semVeiculo",
      titulo: "Nenhum veículo perto do embarque",
      detalhe: `Espera estimada de ${Math.round(params.esperaEstimadaMinutos)} `
        + "min neste trecho. As linhas equivalentes podem ajudar.",
    };
  }
  if (params.segundosSemGps != null && params.segundosSemGps >= 180
    && params.fase !== "aguardando" && params.fase !== "encerrado") {
    return {
      tipo: "semGps",
      titulo: "GPS sem atualizar",
      detalhe: "Os avisos de descida podem atrasar. Confirme pelos "
        + "botões quando descer.",
    };
  }
  return null;
}

// Frase do guia completo: sempre diz pegar onde, descer onde e
// o que vem depois, para acompanhar sem olhar a tela.
export function textoGuiaCompleto(params: {
  fase: FasePercurso;
  linha?: string | null;
  sentidoNome?: string | null;
  embarqueNome?: string | null;
  desembarqueNome?: string | null;
  destinoNome?: string | null;
  paradasRestantes?: number | null;
  proximaParadaNome?: string | null;
  proximaLinha?: string | null;
  proximoEmbarqueNome?: string | null;
  chegadaLocal?: string | null;
}): string {
  const linha = params.linha ? `o ${params.linha}` : "o veículo";
  const sentido = params.sentidoNome ? `, sentido ${params.sentidoNome}` : "";
  const chegada = params.chegadaLocal
    ? ` Chegada estimada às ${params.chegadaLocal}.` : "";
  switch (params.fase) {
    case "aguardando":
      return `Pegue ${linha}${sentido}, em ${params.embarqueNome ?? "sua parada"}. `
        + `Desça em ${params.desembarqueNome ?? "sua parada de descida"}.`
        + (params.proximaLinha
          ? ` Depois pegue o ${params.proximaLinha} em `
            + `${params.proximoEmbarqueNome ?? "a parada da troca"}.`
          : ` Depois ande até ${params.destinoNome ?? "o destino"}.`)
        + chegada;
    case "perguntarEmbarque":
      return `Você embarcou em ${linha}? Confirme na tela para eu `
        + `acompanhar a descida em ${params.desembarqueNome ?? "sua parada"}.`;
    case "emViagem":
      return `Você está em ${linha}. Desça em `
        + `${params.desembarqueNome ?? "sua parada"}`
        + (params.paradasRestantes != null
          ? `, faltam ${params.paradasRestantes} paradas` : "")
        + (params.proximaParadaNome
          ? `. Próxima parada: ${params.proximaParadaNome}.` : ".")
        + chegada;
    case "pertoDescida":
      return `Prepare-se para descer em `
        + `${params.desembarqueNome ?? "sua parada"}.`
        + (params.proximaLinha
          ? ` Depois pegue o ${params.proximaLinha} em `
            + `${params.proximoEmbarqueNome ?? "a parada da troca"}.`
          : ` Depois ande até ${params.destinoNome ?? "o destino"}.`);
    case "caminhadaFinal":
      return `Ande até ${params.destinoNome ?? "o destino"}.`
        + chegada;
    case "chegou":
      return `Você chegou a ${params.destinoNome ?? "o destino"}. `
        + "Encerre o percurso na tela para registrar a viagem.";
    default:
      return "Percurso encerrado.";
  }
}
