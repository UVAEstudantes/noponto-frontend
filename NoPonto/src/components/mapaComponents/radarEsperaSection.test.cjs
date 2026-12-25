const test = require('node:test');
const assert = require('node:assert/strict');
const { criarHarness, adiada } = require('../../hooks/radarTestHarness.cjs');
const { temas } = require('../../constants/tema.ts');
const nodes = v => Array.isArray(v) ? v.flatMap(nodes) : v && typeof v === 'object' ? [v, ...nodes(v.props?.children)] : [];
const texto = v => Array.isArray(v) ? v.map(texto).join(' ') : v && typeof v === 'object' ? texto(v.props?.children) : v == null || typeof v === 'boolean' ? '' : String(v);
function montar(estado = 'encerrado', opcoes = {}) {
 const h=criarHarness(), chamadas=[], toasts=[]; let tema='claro';
 const estrutura=h.carregar('../types/estruturaV2.ts');
 const apresentacao=h.carregar('../services/searchPresentation.ts',{'@/src/types/estruturaV2':estrutura});
 const c={estado,paradaNome:'Bom Repouso',carregado:true,podeConfigurar:true,podeSolicitarAtivacao:true,selecionadas:['A'],outraParada:false,
 paradaId:opcoes.paradaId??null,modal:opcoes.modal??'onibus',modoRemoto:opcoes.modoRemoto,contextosExtras:opcoes.contextosExtras??[],
 preferencias:{prioritarias:[],janelaMinutos:10},destinos:{A:'Terminal Magarça',B:'Campo Grande'},
 disponiveis:[{linhaId:'A',linhaCodigo:'838',cor:'#007AFF'},{linhaId:'B',linhaCodigo:'884',cor:'#FF6600'}],
 entradaProgramacao:{paradaAberta:null,linhas:[]},aplicarConfiguracao:(...args)=>chamadas.push(['salvar',...args]),ativar:()=>chamadas.push(['ativar']),encerrar:()=>chamadas.push(['encerrar'])};
 const Component=h.carregar('../components/mapaComponents/radarEsperaSection.tsx',{
 '@/src/components/ui/EstrelaFavorito':{__esModule:true,default:'EstrelaFavorito'},
 '@/src/components/ui/CheckSelecao':{__esModule:true,default:'CheckSelecao'},
 '@/src/components/ui/BotaoFechar':{__esModule:true,default:'BotaoFechar'},
 '@/src/services/searchPresentation':apresentacao,
 '@/src/components/ui/ToastAcao':{mostrarToast:d=>toasts.push(d)},
 '../../services/radarProgramacoesSelecao':{
  linhasParadaProgramacao:async id=>typeof opcoes.linhasParada==='function'?opcoes.linhasParada(id):opcoes.linhasParada??[],
  contextosLinhaProgramacao:async (paradaId,linha)=>opcoes.contextos?opcoes.contextos(paradaId,linha):[]},
 '../../services/mobilidadeRio':{buscarModais:async()=>opcoes.modais??[]},
 '../../constants/modaisMapa':{identidadeModalMapa:id=>({cor:'#123456',Icon:id})},
 '../../constants/coresRamalTrem':{CORES_RAMAIS_TREM:{santa_cruz:'#64a70b'}},
 '../../types/estruturaV2':estrutura,
 '../ui/EstadoErro':{__esModule:true,default:'EstadoErro'},
 'react-native':Object.fromEntries(['ActivityIndicator','Modal','View','Text','TextInput','Pressable','ScrollView','StatusBar'].map(n=>[n,n])),
 'lucide-react-native':Object.fromEntries(['ArrowLeft','Bell','Check','ChevronDown','ChevronRight','Clock','Headphones','Radar','Search','Star','X'].map(n=>[n,n])),
 '../iconesModais':Object.fromEntries(['IconeBarca','IconeMetro','IconeTrem','IconeVlt'].map(n=>[n,n])),
 '../../services/gradeHorarios':{buscarGradeBarca:async()=>null,formatarHoraLocal:()=> '12:10',indiceProximaSaida:()=>0},
 'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:24,bottom:32})},
 './radarVehicleCard':{textoSobreCor:()=>'#FFFFFF',fundoIdentificador:c=>c},
 '../tutorial/TutorialTarget':{__esModule:true,default:'TutorialTarget'},
 '../tutorial/TutorialOverlay':{__esModule:true,default:'TutorialOverlay'},
 '../tutorial/TutorialProvider':{useTutorial:()=>({step:null,setRadarDraftPending:()=>{},setRadarHost:()=>{}})},
 './radarProgramado/EntradaRadarProgramado':{__esModule:true,default:'RadarProgramado'},
 '@/src/services/apresentacaoRadar':{
  textoFrescorConsulta:(status,atualizadoEm,agora)=>status==='erro'
    ?`Falha ao atualizar · exibindo dados de há ${Math.floor((agora-atualizadoEm)/60000)} min.`
    :`Atualizado há ${Math.floor((agora-atualizadoEm)/1000)} s.`,
  textoIdadeGps:(instante,agora)=>instante==null?'sem horário de GPS nesta consulta'
    :`GPS mais recente há ${Math.floor((agora-instante)/60000)} min`,
  textoProximaConsulta:(status,proxima,agora)=>proxima==null?null
    :`próxima consulta em ${Math.ceil((proxima-agora)/1000)} s`},
 './radarAvisosPorVoz':{__esModule:true,default:'Headphones'},
 './ajudaRadar':{BotaoAjudaRadar:'BotaoAjudaRadar',CaixaAjudaRadar:'CaixaAjudaRadar'},
 '@/src/hooks/useTema':{useTema:()=>({cores:temas[tema].cores,temaAtual:tema})}}).default;
 const render=()=>h.render(()=>Component({controle:c})); const botao=label=>nodes(h.output).find(n=>n.props?.accessibilityLabel===label);
 render();return {h,c,chamadas,toasts,render,botao,tema:t=>{tema=t;render();},abrir:()=>{botao('Gerenciar Radar de Espera').props.onPress();render();const outras=botao('Mostrar outras linhas nesta parada');if(outras){outras.props.onPress();render();}}};
}
test('resumo compacto abre configuracao sem checkboxes nem previa DEV no mapa',()=>{
 const m=montar();assert.equal(m.botao('Acompanhar linha 838'),undefined);assert.equal(nodes(m.h.output).filter(n=>n.type==='Pressable').length,1);
 m.abrir();assert.ok(m.botao('Acompanhar linha 838'));assert.match(texto(m.h.output),/Sem consulta agora/);assert.doesNotMatch(texto(m.h.output),/Sem previsão elegível/);
 assert.equal(nodes(m.h.output).filter(n=>n.type==='Headphones').length,1);assert.equal(m.h.timerCount,0);
 nodes(m.h.output).find(n=>n.type==='Modal').props.onRequestClose();m.render();assert.equal(m.botao('Acompanhar linha 838'),undefined);assert.deepEqual(m.chamadas,[]);
});
test('rascunho cancela ao voltar e salva uma vez sem reativar sessao ativa',()=>{
 const m=montar('ativo');m.abrir();m.botao('Acompanhar linha 884').props.onPress();m.render();
 m.botao('Priorizar linha 884').props.onPress();m.render();m.botao('5 minutos de antecedência').props.onPress();m.render();assert.deepEqual(m.chamadas,[]);
 m.botao('Voltar do Radar de Espera').props.onPress();m.render();m.abrir();assert.equal(m.botao('Acompanhar linha 884').props.accessibilityState.checked,false);
 m.botao('Priorizar linha 838').props.onPress();m.render();m.botao('Salvar alterações').props.onPress();m.render();
 assert.deepEqual(m.chamadas,[['salvar',['A'],['A'],10]]);
});
test('desmarcar linha remove prioridade e antecedencia preserva limites e valores intermediarios',()=>{
 const m=montar();m.abrir();assert.equal(m.botao('Priorizar linha 884').props.disabled,true);
 m.botao('Priorizar linha 838').props.onPress();m.render();m.botao('Acompanhar linha 838').props.onPress();m.render();
 assert.equal(m.botao('Priorizar linha 838').props.accessibilityState.checked,false);assert.equal(m.botao('Ativar Radar').props.disabled,true);
 m.botao('Acompanhar linha 838').props.onPress();m.render();m.botao('Aumentar antecedência').props.onPress();m.render();
 m.botao('Ativar Radar').props.onPress();m.render();assert.deepEqual(m.chamadas,[['salvar',['A'],[],11],['ativar']]);
 m.abrir();for(const n of [2,15]){m.botao(`${n} minutos de antecedência`).props.onPress();m.render();assert.equal(m.botao(n===2?'Diminuir antecedência':'Aumentar antecedência').props.disabled,true);}
});
test('tema dinamico preserva rascunho e usa superficies escuras areas seguras e controles acessiveis',()=>{
 const m=montar('ativo');m.abrir();m.botao('Priorizar linha 838').props.onPress();m.render();
 for(const t of ['claro','escuro']){m.tema(t);const ns=nodes(m.h.output);
 assert.ok(ns.some(n=>n.props?.style?.backgroundColor===temas[t].cores.fundoApp));
 assert.ok(ns.some(n=>n.props?.style?.paddingBottom===32));
 assert.equal(ns.find(n=>n.type==='StatusBar').props.barStyle,t==='escuro'?'light-content':'dark-content');
 assert.equal(m.botao('Priorizar linha 838').props.accessibilityState.checked,true);
 assert.equal(m.botao('Priorizar linha 838').props.style.minWidth,48);
 if(t==='escuro')assert.equal(ns.some(n=>n.props?.style?.backgroundColor==='#FFFFFF'),false);
 }
 assert.deepEqual(m.chamadas,[]);m.botao('Encerrar acompanhamento').props.onPress();m.render();assert.deepEqual(m.chamadas,[['encerrar']]);
});
test('outra parada informa alvo e bloqueia salvar sem transferir sessao',()=>{
 const m=montar('pausado');m.c.outraParada=true;m.c.podeConfigurar=false;m.render();m.abrir();
 assert.match(texto(m.h.output),/Monitorando\s+Bom Repouso/);assert.equal(m.botao('Acompanhar linha 838'),undefined);assert.equal(m.botao('Salvar alterações').props.disabled,true);assert.deepEqual(m.chamadas,[]);
});


