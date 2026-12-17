// Linha de exemplo do tutorial a partir da parada mais proxima do usuario.
// Reaproveita os endpoints existentes GET /paradas/proximas e
// GET /paradas/{id}/linhas; sem posicao ou sem parada no raio, o tutorial
// segue com o exemplo fixo e nunca trava esperando a rede.

export const LINHA_EXEMPLO_PADRAO = "838";
// Dentro do raio maximo padrao do backend (2000 m).
export const RAIO_EXEMPLO_METROS = 1500;
// Paradas tentadas, da mais proxima para a mais distante, ate achar uma
// com linha utilizavel como exemplo.
const MAX_PARADAS_TENTADAS = 3;

export interface ExemploTutorial {
  codigo: string;
  paradaNome: string | null;
  distanciaMetros: number | null;
}

export const EXEMPLO_PADRAO: ExemploTutorial = {
  codigo: LINHA_EXEMPLO_PADRAO,
  paradaNome: null,
  distanciaMetros: null,
};

// Linhas SN (servico noturno) so circulam bem tarde, a partir de umas 23h.
export function ehLinhaNoturna(codigo: string): boolean {
  return /^SN\d/i.test(codigo.trim());
}

export function horarioNoturno(hora: number): boolean {
  return hora >= 23 || hora < 4;
}

// De dia, prefere uma linha comum (a SN nao esta circulando); de madrugada,
// prefere a SN, que e a que passa nesse horario. Sem preferencia disponivel,
// usa a primeira linha valida da parada.
export function escolherCodigoExemplo(
  codigos: string[],
  hora: number,
): string | null {
  const validos = codigos
    .map((codigo) => codigo.trim().toUpperCase())
    .filter((codigo) => /^[A-Z]{0,4}\d{1,4}[A-Z]?$/.test(codigo));
  if (!validos.length) return null;
  const preferida = horarioNoturno(hora)
    ? validos.find(ehLinhaNoturna)
    : validos.find((codigo) => !ehLinhaNoturna(codigo));
  return preferida ?? validos[0];
}

interface ParadaProxima {
  paradaId: string;
  nome: string;
  distanciaMetros: number;
}

function paradasValidas(dados: unknown): ParadaProxima[] {
  if (!Array.isArray(dados)) return [];
  return dados
    .filter(
      (item): item is ParadaProxima =>
        Boolean(item) &&
        typeof item.paradaId === "string" &&
        item.paradaId.length > 0 &&
        typeof item.nome === "string" &&
        typeof item.distanciaMetros === "number" &&
        Number.isFinite(item.distanciaMetros),
    )
    .sort((a, b) => a.distanciaMetros - b.distanciaMetros);
}

function codigosValidos(dados: unknown): string[] {
  if (!Array.isArray(dados)) return [];
  return dados
    .map((item) => (item as { codigo?: unknown })?.codigo)
    .filter((codigo): codigo is string => typeof codigo === "string");
}

export type ConsultaExemplo = (
  endpoint: string,
  params?: Record<string, string | number>,
) => Promise<unknown>;

// Busca a parada mais proxima e uma linha dela. Qualquer falha (rede,
// resposta inesperada, parada sem linhas) devolve null e quem chama mantem
// o exemplo fixo.
export async function buscarExemploProximo(
  posicao: { latitude: number; longitude: number },
  consultar: ConsultaExemplo,
  hora: number = new Date().getHours(),
): Promise<ExemploTutorial | null> {
  try {
    const proximas = paradasValidas(
      await consultar("/paradas/proximas", {
        lat: posicao.latitude,
        lng: posicao.longitude,
        raio: RAIO_EXEMPLO_METROS,
      }),
    );
    for (const parada of proximas.slice(0, MAX_PARADAS_TENTADAS)) {
      const codigos = codigosValidos(
        await consultar(`/paradas/${encodeURIComponent(parada.paradaId)}/linhas`),
      );
      const codigo = escolherCodigoExemplo(codigos, hora);
      if (codigo) {
        return {
          codigo,
          paradaNome: parada.nome,
          distanciaMetros: parada.distanciaMetros,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}
