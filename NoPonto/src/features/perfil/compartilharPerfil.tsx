import React from "react";
import { Platform, Share, View } from "react-native";
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Image as SvgImage,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { imagensInsignias } from "@/src/features/conquistas/imagensInsignias";
import { imagemBordaPerfil, nivelBordaResolvido, useEscolhaBordaPerfil } from "./bordasPerfil";
import { AVATAR_OPCAO_IMAGENS } from "@/src/components/avatarOpcoesImagens";
import { iniciaisPerfil } from "./perfilLocal";
import {
  resolverCorBannerPerfil,
  type CorBannerPerfilId,
} from "./ConteudoPerfil";
import {
  GEOMETRIA_MOLDURA,
  GEOMETRIA_PADRAO_V6,
  encaixeBanner,
  encaixeCirculoMoldura,
  type GeometriaPadraoPrateleira,
} from "./geometriaMoldura";
import { codigoFundoCard } from "@/src/features/prateleira/catalogoPrateleira";
import {
  uriPrateleira,
  useGeometriaPadraoPrateleira,
  useImagemPrateleira,
  useImagemPrateleiraOrigem,
} from "@/src/features/prateleira/prateleiraAparelho";

// Compartilhar perfil e o proprio NoPonto com imagem: os cards sao
// desenhados em SVG (react-native-svg, ja no app), rasterizados
// com toDataURL e gravados no cache com expo-file-system. So entra
// o que ja e publico no perfil: @, avatar escolhido, banner e cor
// dele, nivel/titulo, XP, conquistas em destaque e o link do
// NoPonto. Login, e-mail, Instagram e favoritos ficam fora, mesmo
// com o perfil publico.
//
// O link vai como texto na mensagem (MENSAGEM_* abaixo, com
// LINK_NOPONTO no fim) e desenhado na imagem, com QR code para
// quem recebe a foto solta. Entrega por plataforma: no iOS o
// Share nativo anexa o arquivo pela url e leva o texto junto. No
// Android quem anexa de verdade e o expo-sharing (content URI +
// permissao de leitura), mas ele nao aceita texto acompanhando a
// imagem -- nao ha EXTRA_TEXT na API dele, e o intent montado a
// mao via expo-intent-launcher nao anexava (o extra STREAM ia
// como string, nao Uri parcelavel, e os destinos ignoravam o
// anexo). Entao no Android a imagem vai com QR + link desenhados
// e o texto com o link so acompanha no fallback sem imagem.
// Ele e modulo nativo: o import e dinamico, dentro de try/catch
// (ver carregarExpoSharing), para uma OTA rodando num APK antigo,
// sem o modulo, cair para texto + link em vez de quebrar.

export const LINK_NOPONTO =
  "https://uvaestudantes.github.io/noponto-website/";

const LARGURA = 1080;
const ALTURA = 1350;
// Card de perfil em paisagem 3:2, como as referencias aprovadas;
// o card do proprio NoPonto continua retrato 1080x1350.
const PERFIL_LARGURA = 1620;
const PERFIL_ALTURA = 1080;
const DOURADO = "#FFC107";
const SOBRE_DOURADO = "#302600";
// Disco escuro atras da logo oficial colorida
// (iconeNovoSemFundo.png, amarela/branca transparente): o mesmo
// fundo do StartupLogo. Os iconDarkMode/iconLigthMode sao cinza
// e nao entram mais nos cards.
const FUNDO_LOGO = "#111315";
const LOGO_OFICIAL = require("../../../assets/images/iconeNovoSemFundo.png");

export type DestaqueCompartilhavel = {
  nome: string;
  xp?: number;
  imagem?: string;
  // Imagem vinda da prateleira do site (geometria v6): entra na
  // mesma caixa do contorno, sem zoom nem recorte extra.
  imagemSincronizada?: boolean;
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
  bannerSincronizada?: boolean;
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

// Tres desenhos do card de perfil, para a pessoa escolher na
// previa antes de compartilhar. Todos dinamicos (foto/cor/banner,
// @, nivel, XP e destaques) e com a logo oficial colorida.
export type EstiloCartaoPerfil = "mapa" | "rio" | "classico" | "noite" | "medalha" | "rota";

export const ESTILOS_CARTAO_PERFIL: {
  id: EstiloCartaoPerfil;
  rotulo: string;
  descricao: string;
}[] = [
  { id: "mapa", rotulo: "Mapa escuro", descricao: "Rota amarela sobre o mapa da cidade." },
  { id: "rio", rotulo: "Rio claro", descricao: "Céu, montanhas e Cristo ao fundo." },
  { id: "classico", rotulo: "Clássico", descricao: "Banner no topo, XP e conquistas em destaque." },
  { id: "noite", rotulo: "Ônibus à noite", descricao: "Cidade escura com luzes do transporte." },
  { id: "medalha", rotulo: "Medalha", descricao: "Sua foto com a borda do nível em destaque." },
  { id: "rota", rotulo: "Rota pelo Rio", descricao: "Sua jornada como linha, com paradas e modais." },
];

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

function resolverImagemAvatar(
  dados: DadosPerfilCompartilhavel,
): { uri: string; sincronizada: boolean } | null {
  if (dados.avatarTipo !== "opcao") return null;
  // A foto escolhida e a mesma do seletor/comentarios/perfil, na
  // arte sincronizada do site quando houver (mesmo codigo da
  // prateleira); a reserva local so entra sem site/cache. Casar o
  // codigo com insignia de mesmo nome trocava a foto por outra cena.
  const doSite = dados.avatarOpcao
    ? uriPrateleira(`avatar-${dados.avatarOpcao}`)
    : undefined;
  if (doSite) return { uri: doSite, sincronizada: true };
  const escolhida =
    dados.avatarOpcao &&
    (AVATAR_OPCAO_IMAGENS as Record<string, string>)[dados.avatarOpcao];
  if (escolhida) return { uri: escolhida, sincronizada: false };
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
    if (/^(data:|https?:|file:)/.test(candidata))
      return { uri: candidata, sincronizada: false };
    const apelido = APELIDOS_AVATAR[normalizarChave(candidata)];
    if (apelido && imagensInsignias[apelido])
      return { uri: imagensInsignias[apelido], sincronizada: false };
    const direta = porChaveNormalizada.get(normalizarChave(candidata));
    if (direta) return { uri: direta, sincronizada: false };
  }
  return null;
}

function corValida(cor: string | undefined): string {
  return cor && /^#[0-9a-fA-F]{6}$/.test(cor) ? cor : "#14634C";
}

// ----------------------------------------------------------------
// QR code do site, sem dependencia nova: nao ha biblioteca de QR
// no package.json, entao a matriz de modulos foi gerada uma vez,
// localmente, para LINK_NOPONTO (correcao de erro H, 41x41) e
// fica embutida aqui como dados. Se o link mudar, a matriz precisa
// ser regerada -- ela nao e calculada em tempo de execucao.
const QR_MODULOS = [
  "11111110100110000001100101010011001111111",
  "10000010001010100110101100110101001000001",
  "10111010000000010001100001111000001011101",
  "10111010100110101000101111110101001011101",
  "10111010010101011100001011111001001011101",
  "10000010011110010011011101010111101000001",
  "11111110101010101010101010101010101111111",
  "00000000010010011111000000100110100000000",
  "00101110100100010010110111000100010001001",
  "00011001101011011011010010001010101001101",
  "11011110001100000011101001000010001100111",
  "00001101101011101010101110100110110010000",
  "11101111011111110011000101000101101001000",
  "01010000001110100010110001110011110000011",
  "00111011101011111000000001000101101010111",
  "00010001100011110010111111010110101000000",
  "11101111001110011110010000001111001100000",
  "10101001011001111001111001001000101000111",
  "00100111100001101001001101100100111011011",
  "01011100101010001101011010011000100101000",
  "00111011001001110100011110101001111010011",
  "10110001111101000100001001101100101100011",
  "00001111111011001111010110000100101100111",
  "10101000101101000110011001001110100010010",
  "10011011001100100011111100100101111000001",
  "00101101010001110110110000001100011000011",
  "10011010000110111110011000000000010000111",
  "11011000000101010110110011111100111010001",
  "00110010010011001110100011001101010101001",
  "00011101110100111110101101011001010001011",
  "10001010000001001001110010111000000001111",
  "01100001001101010110110110001111011010011",
  "10000110111110010110000110011100111110010",
  "00000000110001000111110000101111100010101",
  "11111110001100010001101001000011101011011",
  "10000010101101000110011001001110100010010",
  "10111010111000110011011100100010111110011",
  "10111010001011000110011111101110110010001",
  "10111010111110100111000011101011000111101",
  "10000010011101001011100000110111110101010",
  "11111110001111001110000101011100110110011",
];

