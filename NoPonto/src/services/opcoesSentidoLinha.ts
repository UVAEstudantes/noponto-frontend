import type { PadraoLinhaV2 } from "../types/transporte";

// Escolha de sentido na tela da linha: o passageiro escolhe ida ou
// volta. Padrao operacional que so muda a plataforma de embarque
// (ex.: BRT 22, embarque A16 ou A18 no mesmo terminal, mesmas
// paradas e mesmo destino) nao e outro sentido: vira detalhe de
// embarque dentro do sentido, sem esconder a variante, porque
// paradas, veiculos e grade continuam ligados a versao escolhida.

export interface OpcaoEmbarqueLinha {
  value: string;
  padraoVersaoId: string;
  sentidoId: string;
  /** Detalhe curto da variante, ex.: "Plataforma A16". */
  label: string;
}

export interface OpcaoSentidoLinha {
  value: string;
  /** Destino do sentido, sem detalhe de plataforma. */
  label: string;
  /** Titulo da fileira de detalhe quando ha mais de um embarque. */
  embarqueTitulo: string;
  embarques: OpcaoEmbarqueLinha[];
}

const PLATAFORMA = /\bPlat(?:aforma)?\.?\s*([A-Z]?\d+)\b/i;
const CODIGO_PLATAFORMA = /\b([A-Z]\d{2})\b/;

