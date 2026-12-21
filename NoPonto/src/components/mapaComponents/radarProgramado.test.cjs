const test = require('node:test');
const assert = require('node:assert/strict');
const { criarHarness, adiada } = require('../../hooks/radarTestHarness.cjs');
const { temas } = require('../../constants/tema.ts');
const nodes = v => Array.isArray(v) ? v.flatMap(nodes) : v && typeof v === 'object' ? [v,...nodes(v.props?.children)] : [];
const text = v => Array.isArray(v) ? v.map(text).join('') : v && typeof v === 'object' ? text(v.props?.children) : v == null || typeof v==='boolean' ? '' : String(v);
const saved = {id:'saved',nome:'Trabalho',fuso:'America/Fortaleza',horaLocal:'08:00:00',dataLocal:null,dias:[1,2,3,4,5],estado:'ativa',revisao:7,
 configuracao:{paradaId:'original',contextos:[{linhaId:'L',sentidoId:'S',padraoOperacionalId:'O',padraoVersaoId:'V'}],linhasSelecionadas:['L'],linhasPrioritarias:['L'],antecedenciaMinutos:5},proximaExecucaoUtc:'2026-12-20T11:00:00Z'};
function montar(theme='claro',list=[],custom={}) {
 const h=criarHarness(),calls=[];
 const entry={linhas:[{linhaId:'L',ativa:true},{linhaId:'L1',ativa:true}],itinerarios:{},realtime:{},parada:{parada:{paradaId:'automatica',nome:'Mais próxima'}},paradaAberta:{paradaId:'manual',nome:'Parada escolhida no mapa'},modal:'todos'};
 const api={pushConfirmado:custom.pushConfirmado ?? true,assinar:()=>()=>{},reconciliar:async()=>{},prepararProgramacoes:async()=>{calls.push('preparar');if(custom.preparar)return custom.preparar();},requisitarProgramacoes:async(method,suffix,body)=>{calls.push({method,suffix,body});return method==='GET' ? suffix ? saved : list : {};}};
 const linhasMock=custom.linhasParada ?? (async id=>{calls.push({stop:id});return [1,2,3,4,5].map(i=>({linhaId:i===5?'L':`L${i}`,codigo:i===5?'838':String(i),nome:i===5?'Linha sugerida':`Linha ${i}`}));});
 const contextosMock=custom.contextos ?? (async(id,l)=>[{linhaId:l.linhaId,sentidoId:'S',padraoOperacionalId:'O',padraoVersaoId:'V',destino:'Centro'},{linhaId:l.linhaId,sentidoId:'S2',padraoOperacionalId:'O2',padraoVersaoId:'V2',destino:'Bairro'}]);
 const programacoes=h.carregar('../services/radarProgramacoes.ts');
 const avisoPrevio=h.carregar('../services/radarAvisoPrevio.ts');
 const escolhaParada={pendente:null,solicitarEscolhaParadaProgramacao(pedido){escolhaParada.pedido=pedido;return new Promise(resolve=>{escolhaParada.resolver=resolve;});}};
 const repeticao=h.carregar('../components/mapaComponents/radarProgramado/repeticao.ts');
 const opcoesRepeticao=h.carregar('../components/mapaComponents/radarProgramado/OpcoesRepeticao.tsx',{
  'react-native':Object.fromEntries(['View','Text','Pressable'].map(n=>[n,n])),
  'lucide-react-native':Object.fromEntries(['CalendarClock','Check','ChevronRight'].map(n=>[n,n])),
  '../../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  './repeticao':repeticao,
 });
 const seletores=h.carregar('../components/mapaComponents/radarProgramado/seletores.ts');
 const seletorHorario=h.carregar('../components/mapaComponents/radarProgramado/SeletorHorario.tsx',{
  'react-native':Object.fromEntries(['Modal','View','Text','Pressable','ScrollView'].map(n=>[n,n])),
  '../../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  '../../../utils/haptics':{hapticTick(){},hapticConfirmacao(){}},
  '@/src/components/ui/PressablePadrao':{__esModule:true,default:'Pressable'},
  './seletores':seletores,
 });
 const seletorData=h.carregar('../components/mapaComponents/radarProgramado/SeletorData.tsx',{
  'react-native':Object.fromEntries(['Modal','View','Text','Pressable'].map(n=>[n,n])),
  'lucide-react-native':Object.fromEntries(['ChevronLeft','ChevronRight'].map(n=>[n,n])),
  '../../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  './repeticao':repeticao,
  './seletores':seletores,
 });
 const snapshotCache=custom.snapshot ?? null;
 const cacheMock={
  snapshotProgramacoesEmMemoria:()=>snapshotCache,
  carregarSnapshotProgramacoes:async()=>snapshotCache,
  assinarSnapshotProgramacoes:()=>()=>{},
  salvarSnapshotProgramacoes:async snapshot=>snapshot,
 };
 const preloadMock={atualizarProgramacoesRadar:custom.atualizarProgramacoes ?? (async()=>{
  const listaAtual=await api.requisitarProgramacoes('GET');
  return {atualizadoEm:Date.now(),lista:listaAtual,nomesParadas:{original:'Parada original'},nomesLinhas:{L:'838 · Linha sugerida'}};
 })};
 const interruptor=h.carregar('../components/ui/Interruptor.tsx',{
  'react-native':{View:'View'},
  './PressablePadrao':{__esModule:true,default:'Pressable'},
  '../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  '../../utils/haptics':{hapticConfirmacao(){}},
 });
 const cardProgramacao=h.carregar('../components/mapaComponents/radarProgramado/CardProgramacao.tsx',{
  'react-native':Object.fromEntries(['View','Text','Pressable'].map(n=>[n,n])),
  'lucide-react-native':Object.fromEntries(['CalendarClock','Copy','MapPin','MoreVertical','Pencil','Star','Trash2'].map(n=>[n,n])),
  '../../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  '@/src/components/ui/PressablePadrao':{__esModule:true,default:'Pressable'},
  '@/src/components/ui/Interruptor':interruptor,
  './repeticao':repeticao,
 });
 const Component=h.carregar('../components/mapaComponents/radarProgramado.tsx',{
  'react-native':{...Object.fromEntries(['ActivityIndicator','View','Text','TextInput','Pressable','ScrollView'].map(n=>[n,n])),AppState:h.appState,BackHandler:{addEventListener:()=>({remove(){}})}},
  'lucide-react-native':Object.fromEntries(['ArrowLeft','CalendarClock','Clock3','Pencil','Power','Trash2','Star','MapPin','Plus','Minus','RefreshCw','BellRing','Check','ChevronRight','ChevronDown'].map(n=>[n,n])),
  '../../hooks/useTema':{useTema:()=>({cores:temas[theme].cores,temaAtual:theme})},
  '../Confirmacao':{__esModule:true,default:'Confirmacao'},
  '../../services/radarProgramacoesSelecao':{linhasParadaProgramacao:linhasMock,contextosLinhaProgramacao:contextosMock},
  '../../services/radarParadaMetadata':{metadataParadaRadar:async()=>({nome:'Parada original'})},
  '../../services/radarRemotoAndroid':{radarRemotoAndroid:api},
  '../../services/pushEnrollment':{garantirEnrollmentsPush:async opcoes=>{calls.push({garantirPush:opcoes});return true;}},
  '../../services/radarProgramacoes':programacoes,
  '../../services/radarProgramacoesCache':cacheMock,
  '../../services/radarProgramacoesPreload':preloadMock,
  '../../services/radarAvisoPrevio':avisoPrevio,
  '../../services/escolhaParadaProgramacao':escolhaParada,
  'expo-router':{router:{navigate:(rota)=>calls.push({navegou:rota})}},
  '../../constants/navegacao':{ALTURA_NAVBAR:58,alturaTotalNavBar:inset=>58+Math.max(0,inset)},
  'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:custom.insetInferior ?? 48})},
  './radarProgramado/CardProgramacao':cardProgramacao,
  '@/src/components/ui/Skeleton':{__esModule:true,default:'Skeleton'},
  '../demo/InterfaceDemo':{useMovimentoReduzido:()=>false},
  '../../utils/haptics':{hapticConfirmacao(){}},
  '../tutorial/TutorialTarget':{__esModule:true,default:'TutorialTarget'},
  '../ui/PressablePadrao':{__esModule:true,default:'Pressable'},
  '../tutorial/TutorialProvider':{useTutorial:()=>({step:null,chapter:0})},
  './radarProgramado/OpcoesRepeticao':opcoesRepeticao,
  './radarProgramado/SeletorHorario':seletorHorario,
  './radarProgramado/SeletorData':seletorData,
  './radarProgramado/repeticao':repeticao,
 }).default;
 // Expande componentes-funcao filhos para o teste enxergar a arvore final.
 const expandir=v=>Array.isArray(v)?v.map(expandir):v&&typeof v==='object'
  ?typeof v.type==='function'?expandir(v.type(v.props)):{...v,props:{...v.props,children:expandir(v.props?.children)}}:v;
 const render=()=>h.render(()=>expandir(Component({ativo:true,...(custom.props??{})})));
 const find=label=>nodes(h.output).find(n=>n.props?.accessibilityLabel===label || n.type==='Pressable' && text(n.props.children)===label);
 const tap=label=>{const b=find(label);assert.ok(b,label);assert.notEqual(b.props.disabled,true,`${label} desabilitado`);b.props.onPress();render();};
 const settle=async()=>{await h.flush();await h.flush();};
 render();
 return {h,entry,api,calls,avisoPrevio,escolhaParada,render,find,tap,settle,async open(){avisoPrevio.solicitarAberturaRadarProgramado(null,h.now,{paradaAberta:entry.paradaAberta,linhas:entry.linhas,sugeridas:['L']});render();await settle();}};
}
for (const theme of ['claro','escuro']) test(`criacao usa parada manual e rascunho isolado no tema ${theme}`,async()=>{
 const m=montar(theme),before=JSON.stringify(m.entry);await m.open();assert.equal(m.find('Nova programação').props.style.backgroundColor,'#FFC107');m.tap('Nova programação');await m.settle();
 assert.match(text(m.h.output),/Parada escolhida no mapa/);
 const ordemTela=text(m.h.output);
 assert.ok(ordemTela.indexOf('NOME DA PROGRAMAÇÃO') < ordemTela.indexOf('PARADA MONITORADA'));
 assert.ok(ordemTela.indexOf('NOME DA PROGRAMAÇÃO') < ordemTela.indexOf('Começar às'));
 assert.ok(nodes(m.h.output).some(n=>n.type==='View' && n.props.style?.backgroundColor===temas[theme].cores.fundoApp));
 const scroll=nodes(m.h.output).find(n=>n.type==='ScrollView');
 assert.equal(scroll.props.overScrollMode,'never');
 assert.equal(nodes(scroll).some(n=>n.props?.accessibilityLabel==='Salvar programação'),false);
 assert.equal(m.find('Salvar programação').props.style.backgroundColor,'#FFC107');
 // Rodape acima da NavBar com inset de tres botoes (48): 58 + 48 + 12.
 const rodapeSalvar=nodes(m.h.output).find(n=>n.props?.style?.paddingBottom===118);
 assert.ok(rodapeSalvar,'rodape de salvar acima da NavBar com inset');
 assert.equal(m.find('Salvar programação').props.style.flexDirection,'row');
 assert.equal(m.find('Nova programação'),undefined);
  assert.equal(m.find('Diminuir antecedência').props.disabled,false);
 for(let i=0;i<3;i++)m.tap('Diminuir antecedência');assert.equal(m.find('Diminuir antecedência').props.disabled,true);
 for(let i=0;i<13;i++)m.tap('Aumentar antecedência');assert.equal(m.find('Aumentar antecedência').props.disabled,true);assert.equal(m.find('Buscar parada por nome'),undefined);
 assert.ok(m.calls.some(c=>c.stop==='manual'));assert.equal(m.calls.some(c=>c.stop==='automatica'),false);
 const rows=nodes(m.h.output).filter(n=>n.props?.accessibilityLabel?.startsWith('Monitorar linha '));
 assert.equal(rows[0].props.accessibilityLabel,'Monitorar linha 838');
 assert.equal(rows[0].props.style.flexDirection,'row');
 assert.equal(rows[0].props.style.alignItems,'center');
 assert.equal(text(m.h.output).split('Sugerida').length-1,1);assert.equal(rows.length,3);
 m.tap('Ver todas as linhas (5)');assert.equal(nodes(m.h.output).filter(n=>n.props?.accessibilityLabel?.startsWith('Monitorar linha ')).length,5);
 m.tap('Monitorar linha 838');await m.settle();m.tap('Sentido Bairro');m.tap('Priorizar Linha sugerida');
 assert.equal(m.find('Priorizar Linha sugerida').props.accessibilityState.checked,true);
 m.tap('Horário de início: 08:00');m.tap('Hora 09');m.tap('Minuto 30');m.tap('Confirmar horário');m.tap('Uma vez');m.tap('Próximo mês');m.tap('Dia 25');m.tap('Confirmar data');const esperado=new Date();esperado.setMonth(esperado.getMonth()+1,25);assert.ok(text(m.h.output).includes(`25/${String(esperado.getMonth()+1).padStart(2,'0')}/${esperado.getFullYear()}`));
 m.tap('Salvar programação');await m.settle();const sent=m.calls.find(c=>c.method==='POST');assert.ok(sent);
 assert.equal(sent.body.configuracao.paradaId,'manual');assert.equal(sent.body.horaLocal,'09:30:00');assert.equal(sent.body.dataLocal,`${esperado.getFullYear()}-${String(esperado.getMonth()+1).padStart(2,'0')}-25`);assert.deepEqual(sent.body.dias,[]);
 assert.deepEqual(sent.body.configuracao.contextos,[{linhaId:'L',sentidoId:'S',padraoOperacionalId:'O',padraoVersaoId:'V'}]);assert.deepEqual(sent.body.configuracao.linhasPrioritarias,['L']);
 assert.equal(JSON.stringify(m.entry),before);
 assert.match(text(m.h.output),/Programação criada/);assert.equal(m.h.timerCount,1);
 await m.h.avancar(4000);assert.equal(m.h.timerCount,0);assert.doesNotMatch(text(m.h.output),/Programação criada/);
});
for (const operation of ['Editar','Duplicar']) test(`${operation} preserva parada salva mesmo com mapa em outra parada`,async()=>{
 const m=montar('claro',[saved]);await m.open();m.tap('Ações de Trabalho');m.tap(operation);await m.settle();
 assert.ok(m.calls.some(c=>c.stop==='original'));assert.equal(m.calls.some(c=>c.stop==='manual'),false);
 m.entry.paradaAberta={paradaId:'nova',nome:'Outra parada'};m.render();
 // Copia no mesmo horario conflita com a original; muda a hora para salvar.
 if(operation==='Duplicar'){m.tap('Horário de início: 08:00');m.tap('Hora 09');m.tap('Confirmar horário');}
 m.tap('Salvar programação');await m.settle();const sent=m.calls.find(c=>c.method===(operation==='Editar'?'PUT':'POST'));assert.ok(sent);
 assert.equal(sent.body.configuracao.paradaId,'original');assert.equal(sent.body.revisaoEsperada,operation==='Editar'?7:0);assert.equal(sent.suffix,operation==='Editar'?'/saved':'');
 assert.deepEqual(sent.body.configuracao.contextos,saved.configuracao.contextos);assert.deepEqual(sent.body.dias,[1,2,3,4,5]);
});
test('sem parada oferece escolher parada no mapa em vez de banner',async()=>{
 const m=montar();m.entry.paradaAberta=null;await m.open();
 assert.equal(m.find('Nova programação'),undefined);
 assert.match(text(m.h.output),/escolha primeiro a parada/);
 m.tap('Escolher parada no mapa');
 assert.equal(m.find('Salvar programação'),undefined);
 m.escolhaParada.resolver({paradaId:'nova',nome:'Parada nova',latitude:0,longitude:0,ordem:0,posicaoLinha:0});
 await m.settle();
 assert.match(text(m.h.output),/Parada nova/);
 assert.ok(m.find('Salvar programação'));
});
test('tela inicial mostra skeleton enquanto carrega programacoes',async()=>{
 const m=montar(),d=adiada();m.api.requisitarProgramacoes=async()=>d.promise;
 void m.open();
 assert.ok(m.find('Carregando programações'));
 assert.equal(text(m.h.output).includes('Seu Radar, na sua rotina'),false);
 d.resolve([]);await m.settle();
 assert.equal(m.find('Carregando programações'),undefined);
 assert.match(text(m.h.output),/Seu Radar, na sua rotina/);
});
test('cache local abre a lista na hora sem skeleton e atualiza em segundo plano',async()=>{
 const snapshot={atualizadoEm:Date.now(),lista:[saved],nomesParadas:{original:'Parada original'},nomesLinhas:{L:'838 · Linha sugerida'}};
 const m=montar('claro',[],{snapshot}),d=adiada();
 m.api.requisitarProgramacoes=async()=>d.promise;
 void m.open();
 // Antes de qualquer resposta de rede, o card conhecido ja esta na tela.
 assert.match(text(m.h.output),/Trabalho/);
 assert.equal(m.find('Carregando programações'),undefined);
 d.resolve([]);await m.settle();
 assert.match(text(m.h.output),/Seu Radar, na sua rotina/);
});
test('cache vazio conhecido abre direto no estado vazio sem skeleton',async()=>{
 const snapshot={atualizadoEm:Date.now(),lista:[],nomesParadas:{},nomesLinhas:{}};
 const m=montar('claro',[],{snapshot}),d=adiada();
 m.api.requisitarProgramacoes=async()=>d.promise;
 void m.open();
 assert.equal(m.find('Carregando programações'),undefined);
 assert.match(text(m.h.output),/Seu Radar, na sua rotina/);
 d.resolve([]);await m.settle();
});
test('prepara notificacoes automaticamente ao abrir sem exigir toque',async()=>{
 const m=montar('claro',[],{pushConfirmado:false,preparar:async()=>{}});
 await m.open();
 assert.ok(m.calls.includes('preparar'));
 // Preparar o push da programacao tambem registra o enrollment de avisos.
 assert.ok(m.calls.some(c=>c.garantirPush?.incluirRadar===false));
 assert.match(text(m.h.output),/Notificações prontas/);
 assert.equal(m.find('Ativar notificações'),undefined);
 assert.notEqual(m.find('Nova programação').props.disabled,true);
});
test('expandir linha mostra skeleton inline sem bloquear',async()=>{
 const d=adiada();let chamadas=0;
 const m=montar('claro',[],{contextos:async()=>{chamadas++;return d.promise;}});
 await m.open();m.tap('Nova programação');await m.settle();
 m.tap('Sentidos da linha 2');
 assert.ok(m.find('Carregando sentidos da linha'));
 assert.notEqual(m.find('Salvar programação').props.disabled,true);
 d.resolve([{linhaId:'L2',sentidoId:'S',padraoOperacionalId:'O',padraoVersaoId:'V',destino:'Centro'}]);
 await m.settle();
 assert.equal(m.find('Carregando sentidos da linha'),undefined);
 assert.ok(m.find('Sentido Centro'));assert.equal(chamadas,1);
});
test('selecionar linha em background faz rollback e avisa em toast ao falhar',async()=>{
 const d=adiada();
 const m=montar('claro',[],{contextos:async()=>d.promise});
 await m.open();m.tap('Nova programação');await m.settle();
 m.tap('Monitorar linha 838');
 assert.equal(m.find('Monitorar linha 838').props.accessibilityState.checked,true);
 assert.ok(m.find('Carregando sentidos da linha'));
 assert.notEqual(m.find('Salvar programação').props.disabled,true);
 d.reject(new Error('falha'));await m.settle();
 assert.equal(m.find('Monitorar linha 838').props.accessibilityState.checked,false);
 assert.match(text(m.h.output),/Não foi possível carregar os sentidos desta linha/);
 await m.h.avancar(4000);assert.equal(m.h.timerCount,0);
});
test('salvar aguarda sentidos de linha selecionada carregando',async()=>{
 const d=adiada();
 const m=montar('claro',[],{contextos:async()=>d.promise});
 await m.open();m.tap('Nova programação');await m.settle();
 m.tap('Monitorar linha 838');
 assert.ok(m.find('Carregando sentidos da linha'));
 m.tap('Salvar programação');await m.settle();
 assert.equal(m.calls.some(c=>c.method==='POST'),false);
 assert.match(text(m.h.output),/Aguarde carregar os sentidos das linhas selecionadas/);
 d.resolve([{linhaId:'L',sentidoId:'S',padraoOperacionalId:'O',padraoVersaoId:'V',destino:'Centro'}]);
 await m.settle();
 m.tap('Salvar programação');await m.settle();
 const sent=m.calls.find(c=>c.method==='POST');assert.ok(sent);
 assert.deepEqual(sent.body.configuracao.linhasSelecionadas,['L']);
});
test('interruptor do card pausa sem acao Pausar no menu',async()=>{
 const m=montar('claro',[saved]);await m.open();
 const interruptor=m.find('Desativar programação Trabalho');
 assert.ok(interruptor);assert.equal(interruptor.props.accessibilityRole,'switch');
 assert.equal(interruptor.props.accessibilityState.checked,true);
 assert.ok(interruptor.props.style.height>=48);assert.ok(interruptor.props.style.width>=56);
 assert.ok(interruptor.props.hitSlop>=8);assert.ok(interruptor.props.pressRetentionOffset>=32);
 // Sem Switch nativo no card: ele capturava o toque e o corpo do
 // interruptor nao clicava, so as bordas da area.
 assert.equal(nodes(m.h.output).some(n=>n.type==='Switch'),false);
 const trilho=nodes(interruptor).find(n=>n.props?.style?.width===54);
 assert.equal(trilho.props.pointerEvents,'none');
 assert.equal(interruptor.props.disabled,undefined);
 interruptor.props.onPress();await m.settle();
 const sent=m.calls.find(c=>c.method==='PUT'&&c.suffix==='/saved');assert.ok(sent);
 assert.equal(sent.body.ativa,false);
 m.tap('Ações de Trabalho');
 assert.match(text(m.h.output),/Editar/);assert.match(text(m.h.output),/Duplicar/);assert.match(text(m.h.output),/Excluir/);
 assert.equal(text(m.h.output).includes('Pausar'),false);
});
test('pedido do aviso previo cai em Rotinas com a lista e o menu abertos',async()=>{
 const m=montar('claro',[saved]);
 m.avisoPrevio.solicitarAberturaRadarProgramado('saved',m.h.now);
 m.render();await m.settle();
 assert.equal(nodes(m.h.output).some(n=>n.type==='Modal'),false);
 assert.ok(m.calls.some(c=>c.navegou==='/favoritos'));
 assert.match(text(m.h.output),/Trabalho/);
 assert.match(text(m.h.output),/Editar/);
});