// Um Path so com todos os modulos escuros (retangulos de 1x1 na
// grade do QR), escalado na hora de desenhar: rasteriza igual em
// qualquer tamanho e nao vira centenas de nos no SVG.
const QR_CAMINHO = QR_MODULOS.map((linha, y) =>
  linha
    .split("")
    .map((celula, x) => (celula === "1" ? `M${x} ${y}h1v1h-1Z` : ""))
    .join(""),
).join("");

function QrNoPonto({
  x,
  y,
  tamanho,
}: {
  x: number;
  y: number;
  tamanho: number;
}) {
  // Zona de silencio de 4 modulos em volta, dentro do tamanho:
  // sem ela a camera nao le o codigo encostado na arte.
  const modulos = QR_MODULOS.length + 8;
  const escala = tamanho / modulos;
  // Logo oficial no centro, sobre halo branco: a correcao H da
  // matriz aguenta a oclusao (disco de 22% do lado do QR).
  const raioLogo = tamanho * 0.11;
  return (
    <G>
      <Rect x={x} y={y} width={tamanho} height={tamanho} rx={tamanho * 0.07} fill="#FFFFFF" />
      <G transform={`translate(${x + 4 * escala} ${y + 4 * escala}) scale(${escala})`}>
        <Path d={QR_CAMINHO} fill="#111315" />
      </G>
      <Circle cx={x + tamanho / 2} cy={y + tamanho / 2} r={raioLogo * 1.22} fill="#FFFFFF" />
      <LogoNoPonto cx={x + tamanho / 2} cy={y + tamanho / 2} raio={raioLogo} />
    </G>
  );
}

// Logo oficial colorida sobre o disco escuro, igual a abertura do
// app: a seta branca sumiria no fundo claro sem o disco.
function LogoNoPonto({
  cx,
  cy,
  raio,
}: {
  cx: number;
  cy: number;
  raio: number;
}) {
  const lado = raio * 2 * 0.78;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={raio} fill={FUNDO_LOGO} />
      <SvgImage
        href={LOGO_OFICIAL}
        x={cx - lado / 2}
        y={cy - lado / 2}
        width={lado}
        height={lado}
        preserveAspectRatio="xMidYMid meet"
      />
    </G>
  );
}

// ----------------------------------------------------------------
// Icones de modal desenhados no proprio SVG, nas cores de
// src/constants/modaisMapa.ts (cor = circulo fraco, texto = icone
// na mesma cor mais escura). Os icones do app sao glifos de fonte
// (MaterialCommunityIcons, ver iconesModais.tsx) e fonte nao
// rasteriza dentro do SVG do card; estes tracos reproduzem as
// mesmas silhuetas -- onibus de frente, BRT de lado, VLT com
// pantografo, trem de frente, metro no arco do tunel e barca
// sobre as ondas -- numa grade de 24x24.
type ModalCartao = {
  id: string;
  rotulo: string;
  cor: string;
  texto: string;
};

const MODAIS_CARTAO: ModalCartao[] = [
  { id: "onibus", rotulo: "Ônibus", cor: "#F59E0B", texto: "#A65D00" },
  { id: "brt", rotulo: "BRT", cor: "#0EA5E9", texto: "#036A99" },
  { id: "vlt", rotulo: "VLT", cor: "#EC4899", texto: "#BE185D" },
  { id: "trem", rotulo: "Trem", cor: "#A855F7", texto: "#7E22CE" },
  { id: "metro", rotulo: "Metrô", cor: "#14B8A6", texto: "#0F766E" },
  { id: "barca", rotulo: "Barcas", cor: "#0284C7", texto: "#075985" },
];

// Glifos reais do MaterialCommunityIcons, os mesmos icones de
// iconesModais.tsx usados no app, extraidos da fonte como caminho
// SVG para rasterizar no card exportado.
const GLIFOS_MODAL: Record<string, string> = {
  onibus: "M384 213H128V320H384ZM352 85Q339 85 329.5 94.5Q320 104 320.0 117.5Q320 131 329.5 140.0Q339 149 352.0 149.0Q365 149 374.5 140.0Q384 131 384.0 117.5Q384 104 374.5 94.5Q365 85 352 85ZM160 85Q147 85 137.5 94.5Q128 104 128.0 117.5Q128 131 137.5 140.0Q147 149 160.0 149.0Q173 149 182.5 140.0Q192 131 192.0 117.5Q192 104 182.5 94.5Q173 85 160 85ZM85 107Q85 79 107 59V21Q107 12 113.0 6.0Q119 0 128 0H149Q158 0 164.5 6.0Q171 12 171 21V43H341V21Q341 12 347.5 6.0Q354 0 363 0H384Q393 0 399.0 6.0Q405 12 405 21V59Q427 79 427 107V320Q427 371 377 391Q339 405 256.0 405.0Q173 405 135 391Q85 371 85 320Z",
  brt: "M64 320Q46 320 33.5 307.5Q21 295 21 277V128H64Q64 101 82.5 82.5Q101 64 128.0 64.0Q155 64 173.5 82.5Q192 101 192 128H320Q320 101 338.5 82.5Q357 64 384.0 64.0Q411 64 429.5 82.5Q448 101 448 128H491V277Q491 295 478.5 307.5Q466 320 448 320ZM53 288H139V235H53ZM171 288H256V235H171ZM288 288H373V235H288ZM405 288H459V171L405 213ZM128 160Q141 160 150.5 150.5Q160 141 160.0 128.0Q160 115 150.5 105.5Q141 96 128.0 96.0Q115 96 105.5 105.5Q96 115 96.0 128.0Q96 141 105.5 150.5Q115 160 128 160ZM384 160Q397 160 406.5 150.5Q416 141 416.0 128.0Q416 115 406.5 105.5Q397 96 384.0 96.0Q371 96 361.5 105.5Q352 115 352.0 128.0Q352 141 361.5 150.5Q371 160 384 160Z",
  vlt: "M405 87V267Q405 308 368 326Q339 340 277 341L293 373H363V405H149V373H251L235 341Q176 339 146 325Q107 307 107 267V87Q107 64 123.0 46.0Q139 28 162 23L128 -11V-21H176L218 21H299L341 -21H384V-11L352 21H350Q376 21 390.5 39.5Q405 58 405 87ZM256 53Q243 53 233.5 62.5Q224 72 224.0 85.5Q224 99 233.5 108.0Q243 117 256.0 117.0Q269 117 278.5 108.0Q288 99 288.0 85.5Q288 72 278.5 62.5Q269 53 256 53ZM363 149H149V256H363Z",
  trem: "M256 405Q178 405 139 391Q85 371 85 320V117Q85 86 107.0 64.5Q129 43 160 43L128 11V0H176L218 43H299L341 0H384V11L352 43Q383 43 405.0 64.5Q427 86 427 117V320Q427 371 377 391Q339 405 256 405ZM160 85Q147 85 137.5 94.5Q128 104 128.0 117.5Q128 131 137.5 140.0Q147 149 160.0 149.0Q173 149 182.5 140.0Q192 131 192.0 117.5Q192 104 182.5 94.5Q173 85 160 85ZM235 235H128V320H235ZM277 235V320H384V235ZM352 85Q339 85 329.5 94.5Q320 104 320.0 117.5Q320 131 329.5 140.0Q339 149 352.0 149.0Q365 149 374.5 140.0Q384 131 384.0 117.5Q384 104 374.5 94.5Q365 85 352 85Z",
  metro: "M181 128Q190 128 196.5 122.0Q203 116 203.0 107.0Q203 98 196.5 91.5Q190 85 181.0 85.0Q172 85 166.0 91.5Q160 98 160.0 107.0Q160 116 166.0 122.0Q172 128 181 128ZM149 256H363V149H149ZM331 128Q340 128 346.0 122.0Q352 116 352.0 107.0Q352 98 346.0 91.5Q340 85 331.0 85.0Q322 85 315.5 91.5Q309 98 309.0 107.0Q309 116 315.5 122.0Q322 128 331 128ZM384 109V256Q384 294 347 309Q318 320 256 320Q197 320 168 309Q128 294 128 256V109Q128 86 144.5 69.5Q161 53 184 53L160 29V21H196L228 53H288L320 21H352V29L328 53Q351 53 367.5 69.5Q384 86 384 109ZM380 388Q422 372 445.5 338.0Q469 304 469 259V-21H43V259Q43 304 66.5 338.0Q90 372 132 388Q158 399 194 402Q219 405 256.0 405.0Q293 405 318 402Q354 399 380 388Z",
  barca: "M128 320H384V236L256 277L128 236ZM84 43H85Q110 43 133 55Q153 66 171 85Q188 66 209 55Q232 43 256.0 43.0Q280 43 303 55Q324 66 341 85Q359 66 379 55Q402 43 427 43H428L468 185Q471 193 467.0 201.5Q463 210 454 212L427 221V320Q427 338 414.5 350.5Q402 363 384 363H320V427H192V363H128Q110 363 97.5 350.5Q85 338 85 320V221L58 212Q49 210 45.0 201.5Q41 193 44 185ZM427 0Q382 0 341 28Q302 1 256.0 1.0Q210 1 171 28Q130 0 85 0H43V-43H85Q129 -43 171 -21Q211 -42 256.0 -42.0Q301 -42 341 -21Q383 -43 427 -43H469V0Z",
};
function GlifoModal({ id, cor }: { id: string; cor: string }) {
  return (
    <G transform="translate(0 24) scale(0.046875 -0.046875)">
      <Path d={GLIFOS_MODAL[id] ?? GLIFOS_MODAL.onibus} fill={cor} />
    </G>
  );
}

