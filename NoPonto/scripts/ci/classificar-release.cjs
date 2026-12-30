#!/usr/bin/env node
// Classifica a promoção entre OTA somente e APK necessário.
//
// A comparação é entre o fingerprint Android atual e a baseline do
// último APK de produção (baseline-nativa.json, ao lado deste arquivo).
// Fingerprint igual e runtime igual significa que só JavaScript e
// assets mudaram: OTA. Fingerprint diferente significa camada nativa
// nova: APK, com runtimeVersion nova e baseline atualizada já no PR
// de promoção. Qualquer dúvida vira decisão inconclusiva, nunca OTA.
//
// Modos:
//   relatorio          só imprime a decisão (padrão, não falha)
//   validar-promocao   falha se a promoção estiver inconsistente
//   decidir-main       imprime e grava outputs para os workflows
//   atualizar-baseline grava a baseline como pendente desta promoção
//   marcar-publicada   marca a baseline pendente como publicada

const fs = require('node:fs');
const path = require('node:path');

const RAIZ_APP = path.resolve(__dirname, '..', '..');
const CAMINHO_BASELINE = path.join(__dirname, 'baseline-nativa.json');
const CAMINHO_FIREBASE_FICTICIO = path.join(
  RAIZ_APP,
  '.fingerprint-google-services.json',
);

// Arquivo fictício, sem nenhum dado real: a configuração de produção
// exige um google-services.json válido para resolver os plugins do
// Radar, e o fingerprint precisa ser igual no PR, na main e local,
// sem depender de secret. Trocar o Firebase real no secret não muda
// este hash e exige APK forçado (ver docs/ci-apk.md).
const FIREBASE_FICTICIO = `${JSON.stringify(
  {
    project_info: {
      project_number: '000000000000',
      project_id: 'noponto-2d820',
    },
    client: [
      {
        client_info: {
          mobilesdk_app_id:
            '1:000000000000:android:0000000000000000000000',
          android_client_info: {
            package_name: 'com.guilhermedesales.nononto',
          },
        },
      },
    ],
  },
  null,
  2,
)}\n`;

// Ambiente canônico de produção, igual ao que o CI do APK monta em
// preparar-build.sh. Sem fixar isso, o fingerprint mudaria conforme
// as variáveis de quem roda e a baseline não valeria nada.
const AMBIENTE_CANONICO = {
  APP_VARIANT: 'production',
  NOPONTO_UPDATE_CHANNEL: 'production',
  NODE_ENV: 'production',
  EXPO_PUBLIC_RADAR_REMOTE_ENABLED: 'true',
  EXPO_PUBLIC_API_BASE_URL: 'https://noponto-api.shares.zrok.io',
  EXPO_PUBLIC_RADAR_API_BASE_URL: 'https://noponto-api.shares.zrok.io',
  EXPO_PUBLIC_GPS_HUB_URL: 'wss://noponto-api.shares.zrok.io/hub/gps',
  EXPO_PUBLIC_GPS_HUB_ROUTE: '/hub/gps',
  EXPO_PUBLIC_POIS_LINHA_ENABLED: 'true',
  EXPO_PUBLIC_FREQUENCIA_LINHA_ENABLED: 'true',
  NOPONTO_PRODUCTION_GOOGLE_SERVICES_FILE:
    './.fingerprint-google-services.json',
};

function lerJson(caminho) {
  return JSON.parse(fs.readFileSync(caminho, 'utf8'));
}

function validarBaseline(baseline) {
  const erros = [];
  if (!baseline || typeof baseline !== 'object') {
    return ['baseline-nativa.json não contém um objeto JSON.'];
  }
  if (!/^[0-9a-f]{64}$/.test(baseline.fingerprint || '')) {
    erros.push('baseline sem fingerprint SHA-256 válido.');
  }
  if (!baseline.runtimeVersion) {
    erros.push('baseline sem runtimeVersion.');
  }
  if (!baseline.versaoApk) {
    erros.push('baseline sem versaoApk.');
  }
  if (!['publicado', 'pendente'].includes(baseline.estado)) {
    erros.push('baseline com estado diferente de publicado ou pendente.');
  }
  if (baseline.plataforma !== 'android') {
    erros.push('baseline precisa ser da plataforma android.');
  }
  if (baseline.algoritmo !== 'sha256') {
    erros.push('baseline precisa usar o algoritmo sha256.');
  }
  if (!baseline.versaoFingerprint) {
    erros.push('baseline sem versaoFingerprint.');
  }
  return erros;
}

