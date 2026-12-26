import React from "react";
import { Platform, Share, View } from "react-native";
import * as FileSystem from "expo-file-system";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Image as SvgImage,
  Line,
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
  const corLink = cores.textoDestaque ?? (escuro ? DOURADO : "#9A6B00");
  const nomeExibido = dados.nomePerfil
    ? `@${truncar(dados.nomePerfil, 29)}`
    : "Seu perfil no NoPonto";
  const fonteNome =
    nomeExibido.length <= 14 ? 68 : nomeExibido.length <= 20 ? 56 : nomeExibido.length <= 27 ? 46 : 40;
  const rotuloNivel = `Nível ${dados.nivel} · ${dados.tituloNivel}`;
  const larguraPilulaNivel = Math.min(640, 84 + rotuloNivel.length * 19);
  const imagemAvatar = resolverImagemAvatar(dados);
  const destaques = dados.destaques.slice(0, 3);
  const centrosDestaque =
    destaques.length === 1
      ? [540]
      : destaques.length === 2
        ? [360, 720]
        : [225, 540, 855];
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
          <ClipPath id="clipBanner">
            <Circle cx={858} cy={205} r={172} />
          </ClipPath>
          <ClipPath id="clipAvatar">
            <Circle cx={190} cy={530} r={112} />
          </ClipPath>
          {destaques.map((_, i) => (
            <ClipPath key={i} id={`clipDestaque${i}`}>
              <Circle
                cx={centrosDestaque[i]}
                cy={885 + 220 * 0.438}
                r={(220 * 0.644) / 2}
              />
            </ClipPath>
          ))}
        </Defs>

        <Rect x={0} y={0} width={LARGURA} height={ALTURA} fill={cores.fundoCard} />

        {/* Banner escolhido, no mesmo enquadramento do card: cena
            circular inteira a direita, fundo na cor escolhida. */}
        <Rect x={0} y={0} width={LARGURA} height={410} fill={fundoBanner} />
        <Circle cx={70} cy={20} r={260} fill={paletaBanner.mancha} />
        <Circle cx={560} cy={390} r={120} fill={paletaBanner.mancha} />
        <Circle cx={858} cy={205} r={178} fill={paletaBanner.fundoArte} />
        {dados.bannerImagem ? (
          <SvgImage
            href={dados.bannerImagem}
            x={858 - 172}
            y={205 - 172}
            width={344}
            height={344}
            preserveAspectRatio="xMidYMid slice"
            clipPath="url(#clipBanner)"
          />
        ) : (
          <SvgText x={858} y={262} fontSize={150} fontWeight="900" fill={DOURADO} textAnchor="middle">
            ★
          </SvgText>
        )}
        <Circle
          cx={858}
          cy={205}
          r={178}
          fill="none"
          stroke={paletaBanner.bordaArte}
          strokeWidth={8}
        />

        {/* Marca: logo oficial do projeto (mesma do rodape do
            app, na versao do tema) + nome do app. Nada de pin
            desenhado a mao. */}
        <G>
          <SvgImage
            href={
              escuro
                ? require("../../../assets/images/iconDarkMode.png")
                : require("../../../assets/images/iconLigthMode.png")
            }
            x={52}
            y={44}
            width={96}
            height={96}
            preserveAspectRatio="xMidYMid meet"
          />
          <SvgText x={152} y={104} fontSize={60} fontWeight="900" fill={cores.textoPrimario}>
            NoPonto
          </SvgText>
          <SvgText x={154} y={150} fontSize={30} fill={cores.textoSecundario}>
            transporte público do Rio
          </SvgText>
        </G>
        <Rect x={0} y={410} width={LARGURA} height={8} fill={DOURADO} />

        {/* Avatar sobre a emenda do banner, nome/@ e tag de nivel. */}
        <Circle cx={190} cy={530} r={126} fill={cores.fundoCard} />
        {imagemAvatar ? (
          <>
            <Circle cx={190} cy={530} r={112} fill={fundoBanner} />
            <SvgImage
              href={imagemAvatar}
              x={190 - 112}
              y={530 - 112}
              width={224}
              height={224}
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#clipAvatar)"
            />
          </>
        ) : (
          <>
            <Circle cx={190} cy={530} r={112} fill={corValida(dados.avatarCor)} />
            <SvgText
              x={190}
              y={562}
              fontSize={86}
              fontWeight="800"
              fill="#FFFFFF"
              textAnchor="middle"
            >
              {iniciaisPerfil(dados.nomePerfil)}
            </SvgText>
          </>
        )}
        <Circle cx={190} cy={530} r={118} fill="none" stroke={DOURADO} strokeWidth={7} />

        <SvgText x={345} y={512} fontSize={fonteNome} fontWeight="900" fill={cores.textoPrimario}>
          {nomeExibido}
        </SvgText>
        <Rect x={345} y={540} width={larguraPilulaNivel} height={64} rx={32} fill={DOURADO} />
        <SvgText x={373} y={584} fontSize={34} fontWeight="800" fill={SOBRE_DOURADO}>
          {`★ ${rotuloNivel}`}
        </SvgText>

        {/* Barra de XP, igual a do perfil. */}
        <SvgText x={90} y={688} fontSize={37} fontWeight="800" fill={cores.textoPrimario}>
          {rotuloNivel}
        </SvgText>
        <SvgText x={990} y={688} fontSize={37} fontWeight="800" fill={cores.textoPrimario} textAnchor="end">
          {`${dados.xp} XP`}
        </SvgText>
        <Rect x={90} y={710} width={900} height={30} rx={15} fill={fundoTrilha} />
        {fracao > 0 ? (
          <Rect x={90} y={710} width={Math.max(30, 900 * fracao)} height={30} rx={15} fill={DOURADO} />
        ) : null}
        {dados.textoProximoNivel ? (
          <SvgText x={90} y={782} fontSize={30} fill={cores.textoSecundario}>
            {truncar(dados.textoProximoNivel, 56)}
          </SvgText>
        ) : null}

        <Line x1={90} y1={818} x2={990} y2={818} stroke={cores.bordaSuave} strokeWidth={3} />

        {destaques.length > 0 ? (
          <>
            <SvgText x={90} y={874} fontSize={41} fontWeight="900" fill={cores.textoPrimario}>
              Conquistas em destaque
            </SvgText>
            <SvgText x={990} y={874} fontSize={29} fill={cores.textoSecundario} textAnchor="end">
              {dados.totalConquistas === 1
                ? "1 no total"
                : `${dados.totalConquistas} no total`}
            </SvgText>
            {destaques.map((destaque, i) => {
              const cx = centrosDestaque[i];
              const topo = 885;
              const tamanho = 220;
              const lado = tamanho * 0.644;
              return (
                <G key={`${destaque.nome}-${i}`}>
                  <Circle
                    cx={cx}
                    cy={topo + tamanho * 0.438}
                    r={lado / 2}
                    fill={fundoBanner}
                  />
                  <SvgText
                    x={cx}
                    y={topo + tamanho * 0.438 + 34}
                    fontSize={92}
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
                  <SvgText
                    x={cx}
                    y={1152}
                    fontSize={30}
                    fontWeight="800"
                    fill={cores.textoPrimario}
                    textAnchor="middle"
                  >
                    {truncar(destaque.nome, 17)}
                  </SvgText>
                  {destaque.xp ? (
                    <SvgText
                      x={cx}
                      y={1190}
                      fontSize={27}
                      fill={cores.textoSecundario}
                      textAnchor="middle"
                    >
                      {`+${destaque.xp} XP`}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
          </>
        ) : (
          <>
            <SvgText
              x={540}
              y={920}
              fontSize={42}
              fontWeight="900"
              fill={cores.textoPrimario}
              textAnchor="middle"
            >
              Começando a jornada pelo Rio
            </SvgText>
            <SvgText
              x={540}
              y={972}
              fontSize={30}
              fill={cores.textoSecundario}
              textAnchor="middle"
            >
              Ônibus, BRT, VLT, trem, metrô e barcas — sem perder o ponto.
            </SvgText>
            <Line
              x1={190}
              y1={1052}
              x2={890}
              y2={1052}
              stroke={cores.bordaSuave}
              strokeWidth={6}
              strokeDasharray="2 18"
              strokeLinecap="round"
            />
            {CORES_MODAIS.map((cor, i) => (
              <Circle key={cor} cx={230 + i * 124} cy={1052} r={26} fill={cor} />
            ))}
            <SvgText
              x={540}
              y={1148}
              fontSize={30}
              fontWeight="700"
              fill={cores.textoSecundario}
              textAnchor="middle"
            >
              {dados.totalConquistas === 0
                ? "As primeiras conquistas estão a caminho."
                : dados.totalConquistas === 1
                  ? "1 conquista desbloqueada até aqui."
                  : `${dados.totalConquistas} conquistas desbloqueadas até aqui.`}
            </SvgText>
          </>
        )}

        {/* Rodape com o link, para quem receber a imagem solta. */}
        <Rect x={0} y={1218} width={LARGURA} height={132} fill={fundoBanner} />
        <Rect x={0} y={1218} width={LARGURA} height={6} fill={DOURADO} />
        <SvgText x={90} y={1274} fontSize={35} fontWeight="900" fill={cores.textoPrimario}>
          Conheça o NoPonto
        </SvgText>
        <SvgText x={90} y={1320} fontSize={29} fontWeight="700" fill={corLink}>
          {LINK_NOPONTO}
        </SvgText>
        {CORES_MODAIS.map((cor, i) => (
          <Circle key={cor} cx={838 + i * 30} cy={1272} r={11} fill={cor} />
        ))}

        <Rect
          x={14}
          y={14}
          width={LARGURA - 28}
          height={ALTURA - 28}
          rx={44}
          fill="none"
          stroke={DOURADO}
          strokeOpacity={0.55}
          strokeWidth={4}
        />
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
  const fs: any = FileSystem as any;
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

export async function compartilharPerfil(
  dados: DadosPerfilCompartilhavel,
  svgRef: { current: any },
): Promise<ResultadoCompartilharPerfil> {
  const message = mensagemCompartilhar(dados);
  const title = "Meu perfil no NoPonto";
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