// Circulo na cor fraca do modal com o icone na mesma cor mais
// escura, como pedido; rotulo opcional embaixo.
function IconeModalCartao({
  modal,
  cx,
  cy,
  raio,
  escuro,
  corRotulo,
}: {
  modal: ModalCartao;
  cx: number;
  cy: number;
  raio: number;
  escuro: boolean;
  corRotulo?: string;
}) {
  const ladoGlifo = raio * 1.24;
  const escala = ladoGlifo / 24;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={raio} fill={modal.cor} opacity={escuro ? 0.24 : 0.16} />
      <G
        transform={`translate(${cx - ladoGlifo / 2} ${cy - ladoGlifo / 2}) scale(${escala})`}
      >
        {/* No escuro o tom escuro some sobre o circulo fraco:
          o glifo usa a cor cheia, mesma matiz mais clara. */}
        <GlifoModal id={modal.id} cor={escuro ? modal.cor : modal.texto} />
      </G>
      {corRotulo ? (
        <SvgText
          x={cx}
          y={cy + raio + 44}
          fontSize={29}
          fontWeight="700"
          fill={corRotulo}
          textAnchor="middle"
        >
          {modal.rotulo}
        </SvgText>
      ) : null}
    </G>
  );
}

function FileiraModais({
  cy,
  raio,
  escuro,
  corRotulo,
  centros,
}: {
  cy: number;
  raio: number;
  escuro: boolean;
  corRotulo?: string;
  centros?: number[];
}) {
  const xs = centros ?? MODAIS_CARTAO.map((_, i) => 165 + i * 150);
  return (
    <G>
      {MODAIS_CARTAO.map((modal, i) => (
        <IconeModalCartao
          key={modal.id}
          modal={modal}
          cx={xs[i]}
          cy={cy}
          raio={raio}
          escuro={escuro}
          corRotulo={corRotulo}
        />
      ))}
    </G>
  );
}

// ----------------------------------------------------------------
// Pecas dinamicas compartilhadas pelos tres estilos.

type ContextoCartao = {
  dados: DadosPerfilCompartilhavel;
  // Prefixo dos ids de clip: previa e card fora da tela (e as tres
  // previas entre si) coexistem na arvore, e id repetido faria um
  // SVG recortar pela forma do outro.
  id: string;
  // Par claro/escuro da cor do banner, achatado para string:
  // os literais de cada cor nao sao intercambiaveis no tipo.
  paletaBanner: {
    fundo: string;
    mancha: string;
    bordaArte: string;
    fundoArte: string;
  };
  nomeExibido: string;
  rotuloNivel: string;
  imagemAvatar: { uri: string; sincronizada: boolean } | null;
  geometria: GeometriaPadraoPrateleira;
  destaques: DestaqueCompartilhavel[];
  fracao: number;
  linkCurto: string;
};

