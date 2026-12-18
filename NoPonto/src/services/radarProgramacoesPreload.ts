import { metadataParadaRadar } from './radarParadaMetadata';
import type { RadarProgramacao } from './radarProgramacoes';
import {
  atualizarSnapshotProgramacoes,
  type SnapshotProgramacoesRadar,
} from './radarProgramacoesCache';
import { linhasParadaProgramacao } from './radarProgramacoesSelecao';
import { radarRemotoAndroid as api } from './radarRemotoAndroid';

// Busca a lista e completa apenas os nomes que o cache ainda nao conhece:
// abrir a tela nao paga metadado de parada/linha que ja foi resolvido.
async function buscarSnapshot(
  anterior: SnapshotProgramacoesRadar | null,
): Promise<SnapshotProgramacoesRadar> {
  const lista = await api.requisitarProgramacoes<RadarProgramacao[]>('GET');
  const nomesParadas = { ...(anterior?.nomesParadas ?? {}) };
  const nomesLinhas = { ...(anterior?.nomesLinhas ?? {}) };
  const paradas = [...new Set(lista.map(item => item.configuracao.paradaId))];
  await Promise.all(paradas.map(async paradaId => {
    const linhasConhecidas = lista
      .filter(item => item.configuracao.paradaId === paradaId)
      .flatMap(item => item.configuracao.linhasSelecionadas)
      .every(linhaId => nomesLinhas[linhaId]);
    if (nomesParadas[paradaId] && linhasConhecidas) return;
    const [parada, linhas] = await Promise.allSettled([
      nomesParadas[paradaId] ? Promise.resolve(null) : metadataParadaRadar(paradaId),
      linhasConhecidas ? Promise.resolve(null) : linhasParadaProgramacao(paradaId),
    ]);
    if (parada.status === 'fulfilled' && parada.value) nomesParadas[paradaId] = parada.value.nome;
    if (linhas.status === 'fulfilled' && Array.isArray(linhas.value)) {
      linhas.value.forEach(linha => {
        nomesLinhas[linha.linhaId] = `${linha.codigo} · ${linha.nome}`;
      });
    }
  }));
  return { atualizadoEm: Date.now(), lista, nomesParadas, nomesLinhas };
}

// Ponto unico de atualizacao: pre-carga ociosa, abertura da lista e
// retorno ao primeiro plano passam por aqui e compartilham cache/rede.
export function atualizarProgramacoesRadar(
  opcoes: { forcar?: boolean } = {},
): Promise<SnapshotProgramacoesRadar> {
  return atualizarSnapshotProgramacoes(buscarSnapshot, opcoes);
}
