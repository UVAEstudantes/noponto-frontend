import React from "react";
import { Platform, Share, View } from "react-native";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Image as SvgImage,
  Line,
  Path,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";
import { AVATAR_OPCAO_IMAGENS } from "@/src/components/avatarOpcoesImagens";
import { iniciaisPerfil } from "./perfilLocal";
import {
  resolverCorBannerPerfil,
  type CorBannerPerfilId,
} from "./ConteudoPerfil";

// Compartilhar perfil com imagem: o card e desenhado em SVG
// (react-native-svg, ja no app), rasterizado com toDataURL e
// gravado no cache com expo-file-system. So entra o que ja e
// publico no perfil: @, avatar escolhido, banner e cor dele,
// nivel/titulo, XP, conquistas em destaque e o link do NoPonto
// (texto e link ja vao desenhados na imagem). Login, e-mail,
// Instagram e favoritos ficam fora, mesmo com o perfil publico.
//
// Entrega por plataforma: no iOS o Share nativo do React Native
// anexa o arquivo pela url. No Android ele nao anexa arquivo (e
// colaria o caminho interno no texto), e o intent ACTION_SEND
// montado a mao via expo-intent-launcher tambem nao funcionava:
// o extra STREAM ia como string, nao como Uri parcelavel com
// permissao de leitura, e os apps de destino ignoravam o anexo
// (so chegava o texto). Quem anexa de verdade no Android e o
// expo-sharing, que monta o intent com content URI e a flag de
// leitura. Ele e modulo nativo: entra no package.json e so
// funciona em APK novo que o inclua. Por isso o import e
// dinamico, dentro de try/catch (ver carregarExpoSharing): uma
// OTA com este JS rodando num APK antigo, sem o modulo nativo,
// nao quebra na abertura nem ao compartilhar -- cai para texto +
// link e quem chama avisa que foi sem a imagem. Atencao: a
// dependencia precisa estar no bundle da OTA (require de pacote
// ausente do node_modules nem compila); o que o try/catch cobre
// e o nativo ausente no aparelho, nao o pacote ausente do build.

export const LINK_NOPONTO =
  "https://uvaestudantes.github.io/noponto-website/";

const LARGURA = 1080;
const ALTURA = 1350;
const DOURADO = "#FFC107";
const SOBRE_DOURADO = "#302600";

export type DestaqueCompartilhavel = {
  nome: string;
  xp?: number;
  imagem?: string;
  contorno?: string;
};

export type DadosPerfilCompartilhavel = {
  nomePerfil: string;
  avatarTipo?: string;
  avatarCor?: string;
  avatarOpcao?: string;
  // Imagem da opcao de avatar, quando o servico de perfil expoe
  // uma (uri pronta ou chave das insignias). Sem ela, tentamos
  // casar o id da opcao com uma insignia conhecida; se nada casar,
  // o card usa as iniciais na cor salva, igual ao avatar de
  // iniciais.
  avatarImagem?: string | null;
  bannerImagem?: string;
  // Cor do banner escolhida em Editar perfil; sem ela, dourado.
  corBanner?: CorBannerPerfilId;
  nivel: number;
  tituloNivel: string;
  xp: number;
  fracaoNivel: number;
  textoProximoNivel?: string;
  totalConquistas: number;
  destaques: DestaqueCompartilhavel[];
  escuro: boolean;
  cores: {
    fundoCard: string;
    textoPrimario: string;
    textoSecundario: string;
    bordaSuave: string;
    fundoInput?: string;
    textoDestaque?: string;
  };
};

