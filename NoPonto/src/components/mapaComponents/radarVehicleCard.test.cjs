const test = require('node:test');
const assert = require('node:assert/strict');
const { criarHarness } = require('../../hooks/radarTestHarness.cjs');

const h = criarHarness();
const { textoSobreCor, fundoIdentificador, identidadeVeiculoRadar } = h.carregar('../components/mapaComponents/radarVehicleCard.ts', {
  '@/src/utils/cores': { hexParaRgba: () => '' },
});

test('texto do identificador contrasta com a cor da linha', () => {
  assert.equal(textoSobreCor('#FFC107'), '#1E1E1E');
  assert.equal(textoSobreCor('#0055CC'), '#FFFFFF');
  assert.equal(textoSobreCor('#FFF'), '#1E1E1E');
  assert.equal(textoSobreCor('inválida'), '#FFFFFF');
});

test('fundo do identificador só escurece quando necessário para texto branco', () => {
  assert.equal(fundoIdentificador('#FFC107'), '#FFC107');
  assert.equal(fundoIdentificador('#111111'), '#111111');
  assert.notEqual(fundoIdentificador('#F4511E'), '#F4511E');
  assert.equal(textoSobreCor('#F4511E'), '#FFFFFF');
});

test('passagens da mesma linha com a mesma previsão se distinguem pelo veículo', () => {
  const base = { horarioPrevistoLocal: '12:02', distanciaMetros: 800, gpsHaSegundos: 20 };
  const a = identidadeVeiculoRadar({ ...base, identificador: 'Veículo D85501' });
  const b = identidadeVeiculoRadar({ ...base, identificador: 'Veículo D85502' });
  assert.notEqual(a, b);
  assert.match(a, /Veículo D85501 · previsto às 12:02 · GPS há 20 s/);
});

test('sem identificador usa horário, distância e idade do GPS que existirem', () => {
  assert.equal(identidadeVeiculoRadar({ horarioPrevistoLocal: '12:02', distanciaMetros: 1500 }),
    'previsto às 12:02 · a 1,5 km');
  assert.equal(identidadeVeiculoRadar({ distanciaMetros: 320, gpsHaSegundos: 75 }),
    'a 320 m · GPS há 1 min 15 s');
  assert.equal(identidadeVeiculoRadar({ identificador: '  ', distanciaMetros: -1, gpsHaSegundos: NaN }),
    undefined);
  assert.equal(identidadeVeiculoRadar({}), undefined);
});

test('presença física do mesmo veículo não duplica ao trocar linha ou terminal', () => {
  const now = h.now;
  const { renderTerminalPresenceSection } = h.carregar('../components/mapaComponents/terminalPresenceSection.tsx', {
    '../gpsFreshnessIndicator': { GpsFreshnessIndicator: 'GpsFreshnessIndicator' },
    '@/src/services/terminalTracking': { terminalVehicleFocus: () => null },
    '@/src/services/radarPassenger': { physicalPassengerLabel: () => 'Em espera' },
    './radarVehicleCardView': { renderRadarVehicleCard: p => p },
    './radarVehicleCard': { fundoIdentificador, textoSobreCor },
    'lucide-react-native': { BusFront: 'Bus', MapPin: 'Map', ChevronRight: 'Right', ChevronDown: 'Down' },
    'react-native': { Pressable: 'Pressable', Text: 'Text', View: 'View' },
  });
  const veiculo = { key: 'road:D85501', order: 'D85501', code: '855', lineId: '855-ida',
    terminalId: 'terminal-a', state: 'No terminal', physicalAt: now, validUntil: now + 600000,
    operationalConfirmed: false, corridors: [] };
  const cores = { textoPrimario: 'black', textoSecundario: 'gray', bordaSuave: 'gray' };
  const tree = renderTerminalPresenceSection(
    [veiculo, { ...veiculo, lineId: '855-volta', terminalId: 'terminal-b', physicalAt: now - 1000 }],
    now, cores);
  const cards = tree.props.children.flat();
  assert.equal(cards.length, 1);
  // No compacto a ordem aparece para diferenciar veículos da mesma linha.
  assert.match(JSON.stringify(cards[0].metadata), /Veículo.*D85501/);
});

test('presença física legada do mesmo veículo não duplica ao trocar de instalação', () => {
  const { renderPhysicalPresenceSection } = h.carregar('../components/mapaComponents/physicalPresenceSection.tsx', {
    '../gpsFreshnessIndicator': { GpsFreshnessIndicator: 'GpsFreshnessIndicator' },
    'react-native': { Text: 'Text', View: 'View' },
  });
  const veiculo = { key: 'road:D85501', originalVehicleId: 'D85501', serviceCode: '855',
    lineId: '855-ida', lineState: 'Informed', location: 'AtTerminal',
    facilityStopId: '5144O00424T9', physicalAt: new Date(h.now).toISOString() };
  const cores = { textoPrimario: 'black', textoSecundario: 'gray', bordaSuave: 'gray' };
  const tree = renderPhysicalPresenceSection(
    [veiculo, { ...veiculo, lineId: '855-volta', facilityStopId: '5151O00177C0',
      physicalAt: new Date(h.now - 1000).toISOString() }], h.now, cores);
  const textos = JSON.stringify(tree).match(/"D85501"/g) ?? [];
  assert.equal(textos.length, 1);
});