function contextoCartao(
  dados: DadosPerfilCompartilhavel,
  id: string,
  geometria: GeometriaPadraoPrateleira = GEOMETRIA_PADRAO_V6,
): ContextoCartao {
  return {
    dados,
    id,
    geometria,
    paletaBanner: dados.escuro
      ? resolverCorBannerPerfil(dados.corBanner).escuro
      : resolverCorBannerPerfil(dados.corBanner).claro,
    nomeExibido: dados.nomePerfil
      ? `@${truncar(dados.nomePerfil, 29)}`
      : "Seu perfil no NoPonto",
    rotuloNivel: `Nível ${dados.nivel} · ${dados.tituloNivel}`,
    imagemAvatar: resolverImagemAvatar(dados),
    destaques: dados.destaques.slice(0, 3),
    fracao: Math.min(1, Math.max(0, dados.fracaoNivel)),
    linkCurto: LINK_NOPONTO.replace(/^https:\/\//, "").replace(/\/$/, ""),
  };
}

function AvatarCartao({
  ctx,
  cx,
  cy,
  raio,
}: {
  ctx: ContextoCartao;
  cx: number;
  cy: number;
  raio: number;
}) {
  const { dados, id, imagemAvatar, paletaBanner } = ctx;
  const escolhaBorda = useEscolhaBordaPerfil();
  const nivelBorda = nivelBordaResolvido(escolhaBorda, dados.nivel);
  const { uri: bordaUri } = useImagemPrateleiraOrigem(
    `moldura-perfil-${escolhaBorda.colecao}-${nivelBorda}`,
    imagemBordaPerfil(nivelBorda, escolhaBorda.colecao),
  );
  // Geometria v6 (geometriaMoldura): disco/abertura de 450/768
  // da caixa, centro em 0,5/0,5. Avatar do site e moldura na
  // mesma caixa quadrada, mesmo tamanho e centro, avatar atras e
  // moldura por cima, sem zoom de respiro e sem recorte extra.
  // Reserva local entra recortada no disco visivel.
  const caixaMoldura = (raio * 2) / ctx.geometria.fracaoAbertura;
  const encaixe = encaixeCirculoMoldura(
    caixaMoldura,
    !!imagemAvatar?.sincronizada,
    ctx.geometria,
  );
  return (
    <G>
      <Ellipse cx={cx} cy={cy + raio * 1.3} rx={raio * 1.02} ry={20} fill="#000000" opacity={0.16} />
      {imagemAvatar ? (
        <>
          <Circle cx={cx} cy={cy} r={raio} fill={paletaBanner.fundo} />
          <SvgImage
            href={imagemAvatar.uri}
            x={cx - caixaMoldura / 2 + encaixe.esquerda}
            y={cy - caixaMoldura / 2 + encaixe.topo}
            width={encaixe.ladoImagem}
            height={encaixe.ladoImagem}
            preserveAspectRatio="xMidYMid slice"
            clipPath={encaixe.semRecorte ? undefined : `url(#${id}-avatar)`}
          />
        </>
      ) : (
        <>
          <Circle cx={cx} cy={cy} r={raio} fill={corValida(dados.avatarCor)} />
          <SvgText
            x={cx}
            y={cy + raio * 0.3}
            fontSize={raio * 0.77}
            fontWeight="800"
            fill="#FFFFFF"
            textAnchor="middle"
          >
            {iniciaisPerfil(dados.nomePerfil)}
          </SvgText>
        </>
      )}
      <SvgImage href={bordaUri}
        x={cx - caixaMoldura / 2}
        y={cy - caixaMoldura / 2}
        width={caixaMoldura} height={caixaMoldura}
        preserveAspectRatio="xMidYMid meet" />
    </G>
  );
}

function ArteBannerCartao({
  ctx,
  cx,
  cy,
  raio,
}: {
  ctx: ContextoCartao;
  cx: number;
  cy: number;
  raio: number;
}) {
  const { dados, id, paletaBanner } = ctx;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={raio + 10} fill="#FFFFFF" />
      <Circle cx={cx} cy={cy} r={raio} fill={paletaBanner.fundoArte} />
      {dados.bannerImagem ? (
        (() => {
          const encaixe = encaixeBanner(
            raio * 2,
            !!dados.bannerSincronizada,
            ctx.geometria,
          );
          return (
            <SvgImage
              href={dados.bannerImagem}
              x={cx - raio + encaixe.deslocamento}
              y={cy - raio + encaixe.deslocamento}
              width={encaixe.ladoImagem}
              height={encaixe.ladoImagem}
              preserveAspectRatio="xMidYMid slice"
              clipPath={encaixe.semRecorte ? undefined : `url(#${id}-banner)`}
            />
          );
        })()
      ) : (
        <SvgText
          x={cx}
          y={cy + raio * 0.23}
          fontSize={raio * 0.66}
          fontWeight="900"
          fill={DOURADO}
          textAnchor="middle"
        >
          ★
        </SvgText>
      )}
      <Circle
        cx={cx}
        cy={cy}
        r={raio + 4}
        fill="none"
        stroke={paletaBanner.bordaArte}
        strokeWidth={7}
      />
    </G>
  );
}

function PilulaNivel({
  ctx,
  x,
  y,
  centralizada = false,
}: {
  ctx: ContextoCartao;
  x: number;
  y: number;
  centralizada?: boolean;
}) {
  const largura = Math.min(620, 88 + ctx.rotuloNivel.length * 15);
  const esquerda = centralizada ? x - largura / 2 : x;
  return (
    <G>
      <Rect x={esquerda} y={y} width={largura} height={58} rx={29} fill={DOURADO} />
      <Path
        d={`M${esquerda + 41} ${y + 16} l4.2 8.6 9.5 1.4 -6.9 6.7 1.6 9.4 -8.4 -4.5 -8.4 4.5 1.6 -9.4 -6.9 -6.7 9.5 -1.4 Z`}
        fill={SOBRE_DOURADO}
      />
      <SvgText
        x={esquerda + 63}
        y={y + 38}
        fontSize={27}
        fontWeight="800"
        fill={SOBRE_DOURADO}
      >
        {ctx.rotuloNivel}
      </SvgText>
    </G>
  );
}

function BarraXpCartao({
  ctx,
  x,
  y,
  largura,
  corTrilha,
}: {
  ctx: ContextoCartao;
  x: number;
  y: number;
  largura: number;
  corTrilha?: string;
}) {
  const { dados } = ctx;
  const fundoTrilha =
    corTrilha ?? dados.cores.fundoInput ?? dados.cores.bordaSuave;
  return (
    <G>
      <Rect x={x} y={y} width={largura} height={26} rx={13} fill={fundoTrilha} />
      {ctx.fracao > 0 ? (
        <Rect
          x={x}
          y={y}
          width={Math.max(26, largura * ctx.fracao)}
          height={26}
          rx={13}
          fill={DOURADO}
        />
      ) : null}
    </G>
  );
}

function DefsCartao({
  ctx,
  avatar,
  banner,
  destaques,
}: {
  ctx: ContextoCartao;
  avatar: { cx: number; cy: number; raio: number };
  banner: { cx: number; cy: number; raio: number };
  destaques?: { centros: number[]; topo: number; tamanho: number };
}) {
  const { id } = ctx;
  return (
    <Defs>
      <ClipPath id={`${id}-cartao`}>
        <Rect x={56} y={48} width={968} height={1254} rx={64} />
      </ClipPath>
      <ClipPath id={`${id}-avatar`}>
        <Circle cx={avatar.cx} cy={avatar.cy} r={avatar.raio} />
      </ClipPath>
      <ClipPath id={`${id}-banner`}>
        <Circle cx={banner.cx} cy={banner.cy} r={banner.raio} />
      </ClipPath>
      {destaques
        ? ctx.destaques.map((_, i) => (
            <ClipPath key={i} id={`${id}-destaque${i}`}>
              <Circle
                cx={destaques.centros[i]}
                cy={destaques.topo + destaques.tamanho / 2}
                r={(destaques.tamanho * ctx.geometria.fracaoAbertura) / 2}
              />
            </ClipPath>
          ))
        : null}
    </Defs>
  );
}

function MolduraCartao({
  ctx,
  children,
}: {
  ctx: ContextoCartao;
  children: React.ReactNode;
}) {
  const { dados } = ctx;
  return (
    <G>
      <Rect x={0} y={0} width={LARGURA} height={ALTURA} fill={dados.escuro ? "#0B0F14" : "#EFF1F4"} />
      <Rect x={64} y={60} width={968} height={1254} rx={64} fill="#000000" opacity={0.08} />
      <G clipPath={`url(#${ctx.id}-cartao)`}>{children}</G>
      <Rect
        x={56}
        y={48}
        width={968}
        height={1254}
        rx={64}
        fill="none"
        stroke={dados.cores.bordaSuave}
        strokeWidth={2}
      />
    </G>
  );
}

// ----------------------------------------------------------------
// Cards de perfil refeitos a partir das referencias aprovadas:
// paisagem 1620x1080 (3:2), mesma leitura nos seis desenhos --
// foto com a moldura do nivel a esquerda, @/nivel/XP a direita,
// tres destaques em chips de tamanho padrao e rodape com logo
// oficial + QR com a logo no centro. So o cenario e a paleta
// mudam entre os estilos, como nas referencias.

type PaletaCartao = {
  fundoDe: string;
  fundoAte: string;
  texto: string;
  secundario: string;
  chip: string;
  chipBorda: string;
  trilha: string;
  escuro: boolean;
};

