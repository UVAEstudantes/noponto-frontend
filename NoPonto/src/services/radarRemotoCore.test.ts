import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRadarRemoto, ErroRadarRemoto, type ConfiguracaoRemota, type PortaRadarRemoto, type SessaoRemota } from './radarRemotoCore';

const config: ConfiguracaoRemota = { paradaId: 'stop', contextos: [{ linhaId: '884', sentidoId: 'ida', padraoOperacionalId: 'op', padraoVersaoId: 'v' }],
  linhasSelecionadas: ['884'], linhasPrioritarias: [], antecedenciaMinutos: 10 };
function fixture() {
  const secure = new Map<string, string>();
  const calls: { method: string; route: string; body?: any }[] = [];
  let now = Date.parse('2026-11-06T12:00:00Z'), current: SessaoRemota | null = null, confirmed = false;
  let error: number | null = null, token = 'ExpoPushToken[synthetic]', removed = 0, registrations = 0, serial = 0;
  let conflictOnActivate = false;
  let programacoes: { estado: string }[] = [];
  let credencialPerdida = false, tokenErro: string | null = null;
  let nativeV1 = false, statusNativeV1: boolean | undefined, pendingNativeV1 = false;
  const pedidosToken: boolean[] = [];
  const stoppedLocally: (string | null)[] = [];
  const port: PortaRadarRemoto = {
    projectId: 'project', get nativeV1() { return nativeV1; },
    id: () => `enrollment-${++serial}`, now: () => now,
    read: async k => secure.get(k) ?? null, write: async (k, v) => { secure.set(k, v); }, remove: async k => { secure.delete(k); },
    token: async (ask: boolean) => { pedidosToken.push(ask); if (tokenErro) throw new ErroRadarRemoto(0, tokenErro); return token; },
    clearNotifications: async () => { removed++; },
    stopLocalSession: async sessionId => { stoppedLocally.push(sessionId); },
    async request<T>(method: string, route: string, credential?: string, body?: unknown): Promise<T> {
      calls.push({ method, route, body });
      if (method === 'POST' && route === '/radar/instalacoes') {
        registrations++; credencialPerdida = false;
        return { credencial: 'owner.secret', instalacaoId: 'owner', credencialExpiraEm: new Date(now + 180 * 86400000).toISOString() } as T;
      }
      assert.equal(credential, 'owner.secret');
      assert.equal(secure.has('radar.installation.v1'), true);
      if (credencialPerdida) throw new ErroRadarRemoto(401);
      if (error) throw new ErroRadarRemoto(error);
      if (route === '/radar/instalacao') return { credencialExpiraEm: new Date(now + 180 * 86400000).toISOString() } as T;
      if (route === '/radar/instalacao/push') return { registered: confirmed, possessionConfirmed: confirmed, nativeV1: statusNativeV1 } as T;
      if (route.endsWith('/confirmar')) { confirmed = true; statusNativeV1 = pendingNativeV1; return {} as T; }
      if (route.endsWith('/confirmacoes')) { assert.ok(secure.has('radar.enrollment.v1'));
        pendingNativeV1 = ((body as any)?.capabilities ?? []).includes('native-v1'); return {} as T; }
      if (route === '/radar/programacoes' && method === 'GET') return programacoes as T;
      if (route.startsWith('/radar/programacoes')) {
        const ativa = (body as any)?.ativa === true;
        return { estado: ativa ? 'ativa' : 'pausada' } as T;
      }
      if (route === '/radar/sessao' && method === 'GET') return current as T;
      if (route === '/radar/sessao') {
        const data = body as any;
        if (method === 'POST' && conflictOnActivate) {
          conflictOnActivate = false;
          current = { ...data, sessaoId: 'raced-session', instalacaoId: 'owner', revisao: 4,
            estado: 'ativa', expiraEm: new Date(now + 3600000).toISOString() };
          throw new ErroRadarRemoto(409, 'sessao_ja_ativa');
        }
        if (method === 'PUT') assert.equal(data.revisaoEsperada, current?.revisao);
        current = { ...data, sessaoId: current?.estado === 'ativa' ? current.sessaoId : `session-${serial}`,
          instalacaoId: 'owner', revisao: method === 'PUT' ? (current?.revisao ?? 0) + 1 : 1,
          estado: 'ativa', expiraEm: method === 'PUT' ? current!.expiraEm : new Date(now + 3600000).toISOString() };
        return current as T;
      }
      if (method === 'DELETE') { current = null; return null as T; }
      throw new Error('Unexpected route');
    },
  };
  const client = criarRadarRemoto(port);
  const proof = () => ({ mode: 'radar-enrollment', projectId: 'project',
    enrollmentId: JSON.parse(secure.get('radar.enrollment.v1')!).enrollmentId, proof: 'A'.repeat(64) });
  return { port, client, secure, calls, proof, get current() { return current; }, get registrations() { return registrations; },
    get removed() { return removed; }, set error(v: number | null) { error = v; }, set token(v: string) { token = v; },
    set conflictOnActivate(v: boolean) { conflictOnActivate = v; },
    set programacoes(v: { estado: string }[]) { programacoes = v; },
    set pushRegistrado(v: boolean) { confirmed = v; },
    set credencialPerdida(v: boolean) { credencialPerdida = v; },
    set tokenErro(v: string | null) { tokenErro = v; },
    set nativeV1(v: boolean) { nativeV1 = v; },
    set statusNativeV1(v: boolean | undefined) { statusNativeV1 = v; },
    pedidosToken,
    advance(ms: number) { now += ms; }, restarted: () => criarRadarRemoto(port), stoppedLocally,
  };
}