function truncar(texto: string, maximo: number): string {
  const limpo = texto.trim().replace(/\s+/g, " ");
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1)}…` : limpo;
}

function normalizarChave(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

// Ids provaveis das opcoes de avatar apontando para a insignia da
// mesma cena. O casamento direto (id igual a chave da insignia,
// ignorando caixa, acento, hifen e _) cobre o resto.
const APELIDOS_AVATAR: Record<string, string> = {
  barca: "barcas",
  baia: "barcas",
  busao: "onibus",
  ceu: "ceuNota5",
  ceudenota5: "ceuNota5",
  farol: "vigilante",
  trilhos: "trem",
  trilhodocentro: "vlt",
  debaixodaterra: "metro",
  dooutroladodabaia: "barcas",
};

function resolverImagemAvatar(dados: DadosPerfilCompartilhavel): string | null {
  if (dados.avatarTipo !== "opcao") return null;
  // A foto escolhida e a mesma do seletor/comentarios/perfil
  // (AVATAR_OPCAO_IMAGENS pelo codigo salvo). Casar o codigo com
  // insignia de mesmo nome trocava a foto por outra cena.
  const escolhida =
    dados.avatarOpcao &&
    (AVATAR_OPCAO_IMAGENS as Record<string, string>)[dados.avatarOpcao];
  if (escolhida) return escolhida;
  const candidatas = [dados.avatarImagem, dados.avatarOpcao].filter(
    (v): v is string => !!v,
  );
  const porChaveNormalizada = new Map(
    Object.entries(imagensInsignias).map(([chave, uri]) => [
      normalizarChave(chave),
      uri,
    ]),
  );
  for (const candidata of candidatas) {
    if (/^(data:|https?:|file:)/.test(candidata)) return candidata;
    const apelido = APELIDOS_AVATAR[normalizarChave(candidata)];
    if (apelido && imagensInsignias[apelido]) return imagensInsignias[apelido];
    const direta = porChaveNormalizada.get(normalizarChave(candidata));
    if (direta) return direta;
  }
  return null;
}

function corValida(cor: string | undefined): string {
  return cor && /^#[0-9a-fA-F]{6}$/.test(cor) ? cor : "#14634C";
}

const CORES_MODAIS = ["#FFC107", "#E63946", "#2563EB", "#15803D", "#7C3AED", "#38BDF8"];

// O SVG fica montado fora da tela (tamanho real, posicao negativa):
// display:none ou tamanho zero fariam o toDataURL voltar vazio.
// As artes sao as mesmas ja exibidas no card (banner, avatar e
// destaque), entao ja estao decodificadas quando a pessoa toca em
// compartilhar; atras de cada imagem vai um fundo colorido, para
// um eventual atraso de decodificacao nao virar buraco branco.
export function CartaoPerfilCompartilhavel({
  dados,
  svgRef,
}: {
  dados: DadosPerfilCompartilhavel;
  svgRef: { current: any };
}) {
  const { cores, escuro } = dados;
  // Mesma paleta do banner na tela, no par do tema atual: a
  // imagem sai com a cor que a pessoa escolheu, legivel no
  // claro e no escuro.
  const paletaBanner = escuro
    ? resolverCorBannerPerfil(dados.corBanner).escuro
    : resolverCorBannerPerfil(dados.corBanner).claro;
  const fundoBanner = paletaBanner.fundo;
  const fundoTrilha = cores.fundoInput ?? cores.bordaSuave;
  const nomeExibido = dados.nomePerfil
    ? `@${truncar(dados.nomePerfil, 29)}`
    : "Seu perfil no NoPonto";
  const fonteNome =
    nomeExibido.length <= 14 ? 50 : nomeExibido.length <= 20 ? 45 : nomeExibido.length <= 27 ? 38 : 33;
  const rotuloNivel = `Nível ${dados.nivel} · ${dados.tituloNivel}`;
  const larguraPilulaNivel = Math.min(425, 88 + rotuloNivel.length * 14);
  const linkCurto = LINK_NOPONTO.replace(/^https:\/\//, "").replace(/\/$/, "");
  const imagemAvatar = resolverImagemAvatar(dados);
  const destaques = dados.destaques.slice(0, 3);
  const centrosDestaque =
    destaques.length === 1
      ? [540]
      : destaques.length === 2
        ? [360, 720]
        : [240, 540, 840];
  const fracao = Math.min(1, Math.max(0, dados.fracaoNivel));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -2200, top: 0, width: 360, height: 450 }}
    >
      <Svg ref={svgRef} width={360} height={450} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <Defs>
          <ClipPath id="clipCartao">
            <Rect x={56} y={48} width={968} height={1254} rx={64} />
          </ClipPath>
          <ClipPath id="clipBanner">
            <Circle cx={905} cy={300} r={228} />
          </ClipPath>
          <ClipPath id="clipAvatar">
            <Circle cx={205} cy={245} r={104} />
          </ClipPath>
          {destaques.map((_, i) => (
            <ClipPath key={i} id={`clipDestaque${i}`}>
              <Circle
                cx={centrosDestaque[i]}
                cy={790 + 250 * 0.438}
                r={(250 * 0.644) / 2}
              />
            </ClipPath>
          ))}
        </Defs>

        {/* Fundo neutro e card arredondado, como a previa aprovada:
            topo na cor do banner, meio branco e rodape suave. */}
        <Rect x={0} y={0} width={LARGURA} height={ALTURA} fill={escuro ? "#0B0F14" : "#EFF1F4"} />
        <Rect x={64} y={60} width={968} height={1254} rx={64} fill="#000000" opacity={0.08} />
        <G clipPath="url(#clipCartao)">
          <Rect x={56} y={48} width={968} height={1254} fill={cores.fundoCard} />
          <Rect x={56} y={48} width={968} height={632} fill={fundoBanner} />
          <Circle cx={130} cy={30} r={300} fill={paletaBanner.mancha} />
          <Path
            d="M56 612 Q420 700 1024 590 L1024 680 L56 680 Z"
            fill={fundoBanner}
          />

          {/* Cena do banner em circulo grande a direita, cortada
              pela borda do card. */}
          <Circle cx={905} cy={300} r={238} fill="#FFFFFF" />
          <Circle cx={905} cy={300} r={228} fill={paletaBanner.fundoArte} />
          {dados.bannerImagem ? (
            <SvgImage
              href={dados.bannerImagem}
              x={905 - 228}
              y={300 - 228}
              width={456}
              height={456}
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#clipBanner)"
            />
          ) : (
            <SvgText x={905} y={352} fontSize={150} fontWeight="900" fill={DOURADO} textAnchor="middle">
              ★
            </SvgText>
          )}
          <Circle cx={905} cy={300} r={232} fill="none" stroke={paletaBanner.bordaArte} strokeWidth={7} />

          {/* Foto escolhida, @ em uma linha e tag de nivel. */}
          <Circle cx={205} cy={245} r={114} fill="#FFFFFF" />
          {imagemAvatar ? (
            <>
              <Circle cx={205} cy={245} r={104} fill={fundoBanner} />
              <SvgImage
                href={imagemAvatar}
                x={205 - 104}
                y={245 - 104}
                width={208}
                height={208}
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#clipAvatar)"
              />
            </>
          ) : (
            <>
              <Circle cx={205} cy={245} r={104} fill={corValida(dados.avatarCor)} />
              <SvgText x={205} y={276} fontSize={80} fontWeight="800" fill="#FFFFFF" textAnchor="middle">
                {iniciaisPerfil(dados.nomePerfil)}
              </SvgText>
            </>
          )}
          <SvgText x={345} y={232} fontSize={fonteNome} fontWeight="900" fill={cores.textoPrimario}>
            {nomeExibido}
          </SvgText>
          <Rect x={345} y={258} width={larguraPilulaNivel} height={58} rx={29} fill={DOURADO} />
          <Path
            d="M386 274 l4.2 8.6 9.5 1.4 -6.9 6.7 1.6 9.4 -8.4 -4.5 -8.4 4.5 1.6 -9.4 -6.9 -6.7 9.5 -1.4 Z"
            fill={SOBRE_DOURADO}
          />
          <SvgText x={408} y={296} fontSize={27} fontWeight="800" fill={SOBRE_DOURADO}>
            {rotuloNivel}
          </SvgText>

          {/* XP grande, barra e quanto falta, ainda no topo. */}
          <Circle cx={122} cy={478} r={31} fill={DOURADO} />
          <Path d="M130 456 L108 486 L121 486 L114 504 L140 472 L126 472 Z" fill="#FFFFFF" />
          <SvgText x={172} y={502} fontSize={72} fontWeight="900" fill={cores.textoPrimario}>
            {`${dados.xp} XP`}
          </SvgText>
          <Rect x={96} y={535} width={888} height={26} rx={13} fill={fundoTrilha} />
          {fracao > 0 ? (
            <Rect x={96} y={535} width={Math.max(26, 888 * fracao)} height={26} rx={13} fill={DOURADO} />
          ) : null}
          {dados.textoProximoNivel ? (
            <SvgText x={96} y={612} fontSize={31} fill={cores.textoSecundario}>
              {truncar(dados.textoProximoNivel, 52)}
            </SvgText>
          ) : null}

          {destaques.length > 0 ? (
            <>
              <SvgText x={96} y={752} fontSize={45} fontWeight="900" fill={cores.textoPrimario}>
                Conquistas em destaque
              </SvgText>
              {destaques.map((destaque, i) => {
                const cx = centrosDestaque[i];
                const topo = 790;
                const tamanho = 250;
                const lado = tamanho * 0.644;
                const palavras = truncar(destaque.nome, 30).split(" ");
                const linhasNome =
                  destaque.nome.length <= 13 || palavras.length === 1
                    ? [truncar(destaque.nome, 18)]
                    : [
                        palavras.slice(0, Math.ceil(palavras.length / 2)).join(" "),
                        palavras.slice(Math.ceil(palavras.length / 2)).join(" "),
                      ];
                return (
                  <G key={`${destaque.nome}-${i}`}>
                    <Circle cx={cx} cy={topo + tamanho * 0.438} r={lado / 2} fill={fundoBanner} />
                    <SvgText
                      x={cx}
                      y={topo + tamanho * 0.438 + 36}
                      fontSize={96}
                      fontWeight="900"
                      fill={DOURADO}
                      textAnchor="middle"
                    >
                      ★
                    </SvgText>
                    {destaque.imagem ? (
                      <SvgImage
                        href={destaque.imagem}
                        x={cx - lado / 2}
                        y={topo + tamanho * 0.116}
                        width={lado}
                        height={lado}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#clipDestaque${i})`}
                      />
                    ) : null}
                    {destaque.contorno ? (
                      <SvgImage
                        href={destaque.contorno}
                        x={cx - tamanho / 2}
                        y={topo}
                        width={tamanho}
                        height={tamanho}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    ) : (
                      <Circle
                        cx={cx}
                        cy={topo + tamanho * 0.438}
                        r={lado / 2 + 8}
                        fill="none"
                        stroke={DOURADO}
                        strokeWidth={8}
                      />
                    )}
                    {linhasNome.map((linha, j) => (
                      <SvgText
                        key={linha}
                        x={cx}
                        y={1082 + j * 42}
                        fontSize={35}
                        fill={cores.textoPrimario}
                        textAnchor="middle"
                      >
                        {linha}
                      </SvgText>
                    ))}
                  </G>
                );
              })}
            </>
          ) : (
            <>
              <SvgText x={540} y={820} fontSize={44} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
                Começando a jornada pelo Rio
              </SvgText>
              <SvgText x={540} y={876} fontSize={31} fill={cores.textoSecundario} textAnchor="middle">
                Ônibus, BRT, VLT, trem, metrô e barcas — sem perder o ponto.
              </SvgText>
              <Line x1={190} y1={970} x2={890} y2={970} stroke={cores.bordaSuave} strokeWidth={6} strokeDasharray="2 18" strokeLinecap="round" />
              {CORES_MODAIS.map((cor, i) => (
                <Circle key={cor} cx={230 + i * 124} cy={970} r={26} fill={cor} />
              ))}
              <SvgText x={540} y={1070} fontSize={31} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
                {dados.totalConquistas === 0
                  ? "As primeiras conquistas estão a caminho."
                  : dados.totalConquistas === 1
                    ? "1 conquista desbloqueada até aqui."
                    : `${dados.totalConquistas} conquistas desbloqueadas até aqui.`}
              </SvgText>
            </>
          )}

          {/* Rodape: logo oficial do projeto e link em pilula. */}
          <Path d="M56 1185 Q420 1125 1024 1195 L1024 1302 L56 1302 Z" fill={fundoBanner} />
          <SvgImage
            href={
              escuro
                ? require("../../../assets/images/iconDarkMode.png")
                : require("../../../assets/images/iconLigthMode.png")
            }
            x={92}
            y={1196}
            width={74}
            height={74}
            preserveAspectRatio="xMidYMid meet"
          />
          <SvgText x={176} y={1248} fontSize={48} fontWeight="900" fill={cores.textoPrimario}>
            NoPonto
          </SvgText>
          <Rect x={445} y={1198} width={535} height={66} rx={33} fill={cores.fundoCard} opacity={0.82} />
          <Circle cx={482} cy={1231} r={12} fill="none" stroke={cores.textoPrimario} strokeWidth={3} />
          <Path d="M470 1231 H494 M482 1219 C474 1228 474 1234 482 1243 C490 1234 490 1228 482 1219" fill="none" stroke={cores.textoPrimario} strokeWidth={2.5} />
          <SvgText x={740} y={1240} fontSize={23} fontWeight="700" fill={cores.textoPrimario} textAnchor="middle">
            {linkCurto}
          </SvgText>
        </G>
        <Rect x={56} y={48} width={968} height={1254} rx={64} fill="none" stroke={cores.bordaSuave} strokeWidth={2} />
      </Svg>
    </View>
  );
}

