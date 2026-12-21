# CI de APK e fluxo de branches

## Fluxo

- `feature/*` -> PR para `develop`. Testa no aparelho com o APK dev.
- Push na `develop` publica APK dev como prerelease visivel, tag
  `dev-v<versao>-<run>`, pacote `com.guilhermedesales.nononto.dev`.
- Quando acumular o que vale publicar, PR de promocao `develop` -> `main`
  com o bump de versao. Push na `main` publica APK de producao com tag
  `v<versao>`, titulo e notas geradas dos commits desde a ultima tag.
- Hotfix direto na `main` com bump; depois merge `main` -> `develop`
  para nao divergir.

Nem tudo que entra na `develop` precisa ir para a `main` na hora. A
promocao e a decisao de publicar.

## Versao

- A versao mora em `NoPonto/app.json` e `NoPonto/package.json`, sempre
  iguais, formato `1.7.x-beta`.
- PR de feature para a `develop` nao faz bump.
- O bump acontece uma vez, no PR de promocao para a `main`.
- Se a tag `v<versao>` ja existir, o CI falha com mensagem clara em vez
  de sobrescrever release. Isso pega push na `main` sem bump.
- `versionCode` e derivado no CI: variavel `NOPONTO_VERSION_CODE_BASE`
  mais o numero da run, sempre crescente. A base precisa ser maior que
  o versionCode do APK ja instalado nos aparelhos.

## Trava de ativacao

O workflow so roda com a variavel de repositorio
`NOPONTO_APK_CI_ENABLED=true`. Mergear antes de cadastrar os secrets
nao publica nada e nao quebra o CI existente.

## Secrets do repositorio

Cadastrar em Settings -> Secrets and variables -> Actions -> Secrets.
Valor nenhum vai para o codigo nem para o chat.

- `NOPONTO_PRODUCTION_KEYSTORE_BASE64`: keystore de producao em base64.
- `NOPONTO_PRODUCTION_STORE_PASSWORD`: senha da keystore.
- `NOPONTO_PRODUCTION_KEY_ALIAS`: alias da chave.
- `NOPONTO_PRODUCTION_KEY_PASSWORD`: senha da chave.
- `NOPONTO_PRODUCTION_GOOGLE_SERVICES_BASE64`: `google-services.json`
  de producao em base64.
- `NOPONTO_DEV_DEBUG_KEYSTORE_BASE64`: `debug.keystore` atual em base64,
  para o APK dev continuar instalando por cima no aparelho.
- `NOPONTO_DEV_GOOGLE_SERVICES_BASE64`: `google-services.json` dev em
  base64.

Variaveis de repositorio:

- `NOPONTO_APK_CI_ENABLED`: `true` liga o workflow.
- `NOPONTO_VERSION_CODE_BASE`: base do versionCode.
- `NOPONTO_ANUNCIAR_ATUALIZACAO`: `true` liga o anuncio aos usuarios,
  depois do endpoint do backend existir.

Gerar base64 no Windows, um comando por vez, copiando a saida direto
para o campo do secret no GitHub:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("caminho\da\keystore")) | Set-Clipboard
```

O mesmo comando serve para os dois `google-services.json` e para o
`debug.keystore`, trocando o caminho.

## Anuncio de atualizacao

Hoje a versao anunciada vem de variavel de ambiente do backend
(`AppVersao__VersaoRecente`, `AppVersao__UrlAtualizacao`) e o push sai
por `POST /admin/avisos/anunciar-atualizacao`. Atualizar a variavel
exige mexer no servidor e reiniciar a API, entao o CI nao chama isso
direto.

Desenho do gancho, em duas partes:

1. Backend ganha `POST /admin/app-versao` autenticado por
   `X-Admin-Key`, persistindo versao e URL no banco e disparando o push
   uma unica vez por versao. Chamar de novo com a mesma versao nao
   reenvia. A leitura publica de versao passa a preferir o banco e cai
   para a variavel de ambiente se nao houver registro.
2. O workflow ja tem a etapa final pronta, desligada. Com o endpoint no
   ar, cadastrar o secret `NOPONTO_ADMIN_KEY` no repo do frontend e
   ligar `NOPONTO_ANUNCIAR_ATUALIZACAO=true`. A partir dai, release de
   producao nova anuncia sozinha, uma vez por versao, sem spam em
   reexecucao do workflow.

Enquanto isso, o anuncio continua manual pelo painel adm depois de
conferir a release publicada.

## Ordem de ativacao

1. Atualizar a `develop` a partir da `main` (ela e ancestral, sem
   trabalho unico; PR `main` -> `develop` ou recriar a branch).
2. Mergear o PR desta automacao e colar o workflow em
   `.github/workflows/apk.yml`.
3. Cadastrar secrets e variaveis, com `NOPONTO_APK_CI_ENABLED` ainda
   desligada.
4. Rodar o workflow manual no canal development e instalar o APK dev
   por cima do atual.
5. Ligar `NOPONTO_APK_CI_ENABLED=true`. O proximo push na `develop`
   publica prerelease dev; a proxima promocao para a `main`, com bump,
   publica a release de producao.
6. Conferir assinatura e instalacao por cima no aparelho antes de
   anunciar para os usuarios.
