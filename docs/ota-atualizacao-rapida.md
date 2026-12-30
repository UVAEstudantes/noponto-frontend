# Atualização rápida (OTA)

O app instalado pelo APK recebe correções de JavaScript e assets pelo
Expo Updates, sem baixar APK novo. Mudança nativa (permissão,
biblioteca Android, SDK, ícone do app, notificação nativa) continua
exigindo APK novo pelo fluxo atual.

## Como funciona

- Canal embutido no APK: `development`, `preview` ou `production`
  (header `expo-channel-name` em `app.config.js`, definido por
  `NOPONTO_UPDATE_CHANNEL` no CI e nos perfis do `eas.json`).
- `runtimeVersion` é uma string fixa no `app.json`, nomeada pelo APK
  que trouxe a base nativa atual (hoje `1.8.2-beta`). Ela não segue
  a versão do app: com a policy `appVersion`, cada bump de release
  isolava o APK anterior e nenhum OTA publicado da main alcançava
  quem já tinha o app instalado, que é justamente quem precisa da
  atualização. A runtime só muda junto de mudança nativa, no mesmo
  PR, nunca no bump de versão da promoção.
- Exceção legada atual: o APK 1.8.1-beta tem runtime `1.8.1-beta`
  (época da policy `appVersion`) e recebeu a 1.8.2 por OTA, então
  continua pedindo update com a runtime dele mesmo exibindo a
  versão nova do JavaScript. Como entre 1.8.1 e 1.8.2 não houve
  mudança nativa, o workflow publica production também para
  `1.8.1-beta` enquanto a runtime principal for `1.8.2-beta`.
  Quando a runtime principal mudar por mudança nativa, o legado
  para sozinho e esse APK volta a atualizar pelo APK.
- A versão exibida no app é a do JavaScript e muda com OTA. Quem
  decide se um pacote chega é canal + runtime do APK instalado,
  mostrados no card de atualização em Configurações.
- A decisão OTA x APK é automática na promoção: o classificador
  compara o fingerprint Android atual com a baseline do último APK
  (`NoPonto/scripts/ci/baseline-nativa.json`). Sem mudança nativa,
  a `main` publica OTA e pula o APK. Com mudança nativa, o PR de
  promoção precisa de `runtimeVersion` nova e baseline atualizada,
  a `main` gera o APK e o OTA vai só para a runtime nova, nunca
  para a runtime do APK antigo. Classificação inconclusiva não
  publica OTA de produção. Detalhes e comandos em `docs/ci-apk.md`.
- Canal que nunca recebeu publicação não existe no Expo: o app
  recebe 404 ao verificar e mostra que a atualização rápida ainda
  não foi publicada para o canal. Publicar o primeiro pacote cria o
  canal.
- O app verifica ao abrir, depois da tela inicial, e oferece
  atualizar num aviso com progresso e reinício. Em Configurações,
  "Verificar atualização rápida" faz a mesma coisa na mão.
- Pacote que falha ao baixar não troca nada. Pacote que quebra na
  abertura volta sozinho para o anterior (rollback do expo-updates).

## Publicar uma atualização

O caminho normal é o workflow `Atualizacao rapida (OTA)` em Actions:
push na main publica sozinho no canal `production` a partir da main,
e a execução manual permite escolher canal, mensagem e, quando
preciso, uma runtime alvo diferente da do `app.json`.

Runtime alvo serve para publicar só numa runtime específica, por
exemplo republicar a release atual para o APK legado sem esperar o
próximo push na main: canal `production`, mensagem da release e
runtime alvo `1.8.1-beta`. Sem runtime alvo, production publica na
runtime principal e, somente quando a classificação for OTA somente
e a runtime principal continuar `1.8.2-beta`, também na legada
compatível `1.8.1-beta`. Com mudança nativa, publica só na runtime
nova.

Na mão, na pasta `NoPonto`, o equivalente é:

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

## Workflow

O arquivo `.github/workflows/ota.yml` não entra por PR automatizado:
quando ele mudar, a versão nova é entregue como arquivo para colar no
repositório. Ele usa o secret `EXPO_TOKEN` do repositório
`noponto-frontend`.

O primeiro APK com OTA embutido é o que liga o sistema: APK antigo
não sabe receber pacote nenhum.