test('remoto persiste credencial e enrollment antes de enviar e so ativa apos prova do proprio dispositivo', async () => {
  const f = fixture(); await f.client.ativar(config);
  assert.equal(f.client.estado.modo, 'pendente'); assert.equal(f.current, null);
  const p = f.proof();
  await f.client.confirmar({ ...p, enrollmentId: 'unsolicited' });
  await f.client.confirmar({ ...p, projectId: 'other' });
  assert.equal(f.calls.filter(c => c.route.endsWith('/confirmar')).length, 0);
  await f.client.confirmar(p);
  const activated = f.client.estado.sessao;
  assert.ok(activated);
  assert.equal(f.client.estado.modo, 'ativo'); assert.equal(activated.revisao, 1);
  assert.equal(activated.antecedenciaMinutos, 10); assert.ok(f.removed > 0);
  await f.client.confirmar(p);
  assert.equal(f.calls.filter(c => c.route.endsWith('/confirmar')).length, 1);
});

test('remoto recupera sessao no reinicio sem nova ativacao nem polling de eventos', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  const before = f.calls.filter(c => c.method === 'POST' && c.route === '/radar/sessao').length;
  const recovered = f.restarted(); await recovered.reconciliar();
  assert.equal(recovered.estado.modo, 'ativo'); assert.equal(recovered.estado.sessao?.sessaoId, f.current?.sessaoId);
  assert.equal(f.registrations, 1);
  assert.equal(f.calls.filter(c => c.method === 'POST' && c.route === '/radar/sessao').length, before);
  assert.equal(f.calls.some(c => c.route.includes('eventos')), false);
});

test('remoto reconfigura parada linhas e prioridades com revisao preservando expiracao', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  const expires = f.current!.expiraEm, id = f.current!.sessaoId;
  await f.client.atualizar({ ...config, paradaId: 'new-stop', linhasSelecionadas: ['838', '855', '884'], linhasPrioritarias: ['838', '855'] });
  assert.equal(f.current!.sessaoId, id); assert.equal(f.current!.revisao, 2); assert.equal(f.current!.expiraEm, expires);
  assert.equal(f.current!.paradaId, 'new-stop'); assert.deepEqual(f.current!.linhasPrioritarias, ['838', '855']);
});