// Decisão pura, separada da geração do fingerprint para poder ser
// testada sem instalar dependências nem rodar o Expo.
function classificar(atual, baseline, modo) {
  const erros = validarBaseline(baseline);
  const resultado = {
    decisao: 'inconclusivo',
    nativoMudou: true,
    otaSeguro: false,
    erros,
    avisos: [],
    atual,
    baseline,
  };
  if (erros.length > 0) return resultado;

  if (atual.versaoFingerprint !== baseline.versaoFingerprint) {
    erros.push(
      `versão do @expo/fingerprint mudou (${baseline.versaoFingerprint} ` +
        `para ${atual.versaoFingerprint}): regenere a baseline no PR de ` +
        'promoção e trate como mudança nativa.',
    );
    return resultado;
  }

  const mesmoFingerprint = atual.fingerprint === baseline.fingerprint;
  const mesmaRuntime = atual.runtimeVersion === baseline.runtimeVersion;
  const mesmaVersao = atual.versao === baseline.versaoApk;

  if (!mesmoFingerprint) {
    resultado.decisao = 'apk';
    resultado.nativoMudou = true;
    if (mesmaRuntime) {
      erros.push(
        'a camada nativa mudou, mas a runtimeVersion continua ' +
          `${atual.runtimeVersion}. Suba a runtimeVersion no PR de ` +
          'promoção: sem isso o OTA novo quebraria o APK antigo.',
      );
      // Na main, o APK ainda é o caminho seguro, mas nenhum OTA pode
      // sair para a runtime antiga com JavaScript da camada nova.
      resultado.otaSeguro = false;
    } else {
      erros.push(
        'a camada nativa mudou e a runtimeVersion subiu, mas a ' +
          'baseline ainda é a do APK anterior. Rode ' +
          '"node scripts/ci/classificar-release.cjs ' +
          '--modo atualizar-baseline" no PR de promoção e commite o ' +
          'baseline-nativa.json atualizado junto.',
      );
      resultado.otaSeguro = true;
    }
    if (modo === 'validar-promocao') resultado.decisao = 'invalido';
    return resultado;
  }

  resultado.nativoMudou = false;

  if (!mesmaRuntime) {
    erros.push(
      'a runtimeVersion mudou sem mudança na camada nativa ' +
        `(${baseline.runtimeVersion} para ${atual.runtimeVersion}). ` +
        'Runtime só muda junto de mudança nativa e baseline nova; ' +
        'do contrário nenhum APK instalado recebe o OTA.',
    );
    resultado.decisao = modo === 'validar-promocao' ? 'invalido' : 'apk';
    resultado.otaSeguro = true;
    return resultado;
  }

  if (baseline.estado === 'pendente') {
    if (mesmaVersao) {
      // Baseline preparada neste PR de promoção: o APK desta versão
      // ainda não existe, então a promoção precisa gerar o APK.
      resultado.decisao = 'apk';
      resultado.nativoMudou = true;
      resultado.otaSeguro = true;
      return resultado;
    }
    erros.push(
      `a baseline está pendente para o APK ${baseline.versaoApk}, mas ` +
        `a versão atual é ${atual.versao}. Confirme que o APK ` +
        `${baseline.versaoApk} foi publicado e marque a baseline como ` +
        'publicada antes da próxima promoção.',
    );
    resultado.decisao = modo === 'validar-promocao' ? 'invalido' : 'apk';
    resultado.otaSeguro = true;
    return resultado;
  }

  if (mesmaVersao && modo === 'validar-promocao') {
    erros.push(
      `a versão continua ${atual.versao}, igual à do último APK. ` +
        'Faça o bump de versão no PR de promoção antes de mergear ' +
        'na main.',
    );
    resultado.decisao = 'invalido';
    resultado.otaSeguro = true;
    return resultado;
  }

  resultado.decisao = 'ota';
  resultado.otaSeguro = true;
  return resultado;
}

