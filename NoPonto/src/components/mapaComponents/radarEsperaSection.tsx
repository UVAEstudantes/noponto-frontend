import EntradaRadarProgramado from './radarProgramado/EntradaRadarProgramado';
import TutorialTarget from "../tutorial/TutorialTarget";
import TutorialOverlay from "../tutorial/TutorialOverlay";
import { useTutorial } from "../tutorial/TutorialProvider";
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StatusBar, Text, TextInput, View } from 'react-native';
import { ArrowLeft, Bell, Check, ChevronDown, ChevronRight, Clock, Radar, Search } from 'lucide-react-native';
import { BotaoAjudaRadar, CaixaAjudaRadar } from './ajudaRadar';
import EstrelaFavorito from '@/src/components/ui/EstrelaFavorito';
import CheckSelecao from '@/src/components/ui/CheckSelecao';
import BotaoFechar from '@/src/components/ui/BotaoFechar';
import { apresentarIdentidadeLinha, identidadeRadarLinha } from '@/src/services/searchPresentation';
import { contextosLinhaProgramacao, linhasParadaProgramacao, type LinhaParadaProgramacao } from '../../services/radarProgramacoesSelecao';
import { buscarModais } from '../../services/mobilidadeRio';
import { identidadeModalMapa } from '../../constants/modaisMapa';
import { CORES_RAMAIS_TREM } from '../../constants/coresRamalTrem';
import { categoriaModalV2 } from '../../types/estruturaV2';
import EstadoErro from '../ui/EstadoErro';
import type { ContextoRemoto } from '../../services/radarRemotoCore';
import { IconeBarca, IconeMetro, IconeTrem, IconeVlt } from '../iconesModais';
import { buscarGradeBarca, formatarHoraLocal, indiceProximaSaida } from '../../services/gradeHorarios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTema } from '@/src/hooks/useTema';
import type { ControleRadarEspera } from '@/src/hooks/useRadarEspera';
import { fundoIdentificador, textoSobreCor } from './radarVehicleCard';
import RadarAvisosPorVoz from './radarAvisosPorVoz';
import { textoFrescorConsulta, textoIdadeGps, textoProximaConsulta } from '@/src/services/apresentacaoRadar';
import type { ToastAcaoDados } from '@/src/components/ui/ToastAcao';

// Toast global carregado sob demanda: o painel nao arrasta o host do
// toast (e suas dependencias) so para avisar conflito e extensao.
function mostrarToast(dados: ToastAcaoDados) {
  void import('@/src/components/ui/ToastAcao')
    .then(modulo => modulo.mostrarToast(dados))
    .catch(() => {});
}

const SEM_SENTIDOS: string[] = [];

// Linha da parada fora da selecao do mapa: mesma forma das disponiveis para
// reaproveitar a linha da tela, com a fonte do endpoint para resolver os
// contextos ao marcar, igual ao Radar Programado.
type LinhaRadarTela = ControleRadarEspera['disponiveis'][number] & {
  destinoExtra?: string; fonteParada?: LinhaParadaProgramacao;
};

function montarLinhaParada(linha: LinhaParadaProgramacao, nomeModal: Record<string, string>): LinhaRadarTela {
  const modal = categoriaModalV2((linha.modalId ? nomeModal[linha.modalId] : undefined) ?? linha.modalId)
    ?? identidadeRadarLinha({ codigo: linha.codigo, nome: linha.nome }).categoria;
  const identidade = apresentarIdentidadeLinha({ codigo: linha.codigo, nome: linha.nome, modal });
  const nomeRamal = linha.nome.toLocaleLowerCase('pt-BR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_');
  const corRamal = modal === 'trem'
    ? Object.entries(CORES_RAMAIS_TREM).find(([ramal]) => nomeRamal.includes(ramal))?.[1] : undefined;
  return { linhaId: linha.linhaId, linhaCodigo: linha.codigo || linha.nome,
    nomeExibicao: identidade.titulo, subtitulo: identidade.subtitulo, modal,
    cor: corRamal ?? identidadeModalMapa(modal).cor, ativa: true, modoSentido: 'ambos',
    mostrarParadas: true, destinoExtra: linha.sentido, fonteParada: linha };
}