test('remoto expira em uma hora e exige ativacao intencional para renovar', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  f.advance(3600000); f.client.expirar(); assert.equal(f.client.estado.modo, 'expirado');
  const count = f.calls.length; await f.client.atualizar({ ...config, antecedenciaMinutos: 15 });
  assert.equal(f.calls.length, count);
  await f.client.reconciliar(); assert.equal(f.client.estado.modo, 'expirado');
  assert.equal(f.calls.filter(c => c.method === 'POST' && c.route === '/radar/sessao').length, 1);
  await f.client.ativar(config);
  assert.equal(f.calls.filter(c => c.method === 'POST' && c.route === '/radar/sessao').length, 2);
});

test('remoto token alterado exige nova confirmacao e nao confunde token com posse', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  f.token = 'ExpoPushToken[replacement]'; await f.client.reconciliar();
  assert.equal(f.client.estado.modo, 'pendente');
  assert.equal(f.calls.filter(c => c.route.endsWith('/confirmar')).length, 1);
  await f.client.confirmar(f.proof()); assert.equal(f.client.estado.modo, 'ativo');
  assert.equal(f.calls.filter(c => c.route.endsWith('/confirmar')).length, 2);
});

test('remoto credencial revogada limpa armazenamento e nao registra novamente em recuperacao', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof()); f.error = 401;
  await f.client.reconciliar(); assert.equal(f.client.estado.modo, 'indisponivel');
  assert.equal(f.secure.has('radar.installation.v1'), false); assert.equal(f.secure.has('radar.token.v1'), false);
  assert.equal(f.client.estado.sessao, null); assert.match(f.client.estado.mensagem!, /revogada/);
  f.error = null; await f.client.reconciliar(); assert.equal(f.registrations, 1);
});

test('remoto conexao perdida preserva sessao ativa e recupera sem reativar nem duplicar local', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof()); f.error = 503;
  await f.client.reconciliar();
  assert.equal(f.client.estado.modo, 'ativo'); assert.ok(f.client.estado.sessao);
  assert.equal(f.client.estado.solicitando, false); assert.equal(f.client.estado.operacao, null);
  assert.equal(f.secure.has('radar.installation.v1'), true); assert.match(f.client.estado.mensagem!, /local permanece suspenso/);
  f.error = null; await f.client.reconciliar(); assert.equal(f.client.estado.modo, 'ativo');
  assert.equal(f.client.estado.mensagem, null); assert.equal(f.registrations, 1);
});

test('remoto reconfiguracao ativa nao oscila para pendente e informa a operacao', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  const vistos: { modo: string; solicitando: boolean; operacao: string | null }[] = [];
  f.client.assinar(s => vistos.push({ modo: s.modo, solicitando: s.solicitando, operacao: s.operacao }));
  await f.client.atualizar({ ...config, antecedenciaMinutos: 15 });
  assert.equal(vistos.some(v => v.modo === 'pendente'), false);
  assert.ok(vistos.some(v => v.solicitando && v.operacao === 'atualizar'));
  assert.deepEqual(vistos.at(-1), { modo: 'ativo', solicitando: false, operacao: null });
  assert.equal(f.current!.antecedenciaMinutos, 15);
});

test('remoto falha ao salvar preserva sessao ativa e permite tentar novamente', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  const sessao = f.current!.sessaoId, revisao = f.current!.revisao;
  f.error = 503; await f.client.atualizar({ ...config, antecedenciaMinutos: 15 });
  assert.equal(f.client.estado.modo, 'ativo'); assert.equal(f.client.estado.sessao?.sessaoId, sessao);
  assert.equal(f.client.estado.sessao?.revisao, revisao); assert.match(f.client.estado.mensagem!, /local permanece suspenso/);
  assert.equal(f.client.estado.solicitando, false); assert.equal(f.client.estado.operacao, null);
  f.error = null; await f.client.atualizar({ ...config, antecedenciaMinutos: 15 });
  assert.equal(f.client.estado.modo, 'ativo'); assert.equal(f.client.estado.mensagem, null);
  assert.equal(f.current!.antecedenciaMinutos, 15); assert.equal(f.current!.revisao, revisao + 1);
});