function resumo(resultado) {
  const { atual, baseline } = resultado;
  const titulo =
    resultado.decisao === 'ota'
      ? 'OTA somente'
      : resultado.decisao === 'apk'
        ? 'APK necessário'
        : resultado.decisao === 'invalido'
          ? 'Promoção inconsistente'
          : 'Classificação inconclusiva';
  const linhas = [
    `Decisão da release: ${titulo}`,
    `Versão atual: ${atual.versao} | runtime atual: ${atual.runtimeVersion}`,
    `Último APK da baseline: ${baseline.versaoApk} | runtime da ` +
      `baseline: ${baseline.runtimeVersion} | estado: ${baseline.estado}`,
    `Fingerprint atual: ${atual.fingerprint}`,
    `Fingerprint da baseline: ${baseline.fingerprint}`,
  ];
  if (resultado.decisao === 'ota') {
    linhas.push(
      'A camada nativa não mudou: a main publica OTA e pula o APK.',
    );
  } else if (resultado.decisao === 'apk') {
    linhas.push(
      'A main gera o APK de produção e o OTA vai só para a runtime atual.',
    );
  }
  for (const aviso of resultado.avisos) linhas.push(`Aviso: ${aviso}`);
  for (const erro of resultado.erros) linhas.push(`Erro: ${erro}`);
  return linhas.join('\n');
}

function gravarOutputs(resultado) {
  if (!process.env.GITHUB_OUTPUT) return;
  const { atual, baseline } = resultado;
  const outputs = {
    decisao: resultado.decisao,
    nativo_mudou: String(resultado.nativoMudou),
    ota_seguro: String(resultado.otaSeguro),
    versao_atual: atual.versao,
    runtime_atual: atual.runtimeVersion,
    fingerprint_atual: atual.fingerprint,
    versao_apk_baseline: baseline.versaoApk || '',
    runtime_baseline: baseline.runtimeVersion || '',
    fingerprint_baseline: baseline.fingerprint || '',
    estado_baseline: baseline.estado || '',
  };
  const texto = Object.entries(outputs)
    .map(([chave, valor]) => `${chave}=${valor}`)
    .join('\n');
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${texto}\n`);
}

function gravarResumo(resultado) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Classificação da release\n\n${resumo(resultado)
      .split('\n')
      .map((linha) => `- ${linha}`)
      .join('\n')}\n`,
  );
}

async function gerarFingerprintAtual() {
  const caminhoPacote = require.resolve('@expo/fingerprint/package.json', {
    paths: [RAIZ_APP],
  });
  const { createFingerprintAsync, SourceSkips } = require(
    path.dirname(caminhoPacote),
  );
  const versaoFingerprint = lerJson(caminhoPacote).version;

  const ambienteAnterior = { ...process.env };
  Object.assign(process.env, AMBIENTE_CANONICO);
  delete process.env.EAS_BUILD;
  delete process.env.NOPONTO_DEV_GOOGLE_SERVICES_FILE;

  let criouFirebaseFicticio = false;
  try {
    if (fs.existsSync(CAMINHO_FIREBASE_FICTICIO)) {
      const conteudo = fs.readFileSync(CAMINHO_FIREBASE_FICTICIO, 'utf8');
      if (conteudo !== FIREBASE_FICTICIO) {
        throw new Error(
          `${path.basename(CAMINHO_FIREBASE_FICTICIO)} já existe com ` +
            'outro conteúdo; remova o arquivo para classificar.',
        );
      }
    } else {
      fs.writeFileSync(CAMINHO_FIREBASE_FICTICIO, FIREBASE_FICTICIO);
      criouFirebaseFicticio = true;
    }

    // preparar-build.sh decide versionCode, canal e posicionamento
    // do Firebase no APK: mudança nele pode mudar a camada nativa e
    // entra como fonte extra do hash.
    const prepararBuild = fs.readFileSync(
      path.join(__dirname, 'preparar-build.sh'),
      'utf8',
    );

    const fingerprint = await createFingerprintAsync(RAIZ_APP, {
      platforms: ['android'],
      hashAlgorithm: 'sha256',
      silent: true,
      sourceSkips:
        SourceSkips.ExpoConfigVersions |
        SourceSkips.ExpoConfigRuntimeVersionIfString |
        SourceSkips.PackageJsonScriptsAll |
        SourceSkips.GitIgnore,
      // android/ e ios/ são gerados pelo prebuild e ignorados pelo
      // Git neste repo; a camada nativa mora em plugins/ e modules/.
      ignorePaths: ['android/**', 'ios/**'],
      extraSources: [
        {
          type: 'contents',
          id: 'noponto-preparar-build',
          contents: prepararBuild,
          reasons: ['ciApk'],
        },
      ],
    });
    return { hash: fingerprint.hash, versaoFingerprint };
  } finally {
    if (criouFirebaseFicticio) {
      fs.rmSync(CAMINHO_FIREBASE_FICTICIO, { force: true });
    }
    for (const chave of Object.keys(process.env)) {
      if (!(chave in ambienteAnterior)) delete process.env[chave];
    }
    Object.assign(process.env, ambienteAnterior);
  }
}

