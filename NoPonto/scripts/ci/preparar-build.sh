#!/usr/bin/env bash
# Prepara o build Android do CI: valida secrets, decodifica arquivos
# sensiveis para fora do repo e injeta o versionCode no app.json.
# Uso: preparar-build.sh <production|development>
set -euo pipefail

canal="${1:?uso: preparar-build.sh <production|development>}"
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$raiz"

falhar() { echo "Erro: $*" >&2; exit 1; }

exigir() {
  local nome
  for nome in "$@"; do
    [ -n "${!nome:-}" ] || falhar "secret ausente: $nome"
  done
}

decodificar() { # <variavel> <destino>
  mkdir -p "$(dirname "$2")"
  printf '%s' "${!1}" | base64 --decode > "$2" || falhar "secret $1 nao e base64 valido"
  [ -s "$2" ] || falhar "secret $1 decodificou vazio"
}

versao="$(node -p "require('./app.json').expo.version")"
[ -n "$versao" ] || falhar "versao nao encontrada em app.json"

# versionCode sempre crescente: base configurada + numero da run.
# A base precisa ser maior que o versionCode do APK ja instalado nos
# aparelhos, senao o Android recusa instalar por cima.
base="${NOPONTO_VERSION_CODE_BASE:-0}"
case "$base" in *[!0-9]*) falhar "NOPONTO_VERSION_CODE_BASE deve ser numero" ;; esac
version_code=$((base + ${GITHUB_RUN_NUMBER:-1}))

node -e "
const fs = require('node:fs');
const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
app.expo.android = { ...app.expo.android, versionCode: $version_code };
fs.writeFileSync('app.json', JSON.stringify(app, null, 2) + '\n');
"

segredos_dir="${RUNNER_TEMP:-/tmp}/noponto-segredos"
mkdir -p "$segredos_dir"

if [ "$canal" = "production" ]; then
  exigir NOPONTO_PRODUCTION_KEYSTORE_BASE64 NOPONTO_PRODUCTION_STORE_PASSWORD \
    NOPONTO_PRODUCTION_KEY_ALIAS NOPONTO_PRODUCTION_KEY_PASSWORD \
    NOPONTO_PRODUCTION_GOOGLE_SERVICES_BASE64
  decodificar NOPONTO_PRODUCTION_KEYSTORE_BASE64 "$segredos_dir/production.keystore"
  decodificar NOPONTO_PRODUCTION_GOOGLE_SERVICES_BASE64 "$segredos_dir/google-services-production.json"
  {
    echo "APP_VARIANT=production"
    echo "NOPONTO_UPDATE_CHANNEL=production"
    echo "NODE_ENV=production"
    echo "EXPO_PUBLIC_RADAR_REMOTE_ENABLED=true"
    echo "EXPO_PUBLIC_API_BASE_URL=https://noponto-api.shares.zrok.io"
    echo "EXPO_PUBLIC_RADAR_API_BASE_URL=https://noponto-api.shares.zrok.io"
    echo "EXPO_PUBLIC_GPS_HUB_URL=wss://noponto-api.shares.zrok.io/hub/gps"
    echo "EXPO_PUBLIC_GPS_HUB_ROUTE=/hub/gps"
    echo "EXPO_PUBLIC_POIS_LINHA_ENABLED=true"
    echo "EXPO_PUBLIC_FREQUENCIA_LINHA_ENABLED=true"
    echo "NOPONTO_PRODUCTION_KEYSTORE=$segredos_dir/production.keystore"
    echo "NOPONTO_PRODUCTION_GOOGLE_SERVICES_FILE=$segredos_dir/google-services-production.json"
  } >> "${GITHUB_ENV:-/dev/null}"
else
  exigir NOPONTO_DEV_DEBUG_KEYSTORE_BASE64 NOPONTO_DEV_GOOGLE_SERVICES_BASE64
  decodificar NOPONTO_DEV_DEBUG_KEYSTORE_BASE64 "$segredos_dir/debug.keystore"
  decodificar NOPONTO_DEV_GOOGLE_SERVICES_BASE64 "$segredos_dir/google-services-dev.json"
  {
    echo "APP_VARIANT=development"
    echo "NOPONTO_UPDATE_CHANNEL=development"
    echo "NODE_ENV=development"
    echo "NOPONTO_DEV_GOOGLE_SERVICES_FILE=$segredos_dir/google-services-dev.json"
  } >> "${GITHUB_ENV:-/dev/null}"
fi

echo "Canal $canal, versao $versao, versionCode $version_code"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  {
    echo "versao=$versao"
    echo "version_code=$version_code"
    echo "segredos_dir=$segredos_dir"
  } >> "$GITHUB_OUTPUT"
fi
