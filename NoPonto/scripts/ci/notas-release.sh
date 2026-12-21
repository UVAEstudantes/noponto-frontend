#!/usr/bin/env bash
# Gera as notas da release em Markdown, sem emojis, a partir dos
# commits desde a ultima tag do mesmo canal.
# Uso: notas-release.sh <production|development> <versao> <arquivo-saida>
set -euo pipefail

canal="${1:?uso: notas-release.sh <production|development> <versao> <saida>}"
versao="${2:?versao obrigatoria}"
saida="${3:?arquivo de saida obrigatorio}"

if [ "$canal" = "production" ]; then
  anterior="$(git tag --list 'v*' --sort=-v:refname | head -n 1)"
  titulo="NoPonto $versao"
else
  anterior="$(git tag --list 'dev-v*' --sort=-creatordate | head -n 1)"
  titulo="NoPonto Dev $versao"
fi

{
  echo "## $titulo"
  echo
  if [ -n "$anterior" ]; then
    echo "Mudancas desde $anterior:"
    echo
    git log --no-merges --pretty=format:'- %s' "$anterior..HEAD" | head -n 100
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
