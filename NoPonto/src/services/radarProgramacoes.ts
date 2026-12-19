import type { ConfiguracaoRemota } from './radarRemotoCore';
export type EstadoOcorrenciaProgramacao =
  | 'agendada' | 'aguardando' | 'executando' | 'concluida'
  | 'falhou' | 'nao_executada' | 'cancelada';
export interface RadarProgramacao {
  id: string; nome: string; fuso: string; horaLocal: string; dataLocal: string | null;
  dias: number[]; estado: string; configuracao: ConfiguracaoRemota;
  proximaExecucaoUtc: string | null; ultimaOcorrenciaUtc: string | null; ultimoResultado: string | null; revisao: number;
  // Estado da ocorrencia vigente ou da ultima; backend anterior nao
  // manda e o card volta ao texto de sempre.
  estadoOcorrencia?: EstadoOcorrenciaProgramacao | string | null;
  motivoOcorrencia?: string | null;
  fimOcorrenciaUtc?: string | null;
}
export interface RadarProgramacaoRequest {
  nome: string; fuso: string; horaLocal: string; dataLocal: string | null; dias: number[];
  ativa: boolean; revisaoEsperada: number;
  // So vai quando a troca estrutural foi confirmada na tela; backend
  // anterior nao recebe campo novo sem necessidade.
  confirmarEstrutural?: boolean;
  configuracao: ConfiguracaoRemota & { revisaoEsperada: 0; sessaoId: null };
}
export function pedidoProgramacao(p: Omit<RadarProgramacao, 'id' | 'proximaExecucaoUtc' | 'ultimaOcorrenciaUtc' | 'ultimoResultado' | 'estadoOcorrencia' | 'motivoOcorrencia' | 'fimOcorrenciaUtc'>, opcoes?: { confirmarEstrutural?: boolean }): RadarProgramacaoRequest {
  // Contextos são a fonte única da seleção: linhas ainda carregando sentidos
  // ou dessincronizadas no rascunho não entram no pedido (evita o 422
  // contexto_incompativel) e prioridade só vale para linha selecionada.
  // Erro/concluida editada volta ativa; so pausada salva pausada.
  const linhasSelecionadas = [...new Set(p.configuracao.contextos.map(c => c.linhaId))];
  return { nome: p.nome.trim() || `Radar ${p.horaLocal.slice(0, 5)}`, fuso: p.fuso,
    horaLocal: p.horaLocal.length === 5 ? `${p.horaLocal}:00` : p.horaLocal,
    dataLocal: p.dataLocal, dias: p.dataLocal ? [] : p.dias, ativa: p.estado !== 'pausada', revisaoEsperada: p.revisao,
    ...(opcoes?.confirmarEstrutural ? { confirmarEstrutural: true } : {}),
    configuracao: { ...p.configuracao, linhasSelecionadas,
      linhasPrioritarias: p.configuracao.linhasPrioritarias.filter(id => linhasSelecionadas.includes(id)),
      revisaoEsperada: 0, sessaoId: null } };
}
export function mensagemProgramacao(e: unknown): string {
  const code = (e as { code?: string })?.code;
  return ({ seletor_nativo_indisponivel: 'Este aplicativo precisa ser atualizado para usar os seletores Android de data e hora.', horarios_sobrepostos: 'Este horário conflita com outra programação. Cada programação ocupa uma hora; horários adjacentes são permitidos.',
    revisao_desatualizada: 'A programação mudou. Os dados foram atualizados; confira antes de salvar novamente.',
    permissao_negada: 'Autorize as notificações nas configurações Android para programar o Radar.',
    push_pendente: 'Aguardando confirmação push. Mantenha o aplicativo aberto e tente salvar novamente.',
    limite_de_programacoes: 'Você pode ter até 20 programações.',
    horario_sem_ocorrencia_futura: 'Escolha uma data e horário futuros.',
    contexto_incompativel: 'As linhas e sentidos selecionados não combinam com esta parada. Feche, reabra a parada e selecione as linhas de novo.',
    contexto_incompativel_ou_desatualizado: 'Os dados desta parada mudaram desde a seleção. Feche, reabra a parada e selecione as linhas de novo.',
    parada_inexistente: 'Esta parada não foi encontrada. Abra uma parada no mapa e crie a programação de novo.',
    prioridade_nao_selecionada: 'Uma linha prioritária não está selecionada. Selecione a linha ou retire a prioridade dela e tente de novo.',
    sessao_ja_ativa: 'Já há um radar ativo. Encerre o atual para ativar outro; nada foi substituído.',
    edicao_estrutural_requer_confirmacao: 'Trocar linha ou parada durante o acompanhamento precisa de confirmação.' } as Record<string, string>)[code ?? ''] ?? 'Não foi possível concluir. Confira a conexão e a compatibilidade da parada e tente novamente.';
}

