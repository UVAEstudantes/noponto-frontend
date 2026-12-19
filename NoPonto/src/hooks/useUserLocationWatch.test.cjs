const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Module=require('node:module');
const ts=require('typescript');
function harness(permission=true){
 let listener;const pending=[],received=[];
 const app={currentState:'active',addEventListener:(_,fn)=>{listener=fn;return {remove(){listener=null;}};}};
 const location={Accuracy:{Highest:6,High:4},getForegroundPermissionsAsync:async()=>({granted:permission}),
 watchPositionAsync:(options,callback)=>new Promise(resolve=>pending.push({options,callback,resolve}))};
 const m=new Module(__filename,module);m.require=id=>id==='react'?{}:id==='react-native'?{AppState:app}:location;
 m._compile(ts.transpileModule(fs.readFileSync(__dirname+'/useUserLocationWatch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,__filename);
 const cleanup=m.exports.watchUserLocation(x=>received.push(x));
 const flush=async()=>{await Promise.resolve();await Promise.resolve();};
 return {pending,received,cleanup,flush,change:state=>listener(state),deny:()=>{permission=false;},hasListener:()=>Boolean(listener)};
}
test('late watcher is removed and callbacks ignored after screen exit',async()=>{
 const h=harness();await h.flush();assert.equal(h.pending.length,1);h.cleanup();let removed=0;
 h.pending[0].resolve({remove:()=>removed++});h.pending[0].callback('late');await h.flush();
 assert.equal(removed,1);assert.deepEqual(h.received,[]);assert.equal(h.hasListener(),false);
});
test('background and foreground replace watcher without simultaneous subscriptions',async()=>{
 const h=harness();await h.flush();let active=0;const settle=async i=>{active++;h.pending[i].resolve({remove:()=>active--});await h.flush();};
 await settle(0);assert.equal(active,1);h.change('background');assert.equal(active,0);h.pending[0].callback('stale');
 h.change('active');await h.flush();await settle(1);h.pending[1].callback('fresh');assert.equal(active,1);assert.deepEqual(h.received,['fresh']);
 h.change('active');await h.flush();assert.equal(active,0);h.cleanup();await settle(2);assert.equal(active,0);
});
test('permission denial creates no GPS subscription',async()=>{
 const h=harness(false);await h.flush();assert.equal(h.pending.length,0);h.cleanup();
});

const fix=(timestamp,latitude=-22.9,speed=0)=>({timestamp,coords:{latitude,longitude:-43.2,speed,accuracy:8}});
async function settle(h,i){h.pending[i].resolve({remove(){}});await h.flush();}

test('parado comprovado reduz frequencia, suprime repetido e movimento volta ao preciso',async()=>{
 const h=harness();await h.flush();await settle(h,0);
 assert.deepEqual(h.pending[0].options,{accuracy:6,timeInterval:1000,distanceInterval:0});
 for(let t=0;t<=20000;t+=1000)h.pending[0].callback(fix(t));
 await h.flush();
 assert.equal(h.pending.length,2);
 assert.deepEqual(h.pending[1].options,{accuracy:4,timeInterval:4000,distanceInterval:3});
 assert.equal(h.received.length,21);
 await settle(h,1);
 // Repetido parado nao entrega; heartbeat de 10s entrega.
 h.pending[1].callback(fix(24000));h.pending[1].callback(fix(28000));
 assert.equal(h.received.length,21);
 h.pending[1].callback(fix(32000));
 assert.equal(h.received.length,22);
 assert.equal(h.pending.length,2);
 // Andar: velocidade detecta no primeiro fix e restaura o preciso.
 h.pending[1].callback(fix(36000,-22.8999,1.4));
 await h.flush();
 assert.equal(h.received.length,23);
 assert.equal(h.pending.length,3);
 assert.deepEqual(h.pending[2].options,{accuracy:6,timeInterval:1000,distanceInterval:0});
 h.cleanup();await settle(h,2);
});

test('andando nao entra no economico e deslocamento sem velocidade acorda',async()=>{
 const h=harness();await h.flush();await settle(h,0);
 for(let t=0;t<=30000;t+=1000)h.pending[0].callback(fix(t,-22.9+t*1.25e-8,1.4));
 await h.flush();assert.equal(h.pending.length,1);h.cleanup();

 const h2=harness();await h2.flush();await settle(h2,0);
 for(let t=0;t<=20000;t+=1000)h2.pending[0].callback(fix(t,-22.9,null));
 await h2.flush();assert.equal(h2.pending.length,2);await settle(h2,1);
 // Sem velocidade relatada, deslocamento de ~11m basta para acordar.
 h2.pending[1].callback(fix(24000,-22.8999,null));
 await h2.flush();assert.equal(h2.pending.length,3);
 assert.deepEqual(h2.pending[2].options,{accuracy:6,timeInterval:1000,distanceInterval:0});
 h2.cleanup();await settle(h2,2);
});