function mensagemCompartilhar(dados: DadosPerfilCompartilhavel): string {
  const quem = dados.nomePerfil ? `@${dados.nomePerfil}` : "meu perfil";
  const destaque =
    dados.destaques.length > 0
      ? ` Conquistas em destaque: ${dados.destaques.map((d) => d.nome).join(", ")}.`
      : "";
  return (
    `Esse é ${quem} no NoPonto — nível ${dados.nivel}, ${dados.tituloNivel}, ` +
    `com ${dados.xp} XP.${destaque} ` +
    `O NoPonto mostra onde está seu transporte no Rio: ônibus, BRT, VLT, ` +
    `trem, metrô e barcas, com Radar de espera. Conheça: ${LINK_NOPONTO}`
  );
}

async function gerarPngBase64(svgRef: { current: any }): Promise<string> {
  const svg = svgRef.current;
  if (!svg || typeof svg.toDataURL !== "function") {
    throw new Error("Card de perfil ainda não está pronto.");
  }
  const base64 = await new Promise<string>((resolve, reject) => {
    const temporizador = setTimeout(
      () => reject(new Error("A imagem do perfil demorou demais.")),
      6000,
    );
    try {
      svg.toDataURL(
        (dados: string) => {
          clearTimeout(temporizador);
          resolve(typeof dados === "string" ? dados : "");
        },
        { width: LARGURA, height: ALTURA },
      );
    } catch (falha) {
      clearTimeout(temporizador);
      reject(falha);
    }
  });
  const limpo = base64.replace(/^data:image\/png;base64,/, "").trim();
  // PNG de verdade comeca com a assinatura iVBOR em base64; string
  // curta ou fora disso e falha de rasterizacao, nao imagem.
  if (limpo.length < 1000 || !limpo.startsWith("iVBOR")) {
    throw new Error("Não foi possível gerar a imagem do perfil.");
  }
  return limpo;
}

