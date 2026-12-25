const test = require('node:test');
const assert = require('node:assert/strict');
const configure = require('../app.config.js');
const base = require('../app.json').expo;
const profiles = require('../eas.json').build;
const fs = require('node:fs');
const path = require('node:path');

function comEnv(env, fn) {
  const keys = ['APP_VARIANT', 'NOPONTO_UPDATE_CHANNEL', 'EAS_BUILD'];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, env);
  try {
    return fn();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

test('OTA aponta para o projeto Expo e runtime nao segue a versao', () => {
  assert.equal(base.updates.url, `https://u.expo.dev/${base.extra.eas.projectId}`);
  // Runtime fixo, nomeado pelo APK que trouxe a base nativa atual.
  // Com policy appVersion, cada bump de versao isolava o APK anterior
  // e nenhum OTA publicado da main alcancava quem ja tinha o app.
  // So muda junto de mudanca nativa, nunca no bump de release.
  assert.equal(typeof base.runtimeVersion, 'string');
  assert.match(base.runtimeVersion, /^\d+\.\d+\.\d+-beta$/);
  assert.equal(base.updates.checkAutomatically, 'NEVER');
});

test('canal OTA sai do ambiente e cai no padrao da variante', () => {
  const producao = comEnv({ APP_VARIANT: 'production', EAS_BUILD: 'true' }, () =>
    configure({ config: structuredClone(base) }));
  assert.equal(producao.updates.requestHeaders['expo-channel-name'], 'production');

  const preview = comEnv(
    { APP_VARIANT: 'production', EAS_BUILD: 'true', NOPONTO_UPDATE_CHANNEL: 'preview' },
    () => configure({ config: structuredClone(base) }));
  assert.equal(preview.updates.requestHeaders['expo-channel-name'], 'preview');

  const dev = comEnv({ APP_VARIANT: 'development' }, () =>
    configure({ config: structuredClone(base) }));
  assert.equal(dev.updates.requestHeaders['expo-channel-name'], 'development');

  assert.throws(
    () => comEnv({ NOPONTO_UPDATE_CHANNEL: 'teste' }, () =>
      configure({ config: structuredClone(base) })),
    /NOPONTO_UPDATE_CHANNEL/);
});

test('perfis EAS carregam o canal do proprio build', () => {
  assert.equal(profiles.development.channel, 'development');
  assert.equal(profiles.preview.channel, 'preview');
  assert.equal(profiles.production.channel, 'production');
  for (const nome of ['development', 'preview', 'production']) {
    assert.equal(profiles[nome].env.NOPONTO_UPDATE_CHANNEL, profiles[nome].channel);
  }
});

test('workflow production publica runtime principal e legada compativel', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '..', '..', '.github', 'workflows', 'ota.yml'), 'utf8');
  // APK 1.8.1 com OTA 1.8.2 continua na runtime 1.8.1-beta.
  assert.match(workflow, /runtime_principal" = "1\.8\.2-beta"/);
  assert.match(workflow, /runtimes="\$runtime_principal 1\.8\.1-beta"/);
  assert.match(workflow, /for runtime_publicacao in \$runtimes/);
  // A config de producao do workflow precisa do Firebase, igual ao APK.
  assert.match(workflow, /NOPONTO_PRODUCTION_GOOGLE_SERVICES_BASE64/);
});