test('mudanca de contexto durante edicao impede salvar rascunho antigo',()=>{
 const m=montar('ativo');m.c.chaveConfiguracao='original';m.render();m.abrir();
 m.c.chaveConfiguracao='novo';m.render();assert.equal(m.botao('Salvar alterações').props.disabled,true);
 m.botao('Salvar alterações').props.onPress();m.render();assert.deepEqual(m.chamadas,[]);assert.match(texto(m.h.output),/O contexto mudou/);
});

test('permissao negada fica visivel na configuracao e falha nativa permite retomar',()=>{
 const m=montar();m.abrir();m.botao('Ativar Radar').props.onPress();m.render();
 m.c.mensagem='Permissão de notificações negada.';m.render();assert.match(texto(m.h.output),/Permissão de notificações negada/);assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));
 m.c.estado='pausado';m.c.mensagem='Falha na notificação.';m.c.podeAtivar=true;m.render();
 m.botao('Retomar').props.onPress();assert.deepEqual(m.chamadas.at(-1),['ativar']);
 m.c.podeAtivar=false;m.render();assert.equal(m.botao('Retomar').props.disabled,true);
});

test('configuracao mostra ETA mais proximo da linha e bloqueia edicao durante carregamento',()=>{
 const m=montar();m.c.previa={candidatos:[{evento:{linhaId:'A'},etaSeg:300},{evento:{linhaId:'A'},etaSeg:120}],conteudo:{}};m.render();m.abrir();
 assert.match(texto(m.h.output),/Previsão\s+·\s+2\s+min/);assert.match(texto(m.h.output),/Outras linhas nesta parada/);assert.match(texto(m.h.output),/Não acompanhada/);
 m.c.podeConfigurar=false;m.render();assert.equal(m.botao('Acompanhar linha 838').props.disabled,true);assert.equal(m.botao('Ativar Radar').props.disabled,true);
});

