const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');

function carregar(nome) {
  const filename = path.join(__dirname, nome);
  const mod = new Module(filename, module);
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    filename,
  );
  return mod.exports;
}

const reportes = carregar('reportes.ts');
const diagnostico = carregar('diagnostico.ts');
const fila = carregar('reportesFila.ts');

test('titulo opcional gera de categoria e contexto', () => {
  assert.equal(
    reportes.gerarTituloReporte({
      tipo: 'problema', categoria: 'horario_eta',
      contextoEstruturado: { linhaCodigo: '838', paradaNome: 'Estrada do Rio Grande' },
    }),
    'Horário / previsão · linha 838 · Estrada do Rio Grande',
  );
  assert.equal(
    reportes.gerarTituloReporte({ tipo: 'linha_faltando', categoria: 'linha', linhaInformada: 'SV866' }),
    'Falta uma linha · linha SV866',
  );
});

test('validacao aceita pergunta sem titulo e recusa nota fora de 1-5', () => {
  assert.equal(reportes.validarReporte({ tipo: 'pergunta', texto: 'Como salvo uma linha?' }).valido, true);
  assert.equal(reportes.validarReporte({ tipo: 'sugestao', texto: 'x', nota: 6 }).valido, false);
  assert.equal(reportes.validarReporte({ tipo: 'linha_faltando', texto: 'Falta a 838 aqui' }).valido, true);
  assert.equal(reportes.validarReporte({ tipo: 'problema', texto: '' }).valido, false);
});

test('payload leva campos novos e corta o que nao faz sentido no tipo', () => {
  const payload = reportes.montarPayloadReporte({
    tipo: 'pergunta', texto: 'Duvida', versaoApp: '1.8.2-beta', plataforma: 'android',
    categoria: 'como_usar', nota: 4, quando: 'agora', impacto: 'impede',
    ocorridoEm: '2026-12-24T18:00:00.000Z', incluirDiagnostico: true,
    contextoEstruturado: { origem: 'configuracoes' },
    diagnostico: { versao: 2, runtimeVersion: '1.8.2-beta', log: [] },
  });
  assert.equal(payload.titulo, 'Como usar');
  assert.equal(payload.nota, 4);
  assert.equal(payload.quando, undefined);
  assert.equal(payload.impacto, undefined);
  assert.equal(payload.diagnostico.versao, 2);
});

test('desligar diagnostico corta contexto, log e diagnostico v2', () => {
  const payload = reportes.montarPayloadReporte({
    tipo: 'problema', texto: 'Travou', versaoApp: '1', plataforma: 'android',
    categoria: 'travou_fechou', quando: 'agora', frequencia: 'sempre', impacto: 'impede',
    incluirDiagnostico: false, fluxoLogs: 'log',
    contextoEstruturado: { linhaCodigo: '838' },
    diagnostico: { versao: 2 },
  });
  assert.equal(payload.contextoEstruturado, undefined);
  assert.equal(payload.diagnostico, undefined);
  assert.equal(payload.fluxoLogs, undefined);
  assert.equal(payload.quando, 'agora');
});

test('log sanitiza query, token, coordenada e numero longo', () => {
  const limpa = diagnostico.sanitizarMensagemDiagnostico(
    'GET https://api.exemplo/reportes?token=abc123 -22.906800,-43.172900 tel 21999998888 Bearer xyz',
  );
  assert.ok(!limpa.includes('abc123'));
  assert.ok(!limpa.includes('-22.9068'));
  assert.ok(!limpa.includes('21999998888'));
  assert.ok(!limpa.includes('xyz'));
});

test('anel guarda no maximo 150 e restaura sanitizado', () => {
  for (let i = 0; i < 200; i++)
    diagnostico.registrarEventoDiagnostico(`evento ${i}`, 'api');
  const eventos = diagnostico.obterEventosDiagnostico();
  assert.equal(eventos.length, 150);
  assert.equal(eventos[eventos.length - 1].mensagem, 'evento 199');
  diagnostico.restaurarEventosDiagnostico([
    { em: '2026-12-24T10:00:00.000Z', categoria: 'erro', mensagem: 'falha token=segredo' },
    { em: 1, categoria: 'x', mensagem: 'invalido' },
  ]);
  const restaurados = diagnostico.obterEventosDiagnostico();
  assert.equal(restaurados.length, 1);
  assert.ok(!restaurados[0].mensagem.includes('segredo'));
});