// Nome sem o detalhe depois de "::" e sem codigo de plataforma solto:
// "Terminal Alvorada :: Plataforma A16" e "Terminal Alvorada A18"
// viram o mesmo terminal.
function nomeBase(nome: string): string {
  return nome.split("::")[0]
    .replace(/\bPlat(?:aforma)?\.?\s*[A-Z]?\d+\b/gi, " ")
    .replace(/\b[A-Z]\d{2}\b/g, " ")
    .replace(/\s*[-–·/]\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Rotulo curto como a tela ja mostrava: cada trecho separado por "/"
// perde o detalhe depois de "::".
function nomeCurto(nome: string): string {
  return nome.split("/")
    .map((parte) => nomeBase(parte)).filter(Boolean).join(" / ");
}

function detalhePlataforma(nome: string): string | null {
  const depois = nome.split("::").slice(1).join("::").trim();
  const bruto = depois || nome;
  const plataforma = bruto.match(PLATAFORMA);
  if (plataforma) return `Plataforma ${plataforma[1].toUpperCase()}`;
  const codigo = bruto.match(CODIGO_PLATAFORMA);
  if (codigo) return `Plataforma ${codigo[1].toUpperCase()}`;
  return depois || null;
}

const chaveTexto = (texto: string) => texto.toLowerCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

interface Variante {
  value: string;
  padraoVersaoId: string;
  sentidoId: string;
  embarqueNome: string;
  embarqueDetalhe: string | null;
  destinoDetalhe: string | null;
  rotuloDetalhe: string | null;
}

export function agruparOpcoesSentido(
  padroes: readonly PadraoLinhaV2[],
): OpcaoSentidoLinha[] {
  // A mesma versao pode vir repetida na lista; a identidade da
  // variante e versao + sentido. Repeticao exata sai.
  const vistos = new Set<string>();
  const unicos = padroes.filter((padrao) => {
    const identidade = `${padrao.padraoVersaoId}::${padrao.sentidoId}`;
    if (vistos.has(identidade)) return false;
    vistos.add(identidade);
    return true;
  });

  const grupos = new Map<string, { label: string; destino: string; variantes: Variante[] }>();
  for (const padrao of unicos) {
    const paradas = [...padrao.paradas].sort((a, b) => a.ordem - b.ordem);
    const destino = nomeCurto(padrao.sentidoNome);
    const label = nomeCurto(padrao.rotulo) || destino;
    // So agrupa quem tem o mesmo destino, o mesmo rotulo sem
    // plataforma e a mesma sequencia de paradas sem plataforma.
    // Expresso e parador, ou sentidos com paradas diferentes,
    // continuam opcoes separadas. Sem paradas nao da para provar
    // que e o mesmo sentido: cada sentido fica na sua opcao.
    const sequencia = paradas.map((parada) => chaveTexto(nomeBase(parada.nome))).join("|");
    const chave = paradas.length
      ? [chaveTexto(destino), chaveTexto(label), sequencia].join("::")
      : `sem-paradas::${padrao.sentidoId}::${padrao.padraoVersaoId}`;
    const grupo = grupos.get(chave) ?? { label, destino, variantes: [] };
    grupo.variantes.push({
      value: `${padrao.padraoVersaoId}::${padrao.sentidoId}`,
      padraoVersaoId: padrao.padraoVersaoId,
      sentidoId: padrao.sentidoId,
      embarqueNome: paradas[0]?.nome.trim() ?? "",
      embarqueDetalhe: paradas[0] ? detalhePlataforma(paradas[0].nome) : null,
      destinoDetalhe: detalhePlataforma(padrao.sentidoNome)
        ?? (paradas.at(-1) ? detalhePlataforma(paradas.at(-1)!.nome) : null),
      rotuloDetalhe: detalhePlataforma(padrao.rotulo),
    });
    grupos.set(chave, grupo);
  }

  const opcoes = [...grupos.values()].map((grupo) => {
    const { variantes } = grupo;
    // O detalhe mostrado e o que realmente muda entre as variantes:
    // plataforma de embarque primeiro, depois o terminal de embarque,
    // e so entao plataforma de destino ou do rotulo.
    const dimensoes: { titulo: string; valor: (v: Variante) => string | null }[] = [
      { titulo: "Embarque", valor: (v) => v.embarqueDetalhe },
      { titulo: "Embarque", valor: (v) => v.embarqueNome ? nomeCurto(v.embarqueNome) : null },
      { titulo: "Embarque", valor: (v) => v.rotuloDetalhe },
      { titulo: "Plataforma de destino", valor: (v) => v.destinoDetalhe },
    ];
    const dimensao = dimensoes.find(({ valor }) =>
      new Set(variantes.map((v) => valor(v) ?? "")).size > 1);
    const embarques = variantes.map((variante, indice) => {
      const detalhe = dimensao?.valor(variante)
        ?? (variante.embarqueDetalhe
          ?? (variante.embarqueNome ? nomeCurto(variante.embarqueNome) : null));
      return {
        value: variante.value,
        padraoVersaoId: variante.padraoVersaoId,
        sentidoId: variante.sentidoId,
        // Variante sem nome que a diferencie continua selecionavel,
        // numerada dentro do sentido em vez de sumir da lista.
        label: detalhe ?? `Embarque ${indice + 1}`,
      };
    });
    // Detalhe repetido dentro do sentido ganha numero, para nenhum
    // chip parecer o mesmo embarque do outro.
    const diferenciados = embarques.map((embarque, indice) => {
      const iguais = embarques.filter((item) => item.label === embarque.label);
      if (iguais.length === 1) return embarque;
      const ordem = embarques.slice(0, indice + 1)
        .filter((item) => item.label === embarque.label).length;
      return { ...embarque, label: `${embarque.label} (variação ${ordem})` };
    });
    return {
      value: `sentido::${variantes[0].value}`,
      label: grupo.label,
      destino: grupo.destino,
      embarqueTitulo: dimensao?.titulo ?? "Embarque",
      embarques: diferenciados,
    };
  });

  // Sentidos diferentes com o mesmo rotulo continuam diferenciados
  // pelo destino e, se nem isso separar, pela variacao.
  const diferenciadas = opcoes.map((opcao) => {
    if (opcoes.filter((item) => item.label === opcao.label).length === 1) return opcao;
    return opcao.destino && opcao.destino !== opcao.label
      ? { ...opcao, label: `${opcao.label} · ${opcao.destino}` }
      : opcao;
  });
  return diferenciadas.map((opcao, indice) => {
    const iguais = diferenciadas.filter((item) => item.label === opcao.label);
    const ordem = diferenciadas.slice(0, indice + 1)
      .filter((item) => item.label === opcao.label).length;
    const sentido: OpcaoSentidoLinha = {
      value: opcao.value,
      label: iguais.length > 1 ? `${opcao.label} (variação ${ordem})` : opcao.label,
      embarqueTitulo: opcao.embarqueTitulo,
      embarques: opcao.embarques,
    };
    return sentido;
  });
}

export function opcaoSentidoDoPercurso(
  opcoes: readonly OpcaoSentidoLinha[],
  padraoVersaoId: string | null,
  sentidoId: string | null,
): { sentido: OpcaoSentidoLinha; embarque: OpcaoEmbarqueLinha } | null {
  if (!padraoVersaoId || !sentidoId) return null;
  for (const sentido of opcoes) {
    const embarque = sentido.embarques.find((item) =>
      item.padraoVersaoId === padraoVersaoId && item.sentidoId === sentidoId);
    if (embarque) return { sentido, embarque };
  }
  return null;
}
