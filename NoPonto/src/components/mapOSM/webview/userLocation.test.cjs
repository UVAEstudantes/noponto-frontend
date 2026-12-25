const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function runtime(hidden = false) {
  const source = fs.readFileSync(__dirname + '/mapScript.ts', 'utf8');
  let position = {lat: 0, lng: 0}, frame=0, clock=0;
  const frames=new Map(), centers=[], flights=[];
  const camera={center:{lat:0,lng:0}, zoom:15, bearing:0};
  let stops=0, stopsUpdated=0;
  const element = {style: {visibility: hidden ? 'hidden' : 'visible'}};
  const c = { userMarker: {getElement: () => element, getLngLat: () => position, setLngLat: ([lng,lat]) => {position={lat,lng};}},
    map: {easeTo: x=>flights.push(x),
      flyTo: x=>{flights.push(x); camera.center={lng:x.center[0],lat:x.center[1]}; camera.zoom=x.zoom; if(x.bearing!=null)camera.bearing=x.bearing;},
      jumpTo: x=>{centers.push(x.center); camera.center={lng:x.center[0],lat:x.center[1]};},
      getBearing: () => camera.bearing, getZoom: () => camera.zoom, getCenter: () => camera.center,
      stop: () => {stops++;}}, document: {querySelector: () => null},
    parseNum: v => typeof v === 'number' && Number.isFinite(v) ? v : null,
    normHeading: v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v % 360 : null,
    distanceMeters: (a,b) => Math.hypot(a.lat-b.lat,a.lng-b.lng)*111320,
    window:{}, gestures:{}, Date, Math, Number, autoFollow:false, userAnimationFrame:null, performance:{now:()=>clock},
    requestAnimationFrame: fn=>{frames.set(++frame,fn);return frame;},cancelAnimationFrame:id=>frames.delete(id),runInternal:fn=>fn(),
    setTimeout, clearTimeout, internalMove:false, gestoUsuario:false, gestoInicio:null, updateStopMarkers(){stopsUpdated++;},
    postStopCardMessage(){}, userLastUpdate:0, userRender:null, userTarget:null, userTargetAt:0, userLastFrame:0, userHeading:null, stopAnim(){},
    animateTo: (_key, marker, dest) => marker.setLngLat([dest.lng,dest.lat]) };
  const filterFile = __dirname + '/userLocation.ts';
  if (fs.existsSync(filterFile)) {
    const ts = require('typescript');
    const m = {exports:{}};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(filterFile,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, {exports:m.exports,Math,Number,Date});
    c.filterUserLocation=vm.runInNewContext(m.exports.USER_LOCATION_FILTER_JS, {Math, Number, Date});
  }
  c.map.on=(event,fn)=>{c.gestures[event]=fn;};
  vm.createContext(c);
  const center=source.indexOf('var zoomFollow=');
  vm.runInContext(source.slice(center,source.indexOf('window.fitToCoordinates',center)),c);
  const handlers=source.indexOf("// Gesto do usuario sempre vence");
  vm.runInContext(source.slice(handlers,source.indexOf("map.on('rotate'",handlers)),c);
  vm.runInContext(source.slice(source.indexOf('var lastAccuracySignature'),source.indexOf('\nfunction focusOnVehicle',source.indexOf('function updateUser(data){'))),c);
  const now=Date.now();
  const tick=()=>{for(let i=0;i<31;i++){clock+=16;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(clock));}};
  return {c, frames, centers, flights, camera, tick, stops:()=>stops,
    setCamera:patch=>Object.assign(camera,patch), endMove:()=>c.gestures.moveend({}),
    position:()=>position, stopsUpdated:()=>stopsUpdated, fix:(meters,time=0,accuracy=5,speed=null)=>c.updateUser({userLocation:[0,meters/111320],timestamp:now+time,accuracy,speed})};
}
test('old GPS fix cannot move user backwards', () => {
  const h=runtime(); h.fix(0,-4000);h.tick();h.fix(20,-2000);h.tick();const before=h.position().lng;h.fix(0,-3000);h.tick();
  assert.ok(h.position().lng>=before);
});