/** Prévia no mesmo fuso; o servidor resolve também fusos diferentes e transições de horário. */
export function conflitoVisual(a: RadarProgramacao, b: RadarProgramacao): boolean {
  if (a.id && a.id === b.id || a.estado === 'pausada' || b.estado !== 'ativa' || a.fuso !== b.fuso) return false;
  const minutos = (h: string) => Number(h.slice(0,2)) * 60 + Number(h.slice(3,5));
  const inicio = (p: RadarProgramacao, date: string) => new Date(`${date}T00:00:00Z`).getTime() / 60000 + minutos(p.horaLocal);
  if (a.dataLocal || b.dataLocal) {
    const single = a.dataLocal ? a : b, other = a.dataLocal ? b : a;
    const date = single.dataLocal!;
    const x = inicio(single, date);
    if (other.dataLocal) return Math.abs(x - inicio(other, other.dataLocal)) < 60;
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    return [-1,0,1].some(offset => other.dias.includes((day + offset + 7) % 7)
      && Math.abs(x - (inicio(other,date) + offset * 1440)) < 60);
  }
  return a.dias.some(da => b.dias.some(db => [-10080,0,10080].some(week =>
    Math.abs(da * 1440 + minutos(a.horaLocal) - (db * 1440 + minutos(b.horaLocal) + week)) < 60)));
}

const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MOTIVOS_OCORRENCIA: Record<string, string> = {
  credencial_invalida: 'credencial perdida no servidor',
  contexto_incompativel: 'linhas ou sentidos incompatíveis',
  contexto_incompativel_ou_desatualizado: 'dados da parada desatualizados',
  parada_inexistente: 'parada não encontrada',
  ativada_sem_push: 'ativou sem token de notificação',
  perdida: 'horário perdido',
  sessao_ja_ativa: 'já havia um radar ativo',
  silenciada: 'silenciada por você',
  encerrada_manualmente: 'encerrada por você',
  sem_disponibilidade: 'sem disponibilidade no horário',
};
// Motivo legivel da ocorrencia; codigo desconhecido nao vaza cru na tela.
export function motivoOcorrenciaTexto(codigo: string | null | undefined): string | null {
  return codigo ? MOTIVOS_OCORRENCIA[codigo] ?? null : null;
}

export interface ApresentacaoOcorrencia {
  rotuloChip: string | null;
  principal: string;
  secundaria: string | null;
  executando: boolean;
  atencao: boolean;
}