test('sem previsao distingue consulta ausente selecao nao salva terminal e janela',()=>{
 // Linha da seleção salva sem prévia: consulta ainda não respondeu, não é
 // ausência de veículo. Linha fora da seleção nem foi avaliada.
 const m=montar();m.render();m.abrir();
 assert.match(texto(m.h.output),/Sem consulta agora/);
 assert.match(texto(m.h.output),/Outras linhas nesta parada/);assert.match(texto(m.h.output),/Não acompanhada/);
 m.botao('Acompanhar linha 884').props.onPress();m.render();
 assert.match(texto(m.h.output),/Previsão após salvar/);
 // Com prévia, linha avaliada sem candidato fala da janela salva e da
 // ambiguidade que o dado não resolve, sem afirmar ausência real.
 m.c.selecionadas=['A','B'];m.c.previa={candidatos:[],conteudo:{}};
 const agora=Date.parse('2026-12-19T12:00:00Z');
 m.c.frescorConsulta={statusConsulta:'sucesso',atualizadoEm:agora-25000,
  proximaConsultaEm:agora+12000,agora,gpsPorLinha:{A:agora-420000,B:null}};
 m.render();m.abrir();
 assert.equal((texto(m.h.output).match(/Sem previsão confiável/g)??[]).length,2);
 assert.doesNotMatch(texto(m.h.output),/GPS mais recente/);
 nodes(m.h.output).find(n=>n.type==='BotaoAjudaRadar'&&n.props.rotulo==='Sobre as linhas do Radar').props.onAlternar();m.render();
 assert.match(texto(m.h.output),/nenhum veículo da linha foi previsto em até 10 min/);
 assert.match(texto(m.h.output),/Atualizado há 25 s/);
 assert.match(texto(m.h.output),/próxima consulta em 12 s/);
 assert.match(texto(m.h.output),/GPS mais recente há 7 min/);
 assert.match(texto(m.h.output),/sem horário de GPS nesta consulta/);
 assert.doesNotMatch(texto(m.h.output),/GPS atrasado/);
 assert.doesNotMatch(texto(m.h.output),/Sem previsão elegível|Nenhum veículo/);
 // Presença no terminal é informação própria, não falta de previsão.
 m.c.previa={candidatos:[],conteudo:{terminal:[{linhaId:'A'}]}};m.render();
 assert.match(texto(m.h.output),/No terminal/);
 assert.equal((texto(m.h.output).match(/Sem previsão confiável/g)??[]).length,2);
});

