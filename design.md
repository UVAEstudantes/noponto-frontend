# Design do NoPonto

Guia visual do app. A fonte de verdade das cores é
`NoPonto/src/constants/tema.ts` (`useTema().cores`); este arquivo
explica como usar. Não redesenhar o que já foi aprovado: mapa dark,
notificação rica do Radar, login do adm e a identidade amarela.

## Princípios

- Informação de transporte primeiro: linha, sentido, tempo e parada
  legíveis de relance, com o mapa como fundo e não como enfeite.
- Um acento só: o amarelo da marca marca ação principal e seleção.
  Cor semântica (verde, vermelho) só para sucesso e erro.
- Tela real funcionando dentro dela: nada de card que só leva para a
  tela antiga, nem navegação poluída de opções.
- Toque mínimo de 44–48dp, mesmo quando o desenho é menor (chip de
  32dp com `hitSlop` ou padding).

## Cores

Tema claro / escuro, pelos tokens de `tema.ts`:

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `fundoApp` | `#F2F4F7` | `#111315` | fundo da tela |
| `fundoPainel` | `#FFFFFF` | `#1A1D21` | folha/painel sobre o mapa |
| `fundoCard` | `#FFFFFF` | `#1E1E1E` | card, lista, toast |
| `fundoSecundario` | `#E4E4E4` | `#2C3036` | trilho, bloco interno, chip neutro |
| `fundoPrimario` | `#FFC107` | `#FFC107` | botão principal, seleção |
| `textoPrimario` | `#1E1E1E` | `#F2F4F7` | título e corpo |
| `textoSecundario` | `#5F6368` | `#B2BAC2` | apoio, legenda, metadado |
| `textoSobrePrimario` | `#1E1E1E` | `#1E1E1E` | texto sobre o amarelo |
| `textoDestaque` | `#7A5200` | `#FFC107` | link e ação em texto |
| `borda` / `bordaSuave` | `#DEDEDE` / `#E4E4E4` | `#343A40` / `#2A2F35` | contorno e divisor |
| `sucesso` / `perigo` | `#027A0D` / `#C81E1E` | `#22C55E` / `#F87171` | só sucesso e erro |

Regras: nunca texto branco sobre o amarelo (usar
`textoSobrePrimario`); no claro, amarelo puro não é cor de texto, é
fundo — texto de destaque usa o âmbar escuro do token. Cor de linha,
modal e categoria de POI é dado, não tema: vem do cadastro e não
substitui o acento.

## Tipografia

Fonte do sistema. Escala usada no app:

- Título de tela/seção: 16–20, peso 700.
- Título de card e item de lista: 13–15, peso 600–700.
- Corpo e descrição: 12–14, altura de linha 17–20.
- Legenda e metadado: 11–12, `textoSecundario`.
- Rótulo de chip e botão: 11–15, peso 700–800.

Nome próprio não trunca sem necessidade; quando trunca, o detalhe
completo aparece ao tocar.

## Espaçamento e forma

- Margem lateral padrão da tela: 20. Dentro de folha sobre o mapa: 16.
- Gaps: 4 (texto), 8 (controles), 12 (blocos), 16–24 (seções).
- Raio: 10–12 controle pequeno, 14–16 card e botão, 18–20 folha,
  toast e painel flutuante, 999 chip e pill.
- Sombra só em elemento flutuante sobre o mapa; card em lista usa
  borda, não sombra.
- Rodapé fixo soma `alturaTotalNavBar(inset)`, nunca número fixo.

## Componentes

### Botões

- Principal: fundo `fundoPrimario`, texto `textoSobrePrimario`,
  peso 700, raio 12–14, uma ação principal por bloco.
- Secundário: fundo `fundoCard`, borda `borda`, texto primário.
- Ação em texto: `textoDestaque`, peso 700, alvo de 48dp.
- Estado pressionado: opacidade 0,7. Desabilitado: 0,6 e
  `accessibilityState.disabled`. Carregando: spinner no botão e
  rótulo no gerúndio, sem mudar a largura de forma brusca.

### Cards e listas

- Lista agrupada: um card com divisores `bordaSuave`, item com ícone
  em quadrado arredondado de 36dp, título, apoio e chevron.
- Ícone de categoria tem fundo suave e glifo na cor do grupo;
  hospital, UPA/clínica e farmácia são o grupo Saúde, mesma cor, e
  hospital e clínica/UPA usam o mesmo ícone.
- Paginação local em lista longa: mostrar 8, botão "Mostrar mais
  (x de y)" e "Menos", sem rolagem infinita escondendo o resto.

### Busca, filtros e ordenação

Padrão compacto, para não comer a tela com fileiras de chips:

- Uma linha: campo de busca flexível e botão **Filtros** com selo de
  quantos estão ativos.
- Na tela da linha, o escopo vem antes do filtro: **Linha toda** ou
  **Nesta parada**, com contagem. Tipo de lugar é uma fileira
  horizontal de chips com ícone e contagem, sempre visível.
- Ordenação é uma linha própria ("Ordenar: Mais úteis primeiro") que
  abre opções com ícone e explicação curta. Rótulo que precisa de
  tradução não entra: nada de "No caminho", "Perto da parada" ou
  "Só destaques" sem dizer o que fazem.
