// Configuração do fingerprint usado para decidir entre OTA e APK.
// Versão do app e runtimeVersion textual ficam fora do hash: a
// primeira muda em toda promoção e a segunda é conferida separada
// pelo classificador. Scripts do package.json também não são camada
// nativa. O restante (dependências nativas, plugins, módulos,
// configuração resolvida, ícone e splash) continua no hash.
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  sourceSkips: [
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'PackageJsonScriptsAll',
    'GitIgnore',
  ],
};