test('fila antiga sem pacote continua valida e retry usa o congelado', async () => {
  const memoria = new Map();
  const storage = {
    getItem: async k => memoria.get(k) ?? null,
    setItem: async (k, v) => { memoria.set(k, v); },
  };
  memoria.set(fila.CHAVE_FILA_REPORTES, JSON.stringify([{
    id: 'antigo', tentativas: 0, criadoEm: 1, proximaTentativaEm: 0,
    entrada: { tipo: 'problema', titulo: 'Antigo', texto: 'sem pacote' },
  }]));
  const congelado = { versaoApp: '1.8.2-beta', diagnostico: { versao: 2, runtimeVersion: '1.8.2-beta' } };
  await fila.enfileirarReporte(storage, {
    tipo: 'linha_faltando', titulo: 'Falta uma linha', texto: '838',
    ocorridoEm: '2026-12-24T18:00:00.000Z', diagnosticoCongelado: congelado,
  }, 10, 'novo', '123e4567-e89b-12d3-a456-426614174000');
  const vistos = [];
  const resumo = await fila.processarFilaReportes(storage, async (entrada) => {
    vistos.push(entrada);
    return { ok: true, id: `id-${vistos.length}` };
  }, 20, () => '123e4567-e89b-12d3-a456-426614174001');
  assert.equal(resumo.enviados, 2);
  assert.deepEqual(resumo.idsEnviados, ['id-1', 'id-2']);
  assert.deepEqual(vistos[1].diagnosticoCongelado, congelado);
  assert.equal(vistos[1].ocorridoEm, '2026-12-24T18:00:00.000Z');
});

test('tela de reporte simples: sem meus reportes, sem log, diagnostico em uma linha', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.doesNotMatch(form, /MeusReportes|Ver meus reportes|registro técnico que vai junto|O que vai junto/);
  assert.match(form, /Junto vai só o básico do aparelho: versão, bateria e conexão\./);
  assert.match(form, /Detalhes opcionais/);
  assert.doesNotMatch(form, /Título \(opcional\)/);
  const config = fs.readFileSync(path.join(__dirname, '../../app/configuracao.tsx'), 'utf8');
  assert.doesNotMatch(config, /MeusReportes|accessibilityLabel="Meus reportes"/);
});

test('lista de linhas tem opcoes rapidas nos tres pontinhos', () => {
  const lista = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/linhasContainer.tsx'), 'utf8');
  assert.match(lista, /Opções rápidas da linha/);
  assert.match(lista, /Focar no mapa/);
  assert.match(lista, /Ocultar do mapa/);
  assert.match(lista, /Personalizar linha/);
  assert.match(lista, /Remover da lista/);
});

test('cards e chips usam PressablePadrao, clique na linha abre opcoes rapidas', () => {
  // Pressable cru com style em funcao perde fundo/flex com NativeWind:
  // cards do reporte e itens do menu da linha ficavam sem fundo e sem
  // rotulo no aparelho. PressablePadrao resolve o style antes.
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.doesNotMatch(form, /<Pressable[\s>]/);
  assert.match(form, /<PressablePadrao/);
  const lista = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/linhasContainer.tsx'), 'utf8');
  assert.match(lista, /<PressablePadrao semEscala/);
  assert.match(lista, /tutorialControles \? aoAbrirConfig : aoAbrirOpcoes/);
});

test('reporte agrupado, texto desliza e nota reage sem borda na estrela', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Opcoes dentro de secao, nada solto na tela.
  assert.match(form, /styles\.secao/);
  // Texto cortado desliza (marquee) pelo componente compartilhado.
  assert.match(form, /import TextoDeslizante from '.\/ui\/TextoDeslizante'/);
  assert.match(form, /<TextoDeslizante/);
  // Reacao por nota: 1 desapontado, 5 radiante.
  assert.match(form, /REACOES_NOTA/);
  assert.match(form, /Frown, frase: 'Poxa, foi mal'/);
  assert.match(form, /Laugh, frase: 'Amamos ouvir isso!'/);
  // Estrela cheia sem contorno de outra cor: cor igual ao preenchimento.
  assert.match(form, /color=\{cheia \? cores\.fundoPrimario : cores\.iconeSecundario\}/);
  assert.doesNotMatch(form, /color=\{cores\.textoDestaque\}\s*\n\s*fill=/);
});

