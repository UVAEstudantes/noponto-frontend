const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const { harness, nodes, text } = require('../../../scripts/interface-test-harness.cjs');

const settle = () => new Promise((resolve) => setImmediate(resolve));

function carregarValidacao() {
  const filename = path.join(__dirname, '../../services/contaValidacao.ts');
  const mod = new Module(filename, module);
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return mod.exports;
}

class ErroConta extends Error {
  constructor(mensagem, opcoes = {}) {
    super(mensagem);
    this.codigo = opcoes.codigo;
    this.erros = opcoes.erros ?? [mensagem];
    this.status = opcoes.status ?? 0;
  }
}

function conta(servico, sync = {}) {
  const visual = {
    cores: {
      textoPrimario: '#1E1E1E',
      textoSecundario: '#596575',
      textoDestaque: '#7A5200',
      fundoCard: '#FFFFFF',
      fundoInput: '#FFFFFF',
      borda: '#DEDEDE',
      bordaSuave: '#E4E4E4',
      perigo: '#C81E1E',
      sucesso: '#027A0D',
    },
    escuro: false,
    texto: { color: '#1E1E1E' },
    secundario: { color: '#596575' },
    card: {},
  };
  return harness('src/features/perfil/ContaPerfil.tsx', {
    '@/src/components/demo/InterfaceDemo': {
      PainelDemo: 'PainelDemo',
      useVisualDemo: () => visual,
    },
    '@/src/services/contaApi': { ErroConta },
    '@/src/services/contaSessaoAparelho': { contaSessaoAparelho: servico },
    '@/src/services/contaValidacao': carregarValidacao(),
    '@/src/services/favoritosAparelho': {
      sincronizadorFavoritos: {
        getEstado: () => ({ status: 'sincronizado', nick: 'ana' }),
        subscribe: () => () => {},
        conectar: async () => {},
        desconectar: () => {},
        sincronizarAgora: async () => {},
        ...sync,
      },
    },
    '@/src/utils/haptics': { hapticConfirmacao() {} },
    '@/src/components/ui/ToastAcao': { mostrarToast() {} },
    '@/src/features/conquistas/acoesConquistas': {
      registrarAcaoConquista: async () => [],
    },
    './sessaoContaEventos': {
      assinarMudancaSessaoConta: () => () => {},
      avisarMudancaSessaoConta() {},
    },
  });
}

// O harness renderiza a raiz e não expande componentes filhos: botão e
// campo são localizados pelas props que a raiz entrega a eles.
const botoes = (tree, label) =>
  nodes(tree).filter(
    (n) =>
      (n.type === 'Pressable' && n.props.accessibilityLabel === label) ||
      (typeof n.type === 'function' &&
        n.type.name === 'BotaoConta' &&
        n.props.children === label),
  );
const campo = (tree, label) =>
  nodes(tree).find(
    (n) =>
      typeof n.type === 'function' &&
      n.type.name === 'CampoConta' &&
      n.props.label === label,
  );
const linhaAcao = (tree, titulo) =>
  nodes(tree).find(
    (n) =>
      typeof n.type === 'function' &&
      n.type.name === 'LinhaAcaoConta' &&
      n.props.titulo === titulo,
  );

const servicoBase = (extra = {}) => ({
  restaurar: async () => ({ sessao: null, expirou: false, naoConfirmada: false }),
  criar: async (nick) => ({ sessao: { nick, token: 'token' } }),
  entrar: async (nick) => ({ sessao: { nick, token: 'token' } }),
  recuperar: async (nick) => ({ sessao: { nick, token: 'token' } }),
  regenerarCodigoRecuperacao: async () => 'EFGH-2345-6789-JKLM',
  trocarSenha: async (sessao) => ({ sessao }),
  sair: async () => ({ revogouNoServidor: true }),
  apagarConta: async () => ({ sessaoLocalRemovida: true }),
  disponibilidade: async () => true,
  definirNomeExibicao: async (sessao, nomeExibicao) => ({ ...sessao, nomeExibicao }),
  ...extra,
});