test('card inteiro abre edicao e menu flutua sobre o card',async()=>{
 const m=montar('claro',[saved]);await m.open();
 m.tap('Ações de Trabalho');
 const menu=nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Opções de Trabalho');
 assert.ok(menu);assert.equal(menu.props.style.position,'absolute');assert.ok(menu.props.style.elevation>0);
 assert.equal(nodes(m.h.output).find(n=>n.props?.style?.width===26).props.style.backgroundColor,temas.claro.cores.fundoPainel);
 m.tap('Editar programação Trabalho');await m.settle();
 assert.ok(m.find('Salvar programação'));
 assert.ok(m.find('Desativar programação'));assert.ok(m.find('Excluir programação'));
});
test('desativar e ativar na edicao nao fecha a tela',async()=>{
 const m=montar('claro',[saved]);await m.open();
 m.tap('Editar programação Trabalho');await m.settle();
 let estadoServidor='ativa';
 const requisitarOriginal=m.api.requisitarProgramacoes;
 m.api.requisitarProgramacoes=async(method,suffix,body)=>{
   if(method==='PUT'&&suffix==='/saved') estadoServidor=body.ativa?'ativa':'pausada';
   if(method==='GET'&&suffix==='/saved') return {...saved,estado:estadoServidor};
   return requisitarOriginal(method,suffix,body);};
 m.tap('Desativar programação');await m.settle();
 let sent=m.calls.filter(c=>c.method==='PUT'&&c.suffix==='/saved').at(-1);assert.ok(sent);
 assert.equal(sent.body.ativa,false);
 // Continua editando, com o estado atualizado no lugar.
 assert.ok(m.find('Salvar programação'));assert.ok(m.find('Ativar programação'));
 m.tap('Ativar programação');await m.settle();
 sent=m.calls.filter(c=>c.method==='PUT'&&c.suffix==='/saved').at(-1);
 assert.equal(sent.body.ativa,true);
 assert.ok(m.find('Salvar programação'));assert.ok(m.find('Desativar programação'));
 // Salvar depois de alternar usa a revisao relida e ai sim fecha.
 m.tap('Salvar programação');await m.settle();
 sent=m.calls.filter(c=>c.method==='PUT'&&c.suffix==='/saved').at(-1);
 assert.equal(sent.body.revisaoEsperada,7);
 assert.equal(m.find('Salvar programação'),undefined);
});