async function gravarPngNoCache(base64: string): Promise<string> {
  const nome = `noponto-perfil-${Date.now()}.png`;
  // expo-file-system mudou de API entre versoes do SDK: a nova usa
  // File/Paths, a antiga cacheDirectory/writeAsStringAsync. As
  // duas moram no mesmo pacote ja instalado; usar a que existir
  // evita depender da versao exata sem adicionar dependencia.
  // Require sob demanda, igual ao expo-sharing abaixo: modulo
  // nativo nao entra no carregamento das telas Perfil e
  // Configuracoes; se o APK nao tiver a parte nativa, so o
  // compartilhar com imagem cai para texto + link.
  let fs: any;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fs = require("expo-file-system") as any;
  } catch {
    throw new Error("Armazenamento temporário indisponível neste aparelho.");
  }
  if (fs.File && fs.Paths?.cache) {
    const arquivo = new fs.File(fs.Paths.cache, nome);
    try {
      arquivo.create?.();
    } catch {
      // Ja existe ou a versao cria no write: o write decide.
    }
    await arquivo.write(base64, { encoding: "base64" });
    if (!arquivo.uri) throw new Error("Arquivo da imagem sem endereço.");
    return arquivo.uri as string;
  }
  if (fs.cacheDirectory && typeof fs.writeAsStringAsync === "function") {
    const uri = `${fs.cacheDirectory}${nome}`;
    await fs.writeAsStringAsync(uri, base64, {
      encoding: fs.EncodingType?.Base64 ?? "base64",
    });
    return uri;
  }
  throw new Error("Armazenamento temporário indisponível neste aparelho.");
}

