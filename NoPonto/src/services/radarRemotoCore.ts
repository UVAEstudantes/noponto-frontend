import { diagnosticarRadar } from './radarRemotoDiagnostico';
import { interpretarRespostaAntecipar, notificarProgramacoesAlteradas, type ResultadoAntecipar } from './radarAvisoPrevio';
export interface ContextoRemoto { linhaId: string; sentidoId: string; padraoOperacionalId: string; padraoVersaoId: string }
export interface ConfiguracaoRemota {
  paradaId: string; contextos: ContextoRemoto[]; linhasSelecionadas: string[];
  linhasPrioritarias: string[]; antecedenciaMinutos: number;
}
export interface SessaoRemota extends ConfiguracaoRemota {
  sessaoId: string; instalacaoId: string; revisao: number; estado: string; expiraEm: string;
}
export type OperacaoRemota = 'reconciliar' | 'ativar' | 'atualizar' | 'confirmar' | 'encerrar';
export interface EstadoRemoto {
  modo: 'inativo' | 'pendente' | 'ativo' | 'indisponivel' | 'expirado';
  sessao: SessaoRemota | null; mensagem: string | null; solicitando: boolean;
  operacao: OperacaoRemota | null;
}
interface Registro { credencial: string; instalacaoId: string; credencialExpiraEm: string }
interface Pendente { enrollmentId: string; token: string; expires: number; nativeV1?: boolean }
export interface PortaRadarRemoto {
  request<T>(method: string, route: string, credential?: string, body?: unknown): Promise<T>;
  read(key: string): Promise<string | null>; write(key: string, value: string): Promise<void>; remove(key: string): Promise<void>;
  token(ask: boolean): Promise<string>; id(): string; now(): number; projectId: string; nativeV1?: boolean;
  // SHA-256 hex do token, igual ao fingerprint que o backend guarda:
  // compara sem expor o token e detecta enrollment divergente.
  fingerprint?(token: string): Promise<string>;
  clearNotifications(current?: SessaoRemota | null): Promise<void>;
  stopLocalSession?(sessionId: string | null): Promise<void>;
  // Notificacao local imediata da sessao recem-ativada, no mesmo id que
  // o push atualiza depois: ativar nao espera a primeira previsao.
  startLocalNotification?(session: SessaoRemota): Promise<void>;
}
export class ErroRadarRemoto extends Error { constructor(public status: number, public code = 'radar_indisponivel') { super(code); } }
const CREDENTIAL = 'radar.installation.v1', PENDING = 'radar.enrollment.v1', TOKEN = 'radar.token.v1';