test('menu de card pausado e opaco nos dois temas',async()=>{
 for(const theme of ['claro','escuro']){
  const m=montar(theme,[{...saved,estado:'pausada'}]);await m.open();
  // A raiz do card nao pode ter opacity: ela comporia o menu junto e o
  // conteudo atras vazaria. O esmaecimento fica so no conteudo.
  assert.equal(m.find('Editar programação Trabalho').props.style.opacity,undefined);
  m.tap('Ações de Trabalho');
  const menu=nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Opções de Trabalho');
  assert.ok(menu);
  assert.equal(menu.props.style.backgroundColor,temas[theme].cores.fundoPainel);
  assert.equal(menu.props.style.borderColor,temas[theme].cores.borda);
  assert.equal(menu.props.style.opacity,undefined);
  assert.ok(menu.props.style.elevation>0);
 }
});

test('editar entra na hora com dados do card e atualiza em segundo plano',async()=>{
 const m=montar('claro',[saved]);await m.open();
 const d=adiada();
 m.api.requisitarProgramacoes=async(method,suffix)=>{m.calls.push({method,suffix});return method==='GET'&&suffix?d.promise:[];};
 m.tap('Editar programação Trabalho');
 // Sem esperar a rede: edicao ja aberta com nome, horario e salvar ativo.
 assert.ok(m.find('Salvar programação'));
 assert.notEqual(m.find('Salvar programação').props.disabled,true);
 assert.equal(nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Nome da programação (opcional)').props.value,'Trabalho');
 assert.match(text(m.h.output),/08:00/);
 // Linha selecionada conhecida aparece mesmo com a lista carregando.
 assert.ok(m.find('Carregando linhas da parada'));
 assert.ok(nodes(m.h.output).some(n=>n.props?.accessibilityLabel?.startsWith('Linha selecionada ')));
 d.resolve({...saved,nome:'Trabalho atualizado',revisao:8});
 await m.settle();
 assert.equal(nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Nome da programação (opcional)').props.value,'Trabalho atualizado');
});

test('atualizacao em segundo plano nao sobrescreve edicao do usuario',async()=>{
 const m=montar('claro',[saved]);await m.open();
 const d=adiada();
 m.api.requisitarProgramacoes=async(method,suffix)=>method==='GET'&&suffix?d.promise:[];
 m.tap('Editar programação Trabalho');
 const campo=nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Nome da programação (opcional)');
 campo.props.onChangeText('Meu nome');m.render();
 d.resolve({...saved,nome:'Nome do servidor',revisao:8});
 await m.settle();
 assert.equal(nodes(m.h.output).find(n=>n.props?.accessibilityLabel==='Nome da programação (opcional)').props.value,'Meu nome');
});

test('toast acompanha o interruptor na hora e nao contradiz a reativacao',async()=>{
 const m=montar('claro',[saved]);await m.open();
 const pendentes=[];
 m.api.requisitarProgramacoes=async(method,suffix)=>{m.calls.push({method,suffix});
  if(method==='PUT'){const d=adiada();pendentes.push(d);return d.promise;}
  throw new Error('sem rede');};
 const interruptor=()=>nodes(m.h.output).find(n=>n.props?.accessibilityRole==='switch');
 interruptor().props.onPress();m.render();
 // Antes da rede responder, card e confirmacao ja dizem o mesmo.
 assert.match(text(m.h.output),/Pausada/);assert.match(text(m.h.output),/Programação desativada/);
 await m.settle();pendentes[0].resolve({});await m.settle();
 interruptor().props.onPress();m.render();
 assert.match(text(m.h.output),/Programação ativada/);
 assert.equal(text(m.h.output).includes('Programação desativada'),false);
 await m.settle();pendentes[1].resolve({});await m.settle();
 assert.match(text(m.h.output),/Programação ativada/);
});
test('confirmacao antiga fora de ordem nao sobrescreve a acao mais nova',async()=>{
 const outra={...saved,id:'outra',nome:'Outra',estado:'pausada',proximaExecucaoUtc:null};
 const m=montar('claro',[saved,outra]);await m.open();
 const pendentes={};
 m.api.requisitarProgramacoes=async(method,suffix)=>{
  if(method==='PUT'){const d=adiada();pendentes[suffix]=d;return d.promise;}
  throw new Error('sem rede');};
 m.find('Desativar programação Trabalho').props.onPress();m.render();
 m.find('Ativar programação Outra').props.onPress();m.render();
 assert.match(text(m.h.output),/Programação ativada/);
 // A desativacao antiga termina depois: nao pode trocar a confirmacao.
 await m.settle();pendentes['/outra'].resolve({});await m.settle();
 pendentes['/saved'].resolve({});await m.settle();
 assert.match(text(m.h.output),/Programação ativada/);
 assert.equal(text(m.h.output).includes('Programação desativada'),false);
});
test('linhas mostram carregamento, falha com retry e vazio real distintos',async()=>{
 const d=adiada();let chamadas=0;
 const m=montar('claro',[],{linhasParada:async()=>{chamadas++;return chamadas===1?d.promise:[];}});
 await m.open();m.tap('Nova programação');
 assert.ok(m.find('Carregando linhas da parada'));
 assert.equal(text(m.h.output).includes('Não há linhas disponíveis'),false);
 d.reject(new Error('falha'));await m.settle();
 assert.match(text(m.h.output),/Não foi possível consultar as linhas desta parada/);
 assert.equal(text(m.h.output).includes('Não há linhas disponíveis'),false);
 m.tap('Atualizar linhas');await m.settle();
 assert.equal(chamadas,2);
 assert.match(text(m.h.output),/Não há linhas disponíveis nesta parada/);
});
test('cartao da parada troca a parada escolhendo no mapa e limpa as linhas',async()=>{
 const m=montar('claro',[]);await m.open();m.tap('Nova programação');await m.settle();
 const cartao=nodes(m.h.output).find(n=>n.props?.accessibilityLabel?.startsWith('Parada monitorada:'));
 assert.ok(cartao);assert.equal(cartao.type,'Pressable');
 assert.match(cartao.props.accessibilityLabel,/Trocar parada no mapa/);
 // Cartao coeso: style estatico em linha, nunca funcao (descartada pelo
 // NativeWind no aparelho), icone ao lado dos textos e chevron a direita.
 assert.equal(typeof cartao.props.style,'object');
 assert.equal(cartao.props.style.flexDirection,'row');
 assert.equal(cartao.props.style.alignItems,'center');
 assert.equal(cartao.props.style.backgroundColor,temas.claro.cores.fundoPainel);
 assert.ok(cartao.props.style.minHeight>=48);
 cartao.props.onPress();m.render();
 assert.ok(m.calls.some(c=>c.navegou==='/'));
 m.escolhaParada.resolver({paradaId:'nova',nome:'Parada nova',latitude:0,longitude:0,ordem:0,posicaoLinha:0});
 await m.settle();
 assert.match(text(m.h.output),/Parada nova/);
 assert.ok(m.calls.some(c=>c.stop==='nova'));
 assert.ok(m.find('Salvar programação'));
});
test('cancelar a escolha no mapa reabre o formulario sem mudar a parada',async()=>{
 const m=montar('claro',[]);await m.open();m.tap('Nova programação');await m.settle();
 const cartao=nodes(m.h.output).find(n=>n.props?.accessibilityLabel?.startsWith('Parada monitorada:'));
 cartao.props.onPress();m.render();
 m.escolhaParada.resolver(null);await m.settle();
 assert.match(text(m.h.output),/Parada escolhida no mapa/);
 assert.ok(m.find('Salvar programação'));
});
test('card mostra nome e proxima ativacao completos sem truncar',async()=>{
 const nome='Testando mais um nome bem longo de programação';
 const m=montar('claro',[{...saved,nome}]);await m.open();
 const textoNome=nodes(m.h.output).find(n=>n.type==='Text'&&text(n.props.children)===nome);
 assert.ok(textoNome);assert.equal(textoNome.props.numberOfLines,undefined);
 const proxima=nodes(m.h.output).find(n=>n.type==='Text'&&text(n.props.children).startsWith('Próxima ativação:'));
 assert.ok(proxima);assert.equal(proxima.props.numberOfLines,undefined);
 assert.equal(text(m.h.output).includes('Próx:'),false);
});

test('desativar logo apos ativar enfileira a troca sem abrir a edicao',async()=>{
 const m=montar('claro',[{...saved,estado:'pausada',proximaExecucaoUtc:null}]);await m.open();
 const pendentes=[];
 m.api.requisitarProgramacoes=async(method,suffix,body)=>{m.calls.push({method,suffix,body});
  if(method==='PUT'){const d=adiada();pendentes.push(d);return d.promise;}
  throw new Error('sem rede');};
 const interruptor=()=>nodes(m.h.output).find(n=>n.props?.accessibilityRole==='switch');
 interruptor().props.onPress();m.render();
 assert.match(text(m.h.output),/Programação ativada/);
 // Rede ainda nao confirmou: o segundo toque nao abre edicao, enfileira.
 assert.equal(interruptor().props.disabled,undefined);
 interruptor().props.onPress();m.render();
 assert.equal(m.find('Salvar programação'),undefined);
 assert.match(text(m.h.output),/Programação desativada/);
 await m.settle();pendentes[0].resolve({});await m.settle();
 // A troca enfileirada sai sozinha ao terminar a primeira.
 const puts=m.calls.filter(c=>c.method==='PUT');
 assert.equal(puts.length,2);
 assert.equal(puts[0].body.ativa,true);assert.equal(puts[1].body.ativa,false);
 pendentes[1].resolve({});await m.settle();
 assert.equal(m.find('Salvar programação'),undefined);
});

test('toast de desativada e neutro, ativada verde e excluida neutra',async()=>{
 const m=montar('claro',[saved]);await m.open();
 m.api.requisitarProgramacoes=async(method)=>{if(method==='GET')throw new Error('sem rede');return {};};
 const toast=()=>nodes(m.h.output).find(n=>n.props?.accessibilityRole==='alert'&&n.props?.style?.position==='absolute');
 const interruptor=()=>nodes(m.h.output).find(n=>n.props?.accessibilityRole==='switch');
 interruptor().props.onPress();m.render();await m.settle();
 assert.match(text(m.h.output),/Programação desativada/);
 assert.notEqual(toast().props.style.backgroundColor,temas.claro.cores.sucesso);
 assert.notEqual(toast().props.style.backgroundColor,temas.claro.cores.perigo);
 interruptor().props.onPress();m.render();await m.settle();
 assert.match(text(m.h.output),/Programação ativada/);
 assert.equal(toast().props.style.backgroundColor,temas.claro.cores.sucesso);
 m.tap('Ações de Trabalho');m.tap('Excluir');nodes(m.h.output).find(n=>n.type==='Confirmacao').props.onConfirmar();m.render();await m.settle();
 assert.match(text(m.h.output),/Programação excluída/);
 assert.notEqual(toast().props.style.backgroundColor,temas.claro.cores.sucesso);
 assert.notEqual(toast().props.style.backgroundColor,temas.claro.cores.perigo);
});

test('interruptor em estado de erro consome o toque sem abrir a edicao',async()=>{
 const m=montar('claro',[{...saved,estado:'erro',proximaExecucaoUtc:null,ultimoResultado:'contexto_incompativel'}]);await m.open();
 const interruptor=nodes(m.h.output).find(n=>n.props?.accessibilityRole==='switch');
 assert.ok(interruptor);
 assert.equal(interruptor.props.accessibilityState.disabled,true);
 assert.ok(interruptor.props.style.opacity<1);
 interruptor.props.onPress();m.render();await m.settle();
 assert.equal(m.find('Salvar programação'),undefined);
 assert.equal(m.calls.some(c=>c.method==='PUT'),false);
});