test('remoto falha ao reativar mantem expiracao visivel e a tentativa seguinte renova', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  f.advance(3600000); f.client.expirar();
  f.error = 503; await f.client.ativar(config);
  assert.equal(f.client.estado.modo, 'expirado'); assert.ok(f.client.estado.sessao);
  assert.match(f.client.estado.mensagem!, /local permanece suspenso/);
  assert.equal(f.client.estado.solicitando, false); assert.equal(f.client.estado.operacao, null);
  f.error = null; await f.client.ativar(config);
  assert.equal(f.client.estado.modo, 'ativo');
  assert.equal(f.calls.filter(c => c.method === 'POST' && c.route === '/radar/sessao').length, 2);
});

test('remoto ativacao concorrente aplica configuracao na sessao que ficou ativa', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  f.advance(3600000); f.client.expirar(); f.conflictOnActivate = true;
  await f.client.ativar({ ...config, paradaId: 'raced-stop', antecedenciaMinutos: 15 });
  assert.equal(f.client.estado.modo, 'ativo'); assert.equal(f.client.estado.mensagem, null);
  assert.equal(f.client.estado.sessao?.sessaoId, 'raced-session');
  assert.equal(f.current!.paradaId, 'raced-stop'); assert.equal(f.current!.antecedenciaMinutos, 15);
  assert.equal(f.calls.filter(c => c.method === 'PUT' && c.route === '/radar/sessao').length, 1);
});

test('remoto encerramento impede prova tardia e filtra notificacoes vencidas ou de outra revisao', async () => {
  const f = fixture(); await f.client.ativar(config); const pending = f.proof(); await f.client.encerrar();
  await f.client.confirmar(pending); assert.equal(f.current, null); assert.equal(f.client.estado.modo, 'inativo');
  await f.client.ativar(config); await f.client.confirmar(f.proof());
  const data = { mode: 'remote-radar', sessionId: f.current!.sessaoId, revision: 1, validUntil: '2026-11-06T12:00:30Z' };
  assert.equal(f.client.permite(data), true); assert.equal(f.client.permite({ ...data, revision: 2 }), false);
  assert.equal(f.client.permite({ ...data, sessionId: 'other' }), false);
  f.advance(30000); assert.equal(f.client.permite(data), false);
  await f.client.encerrar(); assert.equal(f.client.permite(data), false);
});

test('encerrar invalida a sessao Kotlin local e encerra a sessao remota', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  const sessionId = f.current!.sessaoId;
  await f.client.encerrar();
  assert.deepEqual(f.stoppedLocally.filter((id): id is string => id !== null), [sessionId]);
  assert.equal(f.current, null);
});

test('remoto nao confirma challenge vencido ou malformado e informa allowlist', async () => {
  const f = fixture(); await f.client.ativar(config); const proof = f.proof();
  await f.client.confirmar({ ...proof, proof: 'short' }); assert.equal(f.current, null);
  f.advance(120000); await f.client.confirmar(proof); assert.equal(f.current, null);
  assert.equal(f.calls.filter(c => c.route.endsWith('/confirmar')).length, 0);
  f.error = 403; await f.client.ativar(config); assert.match(f.client.estado.mensagem!, /owner/);
});

test('reconciliações simultâneas compartilham leitura mas mutações criam nova fronteira', async () => {
  const f = fixture(); await f.client.ativar(config); await f.client.confirmar(f.proof());
  f.calls.length = 0;
  await Promise.all([f.client.reconciliar(), f.client.reconciliar(), f.client.reconciliar()]);
  assert.equal(f.calls.filter(c => c.route === '/radar/sessao' && c.method === 'GET').length, 1);
  f.calls.length = 0;
  await Promise.all([f.client.reconciliar(), f.client.atualizar(config), f.client.reconciliar()]);
  assert.equal(f.calls.filter(c => c.route === '/radar/sessao' && c.method === 'GET').length, 3);
  assert.equal(f.calls.filter(c => c.method === 'PUT').length, 1);
});