test('consulta indisponivel impede ativacao mas permite editar rascunho',()=>{
 const m=montar();m.c.podeSolicitarAtivacao=false;m.render();m.abrir();
 assert.equal(m.botao('Ativar Radar').props.disabled,true);assert.equal(m.botao('Acompanhar linha 838').props.disabled,false);
 m.botao('Ativar Radar').props.onPress();m.render();assert.deepEqual(m.chamadas,[]);assert.match(texto(m.h.output),/Aguarde uma consulta válida/);
});

test('ativar salvar e encerrar mantem configuracao aberta ate acao explicita',()=>{
 const m=montar();m.abrir();m.botao('Ativar Radar').props.onPress();m.render();
 assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));assert.deepEqual(m.chamadas,[['salvar',['A'],[],10],['ativar']]);
 m.c.estado='ativo';m.render();m.botao('Salvar alterações').props.onPress();m.render();
 assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));assert.deepEqual(m.chamadas.at(-1),['salvar',['A'],[],10]);
 assert.match(texto(m.h.output),/Alterações do Radar salvas/);
 m.botao('Encerrar acompanhamento').props.onPress();m.render();
 assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));assert.deepEqual(m.chamadas.at(-1),['encerrar']);
 m.botao('Voltar do Radar de Espera').props.onPress();m.render();
 assert.equal(nodes(m.h.output).some(n=>n.type==='Modal'),false);
});

test('sessao expirada mostra reativacao e permanece aberta apos renovar',()=>{
 const m=montar('encerrado');m.c.modoRemoto=true;m.c.estadoRemoto='expirado';m.c.expiraEm='2026-11-06T13:00:00Z';
 m.c.podeReativarRemoto=true;m.render();m.abrir();
 assert.equal(m.botao('Reativar Radar').props.disabled,false);assert.match(texto(m.h.output),/Sessão expirada/);
 m.botao('Reativar Radar').props.onPress();m.render();
 assert.deepEqual(m.chamadas,[['salvar',['A'],[],10],['ativar']]);assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));
 m.c.estadoRemoto='ativo';m.c.estado='ativo';m.c.podeReativarRemoto=false;m.render();
 assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));assert.ok(m.botao('Salvar alterações'));
});

test('sessao expirada habilita salvar BRT selecionado mesmo sem previa elegivel',()=>{
 const m=montar('encerrado');m.c.modoRemoto=true;m.c.estadoRemoto='expirado';m.c.expiraEm='2026-11-06T13:00:00Z';
 m.c.selecionadas=['brt-10','brt-12'];m.c.disponiveis=m.c.selecionadas.map((linhaId,i)=>({linhaId,linhaCodigo:String(10+i*2)}));
 m.c.previa=null;m.c.podeReativarRemoto=true;m.c.podeSolicitarAtivacao=true;m.render();m.abrir();
 assert.equal(m.botao('Reativar Radar').props.disabled,false);
 assert.equal(m.botao('Acompanhar linha 10').props.accessibilityState.checked,true);
 assert.equal(m.botao('Acompanhar linha 12').props.accessibilityState.checked,true);
});