test('sem conta explica favoritos e cria conta mostrando o código uma vez', async () => {
  const chamadas = [];
  const h = conta(servicoBase({
    criar: async (nick, senha, nomeExibicao) => {
      chamadas.push([nick, senha, nomeExibicao]);
      return {
        sessao: { nick, nomeExibicao, token: 'token' },
        codigoRecuperacao: 'ABCD-2345-6789-EFGH',
      };
    },
  }));
  h.render();
  h.flushEffects();
  await settle();
  assert.match(text(h.render()), /recuperar seus favoritos em outro aparelho/);

  botoes(h.render(), 'Criar conta')[0].props.onPress();
  assert.match(text(h.render()), /login é privado/);
  campo(h.render(), 'Login').props.onChangeText('@Ana_838');
  campo(h.render(), 'Nome de exibição').props.onChangeText('@AnaNoRio');
  campo(h.render(), 'Senha').props.onChangeText('ônibus da manhã');
  campo(h.render(), 'Repita a senha').props.onChangeText('ônibus da manhã');
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
  await settle();
  assert.deepEqual(chamadas, [['ana_838', 'ônibus da manhã', 'ananorio']]);
  // Código aparece uma vez, com copiar/compartilhar, e só fecha
  // depois de confirmar que guardou.
  assert.match(text(h.render()), /ABCD-2345-6789-EFGH/);
  assert.ok(botoes(h.render(), 'Copiar código')[0]);
  assert.ok(botoes(h.render(), 'Compartilhar')[0]);
  const pronto = botoes(h.render(), 'Pronto, guardei o código')[0];
  assert.equal(pronto.props.disabled, true);
  botoes(h.render(), 'Guardei meu código de recuperação')[0].props.onPress();
  assert.equal(
    botoes(h.render(), 'Pronto, guardei o código')[0].props.disabled,
    false,
  );
  botoes(h.render(), 'Pronto, guardei o código')[0].props.onPress();
  const textoFinal = text(h.render());
  assert.match(textoFinal, /Conta criada\./);
  assert.match(textoFinal, /@ananorio/);
  assert.match(textoFinal, /Login privado: ana_838/);
  assert.doesNotMatch(textoFinal, /Você entrou como/);
});

test('validação local barra login, nome igual ao login, confirmação e senha curta', async () => {
  let chamou = false;
  const h = conta(servicoBase({
    criar: async () => { chamou = true; return { sessao: { nick: 'ana', token: 't' } }; },
    entrar: async () => { chamou = true; return { sessao: { nick: 'ana', token: 't' } }; },
  }));
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Criar conta')[0].props.onPress();
  campo(h.render(), 'Login').props.onChangeText('joão');
  campo(h.render(), 'Senha').props.onChangeText('senha longa demais');
  campo(h.render(), 'Repita a senha').props.onChangeText('outra senha longa');
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
  await settle();
  assert.equal(chamou, false);
  assert.match(campo(h.render(), 'Login').props.erro, /sem acento/);
  assert.match(campo(h.render(), 'Repita a senha').props.erro, /senhas não são iguais/);
  campo(h.render(), 'Login').props.onChangeText('ana');
  campo(h.render(), 'Nome de exibição').props.onChangeText('@ANA');
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
  await settle();
  assert.equal(chamou, false);
  assert.match(campo(h.render(), 'Nome de exibição').props.erro, /diferente do login/);

  // Entrar com senha menor que 10 não chama o servidor.
  botoes(h.render(), 'Cancelar')[0].props.onPress();
  botoes(h.render(), 'Entrar')[0].props.onPress();
  campo(h.render(), 'Login').props.onChangeText('ana');
  campo(h.render(), 'Senha').props.onChangeText('curta');
  botoes(h.render(), 'Entrar').at(-1).props.onPress();
  await settle();
  assert.equal(chamou, false);
  assert.match(campo(h.render(), 'Senha').props.erro, /pelo menos 10/);
});

test('esqueci minha senha recupera com código e mostra código novo', async () => {
  const chamadas = [];
  const h = conta(servicoBase({
    recuperar: async (nick, codigo, novaSenha) => {
      chamadas.push([nick, codigo, novaSenha]);
      return {
        sessao: { nick, token: 'token-novo' },
        codigoRecuperacao: 'WXYZ-2345-6789-ABCD',
      };
    },
  }));
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Entrar')[0].props.onPress();
  botoes(h.render(), 'Esqueci minha senha')[0].props.onPress();
  campo(h.render(), 'Login').props.onChangeText('ana');
  campo(h.render(), 'Código de recuperação').props.onChangeText('abcd-2345-6789-efgh');
  campo(h.render(), 'Nova senha').props.onChangeText('nova senha longa');
  campo(h.render(), 'Repita a nova senha').props.onChangeText('nova senha longa');
  botoes(h.render(), 'Recuperar e trocar a senha')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, [['ana', 'ABCD-2345-6789-EFGH', 'nova senha longa']]);
  assert.match(text(h.render()), /WXYZ-2345-6789-ABCD/);
  assert.match(text(h.render()), /o anterior não vale mais/);
});