test('preparar programacoes confirma push sem criar ou alterar sessao manual', async () => {
  const f = fixture();
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  assert.equal(f.current, null);
  assert.equal(f.client.pushConfirmado, false);
  assert.equal(f.registrations, 1);
  await f.client.confirmar(f.proof());
  assert.equal(f.client.pushConfirmado, true);
  await f.client.prepararProgramacoes();
  assert.equal(f.calls.some(c => c.route === '/radar/sessao' && c.method !== 'GET'), false);
  await f.client.ativar(config);
  const before = f.client.estado.sessao;
  const removed = f.removed;
  await f.client.prepararProgramacoes();
  assert.deepEqual(f.client.estado.sessao, before);
  assert.equal(f.removed, removed);
});
test('push desconhecido so e autorizado apos conferir sessao autenticada do servidor', async () => {
 const f = fixture();
 await f.client.ativar(config); await f.client.confirmar(f.proof());
 const session = f.current!;
 const restarted = f.restarted();
 const data = {mode:'remote-radar',sessionId:session.sessaoId,revision:session.revisao,validUntil:session.expiraEm};
 assert.equal(restarted.permite(data),false);
 assert.equal(await restarted.autorizarNotificacao({...data,sessionId:'desconhecida'}),false);
 assert.equal(await restarted.autorizarNotificacao({...data,validUntil:'invalido'}),false);
 assert.equal(await restarted.autorizarNotificacao(data),true);
 assert.equal(restarted.permite(data),true);
});

test('marcador local acompanha programacoes ativas nas requisicoes existentes', async () => {
  const f = fixture();
  const marcador = () => f.secure.get('radar.programacoes-ativas.v1');
  f.programacoes = [{ estado: 'pausada' }];
  await f.client.requisitarProgramacoes('GET');
  assert.equal(marcador(), '0');
  f.programacoes = [{ estado: 'pausada' }, { estado: 'ativa' }];
  await f.client.requisitarProgramacoes('GET');
  assert.equal(marcador(), '1');
  // Pausar uma nao apaga o marcador sem a listagem completa.
  await f.client.requisitarProgramacoes('PUT', '/id', { ativa: false });
  assert.equal(marcador(), '1');
  f.programacoes = [];
  await f.client.requisitarProgramacoes('GET');
  assert.equal(marcador(), '0');
  // Salvar ativa marca na hora, mesmo se o app fechar antes de listar.
  await f.client.requisitarProgramacoes('POST', '', { ativa: true });
  assert.equal(marcador(), '1');
});

test('revalidacao ao abrir renova enrollment vencido sem pedir permissao', async () => {
  const f = fixture();
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  await f.client.confirmar(f.proof());
  f.programacoes = [{ estado: 'ativa' }];
  await f.client.requisitarProgramacoes('GET');
  // Token venceu no servidor enquanto o app ficou fechado.
  f.pushRegistrado = false;
  const confirmacoes = () => f.calls.filter(c => c.route.endsWith('/confirmacoes')).length;
  const antes = confirmacoes();
  const reaberto = f.restarted();
  await reaberto.revalidarProgramacoesAoAbrir();
  assert.equal(confirmacoes(), antes + 1);
  assert.equal(f.pedidosToken.at(-1), false);
  assert.equal(reaberto.pushConfirmado, false);
  await reaberto.confirmar(f.proof());
  assert.equal(reaberto.pushConfirmado, true);
  // Ja confirmado e registrado: revalidar de novo nao pede nova confirmacao.
  await reaberto.revalidarProgramacoesAoAbrir();
  assert.equal(confirmacoes(), antes + 1);
  assert.equal(reaberto.pushConfirmado, true);
});

test('revalidacao sem marcador descobre programacao antiga uma unica vez', async () => {
  const f = fixture();
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  await f.client.confirmar(f.proof());
  f.programacoes = [{ estado: 'ativa' }];
  f.pushRegistrado = false;
  const reaberto = f.restarted();
  await reaberto.revalidarProgramacoesAoAbrir();
  assert.equal(f.secure.get('radar.programacoes-ativas.v1'), '1');
  assert.equal(f.calls.filter(c => c.route === '/radar/programacoes' && c.method === 'GET').length, 1);
  assert.equal(f.pedidosToken.at(-1), false);
  await reaberto.confirmar(f.proof());
  assert.equal(reaberto.pushConfirmado, true);
});