test('reativa alvo preservado mesmo visualizando outra parada sem salvar rascunho',()=>{
 const m=montar('encerrado');m.c.modoRemoto=true;m.c.estadoRemoto='expirado';m.c.expiraEm='2026-11-06T13:00:00Z';
 m.c.outraParada=true;m.c.podeConfigurar=false;m.c.podeReativarRemoto=true;m.c.podeSolicitarAtivacao=true;
 m.c.selecionadas=[];m.c.disponiveis=[];m.c.chaveConfiguracao='outra';m.render();m.abrir();
 assert.equal(m.botao('Reativar Radar').props.disabled,false);
 m.botao('Reativar Radar').props.onPress();m.render();
 assert.deepEqual(m.chamadas,[['ativar']]);assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));
});

test('operacao em andamento nao bloqueia nem apaga a tela',()=>{
 const m=montar('ativo');m.c.modoRemoto=true;m.c.estadoRemoto='ativo';m.c.solicitando=true;m.c.operacaoRemota='atualizar';
 m.render();m.abrir();assert.equal(m.botao('Salvar alterações').props.disabled,false);
 assert.equal(m.botao('Encerrar acompanhamento').props.disabled,undefined);assert.equal(m.botao('Acompanhar linha 838').props.disabled,false);
 assert.doesNotMatch(texto(m.h.output),/Salvando|Ativando/);assert.equal(nodes(m.h.output).filter(n=>n.type==='ActivityIndicator').length,0);
});

test('reconciliacao em segundo plano nao bloqueia edicao nem salvamento',()=>{
 const m=montar('ativo');m.c.modoRemoto=true;m.c.estadoRemoto='ativo';m.c.solicitando=true;m.c.operacaoRemota='reconciliar';
 m.render();m.abrir();
 assert.equal(m.botao('Acompanhar linha 838').props.disabled,false);assert.equal(m.botao('Salvar alterações').props.disabled,false);
 assert.equal(nodes(m.h.output).filter(n=>n.type==='ActivityIndicator').length,0);
});

test('estado pendente informa confirmacao e permite verificar novamente',()=>{
 const m=montar('encerrado');m.c.modoRemoto=true;m.c.estadoRemoto='pendente';m.c.podeReativarRemoto=true;
 m.render();m.abrir();assert.match(texto(m.h.output),/Aguardando confirmação push/);
 const acao=m.botao('Verificar ativação');assert.equal(acao.props.disabled,false);acao.props.onPress();m.render();
 assert.deepEqual(m.chamadas.at(-1),['ativar']);assert.ok(nodes(m.h.output).some(n=>n.type==='Modal'));
});

test('ativacao remota usa a configuracao aplicada no mesmo toque',()=>{
 const m=montar('encerrado');m.c.modoRemoto=true;m.c.estadoRemoto='expirado';m.c.expiraEm='2026-11-06T13:00:00Z';
 m.c.podeReativarRemoto=true;
 const configuracao={paradaId:'stop',contextos:[{linhaId:'A',sentidoId:'ida',padraoOperacionalId:'op',padraoVersaoId:'v'}],
  linhasSelecionadas:['A'],linhasPrioritarias:[],antecedenciaMinutos:10};
 m.c.aplicarConfiguracao=(...args)=>{m.chamadas.push(['salvar',...args]);return configuracao;};
 m.c.ativar=(...args)=>{m.chamadas.push(['ativar',...args]);};
 m.render();m.abrir();m.botao('Reativar Radar').props.onPress();
 assert.deepEqual(m.chamadas,[['salvar',['A'],[],10],['ativar',configuracao]]);
});

function modal(root) {
  if (!root || typeof root !== 'object') return null;
  if (root.type === 'Modal') return root;
  const children = root.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const match = modal(child);
    if (match) return match;
  }
  return null;
}

