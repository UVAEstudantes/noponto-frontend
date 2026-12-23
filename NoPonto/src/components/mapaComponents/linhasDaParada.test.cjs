const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');const vm=require('node:vm');
const filename=path.join(__dirname,'linhasDaParada.tsx');const sf=ts.createSourceFile(filename,fs.readFileSync(filename,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let code;function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text==='agruparLinhas')code=n.getText(sf).replace('export ','');ts.forEachChild(n,visit);}visit(sf);const c={};vm.createContext(c);vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);
test('contador usa linhas únicas e cada sentido é exibido uma vez',()=>{const items=[{linhaId:'838',codigo:'838',nome:'Terminal',sentido:' Ida '},{linhaId:'838',codigo:'838',nome:'Terminal',sentido:'ida'},{linhaId:'838',codigo:'838',nome:'Terminal',sentido:'Volta'},...Array.from({length:5},(_,i)=>({linhaId:String(i),codigo:String(i),nome:'Linha '+i,sentido:'Destino'}))];const groups=c.agruparLinhas(items);assert.equal(groups.length,6);assert.equal(groups[0].sentidos.join('|'),'Ida|Volta');assert.equal(groups.at(-1).codigo,'4');assert.equal(c.agruparLinhas([]).length,0);
 const duplicada=c.agruparLinhas([{linhaId:'884-a',codigo:'884',nome:'Terminal Campo Grande',modalId:'onibus',sentido:'Ida'},{linhaId:'884-b',codigo:' 884 ',nome:'terminal  campo grande',modalId:'onibus',sentido:'Volta'}]);
 assert.equal(duplicada.length,1);assert.equal(duplicada[0].sentidos.join('|'),'Ida|Volta');assert.deepEqual([...duplicada[0].linhaIds],['884-a','884-b']);});

const {harness,nodes,text,button}=require('../../../scripts/interface-test-harness.cjs');
const settle=()=>new Promise(r=>setImmediate(r));
test('painel carrega uma vez; erro permite retry; trocar parada aborta e ignora resposta antiga',async()=>{
 const requests=[];const h=harness('src/components/mapaComponents/linhasDaParada.tsx',{
 'react-native-reanimated':{useReducedMotion:()=>false},'@/src/hooks/useTema':{useTema:()=>({cores:{},temaAtual:'claro'})},'react-native-safe-area-context':{SafeAreaView:'SafeAreaView',useSafeAreaInsets:()=>({top:20,bottom:20})},
 '@/src/components/ui/BotaoFechar':{__esModule:true,default:'BotaoFechar'},'@/src/components/ui/EstadoErro':{__esModule:true,default:'EstadoErro'},'@/src/services/searchPresentation':{apresentarIdentidadeLinha:(l)=>({titulo:l.codigo,subtitulo:l.nome})},'@/src/constants/modaisMapa':{identidadeModalMapa:()=>({cor:'#f2b705'})},'@/src/components/seloTuristica':{__esModule:true,default:'SeloTuristica'},'@/src/types/estruturaV2':{categoriaModalV2:()=>'onibus'},'@/src/services/mobilidadeRio':{buscarModais:async()=>[]},'@/src/services/api':{api:{get:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject}))}}
 });
 const props={paradaId:'a',nome:'Parada A'};h.render(props);h.flushEffects();button(h.render(props),'Ver linhas que passam nesta parada').props.onPress();h.render(props);h.flushEffects();assert.equal(requests.length,1);assert.ok(JSON.stringify(h.render(props)).includes('Carregando linhas da parada'));
 requests[0].reject(Error('offline'));await settle();h.render(props);h.flushEffects();const erroNode=nodes(h.render(props)).find(n=>n.type==='EstadoErro');assert.match(erroNode.props.titulo,/Não foi possível/);erroNode.props.aoTentarNovamente();h.render(props);h.flushEffects();assert.equal(requests.length,2);
 const next={paradaId:'b',nome:'Parada B'};h.render(next);h.flushEffects();assert.equal(requests[1].options.signal.aborted,true);requests[1].resolve({ok:true,data:[{linhaId:'old',codigo:'VELHA',nome:'Antiga',sentido:'Antigo'}]});await settle();assert.doesNotMatch(text(h.render(next)),/VELHA|Antiga/);
 button(h.render(next),'Ver linhas que passam nesta parada').props.onPress();h.render(next);h.flushEffects();assert.equal(requests.length,3);requests[2].resolve({ok:true,data:[]});await settle();h.render(next);h.flushEffects();assert.match(nodes(h.render(next)).find(n=>n.type==='EstadoErro').props.titulo,/Nenhuma linha/);const modal=nodes(h.render(next)).find(n=>n.type==='Modal');modal.props.onRequestClose();assert.equal(nodes(h.render(next)).find(n=>n.type==='Modal').props.visible,false);assert.equal(requests.length,3);
});


test('linha da parada entra em foco pelo toque',()=>{
 const fonte=fs.readFileSync(filename,'utf8');
 assert.match(fonte,/Ver linha \$\{nomeFinal\.titulo\} em foco no mapa/);
 assert.match(fonte,/onFocarLinha\(\{/);
 assert.match(fonte,/linhaIds: linha\.linhaIds/);
 const tela=fs.readFileSync(path.join(__dirname,'..','..','..','app','index.tsx'),'utf8');
 assert.match(tela,/linhaFoco \? \[linhaFoco\] : linhasBaseEfetivas/);
 assert.match(tela,/Adicionar à lista/);
 assert.match(tela,/Sair do foco/);
});

test('card da linha nao quebra modal nem trunca sentidos',()=>{
 const fonte=fs.readFileSync(filename,'utf8');
 // Pill do nome tem teto e encolhe a fonte; subtitulo fica com o resto.
 assert.match(fonte,/maxWidth: "58%", flexShrink: 1/);
 assert.match(fonte,/adjustsFontSizeToFit minimumFontScale=\{0\.72\}/);
 // Sentidos em largura total do card, sem limite de linhas.
 assert.doesNotMatch(fonte,/numberOfLines=\{2\} style=\{\{ color: cores\.textoSecundario, fontSize: 13/);
 assert.match(fonte,/Sentidos: /);
});