test('stationary jitter and temporarily inaccurate GPS do not move the dot',()=>{
 const h=runtime();h.fix(0,-10000);h.tick();h.fix(1,-8000,10);h.tick();assert.ok(Math.abs(h.position().lng*111320)<0.5);
 h.fix(300,-6000,150);h.tick();assert.ok(Math.abs(h.position().lng*111320)<0.5);
 h.fix(10000,-4000,5);h.tick();assert.ok(Math.abs(h.position().lng*111320)<0.5);
 h.fix(12,-2000,5,1.5);h.tick();assert.ok(h.position().lng*111320>8);
});
test('walking and public transport advance with bounded lag',()=>{
 for(const speed of [1.5,25,80]){
 const h=runtime();h.fix(0,-10000);h.tick();let prior=0;
 for(let i=1;i<=5;i++){h.fix(speed*2*i,-10000+i*2000,5,speed);h.tick();const meters=h.position().lng*111320;assert.ok(meters>prior);assert.ok(speed*2*i-meters<speed*2);prior=meters;}
 }
});
test('resume accepts fresh movement but rejects cached and invalid fixes',()=>{
 const h=runtime();h.fix(0,-29000);h.tick();h.fix(600,0,8,20);h.tick();assert.ok(Math.abs(h.position().lng*111320-600)<0.01);
 const before=h.position().lng;h.fix(0,-50000);h.fix(NaN,1);h.fix(700,2,-1);h.tick();assert.ok(h.position().lng>=before);
});
test('one animation owns dot and camera; manual pan disables follow until recentered',()=>{
 const h=runtime();h.c.autoFollow=true;h.fix(0,-6000);h.tick();h.fix(20,-4000);h.fix(30,-2000);assert.equal(h.frames.size,1);h.tick();
 assert.ok(Math.abs(h.centers.at(-1)[0]-h.position().lng)*111320<=1.1);
 h.c.gestures.dragstart();const calls=h.centers.length;h.fix(40,0);h.tick();assert.equal(h.centers.length,calls);assert.ok(h.position().lng*111320>30);
 h.c.window.centerOnUser();h.endMove();h.fix(50,1000);h.tick();assert.ok(Math.abs(h.centers.at(-1)[0]-h.position().lng)*111320<=1.1);
});

test('default coordinate remains hidden until first valid fix and does not pull manually moved camera', () => {
  const h = runtime(true);
  assert.equal(h.c.userMarker.getElement().style.visibility, 'hidden');
  h.c.updateUser({userLocation: [NaN, NaN]});
  assert.equal(h.c.userMarker.getElement().style.visibility, 'hidden');
  h.fix(100, 0, 5, 1);
  h.tick();
  assert.equal(h.c.userMarker.getElement().style.visibility, 'visible');
  assert.ok(h.position().lng * 111320 > 95);
  assert.equal(h.centers.length, 0);
});

test('outlier isolado nao move o ponto e teleporte confirmado teleporta',()=>{
 const h=runtime();h.fix(0,-8000);h.tick();h.fix(80,-6000,5,1.5);h.tick();
 assert.ok(Math.abs(h.position().lng*111320)<5);
 h.fix(82,-4000,5,1.5);h.tick();
 assert.ok(Math.abs(h.position().lng*111320-82)<5);
});
test('heading invalido nao vira norte',()=>{
 const h=runtime();h.fix(0,-4000);h.tick();
 h.c.updateUser({userLocation:[0,3/111320],timestamp:Date.now()-2000,accuracy:5,speed:1.5,heading:-1});h.tick();
 assert.equal(h.c.userHeading,null);
});

