#!/usr/bin/env bash
# Gera as notas da release em Markdown, sem emojis, a partir dos
# assuntos dos commits desde a release anterior do mesmo canal.
# Uso: notas-release.sh <production|development> <versao> <saida> [tag-anterior]
#
# No canal production a tag anterior vem do repo UVAEstudantes/.github,
# onde as releases de producao moram; ela nao existe no historico deste
# repo, entao o ponto de corte e o commit que fez o bump para aquela
# versao em app.json. Sem tag anterior ou sem bump localizado, lista os
# ultimos 30 commits. Se o workflow entregar o corpo da PR de promocao
# (develop -> main) no quinto argumento, ele vira a descricao da
# release do jeito que foi escrito na PR; commits sao so o reserva
# quando nao ha PR associada ao push.
set -euo pipefail

canal="${1:?uso: notas-release.sh <production|development> <versao> <saida> [tag-anterior]}"
versao="${2:?versao obrigatoria}"
saida="${3:?arquivo de saida obrigatorio}"
anterior="${4:-}"
corpo_pr="${5:-}"

corte=""
if [ "$canal" = "production" ]; then
  titulo="O que mudou"
  if [ -n "$anterior" ]; then
    versao_anterior="${anterior#v}"
    corte="$(git log --reverse --format=%H -S "\"$versao_anterior\"" -- app.json | head -n 1 || true)"
  fi
else
  titulo="NoPonto Dev $versao"
  if [ -z "$anterior" ]; then
    anterior="$(git tag --list 'dev-v*' --sort=-creatordate | head -n 1 || true)"
  fi
  corte="$anterior"
fi

if [ "$canal" = "production" ] && [ -n "$corpo_pr" ] && [ -s "$corpo_pr" ]; then
  {
    cat "$corpo_pr"
    echo
    echo "Commit: $(git rev-parse --short=12 HEAD)"
  } > "$saida"
  exit 0
fi

{
  echo "## $titulo"
  echo
  if [ -n "$corte" ]; then
    if [ -n "$anterior" ]; then
      echo "Mudancas desde $anterior:"
      echo
    fi
    git log --no-merges --pretty=format:'- %s' "$corte..HEAD" | head -n 100 || true
    echo
  else
    echo "Primeira release automatica deste canal."
    echo
    git log --no-merges --pretty=format:'- %s' -n 30
    echo
  fi
  echo
  echo "Commit: $(git rev-parse --short=12 HEAD)"
} > "$saida"
