import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Skeleton from "@/src/components/ui/Skeleton";
import { ActivityIndicator, AppState, BackHandler, LayoutAnimation, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ArrowLeft, CalendarClock, Clock3, Pencil, Star, MapPin, Plus, Minus, RefreshCw, BellRing, Check, Power, Trash2, ChevronRight, ChevronDown, type LucideIcon } from 'lucide-react-native';
import { useTema } from '../../hooks/useTema';
import Confirmacao from '../Confirmacao';
import type { EntradaPreviaNotificacaoRadar } from '../../services/previaNotificacaoRadar';
import { linhasParadaProgramacao, contextosLinhaProgramacao, type LinhaParadaProgramacao } from '../../services/radarProgramacoesSelecao';
import {
  assinarSnapshotProgramacoes,
  carregarSnapshotProgramacoes,
  salvarSnapshotProgramacoes,
  snapshotProgramacoesEmMemoria,
  type SnapshotProgramacoesRadar,
} from '../../services/radarProgramacoesCache';
import { atualizarProgramacoesRadar } from '../../services/radarProgramacoesPreload';
import { radarRemotoAndroid as api } from '../../services/radarRemotoAndroid';
import { fimSessaoRemota, mensagemExtensaoRecusada } from '../../services/radarRemotoCore';
import { garantirEnrollmentsPush } from '../../services/pushEnrollment';
import { conflitoVisual, edicaoEstruturalProgramacao, interpretarRespostaEdicaoProgramacao, mensagemEdicaoProgramacao, mensagemProgramacao, pedidoProgramacao, type RadarProgramacao } from '../../services/radarProgramacoes';
import CardProgramacao from './radarProgramado/CardProgramacao';
import RadarAvisosPorVoz from './radarAvisosPorVoz';
import { useMovimentoReduzido } from '../demo/InterfaceDemo';
import { hapticConfirmacao } from '../../utils/haptics';
import TutorialTarget from '../tutorial/TutorialTarget';
import { useTutorial } from '../tutorial/TutorialProvider';
import OpcoesRepeticao from './radarProgramado/OpcoesRepeticao';
import SeletorData from './radarProgramado/SeletorData';
import SeletorHorario from './radarProgramado/SeletorHorario';
import { router } from 'expo-router';
import PressablePadrao from '../ui/PressablePadrao';
import { alturaTotalNavBar } from '../../constants/navegacao';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { solicitarEscolhaParadaProgramacao } from '../../services/escolhaParadaProgramacao';
import { assinarAberturaRadarProgramado, assinarOcorrenciaAntecipada, assinarOcorrenciaSilenciada, consumirPedidoAberturaRadarProgramado } from '../../services/radarAvisoPrevio';

type SentidoOpcao = Awaited<ReturnType<typeof contextosLinhaProgramacao>>[number];
type Sentidos = SentidoOpcao[];
type EntradaRadarProgramado = Pick<EntradaPreviaNotificacaoRadar, 'linhas'> & {
  paradaAberta?: import('../../types/transporte').Parada | null;
};