test('voltar ao usuario voa animado ate o zoom de follow, sem jumpTo cancelar',()=>{
 const h=runtime();h.fix(0,0);h.tick();
 h.c.autoFollow=true;h.setCamera({zoom:16.5});h.c.gestures.zoomend();
 assert.equal(h.c.zoomFollow,16.5);
 // Pinch para longe mantem o follow e nao sobrescreve o zoom de follow.
 h.c.gestures.movestart({originalEvent:{type:'touchstart'}});
 assert.equal(h.c.autoFollow,true);
 h.setCamera({center:{lat:0,lng:0.05},zoom:11,bearing:40});h.c.gestures.zoomend();
 assert.equal(h.c.zoomFollow,16.5);
 h.c.window.centerOnUser();
 assert.equal(h.flights.length,1);
 assert.equal(h.flights[0].zoom,16.5);
 assert.equal(h.flights[0].bearing,0);
 assert.equal(h.flights[0].essential,true);
 assert.ok(h.flights[0].duration>=650&&h.flights[0].duration<=1400);
 assert.equal(h.c.vooUsuario,true);
 // Durante o voo o indicador nao jumpTo a camera; ao pousar o follow retoma.
 const calls=h.centers.length;h.fix(20,2000);h.tick();
 assert.equal(h.centers.length,calls);
 h.endMove();assert.equal(h.c.vooUsuario,false);
 h.fix(30,4000);h.tick();
 assert.ok(Math.abs(h.centers.at(-1)[0]-h.position().lng)*111320<=1.1);
});
test('ja perto e na altura certa nao voa; perto demais afasta ate a faixa util',()=>{
 const h=runtime();h.fix(0,0);h.tick();
 h.setCamera({center:{lat:0,lng:0},zoom:15});
 h.c.window.centerOnUser();
 assert.equal(h.flights.length,0);
 assert.equal(h.c.autoFollow,true);
 h.setCamera({zoom:19});
 h.c.window.centerOnUser();
 assert.equal(h.flights.length,1);
 assert.ok(h.flights[0].zoom<=17);
});
test('gesto durante o voo assume a camera e desliga o follow',()=>{
 const h=runtime();h.fix(0,0);h.tick();
 h.setCamera({center:{lat:0,lng:0.05},zoom:11});
 h.c.window.centerOnUser();
 assert.equal(h.c.vooUsuario,true);
 h.c.gestures.movestart({originalEvent:{type:'touchstart'}});
 assert.equal(h.c.vooUsuario,false);
 assert.equal(h.c.autoFollow,false);
 assert.equal(h.stops(),1);
 const calls=h.centers.length;h.fix(20,2000);h.tick();
 assert.equal(h.centers.length,calls);
});
test('bussola pausa o follow sem desligar e sem ser cancelada pelo indicador',()=>{
 const h=runtime();h.fix(0,0);h.tick();
 h.c.autoFollow=true;
 h.c.gestures.movestart({});
 const calls=h.centers.length;h.fix(20,2000);h.tick();
 assert.equal(h.centers.length,calls);
 assert.equal(h.c.autoFollow,true);
 h.endMove();h.fix(30,4000);h.tick();
 assert.ok(Math.abs(h.centers.at(-1)[0]-h.position().lng)*111320<=1.1);
});
test('sem fix ainda nao voa para a ancora inicial',()=>{
 const h=runtime(true);
 h.c.window.centerOnUser();
 assert.equal(h.flights.length,0);
});
test('toque suspende o follow e arrastar desliga; toque simples mantem',()=>{
 const h=runtime();h.c.autoFollow=true;h.fix(0,-6000);h.tick();h.fix(20,-4000);h.tick();
 const calls=h.centers.length;
 // Primeiro toque ja suspende a camera, antes de qualquer dragstart.
 h.c.gestures.touchstart({points:[{x:100,y:100}]});
 h.fix(30,-2000);h.tick();
 assert.equal(h.centers.length,calls);
 assert.equal(h.c.autoFollow,true);
 // Arrastar alem do limiar desliga o follow de vez.
 h.c.gestures.touchmove({points:[{x:130,y:100}]});
 assert.equal(h.c.autoFollow,false);
 h.c.gestures.touchend({});
 h.fix(40,0);h.tick();
 assert.equal(h.centers.length,calls);
});
test('toque simples sem arrastar retoma o follow ao soltar',()=>{
 const h=runtime();h.c.autoFollow=true;h.fix(0,-4000);h.tick();
 h.c.gestures.touchstart({points:[{x:50,y:50}]});
 h.c.gestures.touchend({});
 assert.equal(h.c.autoFollow,true);
 h.fix(20,-2000);h.tick();
 assert.ok(h.centers.length>0);
 assert.ok(Math.abs(h.centers.at(-1)[0]-h.position().lng)*111320<=1.1);
});
test('parado com jitter e velocidade zero nao treme nem move a camera',()=>{
 const h=runtime();h.c.autoFollow=true;h.fix(0,-10000,8,0);h.tick();
 const pos=h.position().lng,calls=h.centers.length;
 for(let i=1;i<=5;i++){h.fix(i%2?3:-3,-10000+i*1000,8,0);h.tick();}
 assert.ok(Math.abs(h.position().lng-pos)*111320<=1.1);
 assert.equal(h.centers.length,calls);
});
test('moveend do follow interno nao recalcula paradas a cada frame',()=>{
 const h=runtime();
 h.c.internalMove=true;h.c.gestures.moveend({});
 assert.equal(h.stopsUpdated(),1);
 h.c.internalMove=true;h.c.gestures.moveend({});
 h.c.internalMove=true;h.c.gestures.moveend({});
 assert.equal(h.stopsUpdated(),1);
 // Movimento do usuario atualiza na hora.
 h.c.gestures.moveend({});
 assert.equal(h.stopsUpdated(),2);
});