function montarSolicitacao(solicitacao) {
  const h = criarHarness();
  const estrutura = h.carregar('../types/estruturaV2.ts');
  const apresentacao = h.carregar('../services/searchPresentation.ts', { '@/src/types/estruturaV2': estrutura });
  const chamadas = { ativar: 0, concluidas: [] };
  const cores = new Proxy({}, { get: (_target, key) => String(key) });
  const component = h.carregar('../components/mapaComponents/radarEsperaSection.tsx', {
    '@/src/components/ui/EstrelaFavorito': { __esModule: true, default: 'EstrelaFavorito' },
    '@/src/components/ui/CheckSelecao': { __esModule: true, default: 'CheckSelecao' },
    '@/src/components/ui/BotaoFechar': { __esModule: true, default: 'BotaoFechar' },
    '@/src/services/searchPresentation': apresentacao,
    '@/src/components/ui/ToastAcao': { mostrarToast: () => {} },
    '../../services/radarProgramacoesSelecao': {
      linhasParadaProgramacao: async () => [], contextosLinhaProgramacao: async () => [] },
    '../../services/mobilidadeRio': { buscarModais: async () => [] },
    '../../constants/modaisMapa': { identidadeModalMapa: (id) => ({ cor: '#123456', Icon: id }) },
    '../../constants/coresRamalTrem': { CORES_RAMAIS_TREM: {} },
    '../../types/estruturaV2': estrutura,
    '../ui/EstadoErro': { __esModule: true, default: 'EstadoErro' },
    'react-native': Object.fromEntries(['ActivityIndicator', 'Modal', 'Pressable', 'ScrollView', 'StatusBar', 'Text', 'TextInput', 'View']
      .map((name) => [name, name])),
    'lucide-react-native': Object.fromEntries(['ArrowLeft', 'Bell', 'Check', 'ChevronDown', 'ChevronRight', 'Clock', 'Radar', 'Search', 'Star', 'X']
      .map((name) => [name, name])),
    '../iconesModais': Object.fromEntries(['IconeBarca', 'IconeMetro', 'IconeTrem', 'IconeVlt'].map((n) => [n, n])),
    '../../services/gradeHorarios': { buscarGradeBarca: async () => null, formatarHoraLocal: () => '12:10', indiceProximaSaida: () => 0 },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '@/src/hooks/useTema': { useTema: () => ({ cores, temaAtual: 'claro' }) },
    './radarVehicleCard': { fundoIdentificador: () => '#000', textoSobreCor: () => '#fff' },
    '../tutorial/TutorialTarget':{__esModule:true,default:'TutorialTarget'},
 '../tutorial/TutorialOverlay':{__esModule:true,default:'TutorialOverlay'},
 '../tutorial/TutorialProvider':{useTutorial:()=>({step:null,setRadarDraftPending:()=>{},setRadarHost:()=>{}})},
 './radarProgramado/EntradaRadarProgramado':{__esModule:true,default:'RadarProgramado'},
 '@/src/services/apresentacaoRadar':{
  textoFrescorConsulta:(status,atualizadoEm,agora)=>status==='erro'
    ?`Falha ao atualizar · exibindo dados de há ${Math.floor((agora-atualizadoEm)/60000)} min.`
    :`Atualizado há ${Math.floor((agora-atualizadoEm)/1000)} s.`,
  textoIdadeGps:(instante,agora)=>instante==null?'sem horário de GPS nesta consulta'
    :`GPS mais recente há ${Math.floor((agora-instante)/60000)} min`,
  textoProximaConsulta:(status,proxima,agora)=>proxima==null?null
    :`próxima consulta em ${Math.ceil((proxima-agora)/1000)} s`},
 './radarAvisosPorVoz': 'RadarAvisosPorVoz',
    './ajudaRadar':{BotaoAjudaRadar:'BotaoAjudaRadar',CaixaAjudaRadar:'CaixaAjudaRadar'},
  }).default;
  const controle = {
    modoRemoto: false, estado: 'encerrado', estadoRemoto: 'inativo', expiraEm: null,
    chaveConfiguracao: 'station-b-context', podeConfigurar: true, podeSolicitarAtivacao: true,
    podeReativarRemoto: false, podeAtivar: true, solicitando: false, operacaoRemota: null,
    erroPreferencias: null, mensagem: null, motivoPausa: null, outraParada: false,
    paradaNome: 'Estação B', selecionadas: ['line-b'], disponiveis: [], destinos: {}, previa: null,
    preferencias: { prioritarias: [], janelaMinutos: 10 },
    aplicarConfiguracao() {}, ativar() { chamadas.ativar++; }, encerrar() {},
  };
  const props = { controle, solicitacaoAbrir: solicitacao,
    onSolicitacaoConcluida: (request) => chamadas.concluidas.push(request) };
  const render = () => h.render(() => component(props));
  render();
  return { h, props, render, chamadas };
}