async function estadoAtual() {
  const app = lerJson(path.join(RAIZ_APP, 'app.json')).expo;
  const pacote = lerJson(path.join(RAIZ_APP, 'package.json'));
  if (app.version !== pacote.version) {
    throw new Error(
      `versão divergente entre app.json (${app.version}) e ` +
        `package.json (${pacote.version}).`,
    );
  }
  if (typeof app.runtimeVersion !== 'string' || !app.runtimeVersion) {
    throw new Error('runtimeVersion textual ausente no app.json.');
  }
  const { hash, versaoFingerprint } = await gerarFingerprintAtual();
  return {
    fingerprint: hash,
    runtimeVersion: app.runtimeVersion,
    versao: app.version,
    versaoFingerprint,
  };
}

function gravarBaseline(baseline) {
  fs.writeFileSync(
    CAMINHO_BASELINE,
    `${JSON.stringify(baseline, null, 2)}\n`,
  );
}

async function main() {
  const args = process.argv.slice(2);
  let modo = 'relatorio';
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--modo' && args[i + 1]) {
      modo = args[i + 1];
      i += 1;
    } else {
      throw new Error(`argumento não reconhecido: ${args[i]}`);
    }
  }
  const modos = [
    'relatorio',
    'validar-promocao',
    'decidir-main',
    'atualizar-baseline',
    'marcar-publicada',
  ];
  if (!modos.includes(modo)) {
    throw new Error(`modo inválido: ${modo}. Use ${modos.join(', ')}.`);
  }

  const atual = await estadoAtual();

  if (modo === 'atualizar-baseline') {
    const baseline = {
      fingerprint: atual.fingerprint,
      runtimeVersion: atual.runtimeVersion,
      versaoApk: atual.versao,
      estado: 'pendente',
      plataforma: 'android',
      algoritmo: 'sha256',
      versaoFingerprint: atual.versaoFingerprint,
    };
    gravarBaseline(baseline);
    console.log(
      `Baseline atualizada como pendente para o APK ${atual.versao} ` +
        `(runtime ${atual.runtimeVersion}). Commite o ` +
        'baseline-nativa.json junto do PR de promoção.',
    );
    return;
  }

  const baseline = lerJson(CAMINHO_BASELINE);

  if (modo === 'marcar-publicada') {
    const erros = validarBaseline(baseline);
    if (erros.length > 0) throw new Error(erros.join(' '));
    if (
      atual.fingerprint !== baseline.fingerprint ||
      atual.runtimeVersion !== baseline.runtimeVersion
    ) {
      throw new Error(
        'a camada nativa ou a runtime atual não batem com a baseline ' +
          'pendente; não marque como publicada sem conferir.',
      );
    }
    baseline.estado = 'publicado';
    gravarBaseline(baseline);
    console.log(
      `Baseline do APK ${baseline.versaoApk} marcada como publicada.`,
    );
    return;
  }

  const resultado = classificar(atual, baseline, modo);
  console.log(resumo(resultado));
  gravarOutputs(resultado);
  gravarResumo(resultado);

  if (modo === 'validar-promocao' && resultado.decisao === 'invalido') {
    process.exitCode = 1;
  }
  if (modo === 'validar-promocao' && resultado.decisao === 'inconclusivo') {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((erro) => {
    console.error(`Erro ao classificar a release: ${erro.message}`);
    // Na main, falha de classificação nunca vira OTA: os workflows
    // leem estes outputs e seguem pelo caminho do APK.
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(
        process.env.GITHUB_OUTPUT,
        'decisao=inconclusivo\nnativo_mudou=true\nota_seguro=false\n',
      );
    }
    process.exitCode = 2;
  });
}

module.exports = { classificar, validarBaseline, resumo };