function horaTexto(iso: string | null | undefined): string | null {
  if (!iso || !Number.isFinite(Date.parse(iso))) return null;
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function proximaTexto(p: RadarProgramacao): string | null {
  if (!p.proximaExecucaoUtc || !Number.isFinite(Date.parse(p.proximaExecucaoUtc))) return null;
  const data = new Date(p.proximaExecucaoUtc);
  return `Próxima ativação: ${DIAS_CURTOS[data.getDay()]}, ${horaTexto(p.proximaExecucaoUtc)}`;
}

// Estado de verdade da ocorrencia para o card: rodando agora com fim,
// aguardando disponibilidade, ultima concluida, nao realizada ou falha
// com motivo, e a proxima. Sem os campos novos, o texto de sempre.
export function apresentacaoOcorrencia(p: RadarProgramacao): ApresentacaoOcorrencia {
  const proxima = proximaTexto(p);
  const motivo = motivoOcorrenciaTexto(p.motivoOcorrencia ?? p.ultimoResultado);
  const fim = horaTexto(p.fimOcorrenciaUtc);
  const ultima = horaTexto(p.ultimaOcorrenciaUtc);
  switch (p.estadoOcorrencia) {
    case 'executando':
      return { rotuloChip: 'Rodando agora', executando: true, atencao: false,
        principal: fim ? `Rodando agora · até ${fim}` : 'Rodando agora',
        secundaria: proxima };
    case 'aguardando':
      return { rotuloChip: 'Aguardando', executando: false, atencao: false,
        principal: 'Aguardando disponibilidade para começar',
        secundaria: proxima };
    case 'falhou':
      return { rotuloChip: null, executando: false, atencao: true,
        principal: `Última execução falhou${motivo ? `: ${motivo}` : ''}`,
        secundaria: proxima };
    case 'nao_executada':
      return { rotuloChip: null, executando: false, atencao: true,
        principal: `Última ocorrência não realizada${motivo ? `: ${motivo}` : ''}`,
        secundaria: proxima };
    case 'concluida':
      return { rotuloChip: null, executando: false, atencao: false,
        principal: ultima ? `Última execução concluída às ${ultima}` : 'Última execução concluída',
        secundaria: proxima };
    case 'cancelada':
      return { rotuloChip: null, executando: false, atencao: false,
        principal: `Última ocorrência cancelada${motivo ? `: ${motivo}` : ''}`,
        secundaria: proxima };
    default:
      break;
  }
  if (p.estado === 'pausada')
    return { rotuloChip: null, executando: false, atencao: false, principal: 'Pausada por você', secundaria: null };
  if (p.estado === 'erro')
    return { rotuloChip: null, executando: false, atencao: true,
      principal: `Precisa de atenção${motivo ? `: ${motivo}` : ''}`, secundaria: proxima };
  if (p.estado === 'concluida' && !proxima)
    return { rotuloChip: null, executando: false, atencao: false, principal: 'Concluída', secundaria: null };
  return { rotuloChip: null, executando: false, atencao: false,
    principal: proxima ?? 'Sem próxima ativação', secundaria: null };
}

// Troca estrutural: outra parada ou outro conjunto de linhas. Horario,
// nome, antecedencia e prioridade nao mudam o alvo da sessao vigente.
export function edicaoEstruturalProgramacao(
  original: RadarProgramacao,
  rascunho: RadarProgramacao,
): boolean {
  if (original.configuracao.paradaId !== rascunho.configuracao.paradaId) return true;
  const linhas = (p: RadarProgramacao) =>
    [...new Set(p.configuracao.contextos.map(c => c.linhaId))].sort().join(';');
  return linhas(original) !== linhas(rascunho);
}

export interface ResultadoEdicaoProgramacao {
  aplicouNaSessaoAtiva: boolean | null;
  estrutural: boolean | null;
}
// Resposta da edicao: DTO direto ou embrulhado, campos opcionais.
// Ausente vira null e a tela usa a mensagem generica de sempre.
export function interpretarRespostaEdicaoProgramacao(resposta: unknown): ResultadoEdicaoProgramacao {
  const dados = resposta && typeof resposta === 'object'
    ? resposta as Record<string, unknown> : {};
  const interna = dados.programacao && typeof dados.programacao === 'object'
    ? dados.programacao as Record<string, unknown> : null;
  const booleano = (campo: string): boolean | null => {
    const valor = dados[campo] ?? interna?.[campo];
    return typeof valor === 'boolean' ? valor : null;
  };
  return {
    aplicouNaSessaoAtiva: booleano('aplicouNaSessaoAtiva'),
    estrutural: booleano('estrutural'),
  };
}

// Mensagem do salvar: distingue valer ja no acompanhamento atual de
// valer so das proximas ocorrencias.
export function mensagemEdicaoProgramacao(
  criada: boolean,
  resultado: ResultadoEdicaoProgramacao,
): string {
  if (criada) return 'Programação criada';
  if (resultado.aplicouNaSessaoAtiva === true)
    return 'Programação salva e aplicada no acompanhamento atual';
  if (resultado.aplicouNaSessaoAtiva === false)
    return 'Programação salva; vale a partir das próximas ocorrências';
  return 'Programação salva';
}