test('pedido vindo da ficha abre o painel no contexto selecionado sem ativar o Radar', () => {
  const m = montarSolicitacao(0);
  assert.equal(modal(m.h.output), null);
  m.props.solicitacaoAbrir = 1;
  m.render();
  assert.equal(modal(m.h.output)?.props.visible, true);
  assert.deepEqual(m.chamadas.concluidas, [1]);
  assert.equal(m.chamadas.ativar, 0);
  m.h.unmount();
});
test('VLT legivel pelo numero e cor e barca pelo destino da saida',()=>{
 const m=montar();m.c.paradaNome='Arariboia';m.c.paradaCodigo='ARARIBOIA';
 m.c.selecionadas=['V','F'];
 m.c.disponiveis=[
  {linhaId:'V',linhaCodigo:'VLT4',nomeExibicao:'VLT4',modal:'vlt',cor:'#F97316'},
  {linhaId:'F',linhaCodigo:'BARCA-ARARIBOIA',nomeExibicao:'Arariboia',modal:'barca',cor:'#0284C7'}];
 m.c.destinos={V:'Praia Formosa · Santos Dumont',F:'Arariboia · Praça XV'};
 m.render();m.abrir();
 assert.ok(m.botao('Acompanhar linha Linha 4 Laranja'));
 assert.ok(m.botao('Acompanhar linha Barca para Praça XV'));
 const textoTela=texto(m.h.output);
 assert.match(textoTela,/Linha 4 Laranja/);
 assert.match(textoTela,/Praia Formosa/);
 assert.match(textoTela,/Barca para Praça XV/);
 assert.doesNotMatch(textoTela,/VLT4|BARCA-ARARIBOIA/);
});

test('outras linhas recolhidas com busca quando a parada tem muitas linhas',()=>{
 const m=montar();m.c.disponiveis=[{linhaId:'A',linhaCodigo:'838',cor:'#007AFF'},
  ...Array.from({length:9},(_,i)=>({linhaId:'L'+i,linhaCodigo:String(900+i),nomeExibicao:'Linha '+(900+i),cor:'#333'}))];
 m.c.destinos={A:'Terminal Magarça',L3:'Campo Grande'};m.render();
 m.botao('Gerenciar Radar de Espera').props.onPress();m.render();
 assert.ok(m.botao('Acompanhar linha 838'));
 assert.equal(m.botao('Acompanhar linha 903'),undefined);
 assert.match(texto(m.h.output),/Outras linhas nesta parada\s+\(\s*9\s*\)/);
 m.botao('Mostrar outras linhas nesta parada').props.onPress();m.render();
 const busca=nodes(m.h.output).find(n=>n.type==='TextInput');
 assert.ok(busca);busca.props.onChangeText('campo');m.render();
 assert.ok(m.botao('Acompanhar linha 903'));
 assert.equal(m.botao('Acompanhar linha 904'),undefined);
 m.botao('Acompanhar linha 903').props.onPress();m.render();
 assert.equal(m.botao('Acompanhar linha 903').props.accessibilityState.checked,true);
 m.botao('Priorizar linha 903').props.onPress();m.render();
 assert.equal(m.botao('Priorizar linha 903').props.accessibilityState.checked,true);
});

const LINHAS_ENDPOINT = [
 {linhaId:'A',codigo:'838',nome:'Terminal Campo Grande - Terminal Magarça',sentidoId:'ida',sentido:'Terminal Magarça'},
 {linhaId:'X',codigo:'855',nome:'Terminal Magarça - Terminal Pingo D’Água',sentidoId:'ida',sentido:'Campo Grande'},
 {linhaId:'Y',codigo:'10',nome:'Santa Cruz - Terminal Alvorada',modalId:'m-brt',sentidoId:'ida',sentido:'Terminal Alvorada'}];
function montarUmaLinhaNoMapa(opcoes = {}) {
 const m=montar('ativo',{modoRemoto:true,paradaId:'stop',modal:'onibus',
  linhasParada:LINHAS_ENDPOINT,modais:[{id:'m-brt',nome:'BRT'}],...opcoes});
 m.c.estadoRemoto='ativo';
 m.c.disponiveis=[{linhaId:'A',linhaCodigo:'838',modal:'onibus',cor:'#007AFF'}];
 m.c.selecionadas=['A'];m.c.destinos={A:'Terminal Magarça'};m.render();
 return m;
}
async function abrirEExpandir(m) {
 m.botao('Gerenciar Radar de Espera').props.onPress();m.render();
 await m.h.flush();
 const outras=m.botao('Mostrar outras linhas nesta parada');
 if(outras){outras.props.onPress();m.render();}
}