test('logado troca senha com código, guarda o novo e sai pelo card', async () => {
  const chamadas = [];
  const sessao = { nick: 'ana_login', nomeExibicao: 'ana', token: 'token', criadoEm: '2026-12-25T12:00:00Z' };
  const h = conta(servicoBase({
    restaurar: async () => ({ sessao, expirou: false, naoConfirmada: false }),
    regenerarCodigoRecuperacao: async (_sessao, senha) => {
      chamadas.push(['regenerar', senha]);
      return 'EFGH-2345-6789-JKLM';
    },
    trocarSenha: async (_sessao, atual, codigo, nova) => {
      chamadas.push(['trocar', atual, codigo, nova]);
      return { sessao, codigoRecuperacao: 'WXYZ-2345-6789-ABCD' };
    },
    sair: async () => { chamadas.push(['sair']); return { revogouNoServidor: true }; },
  }));
  h.render();
  h.flushEffects();
  await settle();
  const textoCard = text(h.render());
  assert.match(textoCard, /@ana/);
  assert.match(textoCard, /Login privado: ana_login/);
  assert.match(textoCard, /Favoritos sincronizados/);
  assert.match(textoCard, /Métricas pessoais continuam só neste aparelho/);
  assert.doesNotMatch(textoCard, /Você entrou como/);

  // Sem opção solta de gerar/regenerar código no Perfil.
  assert.equal(linhaAcao(h.render(), 'Código de recuperação'), undefined);

  linhaAcao(h.render(), 'Trocar senha').props.onPress();
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  campo(h.render(), 'Código de segurança').props.onChangeText('abcd-2345-6789-efgh');
  campo(h.render(), 'Nova senha').props.onChangeText('outra senha longa');
  campo(h.render(), 'Repita a nova senha').props.onChangeText('outra senha longa');
  botoes(h.render(), 'Trocar senha').at(-1).props.onPress();
  await settle();
  // Sucesso mostra o código NOVO uma vez, para copiar/compartilhar.
  assert.match(text(h.render()), /WXYZ-2345-6789-ABCD/);
  assert.match(text(h.render()), /novo código de segurança/);
  assert.ok(botoes(h.render(), 'Copiar código')[0]);
  assert.ok(botoes(h.render(), 'Compartilhar')[0]);
  botoes(h.render(), 'Guardei meu código de recuperação')[0].props.onPress();
  botoes(h.render(), 'Pronto, guardei o código')[0].props.onPress();
  assert.match(text(h.render()), /Senha trocada/);

  linhaAcao(h.render(), 'Sair').props.onPress();
  botoes(h.render(), 'Sair da conta')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, [
    ['trocar', 'senha atual longa', 'ABCD-2345-6789-EFGH', 'outra senha longa'],
    ['sair'],
  ]);
});

test('apagar exige senha atual e código, com formato validado antes', async () => {
  const chamadas = [];
  const sessao = { nick: 'ana', token: 'token' };
  const h = conta(servicoBase({
    restaurar: async () => ({ sessao, expirou: false, naoConfirmada: false }),
    apagarConta: async (_sessao, senha, codigo) => {
      chamadas.push([senha, codigo]);
      return { sessaoLocalRemovida: true };
    },
  }));
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Apagar conta')[0].props.onPress();
  assert.match(text(h.render()), /senha atual e o código de recuperação/);
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  campo(h.render(), 'Código de recuperação').props.onChangeText('ABC-123');
  botoes(h.render(), 'Apagar minha conta')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, []);
  assert.match(campo(h.render(), 'Código de recuperação').props.erro, /16 caracteres/);

  campo(h.render(), 'Código de recuperação').props.onChangeText('ABCD-2345-6789-EFGH');
  botoes(h.render(), 'Apagar minha conta')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, [['senha atual longa', 'ABCD-2345-6789-EFGH']]);
  assert.match(text(h.render()), /conta foi apagada/);
});