test('perto e na altura certa mas girado: centralizar restaura o norte',()=>{
 const h=runtime();h.fix(0,0);h.tick();
 h.setCamera({center:{lat:0,lng:0},zoom:15,bearing:120});
 h.c.window.centerOnUser();
 assert.equal(h.flights.length,1);
 assert.equal(h.flights[0].bearing,0);
 assert.equal(h.flights[0].pitch,0);
});

test('ciclo do clique mantem as paradas e a navegacao e separada do zoom',()=>{
  const h=runtime();h.fix(0,0);h.tick();
  h.c.autoFollow=true;
  h.c.window.updateUserHeading(90);
  // Padrao -> perto -> longe -> padrao -> perto, sempre ja
  // enquadrado no estado atual. O clique nunca liga a navegacao.
  const estados=[];
  for(let i=0;i<4;i++){
    h.c.window.centerOnUser(true);
    estados.push([h.c.nivelZoomUsuario,h.c.modoDirecao]);
    h.setCamera({center:{lat:0,lng:0},zoom:h.flights.at(-1).zoom,bearing:h.flights.at(-1).bearing});
    h.endMove();
  }
  assert.deepEqual(estados,[[1,false],[3,false],[2,false],[1,false]]);
  assert.ok(h.flights.every((flight)=>flight.bearing===0));
});

test('card define navegacao em perto e longe sem passar pelo ciclo',()=>{
  const h=runtime();h.fix(0,0);h.tick();
  h.c.window.updateUserHeading(90);
  h.c.window.definirModoPosicao(1,true);
  assert.equal(h.c.nivelZoomUsuario,1);
  assert.equal(h.c.modoDirecao,true);
  assert.equal(h.flights.at(-1).bearing,90);
  const zoomPerto=h.flights.at(-1).zoom;
  h.endMove();
  h.c.window.definirModoPosicao(3,true);
  assert.equal(h.c.nivelZoomUsuario,3);
  assert.equal(h.c.modoDirecao,true);
  assert.ok(h.flights.at(-1).zoom<zoomPerto);
  assert.equal(h.flights.at(-1).bearing,90);
  h.endMove();
  h.c.window.definirModoPosicao(3,false);
  assert.equal(h.c.modoDirecao,false);
  assert.equal(h.flights.at(-1).bearing,0);
});

test('bussola manda parado e GPS manda andando',()=>{
  const h=runtime();h.fix(0,-4000,5,0);h.tick();
  h.c.window.updateUserHeading(120);
  assert.equal(h.c.userHeading,120);
  // Andando a 3 m/s com rumo GPS para leste, a bussola nao desvia a seta.
  h.c.updateUser({userLocation:[0,6/111320],timestamp:Date.now()-2000,accuracy:5,speed:3,heading:90});
  h.c.window.updateUserHeading(200);
  assert.ok(Math.abs(h.c.userHeading-90)<30);
});

test('arrastar sai do modo direcao',()=>{
  const h=runtime();h.fix(0,0);h.tick();
  h.c.autoFollow=true;h.c.modoDirecao=true;h.c.nivelZoomUsuario=1;
  h.c.gestures.dragstart();
  assert.equal(h.c.modoDirecao,false);
  // Sair da navegacao nao mexe na altura escolhida.
  assert.equal(h.c.nivelZoomUsuario,1);
  assert.equal(h.c.autoFollow,false);
});

test('clique com navegacao ligada so troca a altura e mantem a navegacao',()=>{
  const h=runtime();h.fix(0,0);h.tick();
  h.c.autoFollow=true;
  h.c.window.updateUserHeading(90);
  h.c.window.definirModoPosicao(2,true);
  h.setCamera({center:{lat:0,lng:0},zoom:h.flights.at(-1).zoom,bearing:h.flights.at(-1).bearing});
  h.endMove();
  const estados=[];
  for(let i=0;i<3;i++){
    h.c.window.centerOnUser(true);
    estados.push([h.c.nivelZoomUsuario,h.c.modoDirecao]);
    h.setCamera({center:{lat:0,lng:0},zoom:h.flights.at(-1).zoom,bearing:h.flights.at(-1).bearing});
    h.endMove();
  }
  assert.deepEqual(estados,[[1,true],[3,true],[2,true]]);
  assert.ok(h.flights.every((flight)=>flight.bearing===90));
});
