# CI de APK e fluxo de branches

## Fluxo

- `feature/*` -> PR para `develop`. O PR roda so o workflow `CI`
  (typecheck e lint), sem gerar APK.
- Push na `develop` tambem roda o `CI` e deixa o workflow `APK`
  esperando aprovacao no environment `apk-dev`. Nada e gerado ate o
  clique em "Review deployments" -> aprovar. Assim da para acumular
  varias mudancas na `develop` e gerar um APK dev so, quando for
  testar no aparelho: prerelease visivel no repo do frontend, tag
  `dev-v<versao>-<run>`, pacote `com.guilhermedesales.nononto.dev`.
  Push novo na `develop` cancela a run anterior ainda esperando
  aprovacao ou rodando, entao nao forma fila de APK atrasado: vale
  sempre o commit mais recente. Rodar o workflow `APK` na mao
  (Run workflow, canal development) gera direto, sem aprovacao de
  novo, porque o clique de rodar ja e a decisao.
- Quando acumular o que vale publicar, PR de promocao `develop` -> `main`
  com o bump de versao. Antes do merge, o job `classificar-release`
  do workflow `CI` compara a camada nativa com a baseline do ultimo
  APK e diz se a promocao e OTA somente ou se precisa de APK. Push
  na `main` repete a classificacao: OTA somente publica o OTA e pula
  o APK; mudanca nativa publica APK de producao no repo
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

## Trava OTA x APK

A decisao usa o fingerprint Android do Expo
(`NoPonto/scripts/ci/classificar-release.cjs`) comparado com
`NoPonto/scripts/ci/baseline-nativa.json`, que guarda fingerprint,
runtime e versao do ultimo APK de producao. Bump de versao e
runtimeVersion textual ficam fora do hash; dependencia nativa,
plugin, modulo local, permissao, icone, splash e configuracao
resolvida entram.

- Fingerprint igual e runtime igual: OTA somente. A `main` publica
  o OTA e o job do APK fica pulado. Nao nasce release nova no repo
  `UVAEstudantes/.github` e nao ha anuncio de APK para fazer.
- Fingerprint diferente: APK necessario. O PR de promocao precisa
  subir a `runtimeVersion` e atualizar a baseline no mesmo PR,
  rodando na pasta `NoPonto`:

  ```powershell
  node scripts/ci/classificar-release.cjs --modo atualizar-baseline
  ```

  Isso grava a baseline como `pendente` para a versao da promocao.
  Depois que o APK dessa versao for publicado e conferido, marque
  a baseline como publicada em um PR para a `develop`:

  ```powershell
  node scripts/ci/classificar-release.cjs --modo marcar-publicada
  ```

  Enquanto a baseline estiver pendente de uma versao anterior, a
  proxima promocao fica bloqueada de proposito.
- Runtime nova sem mudanca nativa, mudanca nativa sem runtime nova
  ou baseline desatualizada: o PR de promocao falha no job
  `classificar-release`.
- Classificacao inconclusiva na `main` nunca vira OTA somente: o
  workflow `APK` gera o APK pelo caminho seguro e o workflow OTA
  nao publica production.
- Forcar APK: Actions -> `APK` -> Run workflow, canal `production`.
  O run manual gera o APK mesmo se a classificacao disser OTA
  somente. Nao existe botao para forcar OTA com mudanca nativa.
- A baseline so muda no PR de promocao para a `main`. PR para a
  `develop` que mexa na baseline falha, exceto a marcacao de
  pendente para publicada descrita acima.
- Limitacao conhecida: o fingerprint usa um `google-services.json`
  ficticio e fixo para nao depender de secret no PR. Trocar o
  Firebase real nos secrets nao muda o hash: nesse caso force o APK
  pelo run manual e atualize a baseline na promocao seguinte.
  Mudanca em secret de assinatura tambem nao e detectada.

Para conferir a decisao localmente, na pasta `NoPonto` e com as
dependencias instaladas:

```powershell
node scripts/ci/classificar-release.cjs --modo relatorio
pnpm run test:classificar-release
```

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

O caminho de anuncio e um so: o workflow manual. O painel adm tem
botao antigo de anunciar (`POST /admin/avisos/anunciar-atualizacao`),
mas ele nao manda `urlApk`, `tamanhoBytes` nem `sha256`, entao o app
cai para abrir o site em vez de atualizar por dentro. Nao usar os
dois: aprovou pelo workflow, nao anuncia pelo adm, e vice-versa.

## Aprovacao do APK dev (environment)

O portao e um environment do GitHub, igual ao `production` do
backend. Criar antes de colar o workflow novo, senao o GitHub cria o
environment vazio na primeira run e o APK dev gera sem aprovacao:

1. Repo do frontend -> Settings -> Environments -> New environment.
2. Nome exato: `apk-dev`.
3. Marcar "Required reviewers" e adicionar o proprio usuario.
4. Salvar. Nao precisa cadastrar secret no environment: os secrets
   do repositorio continuam valendo.

Com isso, push na `develop` para no job `apk` com o botao "Review
deployments" na pagina da run. Aprovar gera o APK daquele commit;
rejeitar ou ignorar nao gera nada, e o proximo push substitui a run
esperando. Producao e run manual usam environment sem reviewers
(`apk-sem-aprovacao`, criado sozinho) e passam direto.

## Ordem de ativacao

1. Criar o environment `apk-dev` com required reviewers, como acima.
2. Mergear o PR desta automacao e colar os workflows atualizados:
   `.github/workflows/ci.yml` e `.github/workflows/apk.yml` na
   `main` e na `develop` (merge `main` -> `develop` leva os
   arquivos), e `.github/workflows/anunciar-atualizacao.yml` na
   `main`.
3. Cadastrar os secrets, com `NOPONTO_APK_CI_ENABLED` ainda
   desligada.
4. Rodar o workflow manual no canal development e instalar o APK dev
   por cima do atual.
5. Ligar `NOPONTO_APK_CI_ENABLED=true`. Push na `develop` espera
   aprovacao para gerar APK dev; promocao para a `main`, com bump,
   publica a release de producao no repo `UVAEstudantes/.github`
   direto, sem anuncio.
6. Conferir assinatura e instalacao por cima no aparelho antes de
   anunciar para os usuarios pelo workflow `Anunciar atualizacao`.

## Ativacao da trava OTA x APK

Os arquivos de workflow nao entram por PR automatizado. Depois de
mergear o PR do classificador na `develop`, substituir os tres
arquivos existentes abaixo, nesta ordem, primeiro na `develop` e
depois na `main`. Nenhum deles e arquivo novo.

| Ordem | Branch | Arquivo existente para substituir |
| --- | --- | --- |
| 1 | `develop` | `.github/workflows/ci.yml` |
| 2 | `develop` | `.github/workflows/apk.yml` |
| 3 | `develop` | `.github/workflows/ota.yml` |
| 4 | `main` | `.github/workflows/ci.yml` |
| 5 | `main` | `.github/workflows/apk.yml` |
| 6 | `main` | `.github/workflows/ota.yml` |

Colar na `develop` antes do merge do classificador quebra o CI,
porque os workflows novos chamam o script que ainda nao existe na
branch. Ao colar na `main`, conferir em Actions: o workflow `APK`
classifica a versao atual como OTA somente e pula o job do APK, e
o workflow OTA republica a versao atual nas runtimes compativeis.
A trava so esta ativa na `main` depois dos itens 4 a 6.