test('conta antiga sem código gera o código primeiro e volta para apagar', async () => {
  const chamadas = [];
  const sessao = { nick: 'ana', token: 'token' };
  let tentativasApagar = 0;
  const h = conta(servicoBase({
    restaurar: async () => ({ sessao, expirou: false, naoConfirmada: false }),
    apagarConta: async (_sessao, senha, codigo) => {
      tentativasApagar++;
      chamadas.push(['apagar', senha, codigo]);
      if (tentativasApagar === 1) {
        throw new ErroConta('Sua conta ainda não tem código de recuperação.', {
          codigo: 'codigo_necessario',
        });
      }
      return { sessaoLocalRemovida: true };
    },
    regenerarCodigoRecuperacao: async (_sessao, senha) => {
      chamadas.push(['gerar', senha]);
      return 'EFGH-2345-6789-JKLM';
    },
  }));
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Apagar conta')[0].props.onPress();
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  campo(h.render(), 'Código de recuperação').props.onChangeText('ABCD-2345-6789-EFGH');
  botoes(h.render(), 'Apagar minha conta')[0].props.onPress();
  await settle();
  // O servidor avisou que não há código: a tela guia gerar primeiro.
  assert.ok(botoes(h.render(), 'Criar meu primeiro código')[0]);
  botoes(h.render(), 'Criar meu primeiro código')[0].props.onPress();
  assert.match(text(h.render()), /ainda não tem código de segurança/);
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  botoes(h.render(), 'Criar meu código')[0].props.onPress();
  await settle();
  assert.match(text(h.render()), /EFGH-2345-6789-JKLM/);
  botoes(h.render(), 'Guardei meu código de recuperação')[0].props.onPress();
  botoes(h.render(), 'Guardei, continuar')[0].props.onPress();
  // Voltou para o apagar, sem código pré-preenchido.
  assert.match(text(h.render()), /Agora digite a senha atual e o código/);
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  campo(h.render(), 'Código de recuperação').props.onChangeText('EFGH-2345-6789-JKLM');
  botoes(h.render(), 'Apagar minha conta')[0].props.onPress();
  await settle();
  assert.match(text(h.render()), /conta foi apagada/);
  assert.deepEqual(chamadas, [
    ['apagar', 'senha atual longa', 'ABCD-2345-6789-EFGH'],
    ['gerar', 'senha atual longa'],
    ['apagar', 'senha atual longa', 'EFGH-2345-6789-JKLM'],
  ]);
});

test('conta antiga sem nome de exibição define o nome sem bloquear o uso', async () => {
  const chamadas = [];
  const sessao = { nick: 'ana_login', nomeExibicao: null, token: 'token' };
  const h = conta(servicoBase({
    restaurar: async () => ({ sessao, expirou: false, naoConfirmada: false }),
    definirNomeExibicao: async (_sessao, nomeExibicao) => {
      chamadas.push(nomeExibicao);
      return { ...sessao, nomeExibicao };
    },
  }));
  h.render();
  h.flushEffects();
  await settle();
  assert.match(text(h.render()), /ainda não tem um nome de exibição/);
  assert.match(text(h.render()), /Login privado: ana_login/);
  linhaAcao(h.render(), 'Nome de exibição').props.onPress();
  campo(h.render(), 'Nome de exibição').props.onChangeText('@Ana_Login');
  botoes(h.render(), 'Salvar nome de exibição')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, []);
  assert.match(campo(h.render(), 'Nome de exibição').props.erro, /diferente do login/);
  campo(h.render(), 'Nome de exibição').props.onChangeText('@ana_no_rio');
  botoes(h.render(), 'Salvar nome de exibição')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, ['ana_no_rio']);
  assert.match(text(h.render()), /Você aparece como @ana_no_rio/);
});

const preencherCadastro = (h) => {
  botoes(h.render(), 'Criar conta')[0].props.onPress();
  campo(h.render(), 'Login').props.onChangeText('@Ana_838');
  campo(h.render(), 'Nome de exibição').props.onChangeText('@AnaNoRio');
  campo(h.render(), 'Senha').props.onChangeText('ônibus da manhã');
  campo(h.render(), 'Repita a senha').props.onChangeText('ônibus da manhã');
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
};