const PALETAS_CARTAO: Record<EstiloCartaoPerfil, PaletaCartao> = {
  mapa: {
    fundoDe: "#0C2D57", fundoAte: "#050F22", texto: "#FFFFFF",
    secundario: "#B9CCE2", chip: "rgba(9,32,61,.78)",
    chipBorda: "rgba(255,255,255,.16)", trilha: "rgba(255,255,255,.24)",
    escuro: true,
  },
  rio: {
    fundoDe: "#EAF7FF", fundoAte: "#B9E2F6", texto: "#12283A",
    secundario: "#47657C", chip: "rgba(255,255,255,.92)",
    chipBorda: "rgba(18,40,58,.10)", trilha: "rgba(18,40,58,.14)",
    escuro: false,
  },
  classico: {
    fundoDe: "#FFFFFF", fundoAte: "#FFF3D9", texto: "#17202A",
    secundario: "#5A6572", chip: "#FFFFFF",
    chipBorda: "rgba(180,130,0,.28)", trilha: "rgba(23,32,42,.12)",
    escuro: false,
  },
  noite: {
    fundoDe: "#16233C", fundoAte: "#060B16", texto: "#FFFFFF",
    secundario: "#AFC0D8", chip: "rgba(255,255,255,.08)",
    chipBorda: "rgba(255,255,255,.15)", trilha: "rgba(255,255,255,.22)",
    escuro: true,
  },
  medalha: {
    fundoDe: "#FFF9EA", fundoAte: "#FFE3A8", texto: "#2B2108",
    secundario: "#7A6428", chip: "rgba(255,255,255,.82)",
    chipBorda: "rgba(180,130,0,.35)", trilha: "rgba(43,33,8,.14)",
    escuro: false,
  },
  rota: {
    fundoDe: "#FFFFFF", fundoAte: "#EAF4EE", texto: "#17202A",
    secundario: "#526173", chip: "#FFFFFF",
    chipBorda: "rgba(20,99,76,.22)", trilha: "rgba(23,32,42,.12)",
    escuro: false,
  },
};

// Geometria fixa do card: todo estilo usa os mesmos encaixes,
// entao foto, destaques e QR nunca mudam de tamanho entre eles.
const AVATAR_CX = 268;
const AVATAR_CY = 292;
// Raio do disco visivel: a caixa da moldura continua com o
// tamanho de antes (397) e o disco mede 450/768 dela (v6).
const AVATAR_RAIO = (397 * GEOMETRIA_MOLDURA.abertura) / 2;
const CHIP_LARGURA = 452;
const CHIP_ALTURA = 196;
const CHIP_TOPO = 620;
const CHIP_GAP = 36;
const INSIGNIA_TAMANHO = 176;

function esquerdaChip(indice: number, quantidade: number): number {
  const total = quantidade * CHIP_LARGURA + (quantidade - 1) * CHIP_GAP;
  return (PERFIL_LARGURA - total) / 2 + indice * (CHIP_LARGURA + CHIP_GAP);
}

