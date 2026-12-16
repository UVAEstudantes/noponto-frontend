const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');

// Carrega o coordenador com os modulos nativos e os enrollments mockados,
// no mesmo padrao dos demais testes .cjs do modulo.
function montar({ concedida = false, concedeAoPedir = true } = {}) {
  const chamadas = [];
  let permissao = { granted: concedida, canAskAgain: true };
  const mocks = {
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: { radarRemoteEnabled: true } } } },
    'expo-notifications': {
      getPermissionsAsync: async () => permissao,
      requestPermissionsAsync: async () => {
        chamadas.push('pedir-permissao');
        permissao = { granted: concedeAoPedir, canAskAgain: concedeAoPedir };
        return permissao;
      },
    },
    'react-native': { Platform: { OS: 'android' } },
    './avisosApi': {
      registrarDispositivoAvisos: async opcoes => { chamadas.push({ avisos: opcoes }); return true; },
    },
    './diagnostico': { registrarEventoDiagnostico: () => {} },
    './radarRemotoAndroid': {
      radarRemotoAndroid: { garantirPush: async () => { chamadas.push('radar'); return true; } },
    },
  };
  const filename = path.join(__dirname, 'pushEnrollment.ts');
  const mod = new Module(filename, module);
  mod.require = id => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    throw new Error(`Modulo nao mockado no teste: ${id}`);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText,
    filename,
  );
  return { garantirEnrollmentsPush: mod.exports.garantirEnrollmentsPush, chamadas };
}

test('abertura sem permissao nao pede nem registra', async () => {
  const m = montar();
  assert.equal(await m.garantirEnrollmentsPush({ solicitarPermissao: false }), false);
  assert.deepEqual(m.chamadas, []);
});

test('abertura com permissao registra avisos forcado e radar sem pedir', async () => {
  const m = montar({ concedida: true });
  assert.equal(await m.garantirEnrollmentsPush({ solicitarPermissao: false }), true);
  assert.deepEqual(m.chamadas, [{ avisos: { forcar: true } }, 'radar']);
});

test('ponto de uso pede permissao em contexto e registra os dois enrollments', async () => {
  const m = montar();
  assert.equal(await m.garantirEnrollmentsPush({ solicitarPermissao: true }), true);
  assert.deepEqual(m.chamadas, ['pedir-permissao', { avisos: { forcar: true } }, 'radar']);
});

test('permissao negada no ponto de uso nao registra nada', async () => {
  const m = montar({ concedeAoPedir: false });
  assert.equal(await m.garantirEnrollmentsPush({ solicitarPermissao: true }), false);
  assert.deepEqual(m.chamadas, ['pedir-permissao']);
});

test('incluirRadar falso registra so avisos quando o fluxo ja fez o radar', async () => {
  const m = montar({ concedida: true });
  assert.equal(
    await m.garantirEnrollmentsPush({ solicitarPermissao: false, incluirRadar: false }),
    true,
  );
  assert.deepEqual(m.chamadas, [{ avisos: { forcar: true } }]);
});
