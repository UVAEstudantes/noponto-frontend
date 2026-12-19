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

function assertStartup(script, expectedStyle = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json', posicaoCredito = 'bottom-left') {
  assert.doesNotThrow(() => new vm.Script(script));
  let options;
  const handlers = {}, messages = [], controls = [], styles = [];
  const canvas = {style: {}};
  const map = {
    on: (event, ...args) => {handlers[event] = args.at(-1);},
    getCanvas: () => canvas, getSource: () => true, getLayer: () => true,
    setPaintProperty() {}, setLayoutProperty() {},
    addControl: (control, position) => controls.push([control.kind, position, control.options ?? null]),
    removeControl: control => controls.push(['remove', control.kind]),
    getBearing: () => 0,
    setStyle: url => styles.push(url),
  };
  class Marker {
    setLngLat(value) {this.value = value; return this;}
    addTo() {return this;}
    getLngLat() {return {lng: this.value[0], lat: this.value[1]};}
    getElement() {return this.element ??= {style: {}};}
  }
  const classesCorpo = new Set();
  const element = {style: {}, hidden: true, classList: {add() {}, remove() {}}};
  const c = {
    window: {ReactNativeWebView: {postMessage: value => messages.push(value)}},
    document: {createElement: () => ({}), getElementById: () => element,
      querySelector: () => null, body: {style: {}, classList: {
        add: c => classesCorpo.add(c), remove: c => classesCorpo.delete(c),
        toggle: (c, forcar) => { if (forcar) classesCorpo.add(c); else classesCorpo.delete(c); },
        contains: c => classesCorpo.has(c)}}},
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
  // Sem limite rigido: navegar para fora do Rio e permitido; o destaque
  // vem da mascara cinza, nao de travar o pan/zoom.
  assert.equal(options.minZoom, 8);
  assert.equal(options.maxZoom, 19);
  assert.equal('maxBounds' in options, false);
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
  // nao recolhido atras do icone. Fica na parte inferior: acima da NavBar
  // na principal, junto a separacao com o painel em Linhas.
  assert.deepEqual(controls.map(c => c.slice(0, 2)), [['attribution', posicaoCredito], ['compass', 'top-right']]);
  assert.equal(controls[0][2].compact, false);
  assert.equal('customAttribution' in controls[0][2], false);
  return {c, handlers, canvas, styles, element, controls, classesCorpo};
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

test('credito do mapa: acima da NavBar na principal, separacao em Linhas, lado oposto no canhoto', () => {
  // Principal (destro): parte inferior esquerda, com a classe que sobe o
  // credito para logo acima da NavBar no CSS.
  const principal = assertStartup(
    build(false, '[native code]', {posicaoCreditoMapa: 'acima-navbar'}),
    undefined, 'bottom-left');
  assert.equal(principal.classesCorpo.has('credito-acima-navbar'), true);
  // Trocar para canhoto move o credito para a direita sem recarregar,
  // removendo o controle anterior em vez de duplicar.
  principal.c.window.setPosicaoCreditoMapa('acima-navbar-direita');
  assert.deepEqual(principal.controls.slice(-2).map(c => c.slice(0, 2)),
    [['remove', 'attribution'], ['attribution', 'bottom-right']]);
  assert.equal(principal.classesCorpo.has('credito-acima-navbar'), true);
  // Linhas: junto a borda inferior do mapa (separacao com o painel),
  // sem o deslocamento da NavBar.
  const linhas = assertStartup(
    build(false, '[native code]', {posicaoCreditoMapa: 'separacao-infos'}),
    undefined, 'bottom-left');
  assert.equal(linhas.classesCorpo.has('credito-acima-navbar'), false);
});

test('paradas: toque de 48px sem aumentar o marcador visivel', () => {
  const css = fs.readFileSync(__dirname + '/mapStyles.ts', 'utf8');
  const marcador = css.match(/\.stop-marker\{([^}]*)}/)[1];
  assert.match(marcador, /width:48px;height:48px/);
  assert.match(marcador, /align-items:center;justify-content:center/);
  // O desenho continua o pin pequeno de sempre; so a caixa de toque cresce.
  assert.match(css, /\.stop-pin\{width:11px;height:11px/);
  assert.match(css, /\.stop-train \.stop-pin\{width:14px;height:14px/);
  assert.match(css, /\.poi-marker:before\{[^}]*inset:-10px/);
  assert.doesNotMatch(css.match(/\.poi-marker:after\{([^}]*)\}/)[1], /animation/);
});

test('credito encolhido: fonte menor, fundo translucido e sem sublinhado', () => {
  const css = fs.readFileSync(__dirname + '/mapStyles.ts', 'utf8');
  const regra = css.match(/\.maplibregl-ctrl-attrib\{([^}]*)\}/)[1];
  // 20% menor que os 9px anteriores, ainda em uma linha legivel.
  assert.match(regra, /font-size:7\.2px/);
  assert.match(regra, /white-space:nowrap/);
  assert.match(regra, /background:rgba\(255,255,255,\.78\)/);
  assert.match(css, /\.maplibregl-ctrl-attrib a\{color:inherit;text-decoration:none;position:relative\}/);
  assert.match(css, /#map\.dark-mode \.maplibregl-ctrl-attrib\{background:rgba\(15,23,42,\.72\)/);
});

test('destaque do Rio: mascara cinza fora do contorno, abaixo das linhas, pintura por tema', () => {
  const {c} = assertStartup(build());
  const fontes = {}, camadas = [], pinturas = [];
  c.map.getSource = id => fontes[id];
  c.map.addSource = (id, fonte) => { fontes[id] = fonte; };
  c.map.getLayer = id => camadas.some(camada => camada.id === id) || id === 'lines-solid';
  c.map.addLayer = (camada, antesDe) => camadas.push({...camada, antesDe});
  c.map.setPaintProperty = (id, prop, valor) => pinturas.push([id, prop, valor]);
  c.ensureDestaqueRio();
  // Mascara e o mundo com buracos no contorno real do estado (IBGE
  // 2025 simplificado): continente mais as ilhas de 1 km2 ou mais.
  const aneis = JSON.parse(JSON.stringify(fontes['rio-destaque'].data.geometry.coordinates));
  assert.equal(aneis.length, 19, 'mundo + continente + 17 ilhas');
  assert.deepEqual(aneis[0][0], [-180, -85]);
  assert.equal(aneis[1].length, 528, 'continente simplificado a 750 m');
  for (const anel of aneis.slice(1)) {
    assert.deepEqual(anel[0], anel.at(-1), 'anel fechado');
    for (let i = 0; i < anel.length; i++) {
      const [lng, lat] = anel[i];
      // Limites do estado na malha bruta, com folga da simplificacao.
      assert.ok(lng >= -44.9 && lng <= -40.95, `lng fora do estado: ${lng}`);
      assert.ok(lat >= -23.38 && lat <= -20.75, `lat fora do estado: ${lat}`);
      if (i > 0) assert.notDeepEqual(anel[i], anel[i - 1], 'sem ponto duplicado seguido');
    }
  }
  const mascara = camadas.find(camada => camada.id === 'rio-mascara');
  const contorno = camadas.find(camada => camada.id === 'rio-contorno');
  assert.equal(mascara.type, 'fill');
  assert.equal(mascara.antesDe, 'lines-solid', 'abaixo das linhas do app');
  assert.equal(contorno.type, 'line');
  assert.equal(contorno.antesDe, 'lines-solid');
  // Claro: cinza dessaturado; escuro: veu escuro com contorno ambar.
  assert.equal(mascara.paint['fill-color'], '#64748b');
  c.setDark(true);
  // A mascara so repinta no style.load, sobre os tiles novos.
  c.restaurarCamadas();
  assert.ok(pinturas.some(([id, prop, valor]) => id === 'rio-mascara' && prop === 'fill-color' && valor === '#0f172a'));
  assert.ok(pinturas.some(([id, prop, valor]) => id === 'rio-contorno' && prop === 'line-color' && valor === '#FFC107'));
  c.setDark(false);
  c.restaurarCamadas();
  assert.ok(pinturas.some(([id, prop, valor]) => id === 'rio-mascara' && prop === 'fill-color' && valor === '#64748b'));
  // Recriar nao duplica source nem camadas (troca de estilo reaproveita).
  c.ensureDestaqueRio();
  assert.equal(camadas.filter(camada => camada.id === 'rio-mascara').length, 1);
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

test('idle: trem parado e veiculo sem projecao nao mantem loops', () => {
  const {c} = assertStartup(build());
  const now = Date.now();
  assert.equal(c.railRunMoving({
    state: 'Dwell', freshUntilUtc: new Date(now + 60000).toISOString(),
    referenceTimeUtc: new Date(now - 1000).toISOString(),
    targetTimeUtc: new Date(now + 60000).toISOString(),
    distanceAtReferenceMetres: 100, targetDistanceMetres: 100,
  }, now), false);
  assert.equal(c.railRunMoving({
    state: 'InSegment', freshUntilUtc: new Date(now + 60000).toISOString(),
    referenceTimeUtc: new Date(now - 1000).toISOString(),
    targetTimeUtc: new Date(now + 60000).toISOString(),
    distanceAtReferenceMetres: 100, targetDistanceMetres: 900,
  }, now), true);
  assert.equal(c.drVehicleActive('k', {
    lineCoords: [[-22.9, -43.2], [-22.91, -43.21]], posicaoNaRota: 0.5,
    velocidade: 0, gpsTimestamp: now,
  }, now), false);
});