export type ResultadoCompartilharPerfil = {
  compartilhado: boolean;
  comImagem: boolean;
  // A imagem nao foi junto (nao gerou/gravou, ou o APK e antigo e
  // nao tem o expo-sharing nativo) e o compartilhamento foi so de
  // texto e link: quem chama avisa a pessoa, sem fingir que a
  // imagem foi junto.
  imagemFalhou: boolean;
};

type ModuloExpoSharing = {
  isAvailableAsync?: () => Promise<boolean>;
  shareAsync: (
    url: string,
    opcoes?: { mimeType?: string; dialogTitle?: string },
  ) => Promise<void>;
};

// Require dinamico de proposito, nao import no topo: o
// expo-sharing e modulo nativo e um import estatico quebraria a
// abertura do app numa OTA rodando em APK antigo sem ele. Aqui a
// falha de carregar (nativo ausente) vira null e quem chama cai
// para texto + link. O pacote precisa estar no package.json para
// o Metro resolver o require no bundle; o que falta no APK
// antigo e so a parte nativa.
function carregarExpoSharing(): ModuloExpoSharing | null {
  try {
    // @ts-ignore -- modulo opcional em tempo de execucao (ver acima)
    const modulo = require("expo-sharing") as ModuloExpoSharing; // eslint-disable-line @typescript-eslint/no-require-imports
    return typeof modulo?.shareAsync === "function" ? modulo : null;
  } catch {
    return null;
  }
}