test('cadastro acima do limite de 3 contas por dia do aparelho avisa solicitação enviada, sem sessão', async () => {
  let conectouFavoritos = false;
  const h = conta(
    servicoBase({
      criar: async (nick, _senha, nomeExibicao) => ({
        pendenteAprovacao: true,
        nick,
        nomeExibicao,
      }),
      entrar: async () => {
        throw new ErroConta(
          'Sua conta ainda está aguardando aprovação. No beta, cada aparelho pode criar até 3 contas novas por dia; esse limite é por aparelho, não um limite geral do NoPonto. Quando ela for aprovada, você vai conseguir entrar com seu login e senha. Tente de novo depois.',
          { codigo: 'pendente_aprovacao', status: 403 },
        );
      },
    }),
    {
      conectar: async () => {
        conectouFavoritos = true;
      },
    },
  );
  h.render();
  h.flushEffects();
  await settle();
  preencherCadastro(h);
  await settle();

  const aviso = text(h.render());
  assert.ok(nodes(h.render()).some((n) => n.props.titulo === 'Solicitação enviada'));
  assert.match(aviso, /beta e libera até 3 contas novas por dia neste aparelho/);
  assert.match(aviso, /limite é só deste aparelho, não um limite geral/);
  assert.match(aviso, /hoje já foi atingido aqui/);
  assert.match(aviso, /solicitação para aprovar a conta foi enviada/);
  assert.match(aviso, /Aguarde a aprovação e tente entrar depois/);
  assert.match(aviso, /você não está conectado/);
  assert.doesNotMatch(aviso, /Conta criada/);
  assert.equal(conectouFavoritos, false);

  // Tentar entrar mantém o login, limpa a senha e o erro de conta
  // pendente aparece claro, sem falar em senha incorreta.
  botoes(h.render(), 'Tentar entrar')[0].props.onPress();
  assert.equal(campo(h.render(), 'Login').props.value, 'ana_838');
  assert.equal(campo(h.render(), 'Senha').props.value, '');
  campo(h.render(), 'Senha').props.onChangeText('ônibus da manhã');
  botoes(h.render(), 'Entrar').at(-1).props.onPress();
  await settle();
  const erroLogin = text(h.render());
  assert.match(erroLogin, /aguardando aprovação/);
  assert.match(erroLogin, /3 contas novas por dia/);
  assert.match(erroLogin, /por aparelho, não um limite geral/);
  assert.match(erroLogin, /Tente de novo depois/);
  assert.doesNotMatch(erroLogin, /incorretos/);
  assert.equal(conectouFavoritos, false);
});

test('aviso de solicitação enviada fecha no Entendi e deixa o lembrete no card', async () => {
  const h = conta(
    servicoBase({
      criar: async (nick, _senha, nomeExibicao) => ({
        pendenteAprovacao: true,
        nick,
        nomeExibicao,
      }),
    }),
  );
  h.render();
  h.flushEffects();
  await settle();
  preencherCadastro(h);
  await settle();
  botoes(h.render(), 'Entendi')[0].props.onPress();
  const textoFinal = text(h.render());
  assert.match(
    textoFinal,
    /Solicitação enviada\. Aguarde a aprovação da conta e tente entrar depois\./,
  );
  assert.match(textoFinal, /recuperar seus favoritos em outro aparelho/);
  assert.doesNotMatch(textoFinal, /Login privado:/);
});

test('entrar após aprovação mostra o código uma vez, com copiar, compartilhar e guardou', async () => {
  const h = conta(servicoBase({
    entrar: async (nick) => ({
      sessao: { nick, nomeExibicao: 'ana', token: 'token' },
      codigoRecuperacao: 'WXYZ-2345-6789-ABCD',
    }),
  }));
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Entrar')[0].props.onPress();
  campo(h.render(), 'Login').props.onChangeText('ana_login');
  campo(h.render(), 'Senha').props.onChangeText('senha longa');
  botoes(h.render(), 'Entrar').at(-1).props.onPress();
  await settle();
  // Código do primeiro login aparece uma vez, sem fechar antes de
  // confirmar que guardou.
  assert.match(text(h.render()), /Você entrou\. Este é seu código de recuperação/);
  assert.match(text(h.render()), /WXYZ-2345-6789-ABCD/);
  assert.ok(botoes(h.render(), 'Copiar código')[0]);
  assert.ok(botoes(h.render(), 'Compartilhar')[0]);
  const pronto = botoes(h.render(), 'Pronto, guardei o código')[0];
  assert.equal(pronto.props.disabled, true);
  botoes(h.render(), 'Guardei meu código de recuperação')[0].props.onPress();
  assert.equal(
    botoes(h.render(), 'Pronto, guardei o código')[0].props.disabled,
    false,
  );
  botoes(h.render(), 'Pronto, guardei o código')[0].props.onPress();
  assert.doesNotMatch(text(h.render()), /WXYZ-2345-6789-ABCD/);
  assert.match(text(h.render()), /@ana/);
});