function DefsCartaoPerfil({
  ctx,
  paleta,
}: {
  ctx: ContextoCartao;
  paleta: PaletaCartao;
}) {
  const { id } = ctx;
  const quantidade = ctx.destaques.length;
  return (
    <Defs>
      <LinearGradient id={`${id}-fundo`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={paleta.fundoDe} />
        <Stop offset="1" stopColor={paleta.fundoAte} />
      </LinearGradient>
      <RadialGradient id={`${id}-brilho`} cx="0.5" cy="0.5" r="0.5">
        <Stop offset="0" stopColor="#FFE9A8" stopOpacity="0.95" />
        <Stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
      </RadialGradient>
      <ClipPath id={`${id}-avatar`}>
        <Circle cx={AVATAR_CX} cy={AVATAR_CY} r={AVATAR_RAIO} />
      </ClipPath>
      <ClipPath id={`${id}-banner`}>
        <Circle cx={1392} cy={292} r={148} />
      </ClipPath>
      {ctx.destaques.map((_, i) => (
        <ClipPath key={i} id={`${id}-destaque${i}`}>
          <Circle
            cx={esquerdaChip(i, quantidade) + 14 + INSIGNIA_TAMANHO / 2}
            cy={CHIP_TOPO + 10 + INSIGNIA_TAMANHO / 2}
            r={(INSIGNIA_TAMANHO * ctx.geometria.fracaoAbertura) / 2}
          />
        </ClipPath>
      ))}
    </Defs>
  );
}

// Cenarios desenhados em vetor (nada de imagem borrada): ruas e
// rota no mapa, Cristo e ondas no Rio, onibus detalhado a noite,
// confetes na medalha e a coluna de modais na rota.
function CenarioCartao({
  ctx,
  estilo,
}: {
  ctx: ContextoCartao;
  estilo: EstiloCartaoPerfil;
}) {
  const { id, paletaBanner } = ctx;
  if (estilo === "mapa") {
    return (
      <G>
        <Path d="M-40 760 C360 640 620 860 980 720 S1460 560 1660 640 L1660 1120 L-40 1120 Z" fill="#0A2A52" opacity={0.75} />
        {[
          "M-20 180 L560 60 L1120 220 L1640 90",
          "M120 -20 L300 520 L180 1100",
          "M620 -20 L760 430 L640 1100",
          "M1120 -20 L1040 520 L1240 1100",
          "M-20 560 L520 470 L1080 610 L1640 500",
          "M-20 920 L620 840 L1640 960",
        ].map((d) => (
          <Path key={d} d={d} fill="none" stroke="#2A639B" strokeWidth={7} opacity={0.4} />
        ))}
        <Path d="M1010 356 C1160 330 1240 340 1320 292 S1400 250 1432 218" fill="none" stroke={DOURADO} strokeWidth={9} strokeDasharray="2 24" strokeLinecap="round" />
        <Circle cx={1240} cy={336} r={17} fill="#0C2D57" stroke={DOURADO} strokeWidth={8} />
        <Circle cx={1080} cy={348} r={14} fill="#0C2D57" stroke={DOURADO} strokeWidth={7} />
        <Path d="M1432 268 L1388 196 A52 52 0 1 1 1476 196 Z" fill={DOURADO} />
        <Circle cx={1432} cy={188} r={21} fill="#0C2D57" />
        <Path d="M0 1080 L0 1006 L90 1006 L90 962 L170 962 L170 1018 L270 1018 L270 946 L350 946 L350 1024 L470 1024 L470 976 L560 976 L560 1080 Z" fill="#030B18" opacity={0.55} />
        <Path d="M980 1080 C1180 990 1420 1010 1620 940 L1620 1080 Z" fill={DOURADO} opacity={0.92} />
      </G>
    );
  }
  if (estilo === "rio") {
    return (
      <G>
        <Circle cx={1470} cy={128} r={64} fill="#FFFFFF" opacity={0.85} />
        {[[1080, 120], [1240, 88], [760, 96]].map(([cx, cy]) => (
          <G key={cx} fill="#FFFFFF" opacity={0.9}>
            <Ellipse cx={cx} cy={cy} rx={92} ry={34} />
            <Ellipse cx={cx + 58} cy={cy + 12} rx={70} ry={27} />
          </G>
        ))}
        <Path d="M820 620 L1120 380 L1330 540 L1480 420 L1620 540 L1620 760 L820 760 Z" fill="#7DB8D9" opacity={0.65} />
        <Path d="M1080 700 L1400 470 L1620 620 L1620 820 L1080 820 Z" fill="#2E7CA6" opacity={0.8} />
        {/* Cristo sobre o morro, a direita, sem encostar no texto. */}
        <G fill="#17557E">
          <Circle cx={1406} cy={300} r={17} />
          <Path d="M1392 322 L1420 322 L1430 452 L1382 452 Z" />
          <Rect x={1326} y={338} width={160} height={21} rx={10} />
          <Rect x={1378} y={452} width={56} height={34} rx={5} />
        </G>
        <Path d="M0 1080 L0 1018 Q360 962 760 1018 T1620 1002 L1620 1080 Z" fill="#2E86AB" opacity={0.9} />
        <Path d="M0 1080 L0 1052 Q420 1006 900 1050 T1620 1040 L1620 1080 Z" fill={DOURADO} />
      </G>
    );
  }
  if (estilo === "classico") {
    return (
      <G>
        <Path d="M1620 0 L1620 330 C1420 210 1300 110 1240 0 Z" fill={DOURADO} />
        <Path d="M1620 0 L1620 210 C1480 130 1400 64 1360 0 Z" fill="#FFD54F" />
        <Path d="M0 1080 L0 952 C130 1022 250 1062 380 1080 Z" fill={DOURADO} />
        <Path d="M0 1080 L0 1010 C90 1046 180 1070 270 1080 Z" fill="#FFD54F" />
        <Circle cx={AVATAR_CX} cy={AVATAR_CY} r={222} fill={paletaBanner.fundo} opacity={0.55} />
        <ArteBannerCartao ctx={ctx} cx={1392} cy={292} raio={148} />
      </G>
    );
  }
  if (estilo === "noite") {
    return (
      <G>
        {[[120, 90], [420, 60], [760, 110], [980, 64], [1240, 96], [1520, 70], [620, 170], [90, 300]].map(([cx, cy]) => (
          <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={5} fill="#FFFFFF" opacity={0.75} />
        ))}
        <Circle cx={1518} cy={128} r={46} fill="#F4F7FF" opacity={0.92} />
        <Circle cx={1498} cy={116} r={40} fill="#16233C" opacity={0.9} />
        <Path d="M0 1080 L0 990 L140 990 L140 930 L260 930 L260 1002 L420 1002 L420 950 L560 950 L560 1080 Z" fill="#040910" opacity={0.6} />
        {/* Onibus a noite, de frente tres quartos, com farois. */}
        <Ellipse cx={1290} cy={520} rx={330} ry={52} fill={`url(#${id}-brilho)`} opacity={0.55} />
        <Rect x={1064} y={196} width={472} height={292} rx={52} fill="#F5B301" />
        <Rect x={1064} y={196} width={472} height={292} rx={52} fill="none" stroke="#B97E00" strokeWidth={5} />
        <Rect x={1102} y={238} width={396} height={128} rx={30} fill="#16283F" />
        <Path d="M1130 366 L1260 238 L1330 238 L1200 366 Z" fill="#FFFFFF" opacity={0.16} />
        <Rect x={1268} y={206} width={118} height={34} rx={8} fill="#2B2108" />
        <SvgText x={1327} y={231} fontSize={25} fontWeight="900" fill={DOURADO} textAnchor="middle">RIO</SvgText>
        <Rect x={1102} y={392} width={396} height={18} rx={9} fill="#B97E00" opacity={0.65} />
        <Circle cx={1148} cy={448} r={27} fill="#FFF3C4" stroke="#B97E00" strokeWidth={5} />
        <Circle cx={1452} cy={448} r={27} fill="#FFF3C4" stroke="#B97E00" strokeWidth={5} />
        <Circle cx={1148} cy={448} r={62} fill={`url(#${id}-brilho)`} />
        <Circle cx={1452} cy={448} r={62} fill={`url(#${id}-brilho)`} />
        <Circle cx={1160} cy={500} r={42} fill="#10151D" stroke="#3A4656" strokeWidth={9} />
        <Circle cx={1440} cy={500} r={42} fill="#10151D" stroke="#3A4656" strokeWidth={9} />
        <Line x1={1090} y1={552} x2={1620} y2={552} stroke={DOURADO} strokeWidth={7} strokeDasharray="46 30" opacity={0.7} />
      </G>
    );
  }
  if (estilo === "medalha") {
    const confetes: [number, number, string, number][] = [
      [620, 92, "#F5B301", 24], [820, 150, "#14634C", -18],
      [1040, 84, "#E4572E", 32], [1260, 150, "#2E86AB", -26],
      [1460, 96, "#F5B301", 14], [700, 500, "#2E86AB", 20],
      [1500, 470, "#E4572E", -30], [1180, 520, "#14634C", 26],
    ];
    return (
      <G>
        <Circle cx={AVATAR_CX} cy={AVATAR_CY} r={238} fill={`url(#${id}-brilho)`} />
        <Circle cx={AVATAR_CX} cy={AVATAR_CY} r={216} fill="#FFE29A" opacity={0.65} />
        {confetes.map(([x, y, cor, angulo]) => (
          <Rect key={`${x}-${y}`} x={x} y={y} width={34} height={13} rx={6} fill={cor} opacity={0.85}
            transform={`rotate(${angulo} ${x + 17} ${y + 6})`} />
        ))}
        <Path d="M0 1080 L0 1008 Q420 944 860 1006 T1620 992 L1620 1080 Z" fill="#FFD66B" />
        <Path d="M0 1080 L0 1048 Q480 1000 980 1044 T1620 1036 L1620 1080 Z" fill="#F5B301" opacity={0.85} />
      </G>
    );
  }
  // rota
  return (
    <G>
      <Path d="M0 0 L430 0 C300 150 150 260 0 330 Z" fill={DOURADO} />
      <Path d="M0 1080 L0 1024 Q420 968 880 1020 T1620 1010 L1620 1080 Z" fill="#D9EADF" />
      <Path d="M1120 1080 L1360 940 L1500 1010 L1620 950 L1620 1080 Z" fill="#B9D6C4" opacity={0.9} />
      <Line x1={1496} y1={86} x2={1496} y2={572} stroke={DOURADO} strokeWidth={7} strokeDasharray="2 20" strokeLinecap="round" opacity={0.8} />
      {MODAIS_CARTAO.map((modal, i) => (
        <IconeModalCartao key={modal.id} modal={modal} cx={1496} cy={110 + i * 88} raio={42} escuro={false} />
      ))}
    </G>
  );
}

// Destaques encaixados: chip de tamanho padrao, insignia e
// contorno na mesma caixa (geometria v6, igual a grade e a
// moldura de avatar) e nome ao lado, nunca embaixo estourando
// o chip.
function DestaquesChips({
  ctx,
  paleta,
}: {
  ctx: ContextoCartao;
  paleta: PaletaCartao;
}) {
  const { id } = ctx;
  if (ctx.destaques.length === 0) {
    return (
      <G>
        <Rect x={104} y={CHIP_TOPO + 10} width={1412} height={CHIP_ALTURA} rx={36} fill="#000000" opacity={0.1} />
        <Rect x={96} y={CHIP_TOPO} width={1428} height={CHIP_ALTURA} rx={36} fill={paleta.chip} stroke={paleta.chipBorda} strokeWidth={2} />
        <SvgText x={810} y={CHIP_TOPO + 58} fontSize={36} fontWeight="900" fill={paleta.texto} textAnchor="middle">
          Começando a jornada pelo Rio
        </SvgText>
        <FileiraModais
          cy={CHIP_TOPO + 112}
          raio={36}
          escuro={paleta.escuro}
          corRotulo={paleta.secundario}
          centros={MODAIS_CARTAO.map((_, i) => 330 + i * 192)}
        />
      </G>
    );
  }
  const quantidade = ctx.destaques.length;
  return (
    <G>
      {ctx.destaques.map((destaque, i) => {
        const x = esquerdaChip(i, quantidade);
        const badgeX = x + 14;
        const badgeY = CHIP_TOPO + 10;
        const encaixe = encaixeCirculoMoldura(
          INSIGNIA_TAMANHO,
          !!destaque.imagemSincronizada,
          ctx.geometria,
        );
        const lado = encaixe.diametro;
        const palavras = truncar(destaque.nome, 34).split(" ");
        const linhas =
          destaque.nome.length <= 13 || palavras.length === 1
            ? [truncar(destaque.nome, 17)]
            : [
                palavras.slice(0, Math.ceil(palavras.length / 2)).join(" "),
                palavras.slice(Math.ceil(palavras.length / 2)).join(" "),
              ];
        const nomeX = x + 202;
        const nomeY = CHIP_TOPO + (linhas.length === 1 ? 92 : 78);
        return (
          <G key={`${destaque.nome}-${i}`}>
            <Rect x={x} y={CHIP_TOPO + 10} width={CHIP_LARGURA} height={CHIP_ALTURA} rx={36} fill="#000000" opacity={0.12} />
            <Rect x={x} y={CHIP_TOPO} width={CHIP_LARGURA} height={CHIP_ALTURA} rx={36} fill={paleta.chip} stroke={paleta.chipBorda} strokeWidth={2} />
            <Circle cx={badgeX + INSIGNIA_TAMANHO / 2} cy={badgeY + INSIGNIA_TAMANHO / 2} r={lado / 2} fill={ctx.paletaBanner.fundo} />
            <SvgText x={badgeX + INSIGNIA_TAMANHO / 2} y={badgeY + INSIGNIA_TAMANHO / 2 + 22} fontSize={64} fontWeight="900" fill={DOURADO} textAnchor="middle">
              ★
            </SvgText>
            {destaque.imagem ? (
              <SvgImage
                href={destaque.imagem}
                x={badgeX + encaixe.esquerda}
                y={badgeY + encaixe.topo}
                width={encaixe.ladoImagem}
                height={encaixe.ladoImagem}
                preserveAspectRatio="xMidYMid slice"
                clipPath={encaixe.semRecorte ? undefined : `url(#${id}-destaque${i})`}
              />
            ) : null}
            {destaque.contorno ? (
              <SvgImage
                href={destaque.contorno}
                x={badgeX}
                y={badgeY}
                width={INSIGNIA_TAMANHO}
                height={INSIGNIA_TAMANHO}
                preserveAspectRatio="xMidYMid meet"
              />
            ) : (
              <Circle cx={badgeX + INSIGNIA_TAMANHO / 2} cy={badgeY + INSIGNIA_TAMANHO / 2} r={lado / 2 + 7} fill="none" stroke={DOURADO} strokeWidth={8} />
            )}
            {linhas.map((linha, j) => (
              <SvgText key={linha} x={nomeX} y={nomeY + j * 44} fontSize={34} fontWeight="800" fill={paleta.texto}>
                {linha}
              </SvgText>
            ))}
            {destaque.xp ? (
              <SvgText x={nomeX} y={nomeY + linhas.length * 44 + 8} fontSize={28} fontWeight="700" fill={paleta.secundario}>
                {`+${destaque.xp} XP`}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </G>
  );
}

function DesenhoCartaoPerfil({
  dados,
  estilo,
  id,
}: {
  dados: DadosPerfilCompartilhavel;
  estilo: EstiloCartaoPerfil;
  id: string;
}) {
  const geometria = useGeometriaPadraoPrateleira();
  const ctx = contextoCartao(dados, id, geometria);
  const paleta = PALETAS_CARTAO[estilo];
  // Fundo do estilo vindo do catalogo v6 do site, nos codigos
  // publicados (fundo-card-mapa-escuro, -rio-claro, -classico,
  // -onibus-noite, -medalha, -rota-rio); sem ele sincronizado,
  // vale o cenario desenhado no app, reserva local do estilo.
  const fundoSite = useImagemPrateleira(codigoFundoCard(estilo), undefined);
  const { nomeExibido } = ctx;
  const fonteNome =
    nomeExibido.length <= 14 ? 68 : nomeExibido.length <= 20 ? 58 : nomeExibido.length <= 27 ? 48 : 40;
  return (
    <G>
      <DefsCartaoPerfil ctx={ctx} paleta={paleta} />
      <Rect x={0} y={0} width={PERFIL_LARGURA} height={PERFIL_ALTURA} fill={`url(#${id}-fundo)`} />
      {fundoSite ? (
        <>
          <SvgImage
            href={fundoSite}
            x={0}
            y={0}
            width={PERFIL_LARGURA}
            height={PERFIL_ALTURA}
            preserveAspectRatio="xMidYMid slice"
          />
          {/* No classico a arte do banner faz parte do conteudo,
              nao do fundo: continua aparecendo sobre o fundo do site. */}
          {estilo === "classico" ? (
            <ArteBannerCartao ctx={ctx} cx={1392} cy={292} raio={148} />
          ) : null}
        </>
      ) : (
        <CenarioCartao ctx={ctx} estilo={estilo} />
      )}
      <AvatarCartao ctx={ctx} cx={AVATAR_CX} cy={AVATAR_CY} raio={AVATAR_RAIO} />
      <SvgText x={510} y={212} fontSize={fonteNome} fontWeight="900" fill={paleta.texto}>
        {nomeExibido}
      </SvgText>
      <SvgText x={513} y={262} fontSize={32} fill={paleta.secundario}>
        {dados.nomePerfil ? "Seu perfil no NoPonto" : dados.tituloNivel}
      </SvgText>
      <PilulaNivel ctx={ctx} x={510} y={288} />
      <SvgText x={510} y={458} fontSize={96} fontWeight="900" fill={paleta.texto}>
        {`${dados.xp} XP`}
      </SvgText>
      <Rect x={928} y={394} width={272} height={58} rx={29} fill={paleta.chip} stroke={paleta.chipBorda} strokeWidth={2} />
      <SvgText x={1064} y={432} fontSize={29} fontWeight="800" fill={paleta.texto} textAnchor="middle">
        {dados.totalConquistas === 1
          ? "★ 1 conquista"
          : `★ ${dados.totalConquistas} conquistas`}
      </SvgText>
      <BarraXpCartao ctx={ctx} x={513} y={486} largura={820} corTrilha={paleta.trilha} />
      {dados.textoProximoNivel ? (
        <SvgText x={513} y={562} fontSize={30} fill={paleta.secundario}>
          {truncar(dados.textoProximoNivel, 58)}
        </SvgText>
      ) : null}
      <DestaquesChips ctx={ctx} paleta={paleta} />
      {/* Rodape: logo oficial, link e QR com a logo no centro. */}
      <LogoNoPonto cx={142} cy={934} raio={45} />
      <SvgText x={206} y={952} fontSize={50} fontWeight="900" fill={paleta.texto}>
        NoPonto
      </SvgText>
      <SvgText x={208} y={994} fontSize={25} fontWeight="700" fill={paleta.secundario}>
        {ctx.linkCurto}
      </SvgText>
      <SvgText x={1378} y={922} fontSize={29} fontWeight="800" fill={paleta.texto} textAnchor="end">
        Aponte a câmera
      </SvgText>
      <SvgText x={1378} y={960} fontSize={29} fill={paleta.secundario} textAnchor="end">
        e conheça o NoPonto
      </SvgText>
      <QrNoPonto x={1408} y={858} tamanho={172} />
    </G>
  );
}

// O SVG de rasterizacao fica montado fora da tela (tamanho real,
// posicao negativa): display:none ou tamanho zero fariam o
// toDataURL voltar vazio. As artes sao as mesmas ja exibidas no
// perfil (banner, avatar e destaque), entao ja estao decodificadas
// quando a pessoa toca em compartilhar; atras de cada imagem vai
// um fundo colorido, para um eventual atraso de decodificacao nao
// virar buraco branco.
export function CartaoPerfilCompartilhavel({
  dados,
  svgRef,
  estilo = "classico",
}: {
  dados: DadosPerfilCompartilhavel;
  svgRef: { current: any };
  estilo?: EstiloCartaoPerfil;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -2200, top: 0, width: 540, height: 360 }}
    >
      <Svg ref={svgRef} width={540} height={360} viewBox={`0 0 ${PERFIL_LARGURA} ${PERFIL_ALTURA}`}>
        <DesenhoCartaoPerfil dados={dados} estilo={estilo} id="compartilhar" />
      </Svg>
    </View>
  );
}

// Previa visivel do mesmo desenho, para escolher o estilo antes
// de compartilhar: e o SVG de verdade em tamanho menor, nao uma
// aproximacao em componentes nativos que divergiria do PNG.
export function PreviaCartaoPerfil({
  dados,
  estilo,
  largura,
}: {
  dados: DadosPerfilCompartilhavel;
  estilo: EstiloCartaoPerfil;
  largura: number;
}) {
  const rotulo =
    ESTILOS_CARTAO_PERFIL.find((e) => e.id === estilo)?.rotulo ?? estilo;
  return (
    <View
      accessible
      accessibilityLabel={`Prévia do card ${rotulo} de ${dados.nomePerfil ? `@${dados.nomePerfil}` : "seu perfil"}`}
      style={{
        width: largura,
        height: (largura * PERFIL_ALTURA) / PERFIL_LARGURA,
        borderRadius: Math.max(10, largura * 0.045),
        overflow: "hidden",
        borderWidth: 1,
        borderColor: "rgba(127,127,127,.35)",
      }}
    >
      <Svg
        width={largura}
        height={(largura * PERFIL_ALTURA) / PERFIL_LARGURA}
        viewBox={`0 0 ${PERFIL_LARGURA} ${PERFIL_ALTURA}`}
      >
        <DesenhoCartaoPerfil dados={dados} estilo={estilo} id={`previa-${estilo}`} />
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

async function gerarPngBase64(
  svgRef: { current: any },
  largura = LARGURA,
  altura = ALTURA,
): Promise<string> {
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
        { width: largura, height: altura },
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
  largura,
  altura,
}: {
  message: string;
  title: string;
  svgRef: { current: any };
  largura?: number;
  altura?: number;
}): Promise<ResultadoCompartilharPerfil> {
  let uriImagem: string | null = null;
  let imagemFalhou = false;
  try {
    uriImagem = await gravarPngNoCache(
      await gerarPngBase64(svgRef, largura, altura),
    );
  } catch {
    imagemFalhou = true;
  }

  // Android: a imagem vai pelo expo-sharing, que anexa o PNG de
  // verdade (content URI + permissao de leitura). Ele nao aceita
  // texto acompanhando a imagem, entao a mensagem com o link so
  // vai no iOS e no fallback sem imagem; no Android o QR e o
  // link desenhados no card fazem esse papel.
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
    largura: PERFIL_LARGURA,
    altura: PERFIL_ALTURA,
  });
}


// Compartilhar o proprio NoPonto, tambem com imagem: logo oficial
// colorida, frase breve, os seis modais com icone (circulo fraco +
// icone escuro da mesma cor) e QR + link do site desenhados. O
// link tambem vai como texto na mensagem abaixo; no Android o
// expo-sharing nao leva texto junto da imagem (ver o cabecalho do
// arquivo), entao o QR e o link na arte cobrem esse caminho.
export const MENSAGEM_COMPARTILHAR_NOPONTO =
  "Uso o NoPonto para saber onde está meu transporte no Rio: " +
  "ônibus, BRT, VLT, trem, metrô e barcas, com Radar de espera. " +
  `Vale conhecer! ${LINK_NOPONTO}`;

export type DadosNoPontoCompartilhavel = {
  escuro: boolean;
  cores: DadosPerfilCompartilhavel["cores"];
};

function DesenhoCartaoNoPonto({ dados }: { dados: DadosNoPontoCompartilhavel }) {
  const { cores, escuro } = dados;
  const fundoTopo = escuro ? "#17212D" : "#FFF3CF";
  const linkCurto = LINK_NOPONTO.replace(/^https:\/\//, "").replace(/\/$/, "");
  const ctx: ContextoCartao = {
    dados: {
      nomePerfil: "",
      nivel: 0,
      tituloNivel: "",
      xp: 0,
      fracaoNivel: 0,
      totalConquistas: 0,
      destaques: [],
      escuro,
      cores,
    },
    id: "noponto",
    geometria: GEOMETRIA_PADRAO_V6,
    paletaBanner: resolverCorBannerPerfil(undefined).claro,
    nomeExibido: "",
    rotuloNivel: "",
    imagemAvatar: null,
    destaques: [],
    fracao: 0,
    linkCurto,
  };
  return (
      <G>
        <Defs>
          <ClipPath id="noponto-cartao">
            <Rect x={56} y={48} width={968} height={1254} rx={64} />
          </ClipPath>
        </Defs>
        <MolduraCartao ctx={ctx}>
          <Rect x={56} y={48} width={968} height={1254} fill={cores.fundoCard} />
          <Rect x={56} y={48} width={968} height={500} fill={fundoTopo} />
          <Circle cx={130} cy={30} r={300} fill={escuro ? "rgba(255,193,7,.13)" : "rgba(255,193,7,.38)"} />
          <Path d="M56 488 Q420 576 1024 466 L1024 548 L56 548 Z" fill={fundoTopo} />
          {/* Logo oficial colorida sobre o disco escuro. */}
          <LogoNoPonto cx={540} cy={238} raio={132} />
          <SvgText x={540} y={472} fontSize={104} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
            NoPonto
          </SvgText>
          <SvgText x={540} y={622} fontSize={47} fontWeight="800" fill={cores.textoPrimario} textAnchor="middle">
            Onde está seu transporte no Rio,
          </SvgText>
          <SvgText x={540} y={684} fontSize={47} fontWeight="800" fill={cores.textoPrimario} textAnchor="middle">
            sem perder o ponto.
          </SvgText>
          <SvgText x={540} y={752} fontSize={33} fill={cores.textoSecundario} textAnchor="middle">
            Mapa ao vivo, horários e Radar de espera
          </SvgText>
          {/* Os seis modais com icone, nao bolinha solta. */}
          <Line x1={165} y1={855} x2={915} y2={855} stroke={cores.bordaSuave} strokeWidth={6} strokeDasharray="2 18" strokeLinecap="round" />
          <FileiraModais cy={855} raio={54} escuro={escuro} corRotulo={cores.textoSecundario} />
          {/* QR do site com o link escrito ao lado. */}
          <Line x1={96} y1={1002} x2={984} y2={1002} stroke={cores.bordaSuave} strokeWidth={3} />
          <QrNoPonto x={110} y={1032} tamanho={232} />
          <SvgText x={392} y={1112} fontSize={40} fontWeight="900" fill={cores.textoPrimario}>
            Aponte a câmera
          </SvgText>
          <SvgText x={392} y={1166} fontSize={40} fontWeight="900" fill={cores.textoPrimario}>
            e conheça o NoPonto
          </SvgText>
          <SvgText x={392} y={1228} fontSize={27} fontWeight="700" fill={cores.textoSecundario}>
            {linkCurto}
          </SvgText>
        </MolduraCartao>
      </G>
  );
}

export function CartaoNoPontoCompartilhavel({ dados, svgRef }: {
  dados: DadosNoPontoCompartilhavel; svgRef: { current: any };
}) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -2200, top: 0, width: 360, height: 450 }}>
      <Svg ref={svgRef} width={360} height={450} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <DesenhoCartaoNoPonto dados={dados} />
      </Svg>
    </View>
  );
}

export function PreviaCartaoNoPonto({ dados, largura }: {
  dados: DadosNoPontoCompartilhavel; largura: number;
}) {
  return (
    <View accessible accessibilityLabel="Prévia da imagem de compartilhar o NoPonto"
      style={{ width: largura, height: (largura * ALTURA) / LARGURA }}>
      <Svg width={largura} height={(largura * ALTURA) / LARGURA} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <DesenhoCartaoNoPonto dados={dados} />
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