- Botão **Mapa** liga e desliga os POIs no mapa, respeitando escopo,
  busca e tipo atuais. Tocar num marcador abre o mesmo painel da lista.
- Seção com conceito novo ganha botão "?" pequeno ao lado do título,
  com explicação inline em linguagem de usuário, sem modal.
- Filtro muda o conjunto; ordenação só muda a ordem. Nunca misturar
  os dois no mesmo controle.
- Estado vazio diz o que fazer: limpar busca ou trocar o tipo.

### Chips e pills

- Chip selecionado: fundo primário, texto sobre primário, check
  quando é escolha dentro de painel. Não selecionado: card com
  borda. Contagem entra no rótulo: `Saúde · 12`.
- Pill de estado (Atualizado, Nova versão, Dev): pequena, ícone mais
  texto curto, cor só quando pede ação.
- Fileira rolável de chips fica dentro da margem lateral da tela
  (20): a margem vai no `ScrollView`, não só como padding do
  conteúdo, para o chip ser cortado na margem ao rolar e nunca ir
  até a ponta da tela. Sem padding horizontal no conteúdo, para
  não dobrar a margem.

### Toast e aviso flutuante

- Card no topo, largura cheia até 560, raio 18, ícone de tipo,
  título, descrição e fechar de 44dp. Um por vez; o novo substitui.
- Barra de progresso fina na base descendo até o fim do prazo:
  verde sucesso, vermelha erro, amarela neutro/aviso. Some junto.
- Arrastar para o lado fecha, igual notificação: passou de 72dp ou
  soltou com velocidade, sai; senão volta com mola. Gesto só
  horizontal, sem roubar toque dos botões.
- Duração: sucesso/neutro 3s, erro 5s, com ação 6s, aviso do
  servidor e atualização 15s. Fluxo em andamento (download) segura
  o aviso e esconde a barra.
- Atualização disponível é toast com ícone de download e o fluxo de
  instalar dentro dele, não um alerta do sistema.

### Mapa

- Mapa dark aprovado, sem redesenhar. Traçado da linha na cor dela,
  paradas como pontos, veículo com direção quando ligado.
- POI no mapa: pin com ícone e cor do grupo, fundo suave, borda
  branca e ponto na coordenada. Selecionado cresce e ganha halo;
  parada de descida e linha pontilhada aproximada aparecem com a
  distância rotulada. Caminho a pé de verdade é externo.
- Densidade por zoom e área observada: fora da tela não vira
  marcador; POI colado em outro em zoom out vira agrupamento
  amarelo com a quantidade, e tocar aproxima; pin individual
  aparece já no zoom 14 e a célula de agrupamento é pequena
  (36–64px), para não juntar pontos distantes. O agrupamento usa
  grade geográfica fixa por nível de zoom: arrastar ou girar sem
  mudar de nível não muda quantidade nem posição dos agrupamentos,
  só mostra/esconde os que entram e saem da tela. Parada some no
  zoom em que ficaria invisível e veículo fora da área não anima
  no DOM. Isso vale para o mapa da linha e para o principal.
- Camadas do mapa: parada abaixo de POI, POI abaixo de veículo e
  card aberto acima de todos. Card de veículo nunca fica atrás de
  parada ou de outro veículo, nos dois mapas.
- Painel ajustável mapa/infos: arrastar acompanha o dedo, com
  resistência nas bordas, velocidade ao soltar e encaixe suave nos
  tamanhos úteis. Alça com alvo de toque confortável.
- Painel sobre o mapa fica acima da navbar pelo inset real e não
  cobre o ponto que está mostrando.

### Estados

- Carregando: skeleton no formato do conteúdo final, não spinner
  solto no meio da tela. A seção espera, a tela não.
- Skeleton reserva a altura final, bloco a bloco, com as mesmas
  margens: controles, primeira página da lista e botão de paginação
  entram como placeholder, para nada se mover quando a resposta
  chega. Nos POIs da linha, a reserva é a da página cheia.
- Erro: mensagem curta do que falhou e próximo passo, toast
  vermelho para ação que falhou, sem código técnico.
- Sucesso: toast verde curto. Remover/desativar: neutro, com
  desfazer quando dá.
- Movimento reduzido: animação vira instantânea, sem perder estado.

## Acessibilidade

- `accessibilityLabel` em botão só de ícone, `accessibilityState`
  em seleção, expansão e desabilitado.
- Toast e progresso com `accessibilityLiveRegion="polite"`;
  barra de download como `progressbar` com valor.
- Cor nunca é o único sinal: ícone, texto ou selo acompanham.

### Rotas e percurso guiado

- "Como chegar" separa planejar de viajar: origem/destino, lugares
  salvos compactos, modais em grade completa (nunca fileira cortada
  escondendo modal), uma ação principal de busca e salvar rotina
  como ação secundária com explicação curta.
- Sucesso de rotina salva é linha compacta com check, ação "Ver" e
  fechar; amarelo grande não é fundo de confirmação.
- Percurso guiado tem cartão de instrução escuro com etapa atual,
  progresso dos trechos e restante/chegada/valor em colunas.
- Notificação de viagem: título é a próxima ação, corpo traz
  veículo/paradas e chegada, duração humana (`2h11`, nunca
  `131 min`), canal próprio "Viagem em andamento" e botões por
  etapa (Embarquei, Desci, Cheguei, Encerrar).