async function entregarCompartilhamento({
  message,
  title,
  svgRef,
}: {
  message: string;
  title: string;
  svgRef: { current: any };
}): Promise<ResultadoCompartilharPerfil> {
  let uriImagem: string | null = null;
  let imagemFalhou = false;
  try {
    uriImagem = await gravarPngNoCache(await gerarPngBase64(svgRef));
  } catch {
    imagemFalhou = true;
  }

  // Android: a imagem vai pelo expo-sharing, que anexa o PNG de
  // verdade (content URI + permissao de leitura). Sem caption: @,
  // nivel, conquistas e link ja estao desenhados na imagem, e
  // varios apps de destino descartam texto acompanhando imagem.
  // Se o modulo nativo nao existir neste APK (OTA em versao
  // antiga) ou recusar, cai para o texto + link abaixo, com
  // imagemFalhou para a tela avisar.
  if (uriImagem && Platform.OS === "android") {
    const Sharing = carregarExpoSharing();
    if (Sharing) {
      try {
        const disponivel =
          typeof Sharing.isAvailableAsync === "function"
            ? await Sharing.isAvailableAsync()
            : true;
        if (disponivel) {
          await Sharing.shareAsync(uriImagem, {
            mimeType: "image/png",
            dialogTitle: title,
          });
          // shareAsync nao distingue concluir de cancelar no
          // Android; a folha abriu com a imagem, entao conta como
          // compartilhado (igual ao comportamento anterior).
          return { compartilhado: true, comImagem: true, imagemFalhou: false };
        }
      } catch {
        // Cai para texto + link abaixo.
      }
    }
    imagemFalhou = true;
  }
  const anexarImagem = !!uriImagem && Platform.OS !== "android";
  try {
    const resultado = await Share.share(
      anexarImagem ? { title, message, url: uriImagem as string } : { title, message },
    );
    return {
      compartilhado: resultado.action !== Share.dismissedAction,
      comImagem: anexarImagem,
      imagemFalhou,
    };
  } catch (falha) {
    if (!anexarImagem) throw falha;
    // A folha recusou o arquivo: tenta de novo so com texto e
    // link, em vez de nao compartilhar nada.
    const resultado = await Share.share({ title, message });
    return {
      compartilhado: resultado.action !== Share.dismissedAction,
      comImagem: false,
      imagemFalhou: true,
    };
  }
}

export async function compartilharPerfil(
  dados: DadosPerfilCompartilhavel,
  svgRef: { current: any },
): Promise<ResultadoCompartilharPerfil> {
  return entregarCompartilhamento({
    message: mensagemCompartilhar(dados),
    title: "Meu perfil no NoPonto",
    svgRef,
  });
}

// Compartilhar o proprio NoPonto, tambem com imagem: mesmo
// desenho de card do perfil (logo oficial do projeto, frase
// breve, modais e link desenhados), para a folha de
// compartilhamento nao ir so com texto. A entrega e a mesma do
// perfil, com o mesmo fallback honesto para texto + link quando
// a imagem nao gera ou o APK antigo nao tem o expo-sharing.
export const MENSAGEM_COMPARTILHAR_NOPONTO =
  "Uso o NoPonto para saber onde está meu transporte no Rio: " +
  "ônibus, BRT, VLT, trem, metrô e barcas, com Radar de espera. " +
  `Vale conhecer! ${LINK_NOPONTO}`;

export type DadosNoPontoCompartilhavel = {
  escuro: boolean;
  cores: DadosPerfilCompartilhavel["cores"];
};

const MODAIS_CARTAO = [
  { rotulo: "Ônibus", cor: "#FFC107" },
  { rotulo: "BRT", cor: "#E63946" },
  { rotulo: "VLT", cor: "#2563EB" },
  { rotulo: "Trem", cor: "#15803D" },
  { rotulo: "Metrô", cor: "#7C3AED" },
  { rotulo: "Barcas", cor: "#38BDF8" },
];

