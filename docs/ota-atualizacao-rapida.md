# Atualização rápida (OTA)

O app instalado pelo APK recebe correções de JavaScript e assets pelo
Expo Updates, sem baixar APK novo. Mudança nativa (permissão,
biblioteca Android, SDK, ícone do app, notificação nativa) continua
exigindo APK novo pelo fluxo atual.

## Como funciona

- Canal embutido no APK: `development`, `preview` ou `production`
  (header `expo-channel-name` em `app.config.js`, definido por
  `NOPONTO_UPDATE_CHANNEL` no CI e nos perfis do `eas.json`).
- `runtimeVersion` segue a versão do app (`appVersion`): um pacote
  OTA só chega em APK da mesma versão. Publicar OTA a partir de uma
  versão que ainda não virou APK não alcança ninguém.
- O app verifica ao abrir, depois da tela inicial, e oferece
  atualizar num aviso com progresso e reinício. Em Configurações,
  "Verificar atualização rápida" faz a mesma coisa na mão.
- Pacote que falha ao baixar não troca nada. Pacote que quebra na
  abertura volta sozinho para o anterior (rollback do expo-updates).

## Publicar uma atualização

Na pasta `NoPonto`, com a versão do código igual à do APK instalado:

```powershell
eas update --channel preview --message "descricao da correcao"
```

Testar no aparelho com APK do canal `preview`. Só depois:

```powershell
eas update --channel production --message "descricao da correcao"
```

Plano gratuito do Expo Update: 1.000 usuários que baixam update no
mês e 100 GiB de banda. Passou do teto, o update para de entregar
para quem exceder; não vira plano pago sozinho.

## Voltar atrás

```powershell
eas update:rollback --channel production
```

## Publicar pelo CI (opcional)

Criar um token em expo.dev (Account settings, Access tokens) e
guardar no GitHub como secret `EXPO_TOKEN` do repositório
`noponto-frontend`. Depois colar este workflow em
`.github/workflows/ota.yml` (arquivo de workflow não entra por PR
automatizado):

```yaml
name: Atualizacao rapida (OTA)

on:
  workflow_dispatch:
    inputs:
      canal:
        description: Canal do update
        type: choice
        options: [preview, production]
        default: preview
      mensagem:
        description: Descricao da correcao
        required: true
        type: string

jobs:
  ota:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: develop
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
          cache-dependency-path: NoPonto/pnpm-lock.yaml
      - name: Instalar dependencias
        working-directory: NoPonto
        run: pnpm install --frozen-lockfile
      - name: Publicar update
        working-directory: NoPonto
        env:
          EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}
        run: npx eas-cli update --channel "${{ inputs.canal }}" --message "${{ inputs.mensagem }}" --non-interactive
```

O primeiro APK com OTA embutido é o que liga o sistema: APK antigo
não sabe receber pacote nenhum.
