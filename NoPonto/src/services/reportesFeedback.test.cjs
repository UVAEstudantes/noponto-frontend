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

test('enviar aprova direto sem load: sucesso imediato, so falha avisa', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Botao nao fica desabilitado por falta de descricao: toque avisa.
  assert.doesNotMatch(form, /disabled=\{!podeEnviar\}/);
  assert.match(form, /Falta a descrição: conte pra gente/);
  assert.match(form, /campoTextoRef\.current\?\.focus\(\)/);
  // Sem load de envio: nada de spinner, "Enviando..." nem espera minima.
  assert.doesNotMatch(form, /ActivityIndicator|Enviando\.\.\.|setEnviando/);
  assert.doesNotMatch(form, /setTimeout\(resolve, 450\)/);
  // Sucesso imediato ao aprovar; guardar roda em segundo plano.
  assert.match(form, /guardandoPendente\.current = true;\s*\n\s*setErro\(''\);\s*\n\s*setJaGuardado\(false\);\s*\n\s*setEstado\('sucesso'\);[\s\S]{0,120}?void guardarReportePendente/);
  // So a falha avisa: volta pro formulario com erro e texto intacto.
  assert.match(form, /\.catch\(\(e\) => \{[\s\S]*?setEstado\('erro'\);/);
  assert.match(form, /styles\.caixaErro/);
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

test('clima da nota desenhado no card: lua cheia, sol, neblina e fogos', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.match(form, /function ClimaNota/);
  assert.match(form, /CENAS_NOTA/);
  // Desenho proprio em SVG, nenhum icone de clima de biblioteca.
  assert.match(form, /function LuaCheia/);
  assert.match(form, /function SolSuave/);
  assert.match(form, /function NuvemDesenhada/);
  assert.doesNotMatch(form, /function RaioNota|<RaioNota/);
  assert.match(form, /RelampagoNota/);
  assert.match(form, /function FundoNeblina/);
  assert.match(form, /function BancoNeblina/);
  assert.match(form, /CORES_CONFETE/);
  assert.doesNotMatch(form, /CloudLightning|CloudRain|CloudFog|PartyPopper|PalmasNota/);
  assert.doesNotMatch(form, /<Moon[\s>]|<Sun[\s>]|<Hand[\s>]/);
  // Nota 5: fogos automaticos e tocando no ceu do card, onde tocou.
  assert.match(form, /function FogoArtificio/);
  assert.match(form, /function SecaoNota/);
  assert.match(form, /onTouchStart=\{aoTocarCard\}/);
  assert.match(form, /Toque no céu pra soltar fogos/);
  // Clima confinado ao card da nota, nunca na folha inteira.
  assert.match(form, /styles\.secaoNota/);
  assert.match(form, /<ClimaNota/);
  assert.doesNotMatch(form, /estado !== 'sucesso' && pedeNota\(tipo\) && <ClimaNota/);
  // Cenario nao bloqueia toque; conteudo deixa o toque passar pro ceu.
  assert.match(form, /pointerEvents="none"/);
  assert.match(form, /pointerEvents="box-none"/);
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

test('clima refinado: sol suave do 3, nuvens passando e fogos que sobem', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Sol do 4/5 e o mesmo sol suave da nota 3, sem raios de icone.
  assert.match(form, /function SolSuave/);
  assert.match(form, /<SolSuave tamanho=\{nota === 5 \? 138 : 124\}/);
  assert.doesNotMatch(form, /function SolDesenhado/);
  // Notas 1 e 2: nuvens atravessando o card, nao nuvem parada.
  assert.match(form, /function NuvemPassando/);
  assert.ok((form.match(/<NuvemPassando/g) || []).length >= 9);
  // Foguete sobe com rastro ate o ponto e estoura em formato.
  assert.match(form, /pontosDoFormato/);
  assert.match(form, /distanciaSubida/);
  assert.match(form, /FORMATOS_COMUNS/);
  // Card inteiro tocavel, quantas vezes quiser, sem bloquear estrelas.
  assert.match(form, /onTouchStart=\{aoTocarCard\}/);
  assert.doesNotMatch(form, /styles\.toqueFogos/);
});

test('easter egg nota 5: toque rapido expande o ceu e reseta ao sair', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  assert.match(form, /TOQUES_EASTER_EGG = 9/);
  assert.match(form, /JANELA_EASTER_EGG_MS = 2600/);
  assert.match(form, /function CeuExpandido/);
  assert.match(form, /Céu inteiro desbloqueado/);
  // Formatos especiais so no easter egg: gota da logo e veiculos.
  assert.match(form, /FORMATOS_EASTER_EGG/);
  assert.match(form, /'gota', 'onibus'/);
  assert.match(form, /'trem', 'estrela', 'barca'/);
  // So nota 5, e volta ao normal ao fechar/enviar/descartar/reabrir.
  assert.match(form, /climaExpandido && nota === 5 && estado !== 'sucesso'/);
  assert.ok((form.match(/setClimaExpandido\(false\)/g) || []).length >= 4);
  assert.match(form, /onTouchStart=\{aoTocarFolha\}/);
});

test('ceu expandido nao bloqueia as outras opcoes da folha', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Cenario do easter egg e so visual: pointerEvents none, selo fora dele.
  assert.match(form, /pointerEvents="none"\s*\n\s*style=\{\[styles\.ceuExpandido/);
  assert.doesNotMatch(form, /pointerEvents="box-none"\s*\n\s*style=\{\[styles\.ceuExpandido/);
});

test('fogos paralelos sem erro de toque: coordenada segura e animacao estavel', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // nativeEvent nulo em toque rapido nao trava a tela.
  assert.match(form, /function coordenadaDoToque/);
  assert.match(form, /typeof fonte\.pageX !== 'number'/);
  assert.doesNotMatch(form, /evento\.nativeEvent\.pageX/);
  // Callback em ref: render novo nao reinicia fogos no ar (fila).
  assert.match(form, /aoTerminarRef/);
  assert.doesNotMatch(form, /movimentoReduzido, aoTerminar, progresso/);
  // Subida visivel da parte de baixo ate o ponto, sem fila entre
  // cliques: progresso unico na thread de UI (Reanimated), rastro de
  // faiscas atras do foguete e teto que nao engasga o aparelho.
  assert.match(form, /from 'react-native-reanimated'/);
  assert.match(form, /function RastroFoguete/);
  assert.match(form, /function EstouroFogo/);
  assert.match(form, /withSequence\(\s*\n\s*withTiming\(1,/);
  assert.match(form, /Math\.max\(400, Math\.min\(660, 330 \+ distanciaSubida/);
  assert.match(form, /alturaBase - 10 - p \* \(alturaBase - 10 - fogo\.y\)/);
  // Fogos da folha moram no ceu expandido: lancar nao re-renderiza o
  // formulario inteiro, que segurava a thread JS e congelava a subida.
  assert.match(form, /lancadorFolhaRef/);
  assert.doesNotMatch(form, /fogosFolha/);
  // Movimento reduzido vem do pai ja resolvido: ler o hook dentro do
  // fogo fazia todo fogo nascer estourando, sem subir, porque o hook
  // comeca em true ate a consulta de acessibilidade responder.
  assert.match(form, /movimentoReduzido: boolean;/);
  assert.doesNotMatch(form, /const FogoArtificio[\s\S]{0,400}useMovimentoReduzido\(\)/);
  // Cena e fogos memoizados: clique novo nao re-renderiza os fogos
  // que ja estao no ar nem a cena inteira.
  assert.match(form, /const FogoArtificio = memo/);
  assert.match(form, /const CenaClimaNota = memo/);
  assert.match(form, /const FundoCeuExpandido = memo/);
  assert.match(form, /slice\(-11\)/);
  // Nuvens ja nascem visiveis e atravessam sem pausa, notas 1, 2, 4 e 5.
  assert.match(form, /fase=\{0\.42\}/);
  assert.doesNotMatch(form, /atraso=\{/);
});

test('ceu expande do card sem duplicar e envio reseta texto e escolhas', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Expansao nasce do retangulo medido do card e abre ate a folha,
  // com a cena parada atras da janela que cresce.
  assert.match(form, /measureInWindow\(\(x, y, largura, altura\)/);
  assert.match(form, /origemExpansao/);
  assert.match(form, /estiloJanela/);
  assert.match(form, /estiloCena/);
  // Cena do card apaga enquanto o ceu cresce: um clima so na tela.
  assert.match(form, /esmaecer=\{climaExpandido\}/);
  // Com o ceu aberto, o toque no card nao lanca fogo em dobro.
  assert.match(form, /if \(nota !== 5 \|\| climaExpandido\) return;/);
  // Depois de enviar, fechar reseta texto e escolhas e nao guarda
  // rascunho do relato aceito, mesmo com o guardar em segundo plano.
  assert.match(form, /function resetarFormulario|const resetarFormulario/);
  assert.match(form, /if \(estado === 'sucesso' \|\| !temTexto\)/);
  assert.ok((form.match(/resetarFormulario\(\)/g) || []).length >= 2);
});

test('fogos leves e cenario estavel: estouro unico, confete sem padrao', () => {
  const form = fs.readFileSync(path.join(__dirname, '../components/FormularioReporte.tsx'), 'utf8');
  // Estouro e rastro sao desenho unico, nao uma view animada por
  // faisca: dezenas de views por fogo travavam o cenario inteiro.
  assert.match(form, /function RastroFoguete/);
  assert.match(form, /function EstouroFogo/);
  assert.doesNotMatch(form, /function FaiscaRastro|function FaiscaEstouro/);
  // Cena e fogos em camadas separadas: montar fogo nao invalida a
  // camada da cena, que sumia ate o estouro acabar.
  assert.match(form, /styles\.climaNota, \{ backgroundColor: cena\.fundo \}/);
  assert.doesNotMatch(form, /styles\.climaNota, \{ backgroundColor: cena\.fundo, opacity: presenca \}/);
  // Confete/chuva sorteiam lugar, ritmo e fase ao montar, sem atraso
  // dentro do loop (atraso no loop apagava a particula a cada ciclo e
  // o ritmo de poucos valores fixos criava o padrao repetido).
  assert.match(form, /fase: Math\.random\(\)/);
  assert.match(form, /duracao: confete \? sorteio\(2600, 5200\)/);
  assert.doesNotMatch(form, /delay: \(semente % 10\) \* 140/);
  assert.doesNotMatch(form, /const semente = \(ordem \* 37/);
  // Nuvem e neblina recebem movimento reduzido do pai: hook proprio
  // reiniciava a travessia e a nuvem pulava pra fase inicial.
  assert.match(form, /<NuvemPassando movimentoReduzido=\{movimentoReduzido\}/);
  assert.doesNotMatch(form, /function NuvemPassando[\s\S]{0,600}useMovimentoReduzido\(\)/);
  // Nuvem atravessa no Reanimated, sem reverso: com o Animated do
  // React Native dentro da janela do ceu expandido ela voltava pra
  // posicao inicial a cada fogo, indo e voltando sem parar.
  assert.match(form, /function NuvemPassando[\s\S]{0,1600}withRepeat\(/);
  assert.doesNotMatch(form, /function NuvemPassando[\s\S]{0,1600}Animated\.loop/);
  // Estilos da janela expandida com dependencias fechadas: lancar
  // fogo re-renderiza o ceu e nao pode reaplicar a janela na cena.
  assert.match(form, /\[inicio\.x, inicio\.y, inicio\.largura, inicio\.altura, larguraFolha, alturaFolha\]/);
  // Chuva/confete no Reanimated e memoizados: no Animated do React
  // Native cada particula tinha ciclo e interpolacoes proprias e a
  // cena engasgava e sumia, mesmo com o resto do app normal.
  assert.match(form, /const ParticulaClima = memo\(function ParticulaClima/);
  assert.match(form, /const BancoNeblina = memo\(function BancoNeblina/);
  assert.match(form, /const RelampagoNota = memo\(function RelampagoNota/);
  assert.doesNotMatch(form, /function ParticulaClima[\s\S]{0,3000}Animated\.loop/);
  assert.doesNotMatch(form, /function BancoNeblina[\s\S]{0,2000}Animated\.loop/);
  // Menos particulas, mesmo desenho, e a cena escondida do card nao
  // anima atras do ceu expandido.
  assert.match(form, /nota === 1 \? 16 : nota === 2 \? 11 : nota === 4 \? 10 : nota === 5 \? 14/);
  assert.match(form, /Array\.from\(\{ length: 18 \}/);
  assert.match(form, /semParticulas=\{esmaecer\}/);
});