/** Fila de comandos, sem polling de chegadas. Fonte de verdade e prazo são os do backend. */
export function criarRadarRemoto(port: PortaRadarRemoto) {
  let state: EstadoRemoto = { modo: 'inativo', sessao: null, mensagem: null, solicitando: false, operacao: null };
  let registration: Registro | null = null, queue = Promise.resolve<unknown>(undefined);
  const listeners = new Set<(s: EstadoRemoto) => void>();
  async function startLocalNotification(session: SessaoRemota) {
    if (!port.startLocalNotification) return;
    try { await port.startLocalNotification(session); }
    catch { diagnosticarRadar('sessao.notificacao-imediata', 'falha'); }
  }
  async function stopLocalSession(sessionId?: string | null) {
    if (!port.stopLocalSession) return;
    try { await port.stopLocalSession(sessionId ?? null); }
    catch { diagnosticarRadar('sessao.parada-local', 'falha'); }
  }
  const emit = (value: Partial<EstadoRemoto>) => {
    if (value.modo && value.modo !== state.modo) diagnosticarRadar('estado', value.modo);
    state = { ...state, ...value }; listeners.forEach(l => l(state));
  };
  async function credential(create = false) {
    registration ??= JSON.parse(await port.read(CREDENTIAL) ?? 'null') as Registro | null;
    if (!registration && create) {
      const fresh = await port.request<Registro>('POST', '/radar/instalacoes');
      await port.write(CREDENTIAL, JSON.stringify(fresh)); // nunca ativar antes de persistir
      registration = fresh;
    }
    if (!registration) return null;
    return registration.credencial;
  }
  async function authenticated<T>(method: string, route: string, body?: unknown) {
    const cred = await credential();
    if (!cred) throw new ErroRadarRemoto(401);
    try { return await port.request<T>(method, route, cred, body); }
    catch (e) {
      if (e instanceof ErroRadarRemoto && e.status === 401) {
        await stopLocalSession(state.sessao?.sessaoId);
        registration = null; pushConfirmado = false;
        await Promise.all([port.remove(CREDENTIAL), port.remove(PENDING), port.remove(TOKEN)]);
        emit({ sessao: null, modo: 'indisponivel' });
        await port.clearNotifications();
      }
      throw e;
    }
  }
  let pendingReconciliation: Promise<unknown> | undefined;
  function serial<T>(operacao: OperacaoRemota, fn: () => Promise<T>): Promise<T | undefined> {
    if (operacao === 'reconciliar' && pendingReconciliation === queue)
      return queue as Promise<T | undefined>;
    const work = queue.catch(() => {}).then(async () => {
      if (operacao === 'reconciliar' && pendingReconciliation === work) pendingReconciliation = undefined;
      emit({ solicitando: true, mensagem: null, operacao });
      diagnosticarRadar(`fila.${operacao}`, 'inicio');
      try { return await fn(); }
      catch (e) {
        diagnosticarRadar(`fila.${operacao}`, 'falha', e);
        if (e instanceof ErroRadarRemoto) diagnosticarRadar(`fila.${operacao}`, `status_${e.status}`);
        // Preserva o modo/sessão conhecidos: uma falha de rede ao salvar não
        // deve transformar uma sessão ativa em "pausada" nem apagar o alvo.
        emit({ mensagem: e instanceof ErroRadarRemoto && e.status === 403
          ? `Instalação de teste aguardando autorização: ${registration?.instalacaoId ?? ''}`
          : e instanceof ErroRadarRemoto && e.status === 401 ? 'Credencial revogada. Ative novamente para registrar este aparelho.'
          : e instanceof ErroRadarRemoto && e.code === 'permissao_negada' ? 'Permissão de notificações negada. Autorize nas configurações Android e tente novamente.'
          : e instanceof ErroRadarRemoto && e.status === 422 ? 'O contexto da parada mudou ou é incompatível. Atualize a seleção antes de tentar novamente.'
          : e instanceof ErroRadarRemoto && e.status === 429 ? 'Limite temporário do Radar. Aguarde um minuto antes de tentar novamente.'
          : 'Radar remoto indisponível. Confira a conexão e tente novamente. O modo local permanece suspenso.' });
      } finally { emit({ solicitando: false, operacao: null }); diagnosticarRadar(`fila.${operacao}`, 'fim'); }
    });
    queue = work;
    if (operacao === 'reconciliar') {
      pendingReconciliation = work;
      void work.finally(() => { if (pendingReconciliation === work) pendingReconciliation = undefined; });
    }
    return work;
  }
  function accept(session: SessaoRemota | null) {
    const active = session?.estado === 'ativa' && Date.parse(session.expiraEm) > port.now();
    if (!active && state.sessao?.sessaoId) void stopLocalSession(state.sessao.sessaoId);
    emit({ sessao: session, modo: active ? 'ativo' : session?.estado === 'expirada' || session?.estado === 'ativa' ? 'expirado' : 'inativo' });
  }
  async function enroll(ask: boolean, preserveSession = false) {
    const status = await authenticated<{ registered: boolean; possessionConfirmed: boolean; nativeV1?: boolean; tokenFingerprint?: string }>('GET', '/radar/instalacao/push');
    const token = await port.token(ask);
    // Token igual nao basta: enrollment criado por build sem a capability
    // nativa (ex.: dev client no mesmo pacote .dev) mantem o push legado
    // para sempre se a capability registrada divergir da deste build.
    // Backend antigo nao informa nativeV1; nesse caso o comportamento
    // anterior e preservado ate o deploy do campo.
    const capabilityDivergente = typeof status.nativeV1 === 'boolean'
      && status.nativeV1 !== !!port.nativeV1;
    // Reconciliacao na abertura: o marcador local nao e fonte de
    // verdade. Backend com outro token registrado (token rotacionado,
    // enrollment de outro build, registro restaurado) diverge mesmo
    // com o marcador local igual ao token atual, e o enrollment e
    // refeito. Backend ja com este token confirmado cura o marcador
    // local sem novo challenge, em vez de ficar em push_pendente.
    // Backend antigo nao manda tokenFingerprint: vale o criterio de
    // sempre ate o deploy do campo.
    let tokenDivergente = false;
    if (status.registered && status.tokenFingerprint && port.fingerprint) {
      const atual = await port.fingerprint(token).catch(() => '');
      if (atual && atual.toUpperCase() !== status.tokenFingerprint.toUpperCase()) {
        tokenDivergente = true;
        diagnosticarRadar('push.enrollment', 'token_divergente');
      } else if (atual && status.possessionConfirmed && !capabilityDivergente) {
        if (await port.read(TOKEN) !== token) await port.write(TOKEN, token);
        const pendente = JSON.parse(await port.read(PENDING) ?? 'null') as Pendente | null;
        if (pendente?.token === token) await port.remove(PENDING);
        return true;
      }
    }
    if (!capabilityDivergente && !tokenDivergente && status.registered && status.possessionConfirmed && await port.read(TOKEN) === token) return true;
    const old = JSON.parse(await port.read(PENDING) ?? 'null') as Pendente | null;
    if (old?.token === token && old.expires > port.now()
      && (old.nativeV1 === undefined || old.nativeV1 === !!port.nativeV1)) { if (!preserveSession) emit({ modo: 'pendente' }); return false; }
    const pending = { enrollmentId: port.id(), token, expires: port.now() + 120000, nativeV1: !!port.nativeV1 };
    await port.write(PENDING, JSON.stringify(pending));
    if (!preserveSession) emit({ modo: 'pendente', mensagem: 'Aguardando confirmação push neste aparelho. Mantenha o app aberto.' });
    await authenticated('POST', '/radar/instalacao/push/confirmacoes', {
      enrollmentId: pending.enrollmentId, projectId: port.projectId, expoPushToken: token,
      ...(port.nativeV1 ? { capabilities: ['native-v1'] } : {}),
    });
    return false;
  }
  let pushConfirmado = false;
  let desired: ConfiguracaoRemota | null = null;
  async function configure(config: ConfiguracaoRemota, allowActivation = false) {
    const current = await authenticated<SessaoRemota | null>('GET', '/radar/sessao');
    accept(current);
    const active = current?.estado === 'ativa' && Date.parse(current.expiraEm) > port.now();
    if (!active && !allowActivation) return;
    // O modo real (ativo/expirado) permanece visível; `solicitando` já informa
    // a operação em andamento. "pendente" é reservado ao enrollment push.
    await port.clearNotifications();
    try {
      const next = await authenticated<SessaoRemota>(active ? 'PUT' : 'POST', '/radar/sessao', {
        ...config, revisaoEsperada: active ? current.revisao : 0, ...(active ? { sessaoId: current.sessaoId } : {}),
      });
      accept(next); await port.clearNotifications(next);
      if (!active) await startLocalNotification(next);
    } catch (e) {
      if (!(e instanceof ErroRadarRemoto) || e.status !== 409) throw e;
      let latest = await authenticated<SessaoRemota | null>('GET', '/radar/sessao');
      accept(latest);
      if (!active && latest?.estado === 'ativa') {
        // A sessão ficou ativa entre o GET e o POST (reconexão/corrida). Em vez
        // de exigir que o usuário troque de parada para tentar de novo, aplica
        // a configuração desejada sobre a sessão que já existe.
        try {
          const next = await authenticated<SessaoRemota>('PUT', '/radar/sessao', {
            ...config, revisaoEsperada: latest.revisao, sessaoId: latest.sessaoId,
          });
          accept(next); await port.clearNotifications(next);
          await startLocalNotification(next); return;
        } catch (retry) {
          if (!(retry instanceof ErroRadarRemoto) || retry.status !== 409) throw retry;
          latest = await authenticated<SessaoRemota | null>('GET', '/radar/sessao');
          accept(latest);
        }
      }
      emit({ mensagem: 'A sessão mudou. Confira a configuração antes de salvar novamente.' });
    }
  }
  // Enrollment na mesma fila das demais operacoes: preparar programacoes
  // pede permissao e exige confirmacao; garantir push nao pede permissao
  // nem bloqueia quem chamou enquanto a prova nao chega.
  function enrollNaFila(ask: boolean, exigirConfirmacao: boolean) {
    const work = queue.catch(() => {}).then(async () => {
      await credential(true);
      pushConfirmado = false;
      pushConfirmado = await enroll(ask, true);
      if (exigirConfirmacao && !pushConfirmado) throw new ErroRadarRemoto(409, 'push_pendente');
      return pushConfirmado;
    });
    queue = work;
    return work;
  }
  return {
    prepararProgramacoes() {
      return enrollNaFila(true, true);
    },
    // Registra o enrollment de push sem depender de sessao manual ou
    // programacao ativa. Quem chama garante a permissao ja concedida:
    // aqui ela nunca e pedida. Retorna false enquanto a prova do push
    // nao foi confirmada; a confirmacao chega pelo listener do aparelho.
    garantirPush() {
      return enrollNaFila(false, false);
    },
    async requisitarProgramacoes<T>(method: string, suffix = '', body?: unknown): Promise<T> {
      await credential(true);
      const resultado = await authenticated<T>(method, '/radar/programacoes' + suffix, body);
      // Criar, editar, pausar ou excluir muda o proximo aviso previo: o
      // toast reavalia na hora em vez de esperar o timer da lista antiga.
      if (method !== 'GET') notificarProgramacoesAlteradas();
      return resultado;
    },
    // Lista sem criar instalacao: quem nunca usou o Radar nao ganha registro
    // so por abrir o app. Retorna null quando nao ha credencial neste aparelho.
    async listarProgramacoesExistentes<T>(): Promise<T | null> {
      if (!await credential()) return null;
      return authenticated<T>('GET', '/radar/programacoes');
    },
    // Pula somente a ocorrencia identificada, sem pausar a recorrencia. O
    // instante evita que uma acao atrasada silencie a ocorrencia seguinte.
    async pularOcorrenciaProgramacao(
      programacaoId: string,
      ocorrenciaUtc?: string | null,
    ): Promise<{ pulada: boolean }> {
      if (!ocorrenciaUtc) return { pulada: false };
      if (!await credential()) throw new ErroRadarRemoto(401);
      return authenticated(
        'POST',
        `/radar/programacoes/${encodeURIComponent(programacaoId)}/pular-ocorrencia`,
        { ocorrenciaUtc },
      );
    },
    // Antecipa somente a ocorrencia identificada: o radar comeca agora e
    // dura 1 hora mais o extra ate o fim normal; a recorrencia nao muda.
    // O backend responde 200 com status explicito: so ativada e
    // ja_ativada sao sucesso (ver interpretarRespostaAntecipar, que
    // tambem tolera o formato antigo sem status).
    async anteciparOcorrenciaProgramacao(
      programacaoId: string,
      ocorrenciaUtc?: string | null,
    ): Promise<ResultadoAntecipar> {
      if (!ocorrenciaUtc) return interpretarRespostaAntecipar(null);
      if (!await credential()) throw new ErroRadarRemoto(401);
      const resultado = interpretarRespostaAntecipar(await authenticated(
        'POST',
        `/radar/programacoes/${encodeURIComponent(programacaoId)}/antecipar-ocorrencia`,
        { ocorrenciaUtc },
      ));
      if (resultado.antecipada) {
        notificarProgramacoesAlteradas();
        // Antecipar tambem e ativar: a notificacao chega na hora e o
        // push atualiza o mesmo id com as previsoes.
        const sessao = await authenticated<SessaoRemota | null>('GET', '/radar/sessao')
          .catch(() => null);
        if (sessao && sessao.sessaoId === resultado.sessaoId
          && sessao.estado === 'ativa' && Date.parse(sessao.expiraEm) > port.now()) {
          accept(sessao);
          await startLocalNotification(sessao);
        }
      }
      return resultado;
    },
    get pushConfirmado() { return pushConfirmado; },
    get estado() { return state; },
    assinar(fn: (s: EstadoRemoto) => void) { listeners.add(fn); fn(state); return () => { listeners.delete(fn); }; },
    reconciliar: () => serial('reconciliar', async () => {
      if (!await credential()) { emit({ modo: 'inativo' }); return; }
      const meta = await authenticated<{ credencialExpiraEm: string }>('GET', '/radar/instalacao');
      if (Date.parse(meta.credencialExpiraEm) - port.now() <= 30 * 86400000)
        await authenticated('POST', '/radar/instalacao/renovar');
      accept(await authenticated<SessaoRemota | null>('GET', '/radar/sessao'));
      await port.clearNotifications(state.sessao);
      if (state.modo === 'ativo') await enroll(false);
    }),
    ativar: (config: ConfiguracaoRemota) => serial('ativar', async () => {
      desired = config;
      await credential(true);
      if (await enroll(true)) { desired = null; await configure(config, true); }
    }),
    atualizar: (config: ConfiguracaoRemota) => serial('atualizar', async () => {
      if (state.sessao?.estado !== 'ativa' || Date.parse(state.sessao.expiraEm) <= port.now()) return;
      await configure(config); // nunca renova sessão expirada como efeito de preferências
    }),
    confirmar: (data: Record<string, unknown>) => serial('confirmar', async () => {
      const p = JSON.parse(await port.read(PENDING) ?? 'null') as Pendente | null;
      if (!p || p.expires <= port.now() || data.mode !== 'radar-enrollment' || data.projectId !== port.projectId
        || data.enrollmentId !== p.enrollmentId || typeof data.proof !== 'string' || !/^[A-F0-9]{64}$/.test(data.proof)) {
        diagnosticarRadar('push.prova', 'ignorada_por_validacao'); return;
      }
      diagnosticarRadar('push.prova', 'valida');
      await authenticated('POST', '/radar/instalacao/push/confirmar', { enrollmentId: p.enrollmentId, proof: data.proof });
      await port.write(TOKEN, p.token); await port.remove(PENDING);
      pushConfirmado = true;
      const config = desired; desired = null;
      if (config) await configure(config, true);
      else accept(await authenticated<SessaoRemota | null>('GET', '/radar/sessao'));
    }),
    encerrar: () => serial('encerrar', async () => {
      desired = null; await port.remove(PENDING);
      if (await credential()) {
        const session = await authenticated<SessaoRemota | null>('GET', '/radar/sessao');
        if (session) await authenticated('DELETE', `/radar/sessao/${session.sessaoId}`);
      }
      await stopLocalSession(state.sessao?.sessaoId);
      await port.clearNotifications(); emit({ modo: 'inativo', sessao: null });
    }),
    expirar() {
      if (state.sessao?.estado === 'ativa' && Date.parse(state.sessao.expiraEm) <= port.now()) {
        void stopLocalSession(state.sessao.sessaoId);
        emit({ modo: 'expirado' });
      }
    },
    async autorizarNotificacao(data: Record<string, unknown>) {
      if (data.mode !== 'remote-radar' || typeof data.sessionId !== 'string'
        || !Number.isFinite(Date.parse(String(data.validUntil)))
        || Date.parse(String(data.validUntil)) <= port.now() || !await credential()) return false;
      try {
        const current = await authenticated<SessaoRemota | null>('GET', '/radar/sessao');
        if (!current || current.sessaoId !== data.sessionId || current.revisao !== data.revision
          || current.estado !== 'ativa' || Date.parse(current.expiraEm) <= port.now()) return false;
        accept(current);
        return true;
      } catch { return false; }
    },
    permite(data: Record<string, unknown>) {
      const current = state.sessao;
      return current != null && data.mode === 'remote-radar' && state.modo === 'ativo' && current.sessaoId === data.sessionId
        && current.revisao === data.revision && Date.parse(String(data.validUntil)) > port.now()
        && Date.parse(current.expiraEm) > port.now();
    },
  };
}