test('outras linhas vem do endpoint mesmo com uma linha no mapa e filtram pelo modal',async()=>{
 const m=montarUmaLinhaNoMapa();
 await abrirEExpandir(m);
 // Total real da parada no modal atual: 838 do mapa + 855 do endpoint; BRT fora.
 assert.match(texto(m.h.output),/1\s+de\s+2/);
 assert.match(texto(m.h.output),/Outras linhas nesta parada\s*\(\s*1\s*\)/);
 assert.ok(m.botao('Acompanhar linha 855'));
 assert.equal(m.botao('Acompanhar linha 10'),undefined);
 assert.match(texto(m.h.output),/Não acompanhada/);
 assert.equal(m.botao('Acompanhar linha 855').props.accessibilityState.checked,false);
});

test('marcar linha nova resolve contexto, bloqueia salvar resolvendo e salva com contextos extras',async()=>{
 const m=montarUmaLinhaNoMapa({contextos:async()=>[
  {linhaId:'X',sentidoId:'ida',padraoOperacionalId:'op-x',padraoVersaoId:'v-x',destino:'Campo Grande'}]});
 await abrirEExpandir(m);
 m.botao('Acompanhar linha 855').props.onPress();m.render();
 assert.equal(m.botao('Salvar alterações').props.disabled,true);
 assert.match(texto(m.h.output),/Carregando sentidos/);
 await m.h.flush();
 assert.equal(m.botao('Acompanhar linha 855').props.accessibilityState.checked,true);
 assert.equal(m.botao('Salvar alterações').props.disabled,false);
 assert.match(texto(m.h.output),/Campo Grande/);
 m.botao('Priorizar linha 855').props.onPress();m.render();
 m.botao('Salvar alterações').props.onPress();m.render();
 assert.deepEqual(m.chamadas,[['salvar',['A','X'],['X'],10,undefined,
  [{linhaId:'X',sentidoId:'ida',padraoOperacionalId:'op-x',padraoVersaoId:'v-x'}]]]);
});

test('linha nova sem sentido valido ou com falha desmarca e avisa',async()=>{
 for(const contextos of [async()=>[],async()=>{throw new Error('rede');}]){
  const m=montarUmaLinhaNoMapa({contextos});
  await abrirEExpandir(m);
  m.botao('Acompanhar linha 855').props.onPress();m.render();
  await m.h.flush();
  assert.equal(m.botao('Acompanhar linha 855').props.accessibilityState.checked,false);
  assert.equal(m.toasts.length,1);
  assert.match(m.toasts[0].titulo,/sentidos/i);
  assert.equal(m.botao('Salvar alterações').props.disabled,false);
  m.botao('Salvar alterações').props.onPress();m.render();
  assert.deepEqual(m.chamadas,[['salvar',['A'],[],10]]);
 }
});

test('carregando outras linhas bloqueia salvar e erro oferece tentar novamente',async()=>{
 const pendente=adiada();let tentativas=0;
 const m=montarUmaLinhaNoMapa({linhasParada:()=>{
  tentativas+=1;
  if(tentativas===1)return pendente.promise;
  if(tentativas===2)throw new Error('rede');
  return LINHAS_ENDPOINT;
 }});
 m.botao('Gerenciar Radar de Espera').props.onPress();m.render();
 assert.match(texto(m.h.output),/Carregando linhas desta parada/);
 assert.match(texto(m.h.output),/1\s+de\s+…/);
 assert.equal(m.botao('Salvar alterações').props.disabled,true);
 pendente.reject(new Error('rede'));await m.h.flush();
 const erro=nodes(m.h.output).find(n=>n.type==='EstadoErro');
 assert.ok(erro);assert.match(erro.props.titulo,/consultar as linhas/);
 assert.equal(m.botao('Salvar alterações').props.disabled,false);
 erro.props.aoTentarNovamente();m.render();await m.h.flush();
 // Segunda tentativa tambem falha; a terceira traz as linhas.
 nodes(m.h.output).find(n=>n.type==='EstadoErro').props.aoTentarNovamente();
 m.render();await m.h.flush();
 assert.match(texto(m.h.output),/1\s+de\s+2/);
 assert.ok(m.botao('Mostrar outras linhas nesta parada'));
});
