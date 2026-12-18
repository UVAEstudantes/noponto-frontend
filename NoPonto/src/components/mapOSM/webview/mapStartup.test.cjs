const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const vm = require('node:vm');
const ts = require('typescript');

function build(production = false, opaqueBody = '[native code]', extra = {}) {
  const filename = __dirname + '/mapScript.ts';
  const location = require('./userLocation.ts');
  // Native/bytecode runtimes need not retain the executable source of functions.
  const opaque = function createUserLocationFilter() {};
  opaque.toString = () => `function createUserLocationFilter() { ${opaqueBody} }`;
  const mocks = {
    './userLocation': {...location, createUserLocationFilter: opaque},
    './tutorialBridge': {TUTORIAL_MAP_BRIDGE: ''},
    '../../../services/physicalPresenceContract': {physicalLocationLabels: {}},
    '../../../constants/indicadores': {familiasIndicadores: []},
    '../../../constants/indicadoresSvg.generated': {codigoRenderizadorIndicadores: 'function criarRenderizadorIndicadores(){return function(){}}'},
    '../../../services/roadPresence': {DEAD_RECKONING_MS: 0, ROAD_PROJECTION_HORIZON_MS: 0, ROAD_PRESENCE_ENABLED: false},
    '../../../services/gpsPresentationPolicy': {GPS_POLICY: {publicMs: 480000}},
  };
  const m = new Module(filename, module);
  m.require = id => {assert.ok(id in mocks, id); return mocks[id];};
  const code = production
    ? require('@babel/core').transformFileSync(filename, {
      envName: 'production', caller: {name: 'metro', platform: 'android', isDev: false, supportsStaticESM: false},
    }).code
    : ts.transpileModule(fs.readFileSync(filename, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
  m._compile(code, filename);
  return m.exports.buildMapWebViewScript({latInicial: -22, lngInicial: -43, ...extra});
}

function assertStartup(script, expectedStyle = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json') {
  assert.doesNotThrow(() => new vm.Script(script));
  let options;
  const handlers = {}, messages = [], controls = [], styles = [];
  const canvas = {style: {}};
  const map = {
    on: (event, ...args) => {handlers[event] = args.at(-1);},
    getCanvas: () => canvas, getSource: () => true, getLayer: () => true,
    setPaintProperty() {}, setLayoutProperty() {},
    addControl: (control, position) => controls.push([control.kind, position, control.options ?? null]),
    getBearing: () => 0,
    setStyle: url => styles.push(url),
  };
  class Marker {
    setLngLat(value) {this.value = value; return this;}
    addTo() {return this;}
    getLngLat() {return {lng: this.value[0], lat: this.value[1]};}
    getElement() {return this.element ??= {style: {}};}
  }
  const element = {style: {}, hidden: true, classList: {add() {}, remove() {}}};
  const c = {
    window: {ReactNativeWebView: {postMessage: value => messages.push(value)}},
    document: {createElement: () => ({}), getElementById: () => element,
      querySelector: () => null, body: {style: {}, classList: {add() {}, remove() {}}}},
    maplibregl: {Map: class {constructor(value) {options = value; return map;}}, Marker,
      AttributionControl: class {constructor(options) {this.kind = 'attribution'; this.options = options;}},
      NavigationControl: class {constructor() {this.kind = 'compass';}}},
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, console,
  };
  vm.createContext(c);
  vm.runInContext(script, c);
  assert.equal(typeof c.filterUserLocation, 'function');
  assert.equal(typeof c.window.onload, 'function');
  // A premature location update must not prevent map initialization.
  c.window.updateUser({userLocation: [-22, -43], timestamp: Date.now(), accuracy: 5});
  c.window.onload();
  assert.equal(options.container, 'map');
  assert.equal(options.style, expectedStyle);
  // Limites razoaveis para a regiao metropolitana do Rio.
  assert.equal(options.minZoom, 10);
  assert.equal(options.maxZoom, 19);
  assert.deepEqual(JSON.parse(JSON.stringify(options.maxBounds)), [[-44.2, -23.5], [-42.5, -22.2]]);
  assert.equal(typeof handlers.load, 'function');
  assert.equal(typeof handlers['style.load'], 'function');
  // External layers/animation loops are separate from MapLibre's load lifecycle.
  c.ensureLayers = () => {};
  c.startDR = () => {};
  c.startRailAnimation = () => {};
  handlers.load();
  assert.equal(c.mapReady, true);
  assert.deepEqual(messages, ['map_ready']);
  // Atribuicao visivel e bussola presentes, sem zoom. Sem customAttribution:
  // a fonte do estilo CARTO ja credita OSM e CARTO, repetir duplicava o texto.
  // compact:false: os termos do CARTO exigem credito legivel no proprio mapa,
  // nao recolhido atras do icone.
  assert.deepEqual(controls.map(c => c.slice(0, 2)), [['attribution', 'top-left'], ['compass', 'top-right']]);
  assert.equal(controls[0][2].compact, false);
  assert.equal('customAttribution' in controls[0][2], false);
  return {c, handlers, canvas, styles, element};
}

test('complete WebView script starts MapLibre without native function source', () => assertStartup(build()));
test('bytecode function representation cannot interrupt map startup', () => assertStartup(build(false, '[bytecode]')));
test('production Babel output preserves WebView initialization and GPS filter', () => assertStartup(build(true)));

test('dark theme starts on CARTO Dark Matter without CSS filter', () => {
  const {c, canvas, styles} = assertStartup(
    build(false, '[native code]', {escuroInicial: true}),
    'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json');
  assert.ok(!canvas.style.filter, 'sem filtro CSS no canvas');
  // Voltar ao claro troca o estilo base; o escuro nao usa filtro.
  c.setDark(false);
  assert.deepEqual(styles, ['https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json']);
  c.setDark(true);
  assert.equal(styles.at(-1), 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json');
  assert.ok(!canvas.style.filter, 'sem filtro CSS no canvas');
});

test('personalizacao: minimalista no claro, escuro intacto, rotulos e POIs por camada', () => {
  const {c, styles} = assertStartup(build());
  // Minimalista troca o claro para Positron; escuro segue Dark Matter.
  c.setPersonalizacaoMapa({estiloMapa: 'minimalista', rotulosMapa: true, pontosInteresseMapa: true});
  c.setDark(false);
  assert.equal(styles.at(-1), 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json');
  c.setDark(true);
  assert.equal(styles.at(-1), 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json');
  // Rotulos desligados escondem grupo labels e POIs; camada do app fica.
  const visibilidades = {};
  c.map.getStyle = () => ({layers: [
    {id: 'road_label', type: 'symbol', metadata: {'carto:group': 'labels'}},
    {id: 'poi_park', type: 'symbol', 'source-layer': 'pois', metadata: {'carto:group': 'labels'}},
    {id: 'lines-solid', type: 'line'},
  ]});
  c.map.setLayoutProperty = (id, prop, valor) => { visibilidades[id] = valor; };
  c.setPersonalizacaoMapa({estiloMapa: 'padrao', rotulosMapa: false, pontosInteresseMapa: true});
  c.aplicarPersonalizacaoMapa();
  assert.equal(visibilidades.road_label, 'none');
  assert.equal(visibilidades.poi_park, 'none');
  assert.equal('lines-solid' in visibilidades, false);
  // So POIs desligados: rotulo de rua volta, POI continua escondido.
  c.setPersonalizacaoMapa({estiloMapa: 'padrao', rotulosMapa: true, pontosInteresseMapa: false});
  c.aplicarPersonalizacaoMapa();
  assert.equal(visibilidades.road_label, 'visible');
  assert.equal(visibilidades.poi_park, 'none');
});

test('theme command switches base style without structural update', () => {
  const {c, styles} = assertStartup(build());
  c.window.updateTemaMapa({darkMode: true, estiloMapa: 'padrao', rotulosMapa: true, pontosInteresseMapa: true});
  assert.deepEqual(styles, ['https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json']);
  c.window.updateTemaMapa({darkMode: false, estiloMapa: 'minimalista', rotulosMapa: false, pontosInteresseMapa: true});
  assert.equal(styles.at(-1), 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json');
});

test('pause stops internal loops and resume restarts them', () => {
  const {c} = assertStartup(build());
  let drStarts = 0, railStarts = 0;
  c.startDR = () => {drStarts++;};
  c.startRailAnimation = () => {railStarts++;};
  c.updateTimeAgo = () => {};
  c.updateStopMarkers = () => {};
  c.window.setMapAtivo(false);
  assert.equal(c.mapaAtivo, false);
  c.window.setMapAtivo(true);
  assert.equal(c.mapaAtivo, true);
  assert.equal(drStarts, 1);
  assert.equal(railStarts, 1);
});

test('CDN failure shows visible error instead of blank map', () => {
  const script = build();
  const element = {hidden: true, style: {}, classList: {add() {}, remove() {}}};
  const c = {
    window: {__mapaCdnFalhou: true, ReactNativeWebView: {postMessage() {}}},
    document: {createElement: () => ({}), getElementById: () => element,
      querySelector: () => null, body: {style: {}, classList: {add() {}, remove() {}}}},
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, console,
  };
  vm.createContext(c);
  vm.runInContext(script, c);
  c.window.onload();
  assert.equal(element.hidden, false);
});