test('opcoes rapidas agrupadas: tiles, cartao e remover separado', () => {
  const lista = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/linhasContainer.tsx'), 'utf8');
  assert.match(lista, /const primarias = opcoes\.filter/);
  assert.match(lista, /const secundarias = opcoes\.filter/);
  assert.match(lista, /Visível no mapa/);
  assert.match(lista, /FadeInDown\.delay/);
  // Estrela de favoritar cheia tambem sem contorno escuro.
  assert.match(lista, /opcao\.chave === "favoritar" && favorita\s*\n\s*\? cores\.fundoPrimario/);
});

test('enviar sempre reage: falta descricao treme, valido carrega, erro aparece', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Botao nao fica desabilitado por falta de descricao: toque avisa.
  assert.doesNotMatch(form, /disabled=\{!podeEnviar\}/);
  assert.match(form, /disabled=\{enviando\}/);
  assert.match(form, /Falta a descrição: conte pra gente/);
  assert.match(form, /campoTextoRef\.current\?\.focus\(\)/);
  // Carregando imediato e visivel, sucesso e erro com caixa propria.
  assert.match(form, /setEnviando\(true\)/);
  assert.match(form, /<ActivityIndicator/);
  assert.match(form, /Enviando\.\.\./);
  assert.match(form, /styles\.caixaErro/);
  assert.match(form, /setEstado\('sucesso'\)/);
});

test('marquee compartilhado mede o texto inteiro e desliza no app', () => {
  const marquee = fs.readFileSync(
    path.join(__dirname, '../components/ui/TextoDeslizante.tsx'), 'utf8');
  // Medidor invisivel largo: medir o texto cortado nao desliza nada.
  assert.match(marquee, /onTextLayout/);
  assert.match(marquee, /width: 2000/);
  assert.match(marquee, /Animated\.loop\(Animated\.sequence/);
  assert.match(marquee, /movimentoReduzido/);
  // Reusado fora do reporte: lista de linhas e banner de foco.
  const lista = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/linhasContainer.tsx'), 'utf8');
  assert.match(lista, /<TextoDeslizante/);
  const tela = fs.readFileSync(path.join(__dirname, '../../app/index.tsx'), 'utf8');
  assert.match(tela, /<TextoDeslizante/);
});

test('categorias em grade com icone e detalhes em segmentado deslizante', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.match(form, /function GradeCategorias/);
  assert.match(form, /ICONES_CATEGORIA/);
  assert.match(form, /function Segmentado/);
  assert.match(form, /segmentadoIndicador/);
  // Balao solto de escolha nao volta.
  assert.doesNotMatch(form, /styles\.chip/);
});

test('clima da nota so dentro do card: noite com trovao ate festa com palmas', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.match(form, /function ClimaNota/);
  // Cena por nota: 1 noite/trovao, 2 chuva, 3 neblina, 4 sol, 5 festa.
  assert.match(form, /CENAS_NOTA/);
  assert.match(form, /CloudLightning/);
  assert.match(form, /RelampagoNota/);
  assert.match(form, /CloudRain/);
  assert.match(form, /CloudFog/);
  assert.match(form, /FaixaNeblina/);
  assert.match(form, /CORES_CONFETE/);
  assert.match(form, /PalmasNota/);
  // Clima confinado ao card da nota, nunca na folha inteira.
  assert.match(form, /styles\.secaoNota/);
  assert.match(form, /<ClimaNota key=\{nota\} nota=\{nota\} \/>/);
  assert.doesNotMatch(form, /estado !== 'sucesso' && pedeNota\(tipo\) && <ClimaNota/);
  // Cenario nao bloqueia toque.
  assert.match(form, /pointerEvents="none"/);
});

test('categorias nao piscam ao trocar de tipo: sem animacao de entrada', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Entrada escalonada por tile e fade da secao reiniciavam e piscavam.
  assert.doesNotMatch(form, /entradaTipo/);
  assert.doesNotMatch(form, /delay: ordem \* 40/);
  assert.match(form, /function TileCategoria/);
});

test('foco rapido entra no modo foco com banner de sair e trocar', () => {
  const lista = fs.readFileSync(
    path.join(__dirname, '../components/mapaComponents/linhasContainer.tsx'), 'utf8');
  assert.match(lista, /aoFocarLinha\(linha\)/);
  const tela = fs.readFileSync(path.join(__dirname, '../../app/index.tsx'), 'utf8');
  assert.match(tela, /aoFocarLinha=\{\(linha\) => \{/);
  assert.match(tela, /Foco nesta linha/);
  assert.match(tela, /Ver todas as linhas/);
  assert.match(tela, /Trocar linha/);
});