/** Configuração é um rascunho: voltar descarta; salvar aplica uma única reconfiguração. */
export default function RadarEsperaSection({ controle: c, solicitacaoAbrir = 0, onSolicitacaoConcluida, onVisualOpenChange }: {
  onVisualOpenChange?: (open: boolean) => void;
  controle: ControleRadarEspera; solicitacaoAbrir?: number;
  onSolicitacaoConcluida?: (request: number) => void;
}) {
  const tutorial = useTutorial();
  const tutorialRadar = Boolean(tutorial.step) && tutorial.chapter === 5;
  const wasTutorial = useRef(false);
  const owned = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const { cores, temaAtual } = useTema();
  const insets = useSafeAreaInsets();
  const [aberta, setAberta] = useState(false);
  useEffect(() => { onVisualOpenChange?.(aberta); return () => onVisualOpenChange?.(false); }, [aberta, onVisualOpenChange]);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [prioritarias, setPrioritarias] = useState<string[]>([]);
  const [sentidos, setSentidos] = useState<string[]>([]);
  const [janela, setJanela] = useState(10);
  const [iniciar, setIniciar] = useState(false);
  const [contexto, setContexto] = useState('');
  const [avisoFechado, setAvisoFechado] = useState<string | null>(null);
  const [confirmacaoSalva, setConfirmacaoSalva] = useState(false);
  const [outrasAbertas, setOutrasAbertas] = useState(false);
  const [buscaLinhas, setBuscaLinhas] = useState('');
  // Outras linhas da parada (endpoint, modelo Radar Programado): consulta
  // com cache por parada, contextos extras do rascunho e resolucao em voo.
  const [consultaParada, setConsultaParada] = useState<{
    paradaId: string; estado: 'carregando' | 'pronta' | 'erro'; linhas: LinhaRadarTela[];
  } | null>(null);
  const [tentativaLinhas, setTentativaLinhas] = useState(0);
  const cacheLinhasParada = useRef(new Map<string, LinhaRadarTela[]>());
  const [contextosExtras, setContextosExtras] = useState<ContextoRemoto[]>([]);
  const [resolvendo, setResolvendo] = useState<string[]>([]);
  const [destinosExtras, setDestinosExtras] = useState<Record<string, string>>({});
  const versaoLinha = useRef<Record<string, number>>({});
  const versaoRascunho = useRef(0);
  const [ajudaLinhas, setAjudaLinhas] = useState(false);
  const [ajudaSentidos, setAjudaSentidos] = useState(false);
  const [ajudaAntecedencia, setAjudaAntecedencia] = useState(false);
  // Proxima saida da grade por linha de barca disponivel nesta estacao.
  // Barca nao tem GPS: a tela mostra a grade, rotulada como grade, e o
  // destino da saida; a notificacao/voz remotas seguem o mesmo texto.
  const [gradeBarca, setGradeBarca] = useState<Record<string, string | null>>({});
  // Ativar e encerrar respondem na hora: a tela assume o estado pedido
  // e a rede confirma em segundo plano. Se recusar, o estado volta e o
  // aviso explica, sem spinner nem tela apagada no caminho.
  const [ativaOtimista, setAtivaOtimista] = useState<boolean | null>(null);
  // Um salvamento intencional muda a chave do controlador; o rascunho aberto
  // acompanha essa mudança em vez de se declarar obsoleto.
  const [aplicandoRascunho, setAplicandoRascunho] = useState(false);
  const ultimaSolicitacaoAbrir = useRef(0);
  const selecionadasAtuais = c.selecionadas;
  const prioritariasAtuais = c.preferencias.prioritarias;
  const janelaAtual = c.preferencias.janelaMinutos;
  const chaveAtual = c.chaveConfiguracao;
  const ativarAtual = c.ativar;
  const sentidosAtuais = c.sentidosSelecionados ?? SEM_SENTIDOS;
  const contextosExtrasAtuais = c.contextosExtras ?? [];
  const dadosParaAbrir = useRef({ selecionadas: selecionadasAtuais, prioritarias: prioritariasAtuais,
    sentidos: sentidosAtuais, contextosExtras: contextosExtrasAtuais,
    janela: janelaAtual, chave: chaveAtual });
  const remoto = c.modoRemoto === true;
  const estadoRemoto = c.estadoRemoto ?? 'inativo';
  const ativaReal = remoto ? estadoRemoto === 'ativo' : c.estado !== 'encerrado';
  const ativa = ativaOtimista ?? ativaReal;
  const expirada = ativaOtimista == null && remoto && estadoRemoto === 'expirado';
  const pendente = ativaOtimista == null && remoto && estadoRemoto === 'pendente';
  const indisponivel = ativaOtimista == null && remoto && estadoRemoto === 'indisponivel';
  const configurada = remoto
    ? ativa || expirada || pendente || (indisponivel && c.expiraEm != null)
    : c.estado !== 'encerrado';
  const contextoValido = contexto === c.chaveConfiguracao || aplicandoRascunho;
  const editavel = c.podeConfigurar && contextoValido;
  // Nenhuma operacao bloqueia o formulario: editar e salvar seguem
  // valendo enquanto a anterior confirma em segundo plano.
  const edicaoHabilitada = editavel;
  const semLinhasDisponiveis = c.disponiveis.length === 0;
  // A prévia só avalia as linhas da seleção salva, dentro da antecedência
  // salva. Linha fora dela não foi avaliada, e prévia nula é consulta sem
  // resposta, pausada ou fora de contexto: nenhum dos dois é ausência de
  // veículo. A linha avaliada sem candidato mostra os fatos da consulta
  // (frescor e idade do GPS), sem atribuir uma causa que o dado nao traz.
  const previaAtual = c.previa ?? null;
  const algumaSemPrevisaoConfiavel = previaAtual != null && c.disponiveis.some(l =>
    selecionadasAtuais.includes(l.linhaId)
    && !previaAtual.candidatos.some(v => v.evento.linhaId === l.linhaId)
    && !previaAtual.conteudo.terminal?.some(t => t.linhaId === l.linhaId));
  // disponiveis sao as linhas do mapa nesta parada; as outras vem do
  // endpoint da parada, filtradas pelo modal atual, sem mexer no mapa.
  // Selecionadas ficam sempre visiveis e as demais, numa secao recolhivel
  // com busca quando a parada tem muitas linhas.
  const paradaId = c.paradaId ?? null;
  const modalAtual = c.modal ?? 'todos';
  const consultaAtual = consultaParada && consultaParada.paradaId === paradaId ? consultaParada : null;
  const carregandoOutras = aberta && remoto && !c.outraParada && !!paradaId
    && (!consultaAtual || consultaAtual.estado === 'carregando');
  const erroOutras = consultaAtual?.estado === 'erro';
  const linhasEndpoint = consultaAtual?.estado === 'pronta' ? consultaAtual.linhas : [];
  const extrasParada = linhasEndpoint.filter(l => !c.disponiveis.some(d => d.linhaId === l.linhaId)
    && (modalAtual === 'todos' || l.modal === modalAtual));
  const todas: LinhaRadarTela[] = [...c.disponiveis, ...extrasParada];
  // Linha extra selecionada em outro modal continua visivel para desmarcar,
  // sem entrar na lista de outras deste modal.
  const linhasSelecionadas = [...new Map([...todas,
    ...linhasEndpoint.filter(l => selecionadas.includes(l.linhaId))]
    .map(l => [l.linhaId, l] as const)).values()]
    .filter(l => selecionadas.includes(l.linhaId));
  const linhasOutras = todas.filter(l => !selecionadas.includes(l.linhaId));
  const totalLinhas = new Set([...todas.map(l => l.linhaId),
    ...linhasSelecionadas.map(l => l.linhaId)]).size;
  const termoBusca = buscaLinhas.trim().toLocaleLowerCase('pt-BR');
  const outrasFiltradas = termoBusca
    ? linhasOutras.filter(l => `${l.linhaCodigo} ${l.nomeExibicao ?? ''} ${l.subtitulo ?? ''} ${c.destinos[l.linhaId] ?? destinosExtras[l.linhaId] ?? l.destinoExtra ?? ''}`
        .toLocaleLowerCase('pt-BR').includes(termoBusca))
    : linhasOutras;
  const mostrarOutras = outrasAbertas || selecionadas.length === 0;
  const menosDesabilitado = !edicaoHabilitada || janela <= 2;
  const maisDesabilitado = !edicaoHabilitada || janela >= 15;
  // Estados persistentes seguem no texto de status; o toast fica para falhas transitórias.
  const aviso = c.erroPreferencias ?? (expirada || indisponivel || pendente ? null : c.mensagem);
  // Reativa o alvo já conhecido mesmo sem rascunho local (contexto ainda
  // carregando ou outra parada apenas visualizada), sem transferir o alvo.
  const podeAtivarPreservado = remoto && !ativa && c.podeReativarRemoto === true
    && contextoValido && (!editavel || semLinhasDisponiveis);
  const direcoesDisponiveis = c.sentidosDisponiveis ?? SEM_SENTIDOS;
  const direcoesCompletas = selecionadas.every(linhaId => {
    const opcoes = direcoesDisponiveis.filter(item => item.linhaId === linhaId);
    return opcoes.length === 0 || opcoes.some(item => sentidos.includes(item.chave));
  });
  // Salvar espera as outras linhas carregarem e os contextos das linhas
  // recem-marcadas resolverem, como no Radar Programado.
  const podeSalvar = (editavel && selecionadas.length > 0 && direcoesCompletas
      && (ativa || c.podeSolicitarAtivacao) && !carregandoOutras && resolvendo.length === 0)
    || podeAtivarPreservado;
  const estado = ativaOtimista != null ? ativaOtimista ? 'Ativo' : 'Desativado'
    : remoto
    ? estadoRemoto === 'ativo' ? 'Ativo'
      : estadoRemoto === 'expirado' ? 'Sessão expirada'
      : estadoRemoto === 'pendente' ? 'Aguardando confirmação'
      : indisponivel && c.expiraEm ? 'Indisponível' : 'Desativado'
    : c.estado === 'encerrado' ? 'Desativado' : c.estado === 'ativo' ? 'Ativo'
      : c.estado === 'sem previsões' ? 'Sem previsões' : 'Pausado';
  const resumo = ativaOtimista != null ? ativaOtimista ? 'ativo' : 'desativado'
    : remoto
    ? estadoRemoto === 'ativo' ? 'ativo' : estadoRemoto === 'expirado' ? 'expirado'
      : estadoRemoto === 'pendente' ? 'pendente' : indisponivel && c.expiraEm ? 'indisponível' : 'desativado'
    : c.estado === 'encerrado' ? 'desativado' : c.estado === 'ativo' ? 'ativo'
      : c.estado === 'sem previsões' ? 'sem previsões' : 'pausado';
  const rotuloAcao = ativa ? 'Salvar alterações'
    : expirada ? 'Reativar Radar'
    : pendente ? 'Verificar ativação'
    : indisponivel && configurada ? 'Tentar novamente'
    : 'Ativar Radar';
  useEffect(() => {
    if (!aplicandoRascunho) return;
    setAplicandoRascunho(false);
    setContexto(chaveAtual);
  }, [aplicandoRascunho, chaveAtual]);
  useEffect(() => {
    if (!iniciar) return;
    setContexto(chaveAtual);
    setIniciar(false);
    void ativarAtual();
  }, [iniciar, ativarAtual, chaveAtual]);
  // Operacao terminou: o estado real assume. Se ele nao bate com o
  // pedido, foi recusa e o aviso da tela ja traz o motivo.
  const solicitandoAtual = c.solicitando;
  useEffect(() => {
    if (ativaOtimista == null || solicitandoAtual) return;
    setAtivaOtimista(null);
  }, [ativaOtimista, solicitandoAtual, ativaReal]);
  useEffect(() => {
    if (!confirmacaoSalva) return;
    const timer = setTimeout(() => setConfirmacaoSalva(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmacaoSalva]);
  // Segunda ativacao recusada pela sessao unica: explica e oferece
  // encerrar o radar vigente, sem substituir nada em silencio.
  const conflitoEm = c.conflitoSessaoAtivaEm;
  const encerrarAtual = c.encerrar;
  const conflitoMostrado = useRef<number | null>(null);
  useEffect(() => {
    if (!conflitoEm || conflitoMostrado.current === conflitoEm) return;
    conflitoMostrado.current = conflitoEm;
    mostrarToast({
      tipo: 'neutro',
      titulo: 'Já há um radar ativo',
      descricao: c.expiraEm
        ? `O acompanhamento atual vai até ${new Date(c.expiraEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Encerre ele para ativar outro.`
        : 'Encerre o acompanhamento atual para ativar outro.',
      acaoRotulo: 'Encerrar atual',
      onAcao: () => { void encerrarAtual(); },
      duracaoMs: 8000,
    });
    // c.expiraEm lido na abertura do aviso; o gatilho e o conflito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conflitoEm, encerrarAtual]);
  useEffect(() => {
    if (!aviso) { setAvisoFechado(null); return; }
    const timer = setTimeout(() => setAvisoFechado(aviso), 6000);
    return () => clearTimeout(timer);
  }, [aviso]);
  useEffect(() => {
    if (!aberta || !remoto || c.outraParada || !paradaId) return;
    const cache = cacheLinhasParada.current.get(paradaId);
    if (cache) { setConsultaParada({ paradaId, estado: 'pronta', linhas: cache }); return; }
    let vigente = true;
    setConsultaParada({ paradaId, estado: 'carregando', linhas: [] });
    void Promise.all([linhasParadaProgramacao(paradaId), buscarModais().catch(() => [])])
      .then(([linhas, modais]) => {
        if (!vigente) return;
        const nomeModal = Object.fromEntries(modais.map(m => [m.id, m.nome]));
        const montadas = linhas.map(l => montarLinhaParada(l, nomeModal));
        cacheLinhasParada.current.set(paradaId, montadas);
        setConsultaParada({ paradaId, estado: 'pronta', linhas: montadas });
      })
      .catch(() => { if (vigente) setConsultaParada({ paradaId, estado: 'erro', linhas: [] }); });
    return () => { vigente = false; };
  }, [aberta, remoto, c.outraParada, paradaId, tentativaLinhas]);
  const tentarOutras = () => {
    if (paradaId) cacheLinhasParada.current.delete(paradaId);
    setTentativaLinhas(n => n + 1);
  };
  const barcasParaGrade = aberta && c.paradaCodigo
    ? todas.filter(l => l.modal === 'barca').map(l => `${l.linhaId}:${l.linhaCodigo}`).join('|')
    : '';
  const paradaCodigoGrade = c.paradaCodigo;
  useEffect(() => {
    if (!barcasParaGrade || !paradaCodigoGrade) return;
    let vigente = true;
    for (const par of barcasParaGrade.split('|')) {
      const [linhaId, codigo] = par.split(':');
      void buscarGradeBarca(codigo, paradaCodigoGrade)
        .then(grade => {
          if (!vigente) return;
          const indice = grade ? indiceProximaSaida(grade.saidasUtc) : -1;
          setGradeBarca(atual => ({ ...atual,
            [linhaId]: grade && indice >= 0 ? formatarHoraLocal(grade.saidasUtc[indice]) : null }));
        })
        .catch(() => { if (vigente) setGradeBarca(atual => ({ ...atual, [linhaId]: null })); });
    }
    return () => { vigente = false; };
  }, [barcasParaGrade, paradaCodigoGrade]);
  const abrir = () => {
    versaoRascunho.current += 1;
    setSelecionadas([...c.selecionadas]);
    setPrioritarias(c.preferencias.prioritarias.filter(id => c.selecionadas.includes(id)));
    setContextosExtras([...contextosExtrasAtuais]); setResolvendo([]); setDestinosExtras({});
    setSentidos([...sentidosAtuais]);
    setJanela(c.preferencias.janelaMinutos); setContexto(c.chaveConfiguracao); setAberta(true);
  };
  useEffect(() => {
    dadosParaAbrir.current = { selecionadas: selecionadasAtuais, prioritarias: prioritariasAtuais,
      sentidos: sentidosAtuais, contextosExtras: contextosExtrasAtuais,
      janela: janelaAtual, chave: chaveAtual };
  }, [selecionadasAtuais, prioritariasAtuais, sentidosAtuais, contextosExtrasAtuais, janelaAtual, chaveAtual]);
  useEffect(() => {
    if (solicitacaoAbrir <= ultimaSolicitacaoAbrir.current) return;
    ultimaSolicitacaoAbrir.current = solicitacaoAbrir;
    const dados = dadosParaAbrir.current;
    versaoRascunho.current += 1;
    setSelecionadas([...dados.selecionadas]);
    setPrioritarias(dados.prioritarias.filter(id => dados.selecionadas.includes(id)));
    setContextosExtras([...dados.contextosExtras]); setResolvendo([]); setDestinosExtras({});
    setSentidos([...dados.sentidos]);
    setJanela(dados.janela); setContexto(dados.chave); setAberta(true);
    onSolicitacaoConcluida?.(solicitacaoAbrir);
  }, [solicitacaoAbrir, onSolicitacaoConcluida]);
  const rascunhoAlterado = JSON.stringify(selecionadas) !== JSON.stringify(c.selecionadas) || JSON.stringify(prioritarias) !== JSON.stringify(c.preferencias.prioritarias) || JSON.stringify(sentidos) !== JSON.stringify(sentidosAtuais) || janela !== c.preferencias.janelaMinutos;
  useEffect(() => {
    tutorial.setRadarDraftPending(aberta && rascunhoAlterado);
    return () => tutorial.setRadarDraftPending(false);
  }, [aberta, rascunhoAlterado, tutorial.setRadarDraftPending]);
  useEffect(() => {
    if (tutorialRadar && !wasTutorial.current && aberta) tutorial.setRadarHost("radar");
    const continuingJourney = wasTutorial.current && !tutorialRadar && Boolean(tutorial.step);
    wasTutorial.current = tutorialRadar;
    // Continuing the guide closes its surface without applying the local draft.
    if (continuingJourney) setAberta(false);
    if (tutorialRadar && tutorial.step !== "radarIntro" && tutorial.step !== "radarStop" && tutorial.step !== "radarChapterDone" && !aberta) {
      owned.current = true; abrir();
    }
    if (tutorialRadar && ["radarIntro", "radarStop", "radarChapterDone"].includes(tutorial.step ?? "") && owned.current && !rascunhoAlterado) setAberta(false);
    if (!tutorialRadar && owned.current) {
      owned.current = false;
      if (!rascunhoAlterado) setAberta(false);
    }
  }, [tutorialRadar, tutorial.step]);
  useEffect(() => {
    if (tutorialRadar && !aberta && tutorial.radarHost === "radar") tutorial.setRadarHost("root");
  }, [aberta, tutorialRadar, tutorial.radarHost]);
  const salvar = () => {
    if (!podeSalvar) return;
    const extrasDraft = contextosExtras.filter(ctx => selecionadas.includes(ctx.linhaId));
    const configuracao = !editavel || selecionadas.length === 0 ? null
      : extrasDraft.length
        ? c.aplicarConfiguracao(selecionadas, prioritarias, janela,
          direcoesDisponiveis.length ? sentidos : undefined, extrasDraft)
        : direcoesDisponiveis.length
          ? c.aplicarConfiguracao(selecionadas, prioritarias, janela, sentidos)
          : c.aplicarConfiguracao(selecionadas, prioritarias, janela);
    if (editavel && selecionadas.length > 0) setAplicandoRascunho(true);
    // Com o Radar ja ativo o painel nao fecha nem muda de estado: sem
    // esta confirmacao nao da para saber se salvou.
    if (ativa) setConfirmacaoSalva(true);
    if (!ativa) {
      setAtivaOtimista(true);
      mostrarToast({ tipo: 'sucesso', titulo: 'Radar ativado' });
      // No remoto, usa a configuração recém-aplicada no mesmo toque para não
      // depender do próximo efeito/render. Sem rascunho aplicável, o hook
      // reutiliza o alvo preservado.
      if (remoto) {
        if (configuracao) void c.ativar(configuracao);
        else void c.ativar();
      } else setIniciar(true);
    }
  };
  const texto = { color: cores.textoPrimario };
  const secundario = { color: cores.textoSecundario, fontSize: 12 };
  const toque = { minWidth: 48, minHeight: 48, alignItems: 'center' as const, justifyContent: 'center' as const };
  const botaoMinuto = (desabilitado: boolean) => ({ ...toque, width: 44, height: 44, borderRadius: 22,
    backgroundColor: cores.fundoSecundario, opacity: desabilitado ? 0.45 : 1 });
  const card = { padding: 18, borderRadius: 20, backgroundColor: cores.fundoCard, gap: 12, borderWidth: 1, borderColor: cores.bordaSuave };
  // Marcar linha fora do mapa resolve os contextos dela nesta parada, como
  // no Radar Programado: sem sentido valido, desmarca e avisa; salvar espera
  // a resolucao terminar. Desmarcar invalida resolucao em voo da linha.
  const alternarLinha = (l: LinhaRadarTela) => {
    if (selecionadas.includes(l.linhaId)) {
      versaoLinha.current[l.linhaId] = (versaoLinha.current[l.linhaId] ?? 0) + 1;
      setSelecionadas(selecionadas.filter(id => id !== l.linhaId));
      setPrioritarias(prioritarias.filter(id => id !== l.linhaId));
      setContextosExtras(contextosExtras.filter(ctx => ctx.linhaId !== l.linhaId));
      setResolvendo(resolvendo.filter(id => id !== l.linhaId));
      return;
    }
    setSelecionadas([...selecionadas, l.linhaId]);
    const ehExtra = !c.disponiveis.some(d => d.linhaId === l.linhaId);
    if (!ehExtra || !l.fonteParada || !paradaId) return;
    if (contextosExtras.some(ctx => ctx.linhaId === l.linhaId)) return;
    const versao = (versaoLinha.current[l.linhaId] ?? 0) + 1;
    versaoLinha.current[l.linhaId] = versao;
    const rascunho = versaoRascunho.current;
    const vigente = () => versaoLinha.current[l.linhaId] === versao
      && versaoRascunho.current === rascunho;
    const desfazer = (titulo: string, descricao: string) => {
      setResolvendo(atual => atual.filter(id => id !== l.linhaId));
      setSelecionadas(atual => atual.filter(id => id !== l.linhaId));
      setPrioritarias(atual => atual.filter(id => id !== l.linhaId));
      mostrarToast({ tipo: 'neutro', titulo, descricao });
    };
    setResolvendo(atual => [...new Set([...atual, l.linhaId])]);
    void contextosLinhaProgramacao(paradaId, l.fonteParada).then(opcoes => {
      if (!vigente()) return;
      if (!opcoes.length) {
        desfazer('Sem sentidos válidos', 'Não há sentidos válidos para esta linha nesta parada.');
        return;
      }
      setResolvendo(atual => atual.filter(id => id !== l.linhaId));
      setContextosExtras(atual => [...atual.filter(ctx => ctx.linhaId !== l.linhaId),
        ...opcoes.map(({ destino, ...ctx }) => ctx)]);
      const destinos = [...new Set(opcoes.map(o => o.destino).filter(Boolean))].join(' · ');
      if (destinos) setDestinosExtras(atual => ({ ...atual, [l.linhaId]: destinos }));
    }).catch(() => {
      if (!vigente()) return;
      desfazer('Não foi possível carregar os sentidos', 'Confira sua conexão e tente novamente.');
    });
  };
  // Linha do Radar: status curto na tela; o detalhe da consulta
  // (janela, frescor, idade do GPS) fica no "?" da secao.
  const renderLinhaRadar = (l: LinhaRadarTela) => {
    const selecionada = selecionadas.includes(l.linhaId);
    const prioridade = prioritarias.includes(l.linhaId);
    const candidatos = c.previa?.candidatos.filter(v => v.evento.linhaId === l.linhaId) ?? [];
    const eta = candidatos.length ? Math.ceil(Math.min(...candidatos.map(v => v.etaSeg)) / 60) : null;
    const ehExtra = !c.disponiveis.some(d => d.linhaId === l.linhaId);
    const identidade = identidadeRadarLinha({
      codigo: l.linhaCodigo, nome: l.subtitulo || l.nomeExibicao, modal: l.modal,
      destinos: c.destinos[l.linhaId] ?? destinosExtras[l.linhaId] ?? l.destinoExtra,
      paradaNome: c.paradaNome,
    });
    const nomeFinal = identidade.titulo;
    const noTerminal = c.previa?.conteudo.terminal?.some(t => t.linhaId === l.linhaId) ?? false;
    const proximaSaidaGrade = identidade.categoria === 'barca' ? gradeBarca[l.linhaId] : null;
    const textoPrevisao = identidade.categoria === 'barca' && proximaSaidaGrade
      ? `Grade · ${proximaSaidaGrade}`
      : eta != null ? identidade.categoria === 'barca' ? `Grade · em ${eta} min` : `Previsão · ${eta} min`
      : !selecionada ? 'Não acompanhada'
      : resolvendo.includes(l.linhaId) ? 'Carregando sentidos…'
      : !selecionadasAtuais.includes(l.linhaId) ? 'Previsão após salvar'
      // Linha fora do mapa nao entra na previa local: quem avisa e o
      // acompanhamento remoto, sem previsao inventada nesta tela.
      : ehExtra ? 'Acompanhada nesta parada'
      : c.previa == null ? 'Sem consulta agora'
      : noTerminal ? 'No terminal'
      : 'Sem previsão confiável';
    const IconeLinha = identidade.categoria === 'barca' ? IconeBarca
      : identidade.categoria === 'vlt' ? IconeVlt
      : identidade.categoria === 'metro' ? IconeMetro
      : identidade.categoria === 'trem' ? IconeTrem : null;
    const destinoTexto = identidade.categoria === 'barca' || identidade.categoria === 'trem'
      ? identidade.detalhe
      : identidade.detalhe && identidade.detalhe !== identidade.titulo
          && identidade.detalhe !== 'VLT' && identidade.detalhe !== 'Metrô'
        ? `→ ${identidade.detalhe}` : '';
    const limiteAtingido = c.modoRemoto === true && !selecionada && selecionadas.length >= 20;
    return <View key={l.linhaId} style={{ flexDirection: 'row', alignItems: 'center', gap: 2,
      borderWidth: selecionada ? 2 : 1,
      borderColor: selecionada ? cores.fundoPrimario : cores.bordaSuave,
      backgroundColor: cores.fundoCard, borderRadius: 16, padding: 8,
      opacity: limiteAtingido ? 0.55 : 1 }}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={`Acompanhar linha ${nomeFinal}`}
        disabled={!edicaoHabilitada || limiteAtingido}
        accessibilityState={{ checked: selecionada, disabled: !edicaoHabilitada || limiteAtingido }}
        onPress={() => alternarLinha(l)} style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0, minHeight: 56, gap: 10, opacity: edicaoHabilitada ? 1 : 0.5 }}>
        <CheckSelecao selecionado={selecionada} tamanho={22} />
        <View style={{ width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
          backgroundColor: fundoIdentificador(l.cor) }}>
          {identidade.categoria === 'vlt' || identidade.categoria === 'metro'
            ? <Text style={{ color: textoSobreCor(l.cor), fontWeight: '800', fontSize: 20 }}>{identidade.badge}</Text>
            : IconeLinha
              ? <IconeLinha size={24} color={textoSobreCor(l.cor)} />
              : <Text numberOfLines={1} style={{ color: textoSobreCor(l.cor), fontWeight: '800', fontSize: 14 }}>{identidade.badge}</Text>}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text numberOfLines={1} style={{ ...texto, fontWeight: '800', fontSize: 15 }}>{nomeFinal}</Text>
          {!!destinoTexto && <Text numberOfLines={1} style={secundario}>{destinoTexto}</Text>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Clock size={12} color={eta != null && eta <= 2 ? cores.sucesso : cores.textoSecundario} />
            <Text numberOfLines={1} style={{ ...secundario, flex: 1,
              color: eta != null && eta <= 2 ? cores.sucesso : cores.textoSecundario,
              fontWeight: eta != null ? '700' : '400' }}>
              {textoPrevisao}
            </Text>
          </View>
        </View>
      </Pressable>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={`Priorizar linha ${nomeFinal}`}
        accessibilityState={{ checked: prioridade, disabled: !selecionada || !edicaoHabilitada }} disabled={!selecionada || !edicaoHabilitada}
        onPress={() => setPrioritarias(prioridade ? prioritarias.filter(id => id !== l.linhaId) : [...prioritarias, l.linhaId])}
        style={{ ...toque, opacity: selecionada && edicaoHabilitada ? 1 : 0.35 }}>
        <EstrelaFavorito marcada={prioridade} />
      </Pressable>
    </View>;
  };
  return <View style={{ borderTopWidth: 1, borderColor: cores.bordaSuave, marginTop: 6 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Gerenciar Radar de Espera" onPress={abrir}
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
        backgroundColor: temaAtual === 'escuro' ? cores.fundoSecundario : cores.fundoPrimarioSuave }}>
        <Radar size={19} color={cores.textoPrimario} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ ...texto, fontSize: 13, fontWeight: '700' }}>Radar de Espera</Text>
        <Text numberOfLines={1} style={secundario}>
          {configurada ? `Radar ${resumo} · ${c.paradaNome} · ${!remoto && c.estado === 'pausado' && c.motivoPausa ? c.motivoPausa : `${c.selecionadas.length} linhas`}`
            : 'Avisar quando estiver chegando'}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, borderRadius: 16,
        paddingHorizontal: 10, backgroundColor: temaAtual === 'escuro' ? cores.fundoSecundario : cores.fundoPrimarioSuave }}>
        <Bell size={14} color={cores.textoPrimario} />
        <Text style={{ color: cores.textoPrimario, fontSize: 11, fontWeight: '700' }}>Configurar alertas</Text>
      </View>
      <ChevronRight size={17} color={cores.textoSecundario} />
    </Pressable>
    {aberta && <Modal visible animationType={tutorialRadar ? "none" : "slide"} onShow={() => { if (tutorialRadar) { tutorial.setRadarHost("radar"); tutorial.invalidateTargets(); } }} presentationStyle="fullScreen" onRequestClose={() => setAberta(false)}>
      <StatusBar barStyle={temaAtual === 'escuro' ? 'light-content' : 'dark-content'} />
      <View style={{ flex: 1, backgroundColor: cores.fundoApp, paddingTop: insets.top }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 10, gap: 2 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar do Radar de Espera" onPress={() => setAberta(false)} style={toque}>
            <ArrowLeft size={22} color={cores.textoPrimario} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 4 }}>
            <Text style={{ ...texto, fontWeight: '800', fontSize: 20 }}>Radar de Espera</Text>
            <Text numberOfLines={1} style={secundario}>{c.paradaNome}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999,
            paddingHorizontal: 10, paddingVertical: 6, backgroundColor: cores.fundoCard,
            borderWidth: 1, borderColor: cores.bordaSuave }}>
            <View style={{ width: 7, height: 7, borderRadius: 4,
              backgroundColor: ativa ? cores.sucesso : expirada ? cores.perigo : cores.textoSecundario }} />
            <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, fontWeight: '700',
              color: ativa ? cores.sucesso : expirada ? cores.perigo : cores.textoSecundario }}>{estado}</Text>
          </View>
        </View>
        {tutorialRadar && <TutorialOverlay host="radar" docked />}
        <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 24 }}>
          {confirmacaoSalva && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: cores.sucesso }}>
            <Check size={17} strokeWidth={3} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Alterações do Radar salvas</Text>
          </View>}
          <View style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 14,
            backgroundColor: temaAtual === 'escuro' ? cores.fundoCard : cores.fundoPrimarioSuave, borderWidth: 0 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center',
              backgroundColor: cores.fundoPrimario }}>
              <Radar size={26} color={cores.textoSobrePrimario} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ ...texto, fontWeight: '800', fontSize: 15 }}>
                {ativa ? `Acompanhando ${selecionadas.length} ${selecionadas.length === 1 ? 'linha' : 'linhas'}`
                  : 'Seja avisado antes de chegar'}
              </Text>
              <Text style={secundario}>{`Aviso até ${janela} min antes`}</Text>
            </View>
          </View>
          {!contextoValido && <Text style={secundario}>O contexto mudou. Volte e reabra a configuração antes de salvar.</Text>}
          {c.outraParada && <Text style={secundario}>Monitorando {c.paradaNome}. Volte à parada acompanhada para editar. Para trocar o alvo, use o seletor de parada do Radar.</Text>}
          <TutorialTarget kind="radar" enabled={["radarLines", "notificationLines"].includes(tutorial.step ?? "")} dimmed={tutorialRadar && !["radarLines", "notificationLines"].includes(tutorial.step ?? "")} reveal clipRef={scrollRef} style={card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ ...texto, flex: 1, fontWeight: '800', fontSize: 15 }}>Linhas no Radar</Text>
              <View style={{ borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: cores.fundoSecundario }}>
                <Text style={{ ...texto, fontSize: 11, fontWeight: '700' }}>
                  {selecionadas.length} de {carregandoOutras ? '…' : totalLinhas}
                </Text>
              </View>
              <BotaoAjudaRadar rotulo="Sobre as linhas do Radar" aberta={ajudaLinhas}
                onAlternar={() => setAjudaLinhas(!ajudaLinhas)} />
            </View>
            {ajudaLinhas && <CaixaAjudaRadar>
              {'Toque numa linha para acompanhar nesta parada. A estrela marca prioridade, sem esconder uma chegada mais próxima.'}
              {c.modoRemoto ? ' Limite de 20 linhas por acompanhamento. Outras linhas desta parada entram mesmo sem estar no mapa, com todos os sentidos válidos; a previsão delas aparece na notificação.' : ''}
              {todas.some(l => l.modal === 'barca')
                ? ' Barca avisa pela grade de saídas, pelo destino, sem posição em tempo real.' : ''}
              {algumaSemPrevisaoConfiavel
                ? ` “Sem previsão confiável” quer dizer que, nesta consulta, nenhum veículo da linha foi previsto em até ${c.preferencias.janelaMinutos} min; não afirma que não há veículo.` : ''}
              {algumaSemPrevisaoConfiavel && c.frescorConsulta
                ? ` ${textoFrescorConsulta(c.frescorConsulta.statusConsulta, c.frescorConsulta.atualizadoEm, c.frescorConsulta.agora)}` : ''}
              {algumaSemPrevisaoConfiavel && c.frescorConsulta
                && textoProximaConsulta(c.frescorConsulta.statusConsulta, c.frescorConsulta.proximaConsultaEm, c.frescorConsulta.agora)
                ? ` Próxima consulta: ${textoProximaConsulta(c.frescorConsulta.statusConsulta, c.frescorConsulta.proximaConsultaEm, c.frescorConsulta.agora)}.` : ''}
              {algumaSemPrevisaoConfiavel && c.frescorConsulta
                ? ' ' + c.disponiveis
                    .filter(l => selecionadasAtuais.includes(l.linhaId)
                      && !previaAtual?.candidatos.some(v => v.evento.linhaId === l.linhaId)
                      && !previaAtual?.conteudo.terminal?.some(t => t.linhaId === l.linhaId))
                    .map(l => `${l.linhaCodigo}: ${textoIdadeGps(c.frescorConsulta!.gpsPorLinha[l.linhaId], c.frescorConsulta!.agora)}.`)
                    .join(' ') : ''}
              {algumaSemPrevisaoConfiavel ? ' Aumentar a antecedência e salvar também pode ajudar.' : ''}
              {' “No terminal” é presença no terminal, sem saída confirmada.'}
            </CaixaAjudaRadar>}
            {c.modoRemoto && selecionadas.length >= 20
              && <Text style={secundario}>Limite de 20 linhas atingido.</Text>}
            {totalLinhas === 0 && !carregandoOutras && !erroOutras
              && <Text style={secundario}>Nenhuma linha nesta parada.</Text>}
            {!c.outraParada && linhasSelecionadas.map(renderLinhaRadar)}
            {!c.outraParada && (linhasOutras.length > 0 || carregandoOutras || erroOutras) && <>
              <Pressable accessibilityRole="button"
                accessibilityLabel={mostrarOutras ? 'Ocultar outras linhas nesta parada' : 'Mostrar outras linhas nesta parada'}
                accessibilityState={{ expanded: mostrarOutras }}
                onPress={() => setOutrasAbertas(!mostrarOutras)}
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8,
                  borderRadius: 14, paddingHorizontal: 12, backgroundColor: cores.fundoSecundario }}>
                <Text style={{ ...texto, flex: 1, fontWeight: '700', fontSize: 13 }}>
                  {carregandoOutras ? 'Outras linhas nesta parada'
                    : `Outras linhas nesta parada (${linhasOutras.length})`}
                </Text>
                <ChevronDown size={17} color={cores.textoSecundario}
                  style={{ transform: [{ rotate: mostrarOutras ? '180deg' : '0deg' }] }} />
              </Pressable>
              {carregandoOutras && <Text accessibilityLiveRegion="polite" style={secundario}>
                Carregando linhas desta parada…
              </Text>}
              {erroOutras && <EstadoErro compacto titulo="Não foi possível consultar as linhas"
                descricao="Confira sua conexão e tente de novo." aoTentarNovamente={tentarOutras} />}
              {mostrarOutras && <>
                {linhasOutras.length > 6 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8,
                  minHeight: 48, borderRadius: 14, paddingHorizontal: 12,
                  borderWidth: 1, borderColor: cores.bordaSuave, backgroundColor: cores.fundoCard }}>
                  <Search size={16} color={cores.textoSecundario} />
                  <TextInput value={buscaLinhas} onChangeText={setBuscaLinhas}
                    accessibilityLabel="Buscar linha nesta parada"
                    placeholder="Buscar código ou destino"
                    placeholderTextColor={cores.textoSecundario}
                    autoCorrect={false}
                    style={{ flex: 1, color: cores.textoPrimario, fontSize: 14, minHeight: 48 }} />
                </View>}
                {outrasFiltradas.length === 0
                  ? !carregandoOutras && !erroOutras
                    && <Text style={secundario}>Nenhuma linha encontrada nesta parada.</Text>
                  : outrasFiltradas.map(renderLinhaRadar)}
              </>}
            </>}
          </TutorialTarget>
          {!!c.sentidosDisponiveis?.length && <View style={card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ ...texto, flex: 1, fontWeight: '800', fontSize: 15 }}>Sentidos</Text>
              <BotaoAjudaRadar rotulo="Sobre os sentidos" aberta={ajudaSentidos}
                onAlternar={() => setAjudaSentidos(!ajudaSentidos)} />
            </View>
            {ajudaSentidos && <CaixaAjudaRadar>
              Escolha os destinos que o Radar deve acompanhar nesta estação. Cada linha selecionada precisa de pelo menos um sentido.
            </CaixaAjudaRadar>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {c.sentidosDisponiveis.filter(item => selecionadas.includes(item.linhaId)).map(item => {
                const marcado = sentidos.includes(item.chave);
                return <Pressable key={item.chave} accessibilityRole="checkbox"
                  accessibilityLabel={`Acompanhar sentido ${item.nome}`} accessibilityState={{ checked: marcado, disabled: !edicaoHabilitada }}
                  disabled={!edicaoHabilitada} onPress={() => setSentidos(marcado
                    ? sentidos.filter(chave => chave !== item.chave) : [...sentidos, item.chave])}
                  style={{ minHeight: 48, borderRadius: 999, paddingHorizontal: 14, justifyContent: 'center',
                    flexDirection: 'row', alignItems: 'center', gap: 6,
                    borderWidth: 1, borderColor: marcado ? cores.fundoPrimario : cores.bordaSuave,
                    backgroundColor: marcado ? cores.fundoPrimario : cores.fundoCard, opacity: edicaoHabilitada ? 1 : 0.5 }}>
                  {marcado && <Check size={15} strokeWidth={3} color={cores.textoSobrePrimario} />}
                  <Text style={{ color: marcado ? cores.textoSobrePrimario : cores.textoPrimario, fontWeight: '700' }}>→ {item.nome}</Text>
                </Pressable>;
              })}
            </View>
          </View>}
          <TutorialTarget kind="radar" enabled={["notificationIntro", "notificationTiming"].includes(tutorial.step ?? "")} dimmed={tutorialRadar && !["notificationIntro", "notificationTiming"].includes(tutorial.step ?? "")} reveal clipRef={scrollRef} style={card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ ...texto, flex: 1, fontWeight: '800', fontSize: 15 }}>Avisar com antecedência</Text>
              <Text style={{ ...secundario, fontWeight: '700' }}>{janela} min</Text>
              <BotaoAjudaRadar rotulo="Sobre a antecedência" aberta={ajudaAntecedencia}
                onAlternar={() => setAjudaAntecedencia(!ajudaAntecedencia)} />
            </View>
            {ajudaAntecedencia && <CaixaAjudaRadar>
              O Radar mostra e avisa os veículos previstos dentro deste intervalo. Aumentar a antecedência pode ajudar quando nenhuma linha tem previsão confiável.
            </CaixaAjudaRadar>}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {[2, 5, 10, 15].map(n => <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} minutos de antecedência`}
                accessibilityState={{ selected: janela === n, disabled: !edicaoHabilitada }} disabled={!edicaoHabilitada} onPress={() => setJanela(n)}
                style={{ ...toque, flex: 1, borderRadius: 999, borderWidth: 1,
                  borderColor: janela === n ? cores.fundoPrimario : cores.bordaSuave,
                  backgroundColor: janela === n ? cores.fundoPrimario : cores.fundoCard }}>
                <Text style={{ color: janela === n ? cores.textoSobrePrimario : cores.textoPrimario, fontWeight: '700' }}>{n} min</Text>
              </Pressable>)}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
              borderRadius: 16, padding: 6, backgroundColor: cores.fundoSecundario }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Diminuir antecedência" disabled={menosDesabilitado}
                onPress={() => setJanela(janela - 1)} style={botaoMinuto(menosDesabilitado)}><Text style={{ ...texto, fontSize: 20 }}>−</Text></Pressable>
              <Text style={{ ...texto, fontWeight: '800', fontSize: 16 }}>{janela} minutos</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Aumentar antecedência" disabled={maisDesabilitado}
                onPress={() => setJanela(janela + 1)} style={botaoMinuto(maisDesabilitado)}><Text style={{ ...texto, fontSize: 20 }}>+</Text></Pressable>
            </View>
          </TutorialTarget>
          {remoto && <EntradaRadarProgramado destaqueTutorial
            contexto={{
              paradaAberta: c.entradaProgramacao.paradaAberta ?? null,
              linhas: c.entradaProgramacao.linhas,
              sugeridas: c.selecionadas,
              rotaRetorno: '/',
            }}
            onAntesAbrir={() => setAberta(false)} />}
          <RadarAvisosPorVoz tutorialScrollRef={scrollRef} />
          <TutorialTarget kind="radar" enabled={tutorial.step === "notificationBackground"} reveal clipRef={scrollRef}>
          <Text accessibilityLiveRegion="polite" style={secundario}>{c.modoRemoto
            ? estadoRemoto === 'ativo'
              ? `Remoto ativo${c.expiraEm ? ` · até ${new Date(c.expiraEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}`
              : estadoRemoto === 'expirado' ? 'Sessão expirada · reative para renovar'
                : estadoRemoto === 'pendente' ? 'Aguardando confirmação push · mantenha o app aberto'
                : estadoRemoto === 'indisponivel' ? 'Radar remoto indisponível · confira a conexão'
                : 'Remoto desativado'
            : 'Funciona com o app aberto.'}</Text>
          </TutorialTarget>
          {!ativa && !c.podeSolicitarAtivacao && <Text style={secundario}>{remoto
            ? 'Aguarde os contextos da parada acompanhada carregarem para reativar.'
            : 'Aguarde uma consulta válida desta parada para ativar.'}</Text>}
          {!!c.previa?.conteudo.terminal?.length && <Text style={secundario}>{c.previa.conteudo.terminal.length} no terminal · saída não confirmada</Text>}
          {!remoto && c.estado === 'pausado' && c.mensagem && <Pressable accessibilityRole="button" accessibilityLabel="Retomar"
            disabled={!c.podeAtivar} accessibilityState={{ disabled: !c.podeAtivar }}
            onPress={() => { void c.ativar(); }} style={{ ...toque, backgroundColor: cores.fundoSecundario, borderRadius: 10 }}>
            <Text style={texto}>Retomar</Text>
          </Pressable>}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 20), gap: 6, backgroundColor: cores.fundoPainel, borderTopWidth: 1, borderColor: cores.borda }}>
          {aviso && aviso !== avisoFechado && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8,
            borderRadius: 10, borderWidth: 1, borderColor: cores.perigo, backgroundColor: cores.fundoCard,
            paddingLeft: 10, paddingRight: 4, paddingVertical: 4 }}>
            <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: cores.perigo, fontSize: 12 }}>{aviso}</Text>
            <BotaoFechar rotulo="Fechar aviso" onPress={() => setAvisoFechado(aviso)} tamanho={32} />
          </View>}
          <TutorialTarget kind="radar" enabled={tutorial.step === "radarStart" || tutorial.step === "voiceSave"}>
          <Pressable accessibilityRole="button" accessibilityLabel={rotuloAcao}
            accessibilityState={{ disabled: !podeSalvar }}
            disabled={!podeSalvar} onPress={salvar}
            style={{ height: 56, minHeight: 56, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
              borderRadius: 16, backgroundColor: cores.fundoPrimario, opacity: podeSalvar ? 1 : 0.5 }}>
            <Bell size={18} color={cores.textoSobrePrimario} />
            <Text style={{ color: cores.textoSobrePrimario, fontWeight: '800', fontSize: 15 }}>{rotuloAcao}</Text>
          </Pressable>
          {configurada && <Pressable accessibilityRole="button" accessibilityLabel="Encerrar acompanhamento"
            onPress={() => {
              setAtivaOtimista(false);
              mostrarToast({ tipo: 'neutro', titulo: 'Radar encerrado' });
              void c.encerrar();
            }}
            style={toque}>
            <Text style={{ color: cores.perigo }}>Encerrar acompanhamento</Text>
          </Pressable>}
          </TutorialTarget>
        </View>
      </View>
    </Modal>}
  </View>;
}