test('revalidacao nao cria instalacao nem consulta lista sem programacao', async () => {
  const f = fixture();
  await f.client.revalidarProgramacoesAoAbrir();
  assert.equal(f.registrations, 0);
  assert.equal(f.calls.length, 0);
  // Com credencial mas sem programacao ativa, grava marcador zero e para.
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  await f.client.confirmar(f.proof());
  f.programacoes = [{ estado: 'pausada' }];
  const reaberto = f.restarted();
  await reaberto.revalidarProgramacoesAoAbrir();
  assert.equal(f.secure.get('radar.programacoes-ativas.v1'), '0');
  const chamadas = f.calls.length;
  await f.restarted().revalidarProgramacoesAoAbrir();
  assert.equal(f.calls.length, chamadas);
});

test('revalidacao revincula apos credencial perdida no servidor', async () => {
  const f = fixture();
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  await f.client.confirmar(f.proof());
  f.programacoes = [{ estado: 'ativa' }];
  await f.client.requisitarProgramacoes('GET');
  // Servidor esqueceu a credencial; a reconciliacao da abertura limpa o local.
  f.credencialPerdida = true; f.pushRegistrado = false;
  const reaberto = f.restarted();
  await reaberto.reconciliar();
  assert.equal(f.secure.has('radar.installation.v1'), false);
  assert.equal(f.secure.get('radar.programacoes-ativas.v1'), '1');
  await reaberto.revalidarProgramacoesAoAbrir();
  assert.equal(f.registrations, 2);
  assert.equal(f.secure.has('radar.installation.v1'), true);
  assert.equal(f.pedidosToken.at(-1), false);
  await reaberto.confirmar(f.proof());
  assert.equal(reaberto.pushConfirmado, true);
});

test('revalidacao com falha nao lanca nem bloqueia a abertura', async () => {
  const f = fixture();
  await assert.rejects(f.client.prepararProgramacoes(), (e: any) => e.code === 'push_pendente');
  await f.client.confirmar(f.proof());
  f.programacoes = [{ estado: 'ativa' }];
  await f.client.requisitarProgramacoes('GET');
  f.tokenErro = 'permissao_negada';
  await f.restarted().revalidarProgramacoesAoAbrir();
  f.tokenErro = null; f.error = 503;
  await f.restarted().revalidarProgramacoesAoAbrir();
  assert.equal(f.secure.get('radar.programacoes-ativas.v1'), '1');
});

test('enrollment legado sem capability nativa e refeito no build com notificacao rica', async () => {
  const f = fixture();
  // Enrollment criado por build sem capability nativa, com o mesmo token.
  await f.client.ativar(config); await f.client.confirmar(f.proof());
  assert.equal(f.client.estado.modo, 'ativo');
  const confirmacoes = () => f.calls.filter(c => c.route.endsWith('/confirmacoes'));
  assert.equal(confirmacoes().length, 1);
  assert.equal((confirmacoes()[0].body as any).capabilities, undefined);
  // Mesmo aparelho e token, agora em build com capability nativa: o status
  // divergente forca novo enrollment em vez de manter o push legado.
  f.nativeV1 = true;
  await f.client.reconciliar();
  assert.equal(confirmacoes().length, 2);
  assert.deepEqual((confirmacoes()[1].body as any).capabilities, ['native-v1']);
  await f.client.confirmar(f.proof());
  assert.equal(f.client.estado.modo, 'ativo');
  // Capability ja alinhada: reconciliar nao pede nova confirmacao.
  await f.client.reconciliar();
  assert.equal(confirmacoes().length, 2);
  // Backend antigo sem o campo nativeV1 preserva o comportamento anterior.
  f.statusNativeV1 = undefined;
  await f.client.reconciliar();
  assert.equal(confirmacoes().length, 2);
});
