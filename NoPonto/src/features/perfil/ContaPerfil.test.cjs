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

function conta(servico) {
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
    '@/src/utils/haptics': { hapticConfirmacao() {} },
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

test('sem conta explica dados locais e cria conta pelo painel', async () => {
  const chamadas = [];
  const h = conta({
    restaurar: async () => ({ sessao: null, expirou: false, naoConfirmada: false }),
    criar: async (nick, senha) => {
      chamadas.push([nick, senha]);
      return { nick, token: 'token' };
    },
    entrar: async () => { throw new Error('não deveria entrar'); },
    sair: async () => ({ revogouNoServidor: true }),
    apagarConta: async () => ({ sessaoLocalRemovida: true }),
  });
  h.render();
  h.flushEffects();
  await settle();
  assert.ok(
    nodes(h.render()).some(
      (n) => typeof n.type === 'function' && n.type.name === 'AvisoDadosLocais',
    ),
  );

  botoes(h.render(), 'Criar conta')[0].props.onPress();
  campo(h.render(), 'Nick').props.onChangeText('@Ana_838');
  campo(h.render(), 'Senha').props.onChangeText('ônibus da manhã');
  campo(h.render(), 'Repita a senha').props.onChangeText('ônibus da manhã');
  assert.ok(
    nodes(h.render()).some(
      (n) => typeof n.type === 'function' && n.type.name === 'MedidorForcaSenha',
    ),
  );
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
  await settle();
  assert.deepEqual(chamadas, [['ana_838', 'ônibus da manhã']]);
  assert.match(text(h.render()), /Você entrou como @ana_838/);
});

test('validação local barra nick e confirmação antes do servidor', async () => {
  let chamou = false;
  const h = conta({
    restaurar: async () => ({ sessao: null, expirou: false, naoConfirmada: false }),
    criar: async () => { chamou = true; return { nick: 'ana', token: 'token' }; },
    entrar: async () => { chamou = true; return { nick: 'ana', token: 'token' }; },
    sair: async () => ({ revogouNoServidor: true }),
    apagarConta: async () => ({ sessaoLocalRemovida: true }),
  });
  h.render();
  h.flushEffects();
  await settle();
  botoes(h.render(), 'Criar conta')[0].props.onPress();
  campo(h.render(), 'Nick').props.onChangeText('joão');
  campo(h.render(), 'Senha').props.onChangeText('senha longa demais');
  campo(h.render(), 'Repita a senha').props.onChangeText('outra senha longa');
  botoes(h.render(), 'Criar conta').at(-1).props.onPress();
  await settle();
  assert.equal(chamou, false);
  assert.match(campo(h.render(), 'Nick').props.erro, /sem acento/);
  assert.match(campo(h.render(), 'Repita a senha').props.erro, /senhas não são iguais/);
});

test('logado sai e apagar exige senha atual no painel', async () => {
  const chamadas = [];
  const sessao = { nick: 'ana', token: 'token', criadoEm: '2026-12-25T12:00:00Z' };
  const h = conta({
    restaurar: async () => ({ sessao, expirou: false, naoConfirmada: false }),
    criar: async () => sessao,
    entrar: async () => sessao,
    sair: async () => { chamadas.push('sair'); return { revogouNoServidor: true }; },
    apagarConta: async (_sessao, senha) => {
      chamadas.push(['apagar', senha]);
      return { sessaoLocalRemovida: true };
    },
  });
  h.render();
  h.flushEffects();
  await settle();
  assert.match(text(h.render()), /Você entrou como @ ana/);
  botoes(h.render(), 'Apagar conta')[0].props.onPress();
  assert.match(text(h.render()), /Apagar a conta é definitivo/);
  campo(h.render(), 'Senha atual').props.onChangeText('senha atual longa');
  botoes(h.render(), 'Apagar minha conta')[0].props.onPress();
  await settle();
  assert.deepEqual(chamadas, [['apagar', 'senha atual longa']]);
  assert.match(text(h.render()), /conta foi apagada/);
});
