#!/usr/bin/env bash
# Anuncia a release de producao no backend (POST /admin/app-versao).
# O endpoint e idempotente por versao: reexecutar o workflow nao reenvia
# o push. Alem da versao e da URL do site, manda a URL direta do APK, o
# tamanho e o SHA-256, que o app usa para baixar e conferir a atualizacao
# dentro dele. Ver docs/ci-apk.md.
#
# Uso: anunciar-atualizacao.sh <versao> <arquivo-apk>
# Ambiente: NOPONTO_ADMIN_KEY (obrigatorio), NOPONTO_API_URL (opcional).
set -euo pipefail

versao="${1:?uso: anunciar-atualizacao.sh <versao> <arquivo-apk>}"
apk="${2:?uso: anunciar-atualizacao.sh <versao> <arquivo-apk>}"
api="${NOPONTO_API_URL:-https://noponto-api.shares.zrok.io}"

# So anuncia versao no formato do projeto e o asset exato daquela release:
# hash de outro arquivo faria o app recusar o download dos usuarios.
echo "$versao" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-beta)?$' \
  || { echo "Versao fora do formato esperado: $versao" >&2; exit 1; }
test "$(basename "$apk")" = "NoPonto-v$versao.apk" \
  || { echo "Arquivo nao e o asset da versao $versao: $apk" >&2; exit 1; }
test -n "${NOPONTO_ADMIN_KEY:-}" || { echo "Secret NOPONTO_ADMIN_KEY ausente." >&2; exit 1; }
test -s "$apk" || { echo "APK nao encontrado ou vazio: $apk" >&2; exit 1; }

tamanho="$(stat -c%s "$apk")"
sha256="$(sha256sum "$apk" | cut -d' ' -f1)"
url="https://github.com/UVAEstudantes/.github/releases/tag/v$versao"
url_apk="https://github.com/UVAEstudantes/.github/releases/download/v$versao/NoPonto-v$versao.apk"

corpo="$(VERSAO="$versao" URL="$url" URL_APK="$url_apk" TAMANHO="$tamanho" SHA256="$sha256" python3 -c '
import json, os
print(json.dumps({
    "versao": os.environ["VERSAO"],
    "url": os.environ["URL"],
    "urlApk": os.environ["URL_APK"],
    "tamanhoBytes": int(os.environ["TAMANHO"]),
    "sha256": os.environ["SHA256"],
    "anunciar": True,
}))
')"

curl --fail --silent --show-error --retry 3 --retry-delay 5 \
  -X POST "$api/admin/app-versao" \
  -H "X-Admin-Key: $NOPONTO_ADMIN_KEY" \
  -H "Content-Type: application/json" \
  -d "$corpo"

echo "Atualizacao $versao anunciada (APK de $tamanho bytes, sha256 $sha256)."