export function CartaoNoPontoCompartilhavel({
  dados,
  svgRef,
}: {
  dados: DadosNoPontoCompartilhavel;
  svgRef: { current: any };
}) {
  const { cores, escuro } = dados;
  const fundoTopo = escuro ? "#17212D" : "#FFF3CF";
  const linkCurto = LINK_NOPONTO.replace(/^https:\/\//, "").replace(/\/$/, "");
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -2200, top: 0, width: 360, height: 450 }}
    >
      <Svg ref={svgRef} width={360} height={450} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <Defs>
          <ClipPath id="clipCartaoNoPonto">
            <Rect x={56} y={48} width={968} height={1254} rx={64} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={LARGURA} height={ALTURA} fill={escuro ? "#0B0F14" : "#EFF1F4"} />
        <Rect x={64} y={60} width={968} height={1254} rx={64} fill="#000000" opacity={0.08} />
        <G clipPath="url(#clipCartaoNoPonto)">
          <Rect x={56} y={48} width={968} height={1254} fill={cores.fundoCard} />
          <Rect x={56} y={48} width={968} height={560} fill={fundoTopo} />
          <Circle cx={130} cy={30} r={300} fill={escuro ? "rgba(255,193,7,.13)" : "rgba(255,193,7,.38)"} />
          <Path d="M56 548 Q420 636 1024 526 L1024 608 L56 608 Z" fill={fundoTopo} />
          {/* Logo oficial do projeto, a mesma do rodape do card
              de perfil, no par claro/escuro do tema atual. */}
          <SvgImage
            href={
              escuro
                ? require("../../../assets/images/iconDarkMode.png")
                : require("../../../assets/images/iconLigthMode.png")
            }
            x={390}
            y={118}
            width={300}
            height={300}
            preserveAspectRatio="xMidYMid meet"
          />
          <SvgText x={540} y={508} fontSize={104} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
            NoPonto
          </SvgText>
          <SvgText x={540} y={726} fontSize={47} fontWeight="800" fill={cores.textoPrimario} textAnchor="middle">
            Onde está seu transporte no Rio,
          </SvgText>
          <SvgText x={540} y={788} fontSize={47} fontWeight="800" fill={cores.textoPrimario} textAnchor="middle">
            sem perder o ponto.
          </SvgText>
          <SvgText x={540} y={862} fontSize={33} fill={cores.textoSecundario} textAnchor="middle">
            Mapa ao vivo, horários e Radar de espera
          </SvgText>
          <Line x1={190} y1={962} x2={890} y2={962} stroke={cores.bordaSuave} strokeWidth={6} strokeDasharray="2 18" strokeLinecap="round" />
          {MODAIS_CARTAO.map((modal, i) => (
            <G key={modal.rotulo}>
              <Circle cx={230 + i * 124} cy={962} r={26} fill={modal.cor} />
              <SvgText x={230 + i * 124} y={1032} fontSize={27} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
                {modal.rotulo}
              </SvgText>
            </G>
          ))}
          <Path d="M56 1185 Q420 1125 1024 1195 L1024 1302 L56 1302 Z" fill={fundoTopo} />
          <Rect x={272} y={1198} width={535} height={66} rx={33} fill={cores.fundoCard} opacity={0.82} />
          <Circle cx={309} cy={1231} r={12} fill="none" stroke={cores.textoPrimario} strokeWidth={3} />
          <Path d="M297 1231 H321 M309 1219 C301 1228 301 1234 309 1243 C317 1234 317 1228 309 1219" fill="none" stroke={cores.textoPrimario} strokeWidth={2.5} />
          <SvgText x={567} y={1240} fontSize={23} fontWeight="700" fill={cores.textoPrimario} textAnchor="middle">
            {linkCurto}
          </SvgText>
        </G>
        <Rect x={56} y={48} width={968} height={1254} rx={64} fill="none" stroke={cores.bordaSuave} strokeWidth={2} />
      </Svg>
    </View>
  );
}

export async function compartilharNoPonto(
  svgRef: { current: any },
): Promise<ResultadoCompartilharPerfil> {
  return entregarCompartilhamento({
    message: MENSAGEM_COMPARTILHAR_NOPONTO,
    title: "NoPonto",
    svgRef,
  });
}