// Radar Programado embutido na tela de Rotinas: a lista e o formulario
// vivem direto na aba, sem modal. E uma instancia unica; Radar de
// Espera, toast e push pedem a abertura e caem nesta tela com o contexto
// de quem chamou. cabecalho e rodape sao da tela de Rotinas (titulo e a
// previa do futuro), renderizados no mesmo scroll.
export default function RadarProgramado({
  ativo = true,
  cabecalho,
  rodape,
  rolagemRef,
}: {
  ativo?: boolean;
  cabecalho?: React.ReactNode;
  rodape?: React.ReactNode;
  rolagemRef?: React.RefObject<ScrollView | null>;
}) {
  const [entrada, definirEntrada] = useState<EntradaRadarProgramado>({ linhas: [] });
  const [sugeridas, definirSugeridas] = useState<readonly string[]>([]);
  const { cores, temaAtual } = useTema();
  const insets = useSafeAreaInsets();
  // Rodape de acao fica acima da NavBar em qualquer navegacao do
  // aparelho: gesto, tres botoes ou sem inset, sem sobra gigante.
  const recuoNavBar = alturaTotalNavBar(insets.bottom);
  const movimentoReduzido = useMovimentoReduzido();
  const tutorial = useTutorial();
  const destaque = temaAtual === 'escuro' ? '#FFD45C' : '#946400';
  // Ultimo dado conhecido entra ja no primeiro render: abrir a lista nao
  // espera rede nem mostra skeleton quando ja se sabe o que ha nela.
  const [snapshotInicial] = useState(snapshotProgramacoesEmMemoria);
  const [lista, listar] = useState<RadarProgramacao[]>(snapshotInicial?.lista ?? []);
  const [listaConhecida, conhecerLista] = useState(snapshotInicial != null);
  const [draft, editar] = useState<RadarProgramacao | null>(null);
  const [erro, falhar] = useState(''), [busy, ocupar] = useState(false), [excluir, confirmar] = useState<RadarProgramacao | null>(null);
  const lock = useRef(false);
  const [todas, mostrarTodas] = useState(false), [expandida, expandir] = useState<string | null>(null);
  const [nomesParadas, guardarParadas] = useState<Record<string,string>>(snapshotInicial?.nomesParadas ?? {});
  const [nomesLinhas, guardarNomesLinhas] = useState<Record<string,string>>(snapshotInicial?.nomesLinhas ?? {});
  const [linhasParada, guardarLinhas] = useState<LinhaParadaProgramacao[]>([]);
  const [opcoes, guardarOpcoes] = useState<Sentidos>([]);
  const [tentativaLinhas, tentarLinhas] = useState(0);
  // Consulta vinculada a parada e a tentativa: antes da resposta (inclusive
  // no primeiro render, antes do efeito) o estado e carregando, nunca vazio.
  const [consultaLinhas, definirConsultaLinhas] = useState<{ paradaId: string; tentativa: number; estado: 'carregando' | 'pronta' | 'erro' } | null>(null);
  const [menu, abrirMenu] = useState<string | null>(null);
  const [seletor, abrirSeletor] = useState<'hora' | 'data' | null>(null);
  const [push, estadoPush] = useState<'inicial' | 'pendente' | 'pronto'>(api.pushConfirmado ? 'pronto' : 'inicial');
  const [carregandoLista, carregarLista] = useState(false);
  const [linhasCarregando, marcarLinhaCarregando] = useState<Record<string, boolean>>({});
  // Tipo do toast comunica o resultado: sucesso verde so para o que
  // liga/cria/salva, neutro para desativar e excluir (feito, mas nao e
  // conquista nem erro) e vermelho para falha.
  const [toast, definirToast] = useState<{ mensagem: string; tipo: 'sucesso' | 'neutro' | 'erro'; icone?: 'power' | 'trash' } | null>(null);
  const [alternandoIds, definirAlternandoIds] = useState<ReadonlySet<string>>(new Set());
  const alternandoRef = useRef(new Set<string>());
  // Troca pedida enquanto a anterior ainda confirma na rede: guarda o
  // estado desejado mais novo e aplica ao terminar, em vez de ignorar
  // o toque ou deixar ele cair na edicao do card.
  const filaAlternanciaRef = useRef(new Map<string, boolean>());
  const alternarEstadoRef = useRef<((p: RadarProgramacao, ativa: boolean) => Promise<boolean>) | null>(null);
  // Promessa da alternancia em andamento por programacao: salvar logo
  // depois de ativar/desativar na edicao espera ela terminar para usar
  // a revisao nova, em vez de bater em revisao desatualizada.
  const pendenciaAlternanciaRef = useRef(new Map<string, Promise<boolean>>());
  // Salvamento otimista: card ja reflete na lista e a rede confirma em
  // segundo plano. Pendencia por id impede operacao concorrente no mesmo
  // item e protege o card de um GET de sincronizacao atrasado.
  const [pendentesIds, definirPendentesIds] = useState<ReadonlySet<string>>(new Set());
  const pendentesRef = useRef(new Map<string, RadarProgramacao>());
  const [rascunhoErro, guardarRascunhoErro] = useState<RadarProgramacao | null>(null);
  // Troca de linha ou parada com a ocorrencia rodando: confirma antes
  // de aplicar na sessao corrente.
  const [confirmarEstrutural, pedirConfirmacaoEstrutural] = useState(false);
  const [estendendoId, definirEstendendoId] = useState<string | null>(null);
  const marcarPendente = (item: RadarProgramacao) => {
    pendentesRef.current.set(item.id, item);
    definirPendentesIds(new Set(pendentesRef.current.keys()));
  };
  const limparPendente = (id: string) => {
    pendentesRef.current.delete(id);
    definirPendentesIds(new Set(pendentesRef.current.keys()));
  };
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sequencia das operacoes que confirmam em toast: acao nova invalida a
  // confirmacao pendente da anterior, que nao pode sobrescrever o estado
  // mais novo ao terminar fora de ordem.
  const toastSeq = useRef(0);
  const rolagemInterna = useRef<ScrollView>(null);
  const rolagem = rolagemRef ?? rolagemInterna;
  const passoTutorial = tutorial.step;
  const listaEmAndamento = useRef(false);
  const listaRef = useRef(lista);
  listaRef.current = lista;
  const snapshotAplicadoRef = useRef(snapshotInicial?.atualizadoEm ?? 0);
  const excluidosRef = useRef(new Set<string>());
  const nomesParadasRef = useRef(nomesParadas);
  nomesParadasRef.current = nomesParadas;
  const nomesLinhasRef = useRef(nomesLinhas);
  nomesLinhasRef.current = nomesLinhas;
  const paradasRef = useRef<Record<string, string>>({ ...snapshotInicial?.nomesParadas });
  const opcoesRef = useRef<Sentidos>([]);
  const sentidosEmAndamento = useRef<Record<string, Promise<Sentidos>>>({});
  const linhaVersao = useRef<Record<string, number>>({});
  const draftRef = useRef<RadarProgramacao | null>(null);
  draftRef.current = draft;
  const rascunhoInicialRef = useRef<string | null>(null);
  const paradaId = draft?.configuracao.paradaId;
  const paradaAtual = useRef<string | undefined>(undefined);
  paradaAtual.current = paradaId;
  const consultaAtual = consultaLinhas && consultaLinhas.paradaId === paradaId && consultaLinhas.tentativa === tentativaLinhas ? consultaLinhas : null;
  const carregandoLinhas = !!paradaId && (!consultaAtual || consultaAtual.estado === 'carregando');
  const erroLinhas = consultaAtual?.estado === 'erro';
  const linhasProntas = consultaAtual?.estado === 'pronta';
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => {
    guardarOpcoes([]); opcoesRef.current = []; guardarLinhas([]);
    sentidosEmAndamento.current = {}; linhaVersao.current = {}; marcarLinhaCarregando({});
    if (!paradaId) { definirConsultaLinhas(null); return; }
    definirConsultaLinhas({ paradaId, tentativa: tentativaLinhas, estado: 'carregando' });
    let alive = true;
    void linhasParadaProgramacao(paradaId).then(l => {
      if (!alive) return;
      guardarLinhas(l);
      definirConsultaLinhas({ paradaId, tentativa: tentativaLinhas, estado: 'pronta' });
      guardarNomesLinhas(old => ({...old,...Object.fromEntries(l.map(v => [v.linhaId,`${v.codigo} · ${v.nome}`]))}));
    })
      .catch(() => { if (alive) definirConsultaLinhas({ paradaId, tentativa: tentativaLinhas, estado: 'erro' }); });
    return () => { alive = false; };
  },[paradaId,tentativaLinhas]);
  // Toast, push e Radar de Espera pedem esta tela; o pedido pode ter
  // sido feito antes de ela montar e vale por pouco tempo. Abrir e cair
  // na aba Rotinas com a lista (e o menu da programacao, quando veio do
  // aviso previo), sem modal por cima do mapa.
  useEffect(() => {
    return assinarAberturaRadarProgramado(() => {
      const pedido = consumirPedidoAberturaRadarProgramado();
      if (!pedido) return;
      // Pedido sem contexto (toast, push, tutorial) nao herda a parada de
      // uma abertura anterior: criar pede a escolha no mapa.
      definirEntrada({
        linhas: (pedido.contexto?.linhas ?? []) as EntradaRadarProgramado['linhas'],
        paradaAberta: pedido.contexto?.paradaAberta ?? null,
      });
      definirSugeridas(pedido.contexto?.sugeridas ?? []);
      editar(null);
      abrirMenu(pedido.programacaoId);
      router.navigate('/favoritos');
      rolagem.current?.scrollTo({ y: 0, animated: false });
    });
    // rolagem e uma ref estavel da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Tutorial capitulo 7: os passos do Radar Programado acontecem nesta
  // tela; entrar neles mostra a lista, nao um rascunho esquecido aberto.
  useEffect(() => {
    if (passoTutorial !== 'scheduledList' && passoTutorial !== 'scheduledHow') return;
    editar(null);
    abrirMenu(null);
  }, [passoTutorial]);
  useEffect(() => api.assinar(() => {
    if (api.pushConfirmado) estadoPush('pronto');
  }),[]);
  const nomeParada = (id: string) => nomesParadas[id] ?? (entrada.paradaAberta?.paradaId === id ? entrada.paradaAberta.nome : null) ?? `Parada ${id}`;
  const nomeLinha = (id: string) => nomesLinhas[id] ?? linhasParada.find(l => l.linhaId === id)?.nome ?? entrada.linhas.find(l => l.linhaId === id)?.nomeExibicao ?? id;
  function registrarParada(id: string, nome: string) {
    paradasRef.current[id] = nome;
    guardarParadas(old => ({...old,[id]:nome}));
  }
  // Aplica o snapshot sem desfazer o que a tela ja fez: salvamento
  // otimista pendente, interruptor em andamento e exclusao em voo vencem
  // um dado de rede que ainda nao os conhece.
  function aplicarSnapshot(snapshot: SnapshotProgramacoesRadar) {
    if (snapshot.atualizadoEm < snapshotAplicadoRef.current) return;
    if (snapshot.atualizadoEm === snapshotAplicadoRef.current && listaConhecida) return;
    snapshotAplicadoRef.current = snapshot.atualizadoEm;
    conhecerLista(true);
    const pendentes = pendentesRef.current;
    const locais = new Map(listaRef.current.map(item => [item.id, item]));
    const values = snapshot.lista.filter(item => !excluidosRef.current.has(item.id));
    listar([
      ...values.map(v => pendentes.get(v.id)
        ?? (alternandoRef.current.has(v.id) ? locais.get(v.id) ?? v : v)),
      ...[...pendentes.values()].filter(item => !values.some(v => v.id === item.id)),
    ]);
    paradasRef.current = { ...paradasRef.current, ...snapshot.nomesParadas };
    guardarParadas(old => ({ ...old, ...snapshot.nomesParadas }));
    guardarNomesLinhas(old => ({ ...old, ...snapshot.nomesLinhas }));
  }
  // Cache de disco e pre-carga chegam por assinatura: a tela montada
  // recebe a lista pronta mesmo antes de ser aberta.
  useEffect(() => {
    const desassinar = assinarSnapshotProgramacoes(aplicarSnapshot);
    void carregarSnapshotProgramacoes().then(snapshot => {
      if (snapshot) aplicarSnapshot(snapshot);
    });
    return desassinar;
    // aplicarSnapshot usa apenas refs e setters estaveis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function atualizar(forcar = false) {
    aplicarSnapshot(await atualizarProgramacoesRadar({ forcar }));
  }
  // Mutacao confirmada no servidor mas sem conseguir reler a lista: o
  // cache passa a refletir a tela, para a proxima abertura nao reverter.
  async function persistirListaLocal() {
    const snapshot = await salvarSnapshotProgramacoes({
      atualizadoEm: Date.now(),
      lista: listaRef.current.filter(item => !item.id.startsWith('local:')),
      nomesParadas: nomesParadasRef.current,
      nomesLinhas: nomesLinhasRef.current,
    });
    snapshotAplicadoRef.current = snapshot.atualizadoEm;
    conhecerLista(true);
  }
  async function sincronizar(reconciliar = true, forcar = false) {
    if (listaEmAndamento.current) return;
    listaEmAndamento.current = true; carregarLista(true); falhar('');
    try {
      if (reconciliar) await api.reconciliar();
      await atualizar(forcar);
    } catch (e) {
      falhar(mensagemProgramacao(e));
    } finally {
      listaEmAndamento.current = false; carregarLista(false);
    }
  }
  async function executar(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; ocupar(true); falhar('');
    try { await fn(); } catch (e) {
      falhar(mensagemProgramacao(e));
      if ((e as {code?:string}).code === 'push_pendente') estadoPush('pendente');
      if ((e as {code?:string}).code === 'permissao_negada') estadoPush('inicial');
      if ((e as { code?: string }).code === 'revisao_desatualizada') {
        try { await atualizar(true); if (draft?.id) editar(await api.requisitarProgramacoes<RadarProgramacao>('GET', `/${draft.id}`)); } catch { /* mantém rascunho em falha de rede */ }
      }
    } finally { lock.current = false; ocupar(false); }
  }
  useEffect(() => {
    if (!ativo) return;
    let alive = true;
    void sincronizar(true);
    if (!api.pushConfirmado) {
      void prepararPush().then(() => { if (alive) estadoPush('pronto'); })
        .catch(e => {
          if (!alive) return;
          if ((e as {code?:string}).code === 'push_pendente') estadoPush('pendente');
          else if ((e as {code?:string}).code === 'permissao_negada') estadoPush('inicial');
        });
    }
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void sincronizar(true); });
    // Silenciou pelo toast/push com a lista aberta: recarrega para o
    // proximo alerta ja mostrar a ocorrencia seguinte.
    const subSilencio = assinarOcorrenciaSilenciada(() => void sincronizar(false, true));
    const subAntecipacao = assinarOcorrenciaAntecipada(() => void sincronizar(false, true));
    return () => { alive = false; sub.remove(); subSilencio(); subAntecipacao(); };
  }, [ativo]);
  // Toast local da tela (o global fica atras do modal): erro em vermelho,
  // sucesso em verde. Acao que fecha sem dizer nada confirma aqui, com
  // haptic, sem bloquear o fluxo otimista; erro posterior limpa o toast
  // e mostra o banner de reversao.
  function limparToast() {
    toastSeq.current += 1;
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = null;
    definirToast(null);
  }
  // Inicio de operacao do usuario: descarta a mensagem anterior na hora e
  // devolve o token que vincula a confirmacao (imediata ou ao concluir).
  function iniciarOperacaoToast() {
    limparToast();
    return toastSeq.current;
  }
  function mostrarToast(mensagem: string, sucesso = false, operacao?: number, icone?: 'power' | 'trash') {
    if (operacao !== undefined && operacao !== toastSeq.current) return false;
    if (operacao === undefined) toastSeq.current += 1;
    const sequencia = toastSeq.current;
    if (toastTimer.current) clearTimeout(toastTimer.current);
    definirToast({ mensagem, tipo: sucesso ? 'sucesso' : icone ? 'neutro' : 'erro', icone });
    toastTimer.current = setTimeout(() => {
      if (toastSeq.current === sequencia) definirToast(null);
      toastTimer.current = null;
    }, 4000);
    return true;
  }
  function confirmarSucesso(mensagem: string, operacao?: number) {
    if (mostrarToast(mensagem, true, operacao)) hapticConfirmacao();
  }
  function confirmarNeutro(mensagem: string, operacao: number | undefined, icone: 'power' | 'trash') {
    if (mostrarToast(mensagem, false, operacao, icone)) hapticConfirmacao();
  }
  function confirmarAlternancia(ativa: boolean, operacao: number) {
    if (ativa) confirmarSucesso('Programação ativada', operacao);
    else confirmarNeutro('Programação desativada', operacao, 'power');
  }
  function abrirRascunho(value: RadarProgramacao) {
    mostrarTodas(false); expandir(null); abrirMenu(null); falhar(''); limparToast(); editar(value);
  }
  // Escolha da parada no mapa: navega ao mapa sem perder o rascunho (a
  // tela continua montada na aba) e aguarda a confirmacao na folha da
  // parada. Confirmar ou cancelar volta para Rotinas.
  function escolherNoMapa() {
    router.navigate('/');
    return solicitarEscolhaParadaProgramacao({ rotaRetorno: '/favoritos' });
  }
  // Sem parada aberta, criar comeca pela escolha no mapa e cai direto no
  // formulario com a parada escolhida; cancelar volta para a lista.
  function escolherParada() {
    void escolherNoMapa().then(parada => {
      if (parada) novoComParada(parada);
    });
  }
  // Trocar a parada de um rascunho existente: linhas e sentidos eram da
  // parada antiga, entao a selecao recomeca e as linhas recarregam para a
  // nova. Cancelar mantem o formulario como estava.
  function trocarParada() {
    if (!draft) return;
    const atual = draft;
    void escolherNoMapa().then(parada => {
      if (parada && parada.paradaId !== atual.configuracao.paradaId) {
        registrarParada(parada.paradaId, parada.nome);
        definirEntrada(old => ({ ...old, paradaAberta: parada }));
        editar({
          ...atual,
          configuracao: {
            ...atual.configuracao,
            paradaId: parada.paradaId,
            contextos: [],
            linhasSelecionadas: [],
            linhasPrioritarias: [],
          },
        });
        mostrarTodas(false);
        expandir(null);
      }
    });
  }
  function novo() {
    const stop = entrada.paradaAberta;
    if (!stop) { escolherParada(); return; }
    novoComParada(stop);
  }
  function novoComParada(stop: import('../../types/transporte').Parada) {
    registrarParada(stop.paradaId, stop.nome);
    let fuso = ''; try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
    if (!fuso) { falhar('Não foi possível identificar o fuso do aparelho. Ajuste data e hora nas configurações Android.'); return; }
    abrirRascunho({ id: '', nome: '', fuso, horaLocal: '08:00', dataLocal: null, dias: [1,2,3,4,5], estado: 'ativa', revisao: 0,
      configuracao: { paradaId: stop.paradaId, contextos: [], linhasSelecionadas: [], linhasPrioritarias: [], antecedenciaMinutos: 5 },
      proximaExecucaoUtc: null, ultimaOcorrenciaUtc: null, ultimoResultado: null });
  }
  async function prepararPush() {
    await api.prepararProgramacoes(); estadoPush('pronto');
    // Programar ja pede a permissao e faz o enrollment do Radar; em
    // seguida registra tambem o de avisos, sem esperar outra feature.
    await garantirEnrollmentsPush({ solicitarPermissao: false, incluirRadar: false }).catch(() => false);
  }
  // Interruptor do card: retorno visual imediato e reversao se o servidor recusar.
  const executarAlternancia = useCallback(async (p: RadarProgramacao, ativa: boolean) => {
    if (alternandoRef.current.has(p.id)) {
      filaAlternanciaRef.current.set(p.id, ativa);
      const operacaoFila = iniciarOperacaoToast();
      listar(old => old.map(item => item.id === p.id
        ? { ...item, estado: ativa ? 'ativa' : 'pausada', proximaExecucaoUtc: ativa ? item.proximaExecucaoUtc : null }
        : item));
      confirmarAlternancia(ativa, operacaoFila);
      return true;
    }
    alternandoRef.current.add(p.id);
    definirAlternandoIds(new Set(alternandoRef.current));
    falhar('');
    const operacao = iniciarOperacaoToast();
    listar(old => old.map(item => item.id === p.id
      ? { ...item, estado: ativa ? 'ativa' : 'pausada', proximaExecucaoUtc: ativa ? item.proximaExecucaoUtc : null }
      : item));
    // Confirmacao junto da mudanca otimista do card: esperar a rede
    // deixava o toast da acao anterior contradizendo o estado novo.
    confirmarAlternancia(ativa, operacao);
    try {
      if (ativa) await prepararPush();
      const estado = ativa ? 'ativa' : 'pausada';
      try {
        await api.requisitarProgramacoes('PUT', `/${p.id}`, pedidoProgramacao({ ...p, estado }));
      } catch (e) {
        if ((e as { code?: string }).code !== 'revisao_desatualizada') throw e;
        const fresca = await api.requisitarProgramacoes<RadarProgramacao>('GET', `/${p.id}`);
        if (fresca.estado !== estado) {
          await api.requisitarProgramacoes('PUT', `/${p.id}`, pedidoProgramacao({ ...fresca, estado }));
        }
      }
      // Editando esta programacao, a revisao do rascunho acompanha a
      // do servidor sem tocar no que o usuario ja editou: salvar depois
      // nao conflita com a propria alternancia.
      if (draftRef.current?.id === p.id && !filaAlternanciaRef.current.has(p.id)) {
        try {
          const fresca = await api.requisitarProgramacoes<RadarProgramacao>('GET', `/${p.id}`);
          editar(atual => atual?.id === p.id
            ? { ...atual, revisao: fresca.revisao, estado: fresca.estado, proximaExecucaoUtc: fresca.proximaExecucaoUtc }
            : atual);
        } catch { /* salvar trata revisao desatualizada se precisar */ }
      }
      void atualizar(true).catch(() => persistirListaLocal());
      return true;
    } catch (e) {
      const desejado = filaAlternanciaRef.current.get(p.id);
      listar(old => old.map(item => item.id === p.id
        ? desejado === undefined ? p : { ...p, estado: desejado ? 'ativa' : 'pausada' }
        : item));
      mostrarToast(mensagemProgramacao(e), false, operacao);
      falhar(mensagemProgramacao(e));
      if ((e as { code?: string }).code === 'push_pendente') estadoPush('pendente');
      if ((e as { code?: string }).code === 'permissao_negada') estadoPush('inicial');
      return false;
    } finally {
      alternandoRef.current.delete(p.id);
      definirAlternandoIds(new Set(alternandoRef.current));
      const desejado = filaAlternanciaRef.current.get(p.id);
      filaAlternanciaRef.current.delete(p.id);
      if (desejado !== undefined && desejado !== ativa) {
        const atual = listaRef.current.find(item => item.id === p.id) ?? p;
        void alternarEstadoRef.current?.(atual, desejado);
      }
    }
  }, []);
  const alternarEstado = useCallback((p: RadarProgramacao, ativa: boolean) => {
    const promessa = executarAlternancia(p, ativa);
    pendenciaAlternanciaRef.current.set(p.id, promessa);
    return promessa;
  }, [executarAlternancia]);
  alternarEstadoRef.current = alternarEstado;
  // Transicao de layout firme e curta: easeOut de 180ms sem spring nem
  // overshoot, para a lista assentar de uma vez em vez de subir e descer
  // molenga. Com movimento reduzido, a troca e instantanea.
  const animarLayout = useCallback(() => {
    if (movimentoReduzido) return;
    LayoutAnimation?.configureNext({
      duration: 180,
      create: { type: 'easeOut', property: 'opacity' },
      update: { type: 'easeOut' },
      delete: { type: 'easeOut', property: 'opacity' },
    });
  }, [movimentoReduzido]);
  const alternarMenuCard = useCallback((id: string) => {
    animarLayout();
    abrirMenu(atual => atual === id ? null : id);
  }, [animarLayout]);
  // Editar entra na hora com o que o card ja sabe (nome, horario, dias,
  // parada, linhas, estado); a rede so atualiza o rascunho em segundo
  // plano se o usuario ainda nao mexeu em nada, para nao sobrescrever
  // edicao feita nos primeiros segundos. Se a atualizacao falhar, o
  // rascunho local segue valendo e o salvar trata revisao desatualizada.
  const editarCard = useCallback((p: RadarProgramacao) => {
    const copia: RadarProgramacao = {
      ...p,
      dias: [...p.dias],
      configuracao: {
        ...p.configuracao,
        contextos: p.configuracao.contextos.map(c => ({ ...c })),
        linhasSelecionadas: [...p.configuracao.linhasSelecionadas],
        linhasPrioritarias: [...p.configuracao.linhasPrioritarias],
      },
    };
    rascunhoInicialRef.current = JSON.stringify(copia);
    draftRef.current = copia;
    abrirRascunho(copia);
    void api.requisitarProgramacoes<RadarProgramacao>('GET', `/${p.id}`)
      .then(fresca => {
        const atual = draftRef.current;
        if (!atual || atual.id !== p.id) return;
        if (JSON.stringify(atual) !== rascunhoInicialRef.current) return;
        rascunhoInicialRef.current = JSON.stringify(fresca);
        editar(fresca);
      })
      .catch(() => { /* mantem o rascunho do card */ });
  }, []);
  const duplicarCard = useCallback((p: RadarProgramacao) => {
    abrirRascunho({ ...p, id: '', nome: `${p.nome.slice(0, 72)} (cópia)`, revisao: 0, estado: 'ativa' });
  }, []);
  const excluirCard = useCallback((p: RadarProgramacao) => { abrirMenu(null); confirmar(p); }, []);
  // Estender a ocorrencia rodando: toast com o novo fim ou o motivo da
  // recusa, e a lista reconcilia para o card mostrar o fim novo.
  const estenderCard = useCallback((p: RadarProgramacao) => {
    if (estendendoId) return;
    definirEstendendoId(p.id);
    const operacao = iniciarOperacaoToast();
    void api.estender().then(resultado => {
      if (resultado?.estendida) {
        const fim = fimSessaoRemota(resultado.sessao);
        confirmarSucesso(fim
          ? `Radar estendido · até ${new Date(fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Radar estendido por 30 min', operacao);
      } else if (resultado) {
        mostrarToast(mensagemExtensaoRecusada(resultado.motivo), false, operacao);
      }
      void sincronizar(false, true);
    }).finally(() => definirEstendendoId(null));
    // sincronizar e os toasts usam refs e setters estaveis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estendendoId]);
  function selecionarContexto(linhaId: string, sentidoId: string) {
    if (!draft) return;
    const old = draft.configuracao;
    const selected = old.contextos.some(c => c.linhaId === linhaId && c.sentidoId === sentidoId);
    const contextos = selected ? old.contextos.filter(c => c.linhaId !== linhaId || c.sentidoId !== sentidoId)
      : [...old.contextos, ...opcoes.filter(c => c.linhaId === linhaId && c.sentidoId === sentidoId).map(({destino,...c}) => c)];
    const linhasSelecionadas = [...new Set(contextos.map(c => c.linhaId))];
    editar({ ...draft, configuracao: { ...old, contextos, linhasSelecionadas, linhasPrioritarias: old.linhasPrioritarias.filter(id => linhasSelecionadas.includes(id)) } });
  }
  function iniciarSentidos(l: LinhaParadaProgramacao, paradaAlvo: string): Promise<Sentidos> {
    const known = opcoesRef.current.filter(c => c.linhaId === l.linhaId);
    if (known.length) return Promise.resolve(known);
    const inFlight = sentidosEmAndamento.current[l.linhaId];
    if (inFlight) return inFlight;
    marcarLinhaCarregando(old => ({...old,[l.linhaId]:true}));
    const promise = contextosLinhaProgramacao(paradaAlvo, l).then(options => {
      if (paradaAtual.current === paradaAlvo) {
        opcoesRef.current = [...opcoesRef.current.filter(c => c.linhaId !== l.linhaId), ...options];
        guardarOpcoes(opcoesRef.current);
      }
      return options;
    }).finally(() => {
      delete sentidosEmAndamento.current[l.linhaId];
      if (paradaAtual.current === paradaAlvo) marcarLinhaCarregando(old => {
        const next = {...old}; delete next[l.linhaId]; return next;
      });
    });
    sentidosEmAndamento.current[l.linhaId] = promise;
    return promise;
  }
  function removerLinhaDoRascunho(linhaId: string, paradaAlvo: string) {
    editar(oldDraft => {
      if (!oldDraft || oldDraft.configuracao.paradaId !== paradaAlvo) return oldDraft;
      const cfg = oldDraft.configuracao;
      return {...oldDraft, configuracao:{...cfg,
        contextos:cfg.contextos.filter(c => c.linhaId !== linhaId),
        linhasSelecionadas:cfg.linhasSelecionadas.filter(id => id !== linhaId),
        linhasPrioritarias:cfg.linhasPrioritarias.filter(id => id !== linhaId)}};
    });
  }
  function alternarLinha(l: LinhaParadaProgramacao) {
    if (!draft) return;
    const paradaAlvo = draft.configuracao.paradaId;
    const old = draft.configuracao;
    if (old.linhasSelecionadas.includes(l.linhaId)) {
      linhaVersao.current[l.linhaId] = (linhaVersao.current[l.linhaId] ?? 0) + 1;
      editar({...draft,configuracao:{...old,contextos:old.contextos.filter(c => c.linhaId !== l.linhaId),linhasSelecionadas:old.linhasSelecionadas.filter(id => id !== l.linhaId),linhasPrioritarias:old.linhasPrioritarias.filter(id => id !== l.linhaId)}});
      return;
    }
    const versao = (linhaVersao.current[l.linhaId] ?? 0) + 1;
    linhaVersao.current[l.linhaId] = versao;
    const conhecidos = opcoesRef.current.filter(c => c.linhaId === l.linhaId);
    transition();
    // Adicionar a linha nao abre a mini aba de sentidos: ela so abre no
    // toque de expandir, os sentidos carregam em segundo plano.
    if (conhecidos.length) {
      editar({...draft,configuracao:{...old,
        contextos:[...old.contextos.filter(c => c.linhaId !== l.linhaId),...conhecidos.map(({destino,...c}) => c)],
        linhasSelecionadas:[...new Set([...old.linhasSelecionadas,l.linhaId])]}});
      return;
    }
    editar({...draft,configuracao:{...old,linhasSelecionadas:[...old.linhasSelecionadas,l.linhaId]}});
    void iniciarSentidos(l, paradaAlvo).then(options => {
      if (paradaAtual.current !== paradaAlvo || linhaVersao.current[l.linhaId] !== versao) return;
      if (!options.length) {
        removerLinhaDoRascunho(l.linhaId, paradaAlvo);
        expandir(atual => atual === l.linhaId ? null : atual);
        mostrarToast('Não há sentidos válidos para esta linha nesta parada.');
        return;
      }
      editar(oldDraft => {
        if (!oldDraft || oldDraft.configuracao.paradaId !== paradaAlvo) return oldDraft;
        const cfg = oldDraft.configuracao;
        if (!cfg.linhasSelecionadas.includes(l.linhaId)) return oldDraft;
        return {...oldDraft, configuracao:{...cfg,
          contextos:[...cfg.contextos.filter(c => c.linhaId !== l.linhaId),...options.map(({destino,...c}) => c)],
          linhasSelecionadas:[...new Set([...cfg.linhasSelecionadas,l.linhaId])]}};
      });
    }).catch(() => {
      if (paradaAtual.current !== paradaAlvo || linhaVersao.current[l.linhaId] !== versao) return;
      removerLinhaDoRascunho(l.linhaId, paradaAlvo);
      expandir(atual => atual === l.linhaId ? null : atual);
      mostrarToast('Não foi possível carregar os sentidos desta linha. Tente novamente.');
    });
  }
  function alternarExpansao(l: LinhaParadaProgramacao) {
    if (!draft) return;
    transition();
    if (expandida === l.linhaId) { expandir(null); return; }
    expandir(l.linhaId);
    if (opcoesRef.current.some(c => c.linhaId === l.linhaId)) return;
    const paradaAlvo = draft.configuracao.paradaId;
    void iniciarSentidos(l, paradaAlvo).then(options => {
      if (paradaAtual.current !== paradaAlvo) return;
      if (!options.length) {
        expandir(atual => atual === l.linhaId ? null : atual);
        mostrarToast('Não há sentidos válidos para esta linha nesta parada.');
      }
    }).catch(() => {
      if (paradaAtual.current !== paradaAlvo) return;
      expandir(atual => atual === l.linhaId ? null : atual);
      mostrarToast('Não foi possível carregar os sentidos desta linha. Tente novamente.');
    });
  }
  function priorizar(id: string) {
    if (!draft) return;
    const ids = draft.configuracao.linhasPrioritarias;
    editar({...draft,configuracao:{...draft.configuracao,linhasPrioritarias:ids.includes(id) ? ids.filter(v => v !== id) : [...ids,id]}});
  }
  async function salvar(estruturalConfirmada = false) {
    if (!draft) return;
    // Ativou/desativou na edicao e salvou em seguida: espera a
    // alternancia confirmar e relê o rascunho com a revisao nova.
    const pendencia = draft.id ? pendenciaAlternanciaRef.current.get(draft.id) : undefined;
    let draftAtual = draft;
    if (pendencia) { await pendencia; draftAtual = draftRef.current ?? draftAtual; }
    const operacao = iniciarOperacaoToast();
    // Linha selecionada sem sentidos carregados ainda não tem contexto:
    // salvar agora a descartaria do pedido ou geraria contexto_incompativel.
    if (draftAtual.configuracao.linhasSelecionadas.some(id => linhasCarregando[id])) { falhar('Aguarde carregar os sentidos das linhas selecionadas para salvar.'); return; }
    if (!/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(draftAtual.horaLocal) || (!draftAtual.dataLocal && !draftAtual.dias.length)
      || (draftAtual.dataLocal && (!/^\d{4}-\d{2}-\d{2}$/.test(draftAtual.dataLocal) || Number.isNaN(Date.parse(draftAtual.dataLocal))))
      || !draftAtual.configuracao.contextos.length) { falhar('Confira horário, data/dias e selecione ao menos uma linha e sentido compatível.'); return; }
    // Validacoes que a tela ja sabe viram erro instantaneo, sem fechar.
    if (!draftAtual.id && lista.length >= 20) { falhar('Você pode ter até 20 programações.'); return; }
    if (lista.some(p => p.id !== draftAtual.id && conflitoVisual(draft, p))) {
      falhar('Este horário conflita com outra programação. Cada programação ocupa uma hora; horários adjacentes são permitidos.');
      return;
    }
    const rascunho = draftAtual;
    const original = rascunho.id ? lista.find(p => p.id === rascunho.id) ?? null : null;
    const executando = original?.estadoOcorrencia === 'executando';
    if (!estruturalConfirmada && original && executando
      && edicaoEstruturalProgramacao(original, rascunho)) {
      pedirConfirmacaoEstrutural(true);
      return;
    }
    const pedido = () => pedidoProgramacao(rascunho, { confirmarEstrutural: estruturalConfirmada });
    // Sem push confirmado e programacao ativa, o dialogo de permissao
    // precisa acontecer com a tela aberta: caminho bloqueante so nesse
    // caso raro. Pausada nao precisa de push.
    if (rascunho.estado !== 'pausada' && !api.pushConfirmado) {
      await executar(async () => {
        await prepararPush();
        const resposta = await api.requisitarProgramacoes(rascunho.id ? 'PUT' : 'POST', rascunho.id ? `/${rascunho.id}` : '', pedido());
        editar(null);
        confirmarSucesso(mensagemEdicaoProgramacao(!rascunho.id,
          interpretarRespostaEdicaoProgramacao(resposta)), operacao);
        void atualizar(true).catch(() => persistirListaLocal());
      });
      return;
    }
    // Otimista: fecha na hora, lista ja reflete, servidor valida em
    // segundo plano. Erro reverte e guarda o rascunho para reabrir com
    // tudo digitado, sem perder nada.
    const anterior = original;
    const otimista: RadarProgramacao = {
      ...rascunho,
      id: rascunho.id || `local:${Date.now()}-${Math.random().toString(36).slice(2)}`,
      nome: rascunho.nome.trim() || `Radar ${rascunho.horaLocal.slice(0, 5)}`,
      estado: rascunho.estado === 'pausada' ? 'pausada' : 'ativa',
    };
    marcarPendente(otimista);
    listar(old => anterior
      ? old.map(item => item.id === otimista.id ? otimista : item)
      : [otimista, ...old]);
    guardarRascunhoErro(null);
    falhar('');
    editar(null);
    if (!executando) confirmarSucesso(rascunho.id ? 'Programação salva' : 'Programação criada', operacao);
    void (async () => {
      try {
        const resposta = await api.requisitarProgramacoes(rascunho.id ? 'PUT' : 'POST',
          rascunho.id ? `/${rascunho.id}` : '', pedido());
        limparPendente(otimista.id);
        const resultado = interpretarRespostaEdicaoProgramacao(resposta);
        if (executando || resultado.aplicouNaSessaoAtiva !== null) {
          confirmarSucesso(mensagemEdicaoProgramacao(!rascunho.id, resultado), operacao);
        }
        void atualizar(true).catch(() => persistirListaLocal());
      } catch (e) {
        limparPendente(otimista.id);
        listar(old => anterior
          ? old.map(item => item.id === otimista.id ? anterior : item)
          : old.filter(item => item.id !== otimista.id));
        guardarRascunhoErro(rascunho);
        if ((e as { code?: string }).code === 'edicao_estrutural_requer_confirmacao') {
          editar(rascunho);
          pedirConfirmacaoEstrutural(true);
        }
        mostrarToast(mensagemProgramacao(e), false, operacao);
        falhar(mensagemProgramacao(e));
        if ((e as { code?: string }).code === 'push_pendente') estadoPush('pendente');
        if ((e as { code?: string }).code === 'permissao_negada') estadoPush('inicial');
      }
    })();
  }
  // Excluir otimista: some da lista e fecha na hora; erro reinsere.
  function excluirOtimista(alvo: RadarProgramacao) {
    const operacao = iniciarOperacaoToast();
    const indice = lista.findIndex(p => p.id === alvo.id);
    excluidosRef.current.add(alvo.id);
    confirmar(null); editar(null); abrirMenu(null);
    listar(old => old.filter(item => item.id !== alvo.id));
    confirmarNeutro('Programação excluída', operacao, 'trash');
    void (async () => {
      try {
        await api.requisitarProgramacoes('DELETE', `/${alvo.id}?revisaoEsperada=${alvo.revisao}`);
        void atualizar(true).catch(() => persistirListaLocal())
          .finally(() => excluidosRef.current.delete(alvo.id));
      } catch (e) {
        excluidosRef.current.delete(alvo.id);
        listar(old => {
          if (old.some(item => item.id === alvo.id)) return old;
          const copia = [...old];
          copia.splice(Math.max(0, indice), 0, alvo);
          return copia;
        });
        mostrarToast(mensagemProgramacao(e), false, operacao);
        falhar(mensagemProgramacao(e));
      }
    })();
  }
  const txt = { color: cores.textoPrimario, fontSize: 15 };
  const muted = { color: cores.textoSecundario, fontSize: 13, lineHeight: 19 };
  const surface = { backgroundColor: cores.fundoPainel, borderRadius: 22, borderWidth: 1, borderColor: cores.bordaSuave };
  const bloco = (estilo: object) => <Skeleton style={estilo} />;
  const tint = temaAtual === 'escuro' ? '#302B19' : '#FFF7DA';
  const end = (time: string) => `${String((Number(time.slice(0,2)) + 1) % 24).padStart(2, '0')}:${time.slice(3,5)}`;
  const transition = animarLayout;
  const iconButton = (label: string, Icon: LucideIcon, action: () => void, color = cores.textoSecundario, disabled = busy) =>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={action} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{ width:48, minHeight:48, borderRadius:14, justifyContent:'center', alignItems:'center', opacity:disabled ? .35 : 1 }}><Icon size={21} color={color}/></Pressable>;
  const primary = (label: string, action: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} accessibilityState={{disabled:busy}} onPress={action}
    android_ripple={{color:'rgba(128,128,128,.15)'}} style={{ height:52, minHeight:52, borderRadius:16, backgroundColor:'#FFC107', alignItems:'center', justifyContent:'center', flexDirection:'row', gap:8, paddingHorizontal:20, opacity:busy ? .6 : 1 }}>{busy ? <ActivityIndicator color="#302600"/> : <>{label === 'Salvar programação' ? <Check size={19} color="#302600"/> : <Plus size={19} color="#302600"/>}<Text style={{color:'#302600',fontSize:16,fontWeight:'800'}}>{label}</Text></>}</Pressable>;
  const sectionTitle = (title: string, detail?: string) => <View style={{gap:3,marginBottom:12}}><Text style={{...txt,fontSize:16,fontWeight:'800'}}>{title}</Text>{detail && <Text style={muted}>{detail}</Text>}</View>;
  const action = (label: string, Icon: LucideIcon, onPress: () => void, destructive = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:10,minHeight:44,borderRadius:12,backgroundColor:'transparent'}}><Icon size={17} color={destructive ? cores.perigo : cores.textoSecundario}/><Text style={{...txt,fontSize:13,color:destructive ? cores.perigo : cores.textoPrimario}}>{label}</Text></Pressable>;
  const suggested = new Set(sugeridas);
  const ordered = [...(linhasProntas ? linhasParada : [])].sort((a,b) => Number(suggested.has(b.linhaId))-Number(suggested.has(a.linhaId)) || a.codigo.localeCompare(b.codigo,'pt-BR',{numeric:true}));
  const shown = todas ? ordered : ordered.filter((l,i) => suggested.has(l.linhaId) || draft?.configuracao.linhasSelecionadas.includes(l.linhaId) || i < 3);
  const back = () => { if (!busy && draft) { falhar(''); limparToast(); editar(null); } };
  // Voltar do Android com o formulario aberto retorna a lista, em vez de
  // sair da aba e perder o contexto da edicao.
  useEffect(() => {
    if (!ativo || !draft) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
    // back le busy/draft atuais a cada registro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, draft, busy]);
  // Dados prontos para os cards, calculados uma vez por mudanca da lista.
  const cards = useMemo(() => {
    const nomes = new Map<string, string>();
    entrada.linhas.forEach(l => nomes.set(l.linhaId, l.nomeExibicao));
    linhasParada.forEach(l => nomes.set(l.linhaId, l.nome));
    Object.entries(nomesLinhas).forEach(([id, nome]) => nomes.set(id, nome));
    return lista.map(p => ({
      programacao: p,
      paradaNome: nomesParadas[p.configuracao.paradaId]
        ?? (entrada.paradaAberta?.paradaId === p.configuracao.paradaId ? entrada.paradaAberta.nome : null)
        ?? `Parada ${p.configuracao.paradaId}`,
      linhas: [...new Set(p.configuracao.linhasSelecionadas)].map(id => ({
        id,
        nome: nomes.get(id) ?? id,
        prioritaria: p.configuracao.linhasPrioritarias.includes(id),
      })),
    }));
  }, [lista, nomesParadas, nomesLinhas, linhasParada, entrada.linhas, entrada.paradaAberta]);
  return <View style={{flex:1,backgroundColor:cores.fundoApp}}>
        <ScrollView ref={rolagem} style={{flex:1}} overScrollMode="never" keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:20,paddingTop:18,paddingBottom:24,gap:16}}>
          {cabecalho}
          <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
            {!!draft && iconButton('Voltar para a lista de programações',ArrowLeft,back)}
            <View style={{flex:1,gap:3}}><Text accessibilityRole="header" style={{...txt,fontSize:23,fontWeight:'800'}}>{draft ? 'Programar Radar' : 'Radar Programado'}</Text><Text style={muted}>{draft ? 'Configure horário, parada e linhas' : 'Alertas automáticos na sua parada'}</Text></View>
            {!draft && iconButton('Atualizar programações',RefreshCw,() => void sincronizar(false, true), cores.textoSecundario, busy || carregandoLista)}
          </View>
          {!draft && !!erro && <View style={{...surface,padding:14,borderColor:cores.perigo,gap:8}}><Text accessibilityRole="alert" style={{color:cores.perigo,fontSize:14,lineHeight:20}}>{erro}</Text>{!!rascunhoErro && <Pressable accessibilityRole="button" accessibilityLabel="Reabrir programação para corrigir" onPress={() => { const r = rascunhoErro; guardarRascunhoErro(null); falhar(''); abrirRascunho(r); }} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:destaque,fontSize:14,fontWeight:'800'}}>Reabrir para corrigir</Text></Pressable>}</View>}
          {!draft && <TutorialTarget kind="chapter7" enabled={tutorial.step === 'scheduledList'} reveal clipRef={rolagem} style={{gap:16,borderRadius:22}}>
            {!!lista.length && (() => {
              const ativas = lista.filter(p => p.estado === 'ativa');
              const proxima = ativas.filter(p => p.proximaExecucaoUtc)
                .sort((a,b) => String(a.proximaExecucaoUtc).localeCompare(String(b.proximaExecucaoUtc)))[0];
              const quando = proxima?.proximaExecucaoUtc ? (() => {
                const d = new Date(proxima.proximaExecucaoUtc), hoje = new Date();
                const dia = d.toDateString() === hoje.toDateString() ? 'Hoje'
                  : d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
                return `${dia}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
              })() : null;
              return <View style={{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:2}}>
                <View style={{width:7,height:7,borderRadius:4,backgroundColor:destaque}} />
                <Text style={{...muted,flex:1,color:cores.textoPrimario,fontWeight:'600'}}>
                  {proxima && quando ? `Próximo alerta: ${quando} · ${proxima.nome}` : ativas.length ? 'Programação ativa · próximo alerta a confirmar' : 'Nenhuma programação ativa'}
                </Text>
                <Text style={{...muted,fontSize:12}}>{ativas.length} {ativas.length === 1 ? 'ativa' : 'ativas'}</Text>
              </View>;
            })()}
            {!lista.length && !listaConhecida && (carregandoLista || busy) && <View accessibilityLabel="Carregando programações" style={{gap:16}}>
              {[0,1].map(i => <View key={i} style={{...surface,overflow:'hidden'}}>
                <View style={{padding:16,gap:10}}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                    {bloco({flex:1,height:18,borderRadius:7,maxWidth:'58%'})}
                    {bloco({width:64,height:23,borderRadius:20})}
                    {bloco({width:28,height:28,borderRadius:10})}
                  </View>
                  <View style={{flexDirection:'row',alignItems:'flex-end',gap:8}}>
                    {bloco({width:74,height:30,borderRadius:8})}
                    {bloco({width:56,height:12,borderRadius:5})}
                  </View>
                  {bloco({width:132,height:12,borderRadius:5})}
                  <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
                    {bloco({width:15,height:15,borderRadius:5})}
                    {bloco({width:'70%',height:12,borderRadius:5})}
                  </View>
                  <View style={{flexDirection:'row',gap:6}}>
                    {[58,72,48].map((w,j) => <View key={j}>{bloco({width:w,height:24,borderRadius:8})}</View>)}
                  </View>
                </View>
                <View style={{height:39,paddingHorizontal:16,justifyContent:'center'}}>{bloco({width:'48%',height:12,borderRadius:5})}</View>
              </View>)}
            </View>}
            {!lista.length && (listaConhecida || (!carregandoLista && !busy)) && <View style={{...surface,padding:26,alignItems:'center',gap:12}}><CalendarClock size={38} color={destaque}/><Text style={{...txt,fontSize:18,fontWeight:'800'}}>Seu Radar, na sua rotina</Text><Text style={{...muted,textAlign:'center'}}>Abra uma parada no mapa e programe quando deseja acompanhar seu embarque.</Text></View>}
            {cards.map(card => <CardProgramacao
              key={card.programacao.id}
              programacao={card.programacao}
              paradaNome={card.paradaNome}
              linhas={card.linhas}
              menuAberto={menu === card.programacao.id}
              alternando={alternandoIds.has(card.programacao.id)}
              ocupado={busy || pendentesIds.has(card.programacao.id)}
              onAlternar={alternarEstado}
              onMenu={alternarMenuCard}
              onEditar={editarCard}
              onDuplicar={duplicarCard}
              onExcluir={excluirCard}
              onEstender={estenderCard}
              estendendo={estendendoId === card.programacao.id}
            />)}
          </TutorialTarget>}
          {draft && <>
            <View style={{gap:6}}><Text style={{...muted,fontSize:11,fontWeight:'700',letterSpacing:0.6}}>NOME DA PROGRAMAÇÃO</Text><TextInput accessibilityLabel="Nome da programação (opcional)" placeholder="Ex.: Ida para o trabalho" placeholderTextColor={cores.textoSecundario} editable={!busy} value={draft.nome} maxLength={80} onChangeText={nome => editar({...draft,nome})} style={{...txt,minHeight:52,borderRadius:14,borderWidth:1,borderColor:cores.bordaSuave,backgroundColor:cores.fundoPainel,paddingHorizontal:14,paddingVertical:8}}/></View>
            {/* PressablePadrao com style estatico: style em funcao e
                descartado pelo NativeWind no aparelho e o cartao desmontava
                em coluna, icone solto em cima e chevron sozinho embaixo. */}
            <PressablePadrao semEscala accessibilityRole="button" accessibilityLabel={`Parada monitorada: ${nomeParada(draft.configuracao.paradaId)}. Trocar parada no mapa`} accessibilityState={{disabled:busy}} disabled={busy} onPress={trocarParada}
              android_ripple={{color:'rgba(128,128,128,.15)'}}
              style={{...surface,minHeight:64,padding:15,flexDirection:'row',alignItems:'center',gap:12,opacity:busy ? .5 : 1}}>
              <View style={{width:40,height:40,borderRadius:13,backgroundColor:tint,alignItems:'center',justifyContent:'center'}}><MapPin size={21} color={destaque}/></View>
              <View style={{flex:1,gap:3}}><Text style={{...muted,fontSize:11}}>PARADA MONITORADA</Text><Text style={{...txt,fontWeight:'700'}}>{nomeParada(draft.configuracao.paradaId)}</Text><Text style={{...muted,fontSize:12}}>Toque para trocar no mapa</Text></View>
              <ChevronRight size={19} color={cores.textoSecundario} />
            </PressablePadrao>
            <View style={{...surface,padding:18,gap:16}}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Horário de início: ${draft.horaLocal.slice(0,5)}`} disabled={busy} onPress={() => abrirSeletor('hora')} style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><View><Text style={{...muted,fontSize:11,fontWeight:'700',letterSpacing:0.6}}>COMEÇAR ÀS</Text><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={{...txt,fontSize:48,fontWeight:'800',letterSpacing:-2}}>{draft.horaLocal.slice(0,5)}</Text><Pencil size={18} color={cores.textoSecundario} /></View></View><View style={{borderRadius:14,paddingHorizontal:12,paddingVertical:10,backgroundColor:cores.fundoSecundario,flexDirection:'row',alignItems:'center',gap:8}}><Clock3 size={18} color={destaque}/><View><Text style={{...txt,fontSize:12,fontWeight:'700'}}>1 hora de radar</Text><Text style={{...muted,fontSize:12}}>até {end(draft.horaLocal)}</Text></View></View></Pressable>
              <OpcoesRepeticao dias={draft.dias} dataLocal={draft.dataLocal} disabled={busy}
                onUmaVez={() => abrirSeletor('data')}
                onAlterarData={() => abrirSeletor('data')}
                onDias={dias => editar({...draft,dataLocal:null,dias})} />
              <Text style={{...muted,fontSize:11}}>Horário de {draft.fuso.replace(/_/g,' ')}</Text>
            </View>
            <View style={{...surface,padding:16}}>
              <View style={{flexDirection:'row',alignItems:'flex-start',gap:8}}><View style={{flex:1}}>{sectionTitle('Linhas monitoradas','Selecione as linhas e marque prioridades')}</View>{carregandoLinhas
                ? !!draft.configuracao.linhasSelecionadas.length && <Text style={{...muted,fontSize:12,fontWeight:'700'}}>{draft.configuracao.linhasSelecionadas.length} selecionada{draft.configuracao.linhasSelecionadas.length === 1 ? '' : 's'}</Text>
                : !!linhasParada.length && <Text style={{...muted,fontSize:12,fontWeight:'700'}}>{draft.configuracao.linhasSelecionadas.length} de {linhasParada.length}</Text>}</View>
              {carregandoLinhas ? <View accessibilityLabel="Carregando linhas da parada" style={{paddingTop:4}}>
                {draft.configuracao.linhasSelecionadas.map(id => <View key={id} accessibilityLabel={`Linha selecionada ${nomeLinha(id)}`} style={{borderTopWidth:1,borderColor:cores.bordaSuave,paddingVertical:7,minHeight:52,flexDirection:'row',alignItems:'center',gap:10}}>
                  <View style={{width:22,height:22,borderRadius:7,borderWidth:1.5,borderColor:'#FFC107',backgroundColor:'#FFC107',alignItems:'center',justifyContent:'center'}}><Check size={15} color="#302600"/></View>
                  <Text numberOfLines={2} style={{...txt,flex:1,fontWeight:'700'}}>{nomeLinha(id)}</Text>
                  {draft.configuracao.linhasPrioritarias.includes(id) && <Star size={18} color={destaque} fill="#FFC107"/>}
                </View>)}
                {[0,1,2].map(i => <View key={i} style={{borderTopWidth:1,borderColor:cores.bordaSuave,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:10}}>
                  {bloco({width:22,height:22,borderRadius:7})}
                  <View style={{flex:1,gap:6}}>{bloco({width:44,height:15,borderRadius:6})}{bloco({width:'65%',height:11,borderRadius:5})}</View>
                  {bloco({width:20,height:20,borderRadius:10})}
                </View>)}
              </View> : erroLinhas ? <View style={{gap:4}}><Text accessibilityRole="alert" style={{...muted,color:cores.perigo}}>Não foi possível consultar as linhas desta parada.</Text>{action('Atualizar linhas',RefreshCw,() => tentarLinhas(n => n+1))}</View>
              : !linhasParada.length && <View style={{gap:4}}><Text style={muted}>Não há linhas disponíveis nesta parada.</Text>{action('Atualizar linhas',RefreshCw,() => tentarLinhas(n => n+1))}</View>}
              {shown.map(l => {const selected = draft.configuracao.linhasSelecionadas.includes(l.linhaId);const expanded = expandida === l.linhaId;const priority = draft.configuracao.linhasPrioritarias.includes(l.linhaId);return <View key={l.linhaId} style={{borderTopWidth:1,borderColor:cores.bordaSuave,paddingVertical:7,backgroundColor:'transparent'}}>
                <View style={{flexDirection:'row',alignItems:'center',gap:4}}>
                  <Pressable accessibilityRole="checkbox" accessibilityLabel={`Monitorar linha ${l.codigo}`} accessibilityState={{checked:selected,disabled:busy}} disabled={busy} onPress={() => alternarLinha(l)} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{flex:1,minHeight:52,flexDirection:'row',alignItems:'center',gap:10,opacity:1}}>
                    <View style={{width:22,height:22,borderRadius:7,borderWidth:1.5,borderColor:selected ? '#FFC107' : cores.borda,backgroundColor:selected ? '#FFC107' : 'transparent',alignItems:'center',justifyContent:'center'}}>{selected && <Check size={15} color="#302600"/>}</View>
                    <View style={{gap:3,flex:1}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={{...txt,fontWeight:'800'}}>{l.codigo}</Text>{suggested.has(l.linhaId) && <Text style={{fontSize:10,color:destaque}}>Sugerida</Text>}{linhasCarregando[l.linhaId] && <Text style={{fontSize:10,color:cores.textoSecundario}}>carregando sentidos…</Text>}</View><Text numberOfLines={2} style={{...muted,fontSize:12}}>{l.nome}</Text></View>
                  </Pressable>
                  <Pressable accessibilityRole="checkbox" accessibilityLabel={`Priorizar ${l.nome}`} accessibilityState={{checked:priority,disabled:busy || !selected}} disabled={busy || !selected} onPress={() => priorizar(l.linhaId)} style={{width:48,minHeight:48,alignItems:'center',justifyContent:'center',opacity:selected ? 1 : .35}}><Star size={20} color={priority ? destaque : cores.textoSecundario} fill={priority ? '#FFC107' : 'transparent'}/></Pressable>
                  {iconButton(`Sentidos da linha ${l.codigo}`,expanded ? ChevronDown : ChevronRight,() => alternarExpansao(l))}
                </View>
                {expanded && (linhasCarregando[l.linhaId] && !opcoes.some(c => c.linhaId === l.linhaId)
                  ? <View accessibilityLabel="Carregando sentidos da linha" style={{paddingLeft:32,paddingBottom:4}}>
                    {[0,1].map(i => <View key={i} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8}}>
                      {bloco({width:18,height:18,borderRadius:9})}
                      {bloco({width:i ? '42%' : '34%',height:12,borderRadius:5})}
                    </View>)}
                  </View>
                  : <View style={{paddingLeft:32,paddingBottom:4}}>{opcoes.filter(c => c.linhaId === l.linhaId).filter((c,i,a) => a.findIndex(v => v.sentidoId === c.sentidoId) === i).map(c => {const checked = draft.configuracao.contextos.some(v => v.linhaId === c.linhaId && v.sentidoId === c.sentidoId);return <Pressable key={c.sentidoId} accessibilityRole="checkbox" accessibilityLabel={`Sentido ${c.destino?.split('::')[0].trim()}`} accessibilityState={{checked,disabled:busy}} disabled={busy} onPress={() => selecionarContexto(c.linhaId,c.sentidoId)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8}}><View style={{width:18,height:18,borderRadius:9,borderWidth:1,borderColor:checked ? '#FFC107' : cores.borda,backgroundColor:checked ? '#FFC107' : 'transparent',justifyContent:'center',alignItems:'center'}}>{checked && <Check size={12} color="#302600"/>}</View><Text style={{...muted,flex:1,color:checked ? cores.textoPrimario : cores.textoSecundario}}>{c.destino?.split('::')[0].trim()}</Text></Pressable>;})}</View>)}
              </View>;})}
              {ordered.length > 3 && <Pressable accessibilityRole="button" accessibilityLabel={todas ? 'Recolher linhas' : `Ver todas as linhas (${ordered.length})`} accessibilityState={{expanded:todas,disabled:busy}} disabled={busy} onPress={() => {transition();mostrarTodas(!todas);}} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{marginTop:10,minHeight:48,borderRadius:14,backgroundColor:cores.fundoSecundario,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,opacity:busy ? .5 : 1}}>{todas ? <ChevronDown size={18} color={cores.textoPrimario}/> : <Plus size={18} color={cores.textoPrimario}/>}<Text style={{...txt,fontSize:14,fontWeight:'700'}}>{todas ? 'Recolher linhas' : `Ver todas as linhas (${ordered.length})`}</Text></Pressable>}
              <Text style={{...muted,fontSize:11,marginTop:8}}>★ Marque suas linhas prioritárias. Sua seleção no mapa permanece igual.</Text>
            </View>
            <View style={{...surface,padding:16,flexDirection:'row',alignItems:'center',gap:12}}><View style={{flex:1,gap:3}}><Text style={{...txt,fontWeight:'800'}}>Avisar antes</Text><Text style={muted}>Antecedência da chegada</Text></View><View style={{flexDirection:'row',alignItems:'center',borderRadius:999,backgroundColor:cores.fundoSecundario,paddingHorizontal:4}}>{iconButton('Diminuir antecedência',Minus,() => editar({...draft,configuracao:{...draft.configuracao,antecedenciaMinutos:draft.configuracao.antecedenciaMinutos-1}}),cores.textoPrimario,busy || draft.configuracao.antecedenciaMinutos <= 2)}<Text style={{...txt,fontWeight:'800',minWidth:36,textAlign:'center'}}>{draft.configuracao.antecedenciaMinutos}<Text style={{...muted,fontSize:11}}> min</Text></Text>{iconButton('Aumentar antecedência',Plus,() => editar({...draft,configuracao:{...draft.configuracao,antecedenciaMinutos:draft.configuracao.antecedenciaMinutos+1}}),cores.textoPrimario,busy || draft.configuracao.antecedenciaMinutos >= 15)}</View></View>
            {lista.some(p => conflitoVisual(draft,p)) && <Text accessibilityRole="alert" style={{color:cores.perigo,lineHeight:20}}>Este horário pode conflitar com outra programação. Cada programação ocupa uma hora.</Text>}
            {!!draft.id && <View style={{...surface,padding:8,gap:2}}>
              {draft.estado === 'ativa' || draft.estado === 'pausada' ? <Pressable accessibilityRole="button" accessibilityLabel={draft.estado === 'ativa' ? 'Desativar programação' : 'Ativar programação'} accessibilityState={{disabled:busy}} disabled={busy} onPress={() => {
                // Ativar/desativar dentro da edicao nao fecha a tela: o
                // estado muda no lugar e sair e so pelo voltar ou salvar.
                // Edicoes nao salvas ficam no rascunho, nao vao junto.
                const original = lista.find(p => p.id === draft.id) ?? draft;
                const ativar = draft.estado !== 'ativa';
                editar({ ...draft, estado: ativar ? 'ativa' : 'pausada' });
                void alternarEstado(original, ativar).then(ok => {
                  if (!ok) editar(atual => atual?.id === draft.id ? { ...atual, estado: original.estado } : atual);
                });
              }} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{minHeight:52,borderRadius:14,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:12,opacity:busy ? .45 : 1}}>
                <Power size={20} color={cores.textoSecundario} />
                <Text style={{...txt,fontWeight:'700'}}>{draft.estado === 'ativa' ? 'Desativar programação' : 'Ativar programação'}</Text>
              </Pressable> : <View style={{minHeight:52,borderRadius:14,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:12,opacity:.6}}>
                <Power size={20} color={cores.textoSecundario} />
                <Text style={{...txt,fontWeight:'700'}}>{draft.estado === 'erro' ? 'Programação com erro' : 'Programação encerrada'}</Text>
              </View>}
              <View style={{height:1,backgroundColor:cores.bordaSuave,marginHorizontal:12}} />
              <Pressable accessibilityRole="button" accessibilityLabel="Excluir programação" accessibilityState={{disabled:busy}} disabled={busy} onPress={() => confirmar(lista.find(p => p.id === draft.id) ?? draft)} android_ripple={{color:'rgba(128,128,128,.15)'}} style={{minHeight:52,borderRadius:14,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:12,opacity:busy ? .45 : 1}}>
                <Trash2 size={20} color={cores.perigo} />
                <Text style={{...txt,fontWeight:'700',color:cores.perigo}}>Excluir programação</Text>
              </Pressable>
            </View>}
          </>}
          {!draft && <RadarAvisosPorVoz tutorialScrollRef={rolagem} />}
          <View style={{paddingHorizontal:4,gap:6}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:6}}><BellRing size={15} color={push === 'pronto' ? destaque : cores.textoSecundario}/><Text accessibilityLiveRegion="polite" style={muted}>{push === 'pronto' ? 'Notificações prontas' : push === 'pendente' ? 'Aguardando confirmação neste aparelho' : 'Prepare as notificações para seu Radar'}</Text></View>
            {push !== 'pronto' && <>{push === 'pendente' && <Text style={{...muted,fontSize:12}}>Mantenha o aplicativo aberto para concluir.</Text>}{action(push === 'pendente' ? 'Verificar confirmação' : 'Ativar notificações',BellRing,() => void executar(prepararPush))}</>}
          </View>
          {!draft && rodape}
        </ScrollView>
        {!draft && <TutorialTarget kind="chapter7" enabled={tutorial.step === 'scheduledHow'}><View style={{paddingHorizontal:20,paddingTop:12,paddingBottom:recuoNavBar + 12,borderTopWidth:1,borderColor:cores.bordaSuave,backgroundColor:cores.fundoPainel,gap:10}}>{!entrada.paradaAberta
          ? <><Text style={{...muted,textAlign:'center'}}>Para criar, escolha primeiro a parada que você quer acompanhar.</Text>{primary('Escolher parada no mapa',escolherParada)}</>
          : primary('Nova programação',novo)}</View></TutorialTarget>}
        {draft && <TutorialTarget kind="chapter7" enabled={tutorial.step === 'scheduledHow'}><View style={{gap:8,paddingHorizontal:20,paddingTop:12,paddingBottom:recuoNavBar + 12,borderTopWidth:1,borderColor:cores.bordaSuave,backgroundColor:cores.fundoPainel}}>{!!erro && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:cores.perigo,fontSize:13,lineHeight:18}}>{erro}</Text>}{primary('Salvar programação',() => void salvar())}</View></TutorialTarget>}
        {draft && <SeletorHorario visivel={seletor === 'hora'} horaLocal={draft.horaLocal} onCancelar={() => abrirSeletor(null)} onConfirmar={horaLocal => {editar({...draft,horaLocal});abrirSeletor(null);}} />}
        {draft && <SeletorData visivel={seletor === 'data'} dataLocal={draft.dataLocal} onCancelar={() => abrirSeletor(null)} onConfirmar={dataLocal => {editar({...draft,dataLocal});abrirSeletor(null);}} />}
        {!!toast && <View pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{position:'absolute',left:20,right:20,bottom:recuoNavBar + 92,zIndex:999,elevation:24,minHeight:52,paddingHorizontal:16,paddingVertical:14,borderRadius:16,backgroundColor:toast.tipo === 'sucesso' ? cores.sucesso : toast.tipo === 'neutro' ? (temaAtual === 'escuro' ? '#3A4048' : '#3C4043') : cores.perigo,shadowColor:cores.sombra,shadowOpacity:0.25,shadowRadius:10,shadowOffset:{width:0,height:4},flexDirection:'row',alignItems:'center',gap:8}}>{toast.tipo === 'sucesso' ? <Check size={20} color="#FFFFFF"/> : toast.icone === 'trash' ? <Trash2 size={20} color="#FFFFFF"/> : toast.icone === 'power' ? <Power size={20} color="#FFFFFF"/> : null}<Text style={{flex:1,color:'#FFFFFF',fontSize:14,fontWeight:'800',lineHeight:19}}>{toast.mensagem}</Text></View>}
      <Confirmacao visivel={confirmarEstrutural} titulo="Aplicar no acompanhamento atual?"
        descricao="Você trocou linha ou parada enquanto esta programação está rodando. Confirmando, a troca vale já para o acompanhamento atual; sem confirmar, nada é salvo."
        variante="aviso" confirmarTexto="Aplicar agora" cancelarTexto="Voltar"
        onCancelar={() => pedirConfirmacaoEstrutural(false)}
        onConfirmar={() => { pedirConfirmacaoEstrutural(false); void salvar(true); }}/>
      <Confirmacao visivel={!!excluir} titulo="Excluir programação?" descricao={excluir?.nome ?? ''} variante="destrutiva" confirmarTexto="Excluir" processando={false} onCancelar={() => confirmar(null)} onConfirmar={() => {if (excluir) excluirOtimista(excluir);}}/>
  </View>;
}
