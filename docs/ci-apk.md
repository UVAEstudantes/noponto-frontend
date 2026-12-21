# CI de APK e fluxo de branches

## Fluxo

- `feature/*` -> PR para `develop`. Testa no aparelho com o APK dev.
- Push na `develop` publica APK dev como prerelease visivel no repo do
  frontend, tag `dev-v<versao>-<run>`, pacote
  `com.guilhermedesales.nononto.dev`.
- Quando acumular o que vale publicar, PR de promocao `develop` -> `main`
  com o bump de versao. Push na `main` publica APK de producao no repo
  `UVAEstudantes/.github`, onde as releases ja moram: tag `v<versao>`,
  titulo `No Ponto V<versao sem -beta> - Beta`, APK
  `NoPonto-v<versao>.apk` e notas geradas dos commits desde a release
  anterior.
- Hotfix direto na `main` com bump; depois merge `main` -> `develop`
  para nao divergir.

Nem tudo que entra na `develop` precisa ir para a `main` na hora. A
promocao e a decisao de publicar.

## Versao

- A versao mora em `NoPonto/app.json` e `NoPonto/package.json`, sempre
  iguais, formato `1.7.x-beta`.
- PR de feature para a `develop` nao faz bump.
- O bump acontece uma vez, no PR de promocao para a `main`.
- Se a tag `v<versao>` ja existir no repo `UVAEstudantes/.github`, o CI
  falha com mensagem clara em vez de sobrescrever release. Isso pega
  push na `main` sem bump. A checagem olha o repo das releases, nao o
  do frontend.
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
- `NOPONTO_RELEASES_TOKEN`: token fine-grained com acesso somente ao
  repo `UVAEstudantes/.github`, permissao Contents read/write. E ele que
  permite ao workflow do frontend criar tag e release la; o token
  padrao do workflow so escreve no proprio repo. Criar em GitHub ->
  Settings do perfil -> Developer settings -> Personal access tokens ->
  Fine-grained tokens: Resource owner `UVAEstudantes`, Repository
  access somente `UVAEstudantes/.github`, Permissions -> Repository
  permissions -> Contents: Read and write, validade a criterio (renovar
  antes de expirar). Colar o valor direto no secret, sem passar por
  chat nem codigo.

Variaveis de repositorio:

- `NOPONTO_APK_CI_ENABLED`: `true` liga o workflow.
- `NOPONTO_VERSION_CODE_BASE`: base do versionCode.
- Nao existe variavel de anuncio automatico: anunciar e aprovacao
  manual, versao por versao, pelo workflow `Anunciar atualizacao`.

Gerar base64 no Windows, um comando por vez, copiando a saida direto
para o campo do secret no GitHub:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("caminho\da\keystore")) | Set-Clipboard
```

O mesmo comando serve para os dois `google-services.json` e para o
`debug.keystore`, trocando o caminho.

## Notas da release de producao

A descricao nasce dos assuntos dos commits desde a release anterior,
com o cabecalho "O que mudou". Como a tag anterior mora no repo
`UVAEstudantes/.github` e nao no historico do frontend, o corte e o
commit que fez o bump para aquela versao em `NoPonto/app.json`; sem
bump localizado, entram os ultimos 30 commits. E um rascunho gerado de
commit cru, nao texto final para usuario: depois de publicada, a
release pode ser editada para o padrao com subsecoes por area.

## Anuncio de atualizacao

O app de producao baixa a atualizacao dentro dele: o aviso ganha o botao
"Atualizar agora", o APK baixa com progresso, o app confere tamanho e
SHA-256 e abre o instalador do Android para confirmar. Sem Play Store e
sem OTA. O canal dev fica fora desse fluxo.

Contrato com o backend:

- `GET /app/versao` mantem `versaoRecente`, `versaoMinimaSuportada` e
  `urlAtualizacao` (site) e passa a trazer tambem `urlApk` (URL direta
  do APK), `tamanhoBytes` (tamanho exato, em bytes) e `sha256`
  (SHA-256 hexadecimal). Sem os tres campos, o app mantem o
  comportamento antigo e abre o site.
- `POST /admin/app-versao`, autenticado por `X-Admin-Key`, recebe
  `{ versao, url, urlApk, tamanhoBytes, sha256, anunciar }`,
  persiste o anuncio e dispara o push uma unica vez por versao. Chamar
  de novo com a mesma versao nao reenvia: e idempotente, entao
  reexecutar o workflow nao gera spam.
- A leitura publica prefere o registro do banco e cai para as variaveis
  de ambiente (`AppVersao__VersaoRecente`, `AppVersao__UrlAtualizacao`)
  se nao houver registro. Nesse caso nao ha APK anunciado e o app abre
  o site, como antes.

O CI de APK publica a release e para ai: ele nao anuncia nada aos
usuarios. O anuncio e aprovacao manual, depois de testar no aparelho:

1. A promocao para a `main` publica a release de producao no repo
   `UVAEstudantes/.github`, sem push para ninguem.
2. Baixar o APK dessa release, instalar por cima e testar.
3. Aprovando, rodar Actions -> `Anunciar atualizacao` -> Run workflow
   na branch `main`, informando a versao publicada (ex.: `1.7.29-beta`)
   e marcando que testou no aparelho. Esse clique e a aprovacao: so
   entao o push sai, uma unica vez por versao.
4. Para provar o caminho sem anunciar, rodar o mesmo workflow com
   "somente conferir" marcado: ele baixa o asset publicado e confere
   tamanho e SHA-256, sem fazer o POST.

O workflow de anuncio baixa o asset exatamente como publicado e chama
`NoPonto/scripts/ci/anunciar-atualizacao.sh`, entao tamanho e SHA-256
anunciados sao os do arquivo que os usuarios vao baixar. Versao
digitada errada falha antes do POST, porque a release ou o asset nao
existem. Reexecutar e seguro pela idempotencia por versao.

Pre-requisitos: secret `NOPONTO_ADMIN_KEY` no repo do frontend (copia
da chave admin do backend) e o arquivo
`.github/workflows/anunciar-atualizacao.yml` presente na `main`
(branch padrao), de onde o Run workflow aparece. Se a variavel antiga
`NOPONTO_ANUNCIAR_ATUALIZACAO` existir nas Settings, apagar: ela nao
controla mais nada.

O anuncio manual pelo painel adm continua como alternativa. Anuncio
manual sem `urlApk`, `tamanhoBytes` e `sha256` faz o app abrir o site.

## Ordem de ativacao

1. Mergear o PR desta automacao e colar o workflow atualizado em
   `.github/workflows/apk.yml` na `main` e na `develop` (merge
   `main` -> `develop` leva o arquivo).
2. Cadastrar o secret `NOPONTO_RELEASES_TOKEN`, com
   `NOPONTO_APK_CI_ENABLED` ainda desligada.
3. Rodar o workflow manual no canal development e instalar o APK dev
   por cima do atual.
4. Ligar `NOPONTO_APK_CI_ENABLED=true`. O proximo push na `develop`
   publica prerelease dev no frontend; a proxima promocao para a
   `main`, com bump, publica a release de producao no repo
   `UVAEstudantes/.github`.
5. Conferir assinatura e instalacao por cima no aparelho antes de
   anunciar para os usuarios.
