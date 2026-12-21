// Logica pura de avisos e versao do app: sem rede, sem armazenamento, sem UI.
// Contrato do backend: GET /app/versao e GET /avisos (ja filtrado por validade).
// GET /app/versao tambem pode trazer urlApk, tamanhoBytes e sha256
// para baixar a atualizacao dentro do app; sem eles, vale o site antigo.
// Ver atualizacaoApk.ts para a validacao desse anuncio.

import { extrairAtualizacaoApk, type AtualizacaoApk } from './atualizacaoApk';

export type NivelAviso = 'informativo' | 'importante' | 'obrigatorio';

export interface Aviso {
  id: string;
  tipo: string;
  titulo: string;
  mensagem: string;
  url?: string | null;
  nivel: NivelAviso;
  inicio?: string | null;
  fim?: string | null;
}

export interface VersaoAppInfo {
  versaoRecente: string;
  versaoMinimaSuportada: string;
  urlAtualizacao?: string | null;
  urlApk?: string | null;
  tamanhoBytes?: number | null;
  sha256?: string | null;
}

// Item pronto para exibicao, venha de um aviso ou da atualizacao de versao.
export interface ItemExibicao {
  chave: string;
  titulo: string;
  mensagem: string;
  url?: string | null;
  nivel: NivelAviso;
  bloqueante: boolean;
  // Presente so no aviso de atualizacao com APK baixavel anunciado.
  // Quem exibe decide pelo canal: producao baixa por dentro, o resto
  // abre a url como sempre.
  atualizacao?: AtualizacaoApk | null;
}

export interface DecisaoExibicao {
  bloqueante: ItemExibicao | null;
  fila: ItemExibicao[];
}

// Compara versoes no formato x.y.z; partes ausentes valem zero e sufixos
// nao numericos sao ignorados. Retorna negativo, zero ou positivo.
export function compararVersoes(a: string, b: string): number {
  const partes = (v: string) =>
    String(v ?? '')
      .split('.')
      .map(parte => {
        const numero = parseInt(parte, 10);
        return Number.isFinite(numero) ? numero : 0;
      });
  const pa = partes(a);
  const pb = partes(b);
  const tamanho = Math.max(pa.length, pb.length);
  for (let i = 0; i < tamanho; i++) {
    const diferenca = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diferenca !== 0) return diferenca;
  }
  return 0;
}

const PESO_NIVEL: Record<NivelAviso, number> = {
  obrigatorio: 3,
  importante: 2,
  informativo: 1,
};

function nivelValido(nivel: unknown): NivelAviso {
  return nivel === 'importante' || nivel === 'obrigatorio' ? nivel : 'informativo';
}

// Decide o que mostrar: atualizacao obrigatoria bloqueia; o restante entra
// numa fila por nivel, sem repetir o que ja foi dispensado.
export function decidirExibicao(
  versaoAtual: string,
  versaoInfo: VersaoAppInfo | null,
  avisos: Aviso[],
  dispensados: ReadonlySet<string>,
): DecisaoExibicao {
  const fila: ItemExibicao[] = [];

  if (versaoInfo?.versaoRecente) {
    const abaixoDaMinima =
      !!versaoInfo.versaoMinimaSuportada &&
      compararVersoes(versaoAtual, versaoInfo.versaoMinimaSuportada) < 0;
    const abaixoDaRecente = compararVersoes(versaoAtual, versaoInfo.versaoRecente) < 0;
    if (abaixoDaMinima) {
      return {
        bloqueante: {
          chave: `atualizacao-obrigatoria:${versaoInfo.versaoRecente}`,
          titulo: 'Atualização necessária',
          mensagem:
            'Esta versão do NoPonto não é mais suportada. Atualize o app para continuar usando.',
          url: versaoInfo.urlAtualizacao,
          atualizacao: extrairAtualizacaoApk(versaoInfo),
          nivel: 'obrigatorio',
          bloqueante: true,
        },
        fila: [],
      };
    }
    if (abaixoDaRecente) {
      const chave = `atualizacao:${versaoInfo.versaoRecente}`;
      if (!dispensados.has(chave)) {
        fila.push({
          chave,
          titulo: 'Nova versão disponível',
          mensagem: `A versão ${versaoInfo.versaoRecente} do NoPonto já está disponível.`,
          url: versaoInfo.urlAtualizacao,
          atualizacao: extrairAtualizacaoApk(versaoInfo),
          nivel: 'importante',
          bloqueante: false,
        });
      }
    }
  }

  for (const aviso of avisos ?? []) {
    if (!aviso?.id || !aviso.titulo?.trim()) continue;
    const nivel = nivelValido(aviso.nivel);
    const chave = `aviso:${aviso.id}`;
    if (nivel === 'obrigatorio') {
      return {
        bloqueante: {
          chave,
          titulo: aviso.titulo,
          mensagem: aviso.mensagem ?? '',
          url: aviso.url,
          nivel,
          bloqueante: true,
        },
        fila: [],
      };
    }
    if (!dispensados.has(chave)) {
      fila.push({
        chave,
        titulo: aviso.titulo,
        mensagem: aviso.mensagem ?? '',
        url: aviso.url,
        nivel,
        bloqueante: false,
      });
    }
  }

  fila.sort((a, b) => PESO_NIVEL[b.nivel] - PESO_NIVEL[a.nivel]);
  return { bloqueante: null, fila };
}

// Rebusca com o app aberto (push recebido ou volta ao primeiro plano): aviso
// novo entra sem reiniciar o toast que ja esta na tela. Bloqueante novo vale
// na hora; sem item visivel, a decisao nova substitui a antiga.
export function mesclarDecisaoAvisos(
  atual: DecisaoExibicao | null,
  indiceAtual: number,
  nova: DecisaoExibicao,
): { decisao: DecisaoExibicao; indice: number } {
  if (nova.bloqueante || !atual?.fila[indiceAtual]) {
    return { decisao: nova, indice: 0 };
  }
  const conhecidas = new Set(atual.fila.map(item => item.chave));
  const novos = nova.fila.filter(item => !conhecidas.has(item.chave));
  if (!novos.length) return { decisao: atual, indice: indiceAtual };
  return {
    decisao: { bloqueante: null, fila: [...atual.fila, ...novos] },
    indice: indiceAtual,
  };
}
