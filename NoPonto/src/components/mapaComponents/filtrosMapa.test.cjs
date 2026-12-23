const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');const vm=require('node:vm');const React=require('react');
const filename=path.join(__dirname,'..','linhasComponents','selectModalLinhas.tsx');const sf=ts.createSourceFile(filename,fs.readFileSync(filename,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let code;function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text==='SelectModalLinhas')code=n.getText(sf).replace('export default ','');ts.forEachChild(n,visit);}visit(sf);
function render(selected,count=6){const opcoes=['onibus','brt','trem','metro','vlt','barca'].slice(0,count).map(id=>({id,nome:id}));const context={React:{...React,useRef:v=>({current:v}),useEffect:()=>{}},useTema:()=>({cores:{fundoSecundario:'#eee',textoSecundario:'#555'}}),identidadeModalMapa:()=>({Icon:'Icon'}),useMovimentoReduzido:()=>true,ScrollView:'ScrollView',Pressable:'Pressable',Text:'Text',LayoutAnimation:{configureNext(){}},Platform:{OS:'android'},UIManager:{setLayoutAnimationEnabledExperimental(){}}};vm.createContext(context);vm.runInContext(ts.transpileModule(code,{compilerOptions:{jsx:ts.JsxEmit.React}}).outputText,context);return context.SelectModalLinhas({opcoes,selecionadoId:selected,onSelecionar(){}});}
function nodes(t){return !t||typeof t!=='object'?[]:[t,...React.Children.toArray(t.props?.children).flatMap(nodes)];}
function buttons(tree){return nodes(tree).filter(n=>n.type==='Pressable');}

test('seletor de modal e faixa linear rolavel com os 6 modais',()=>{
 const tree=render('barca');
 assert.equal(tree.type,'ScrollView');
 assert.equal(tree.props.horizontal,true);
 assert.equal(tree.props.showsHorizontalScrollIndicator,false);
 assert.equal(buttons(tree).length,6);
});

test('so o selecionado expande com nome e fundo amarelo',()=>{
 const tree=render('barca');
 const selected=buttons(tree).filter(b=>b.props.accessibilityState.selected);
 assert.equal(selected.length,1);
 assert.equal(selected[0].props.accessibilityLabel,'barca');
 assert.equal(selected[0].props.style.backgroundColor,'#FFC107');
 assert.ok(selected[0].props.style.minWidth>buttons(tree)[0].props.style.minWidth);
 assert.equal(nodes(tree).filter(n=>n.type==='Text').length,1);
});

test('favoritos nao marca nenhum modal',()=>{
 const tree=render(null);
 assert.ok(buttons(tree).every(b=>!b.props.accessibilityState.selected));
 assert.equal(nodes(tree).filter(n=>n.type==='Text').length,0);
});

test('cards nao renderizam comentarios como texto fora de Text',()=>{const invalid=[];function walk(n){if(ts.isJsxText(n)&&n.getText(sf).includes('/*'))invalid.push(n.getText(sf));ts.forEachChild(n,walk);}walk(sf);assert.deepEqual(invalid,[]);});
