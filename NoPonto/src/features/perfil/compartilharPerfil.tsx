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
import { imagemBordaPerfil, useColecaoBordaPerfil } from "./bordasPerfil";
import { AVATAR_OPCAO_IMAGENS } from "@/src/components/avatarOpcoesImagens";
import { iniciaisPerfil } from "./perfilLocal";
import {
  resolverCorBannerPerfil,
  type CorBannerPerfilId,
} from "./ConteudoPerfil";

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

// ----------------------------------------------------------------
// QR code do site, sem dependencia nova: nao ha biblioteca de QR
// no package.json, entao a matriz de modulos foi gerada uma vez,
// localmente, para LINK_NOPONTO (correcao de erro M, 29x29) e
// fica embutida aqui como dados. Se o link mudar, a matriz precisa
// ser regerada -- ela nao e calculada em tempo de execucao.
const QR_MODULOS = [
  "11111110001011001011101111111",
  "10000010101001111100001000001",
  "10111010000010001001101011101",
  "10111010111011100101001011101",
  "10111010010000101111001011101",
  "10000010110110110010101000001",
  "11111110101010101010101111111",
  "00000000011100010001000000000",
  "11111011110111111100110101010",
  "01100100101011001001101110001",
  "10011111001001111000110110000",
  "00101000100100101010101111010",
  "11110010011111000100000001100",
  "10111100110111001111101110001",
  "10111011011000110010000111100",
  "11011101100000101010110010010",
  "01111011010011100100100001100",
  "11111101100100101001101110101",
  "10011011000011111000000000100",
  "10111101111000101001100110010",
  "10100010101001100101111110111",
  "00000000100100000010100011111",
  "11111110101000111111101011100",
  "10000010010010101011100010010",
  "10111010111111100110111110110",
  "10111010111100001111000101101",
  "10111010101001011100011111110",
  "10000010111110010010100111010",
  "11111110111001100101010111100",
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
  return (
    <G>
      <Rect x={x} y={y} width={tamanho} height={tamanho} rx={tamanho * 0.07} fill="#FFFFFF" />
      <G transform={`translate(${x + 4 * escala} ${y + 4 * escala}) scale(${escala})`}>
        <Path d={QR_CAMINHO} fill="#111315" />
      </G>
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
  imagemAvatar: string | null;
  destaques: DestaqueCompartilhavel[];
  fracao: number;
  linkCurto: string;
};

function contextoCartao(
  dados: DadosPerfilCompartilhavel,
  id: string,
): ContextoCartao {
  return {
    dados,
    id,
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
  anel = "#FFFFFF",
}: {
  ctx: ContextoCartao;
  cx: number;
  cy: number;
  raio: number;
  anel?: string;
}) {
  const { dados, id, imagemAvatar, paletaBanner } = ctx;
  const colecaoBorda = useColecaoBordaPerfil();
  return (
    <G>
      <Circle cx={cx} cy={cy} r={raio + 10} fill={anel} />
      {imagemAvatar ? (
        <>
          <Circle cx={cx} cy={cy} r={raio} fill={paletaBanner.fundo} />
          <SvgImage
            href={imagemAvatar}
            x={cx - raio}
            y={cy - raio}
            width={raio * 2}
            height={raio * 2}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${id}-avatar)`}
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
      <SvgImage href={imagemBordaPerfil(dados.nivel, colecaoBorda)}
        x={cx - raio * 1.34} y={cy - raio * 1.34} width={raio * 2.68} height={raio * 2.68}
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
        <SvgImage
          href={dados.bannerImagem}
          x={cx - raio}
          y={cy - raio}
          width={raio * 2}
          height={raio * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${id}-banner)`}
        />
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
  const largura = Math.min(460, 88 + ctx.rotuloNivel.length * 14);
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
}: {
  ctx: ContextoCartao;
  x: number;
  y: number;
  largura: number;
}) {
  const { dados } = ctx;
  const fundoTrilha = dados.cores.fundoInput ?? dados.cores.bordaSuave;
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

// Destaques com a insignia e o contorno de raridade, como no
// perfil; sem imagem, estrela dourada sobre a cor do banner.
function DestaquesCartao({
  ctx,
  centros,
  topo,
  tamanho,
  corNome,
}: {
  ctx: ContextoCartao;
  centros: number[];
  topo: number;
  tamanho: number;
  corNome: string;
}) {
  const { id, paletaBanner } = ctx;
  return (
    <G>
      {ctx.destaques.map((destaque, i) => {
        const cx = centros[i];
        const lado = tamanho * 0.644;
        const cy = topo + tamanho * 0.438;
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
            <Circle cx={cx} cy={cy} r={lado / 2} fill={paletaBanner.fundo} />
            <SvgText
              x={cx}
              y={cy + tamanho * 0.144}
              fontSize={tamanho * 0.384}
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
                clipPath={`url(#${id}-destaque${i})`}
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
                cy={cy}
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
                y={topo + tamanho + 42 + j * 42}
                fontSize={35}
                fill={corNome}
                textAnchor="middle"
              >
                {linha}
              </SvgText>
            ))}
          </G>
        );
      })}
    </G>
  );
}

function centrosDestaques(quantidade: number): number[] {
  return quantidade === 1 ? [540] : quantidade === 2 ? [360, 720] : [240, 540, 840];
}

function textoTotalConquistas(total: number): string {
  return total === 0
    ? "As primeiras conquistas estão a caminho."
    : total === 1
      ? "1 conquista desbloqueada até aqui."
      : `${total} conquistas desbloqueadas até aqui.`;
}

// Rodape com logo oficial colorida, nome e link em pilula.
function RodapeCartao({
  ctx,
  y,
  fundoPilula,
}: {
  ctx: ContextoCartao;
  y: number;
  fundoPilula: string;
}) {
  const { dados, linkCurto } = ctx;
  return (
    <G>
      <LogoNoPonto cx={129} cy={y + 37} raio={37} />
      <SvgText
        x={182}
        y={y + 52}
        fontSize={48}
        fontWeight="900"
        fill={dados.cores.textoPrimario}
      >
        NoPonto
      </SvgText>
      <Rect x={445} y={y + 4} width={535} height={66} rx={33} fill={fundoPilula} opacity={0.85} />
      <Circle
        cx={482}
        cy={y + 37}
        r={12}
        fill="none"
        stroke={dados.cores.textoPrimario}
        strokeWidth={3}
      />
      <Path
        d={`M470 ${y + 37} H494 M482 ${y + 25} C474 ${y + 34} 474 ${y + 40} 482 ${y + 49} C490 ${y + 40} 490 ${y + 34} 482 ${y + 25}`}
        fill="none"
        stroke={dados.cores.textoPrimario}
        strokeWidth={2.5}
      />
      <SvgText
        x={755}
        y={y + 45}
        fontSize={21}
        fontWeight="700"
        fill={dados.cores.textoPrimario}
        textAnchor="middle"
      >
        {linkCurto}
      </SvgText>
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
                cy={destaques.topo + destaques.tamanho * 0.438}
                r={(destaques.tamanho * 0.644) / 2}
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
// Estilo 1 -- Classico: o desenho ja aprovado, com logo colorida
// e os icones de modal no lugar das bolinhas quando ainda nao ha
// destaque.
function DesenhoClassico({ ctx }: { ctx: ContextoCartao }) {
  const { dados, paletaBanner, nomeExibido } = ctx;
  const { cores } = dados;
  const fonteNome =
    nomeExibido.length <= 14 ? 50 : nomeExibido.length <= 20 ? 45 : nomeExibido.length <= 27 ? 38 : 33;
  const centros = centrosDestaques(ctx.destaques.length);
  return (
    <G>
      <DefsCartao
        ctx={ctx}
        avatar={{ cx: 205, cy: 245, raio: 104 }}
        banner={{ cx: 905, cy: 300, raio: 228 }}
        destaques={{ centros, topo: 790, tamanho: 250 }}
      />
      <MolduraCartao ctx={ctx}>
        <Rect x={56} y={48} width={968} height={1254} fill={cores.fundoCard} />
        <Rect x={56} y={48} width={968} height={632} fill={paletaBanner.fundo} />
        <Circle cx={130} cy={30} r={300} fill={paletaBanner.mancha} />
        <Path d="M56 612 Q420 700 1024 590 L1024 680 L56 680 Z" fill={paletaBanner.fundo} />
        <ArteBannerCartao ctx={ctx} cx={905} cy={300} raio={228} />
        <AvatarCartao ctx={ctx} cx={205} cy={245} raio={104} />
        <SvgText x={345} y={232} fontSize={fonteNome} fontWeight="900" fill={cores.textoPrimario}>
          {nomeExibido}
        </SvgText>
        <PilulaNivel ctx={ctx} x={345} y={258} />
        <Circle cx={122} cy={478} r={31} fill={DOURADO} />
        <Path d="M130 456 L108 486 L121 486 L114 504 L140 472 L126 472 Z" fill="#FFFFFF" />
        <SvgText x={172} y={502} fontSize={72} fontWeight="900" fill={cores.textoPrimario}>
          {`${dados.xp} XP`}
        </SvgText>
        <BarraXpCartao ctx={ctx} x={96} y={535} largura={888} />
        {dados.textoProximoNivel ? (
          <SvgText x={96} y={612} fontSize={31} fill={cores.textoSecundario}>
            {truncar(dados.textoProximoNivel, 52)}
          </SvgText>
        ) : null}
        {ctx.destaques.length > 0 ? (
          <>
            <SvgText x={96} y={752} fontSize={45} fontWeight="900" fill={cores.textoPrimario}>
              Conquistas em destaque
            </SvgText>
            <DestaquesCartao
              ctx={ctx}
              centros={centros}
              topo={790}
              tamanho={250}
              corNome={cores.textoPrimario}
            />
          </>
        ) : (
          <>
            <SvgText x={540} y={820} fontSize={44} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
              Começando a jornada pelo Rio
            </SvgText>
            <SvgText x={540} y={876} fontSize={31} fill={cores.textoSecundario} textAnchor="middle">
              Ônibus, BRT, VLT, trem, metrô e barcas — sem perder o ponto.
            </SvgText>
            <Line x1={165} y1={970} x2={915} y2={970} stroke={cores.bordaSuave} strokeWidth={6} strokeDasharray="2 18" strokeLinecap="round" />
            <FileiraModais cy={970} raio={42} escuro={dados.escuro} />
            <SvgText x={540} y={1085} fontSize={31} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
              {textoTotalConquistas(dados.totalConquistas)}
            </SvgText>
          </>
        )}
        <Path d="M56 1185 Q420 1125 1024 1195 L1024 1302 L56 1302 Z" fill={paletaBanner.fundo} />
        <RodapeCartao ctx={ctx} y={1194} fundoPilula={cores.fundoCard} />
      </MolduraCartao>
    </G>
  );
}

// ----------------------------------------------------------------
// Estilo 3 -- Rota pelo Rio: o perfil como linha de transporte,
// com a foto na estacao de partida, os modais como paradas da
// rota tracejada e as conquistas como estacoes do caminho.
function DesenhoRota({ ctx }: { ctx: ContextoCartao }) {
  const { dados, paletaBanner, nomeExibido, linkCurto } = ctx;
  const { cores } = dados;
  const fonteNome =
    nomeExibido.length <= 14 ? 52 : nomeExibido.length <= 20 ? 44 : 37;
  const centros = centrosDestaques(ctx.destaques.length);
  const paradas: { rotulo: string; valor: string }[] = [
    { rotulo: "XP", valor: `${dados.xp}` },
    { rotulo: "Nível", valor: `${dados.nivel}` },
    { rotulo: "Conquistas", valor: `${dados.totalConquistas}` },
  ];
  return (
    <G>
      <DefsCartao
        ctx={ctx}
        avatar={{ cx: 230, cy: 300, raio: 118 }}
        banner={{ cx: 850, cy: 270, raio: 168 }}
        destaques={{ centros, topo: 865, tamanho: 160 }}
      />
      <MolduraCartao ctx={ctx}>
        <Rect x={56} y={48} width={968} height={1254} fill={cores.fundoCard} />
        <Rect x={56} y={48} width={968} height={470} fill={paletaBanner.fundo} />
        <Circle cx={1010} cy={40} r={260} fill={paletaBanner.mancha} />
        {/* Rota tracejada atras das paradas (icones de modal). */}
        <Line x1={165} y1={585} x2={915} y2={585} stroke={DOURADO} strokeWidth={7} strokeDasharray="2 20" strokeLinecap="round" opacity={0.65} />
        <ArteBannerCartao ctx={ctx} cx={850} cy={270} raio={168} />
        <AvatarCartao ctx={ctx} cx={230} cy={300} raio={118} />
        {/* Pin de partida sobre a foto. */}
        <Circle cx={230} cy={158} r={30} fill={DOURADO} />
        <Path d="M230 206 L212 176 A30 30 0 1 1 248 176 Z" fill={DOURADO} />
        <Circle cx={230} cy={158} r={12} fill={SOBRE_DOURADO} />
        <SvgText x={390} y={278} fontSize={fonteNome} fontWeight="900" fill={cores.textoPrimario}>
          {nomeExibido}
        </SvgText>
        <SvgText x={392} y={326} fontSize={31} fill={cores.textoSecundario}>
          {dados.tituloNivel}
        </SvgText>
        <PilulaNivel ctx={ctx} x={390} y={350} />
        {/* Modais como paradas da rota, logo abaixo do topo. */}
        <FileiraModais cy={585} raio={46} escuro={dados.escuro} corRotulo={cores.textoSecundario} />
        {/* Numeros do perfil como estacoes. */}
        {paradas.map((parada, i) => {
          const cx = 240 + i * 300;
          return (
            <G key={parada.rotulo}>
              <Circle cx={cx} cy={745} r={58} fill={paletaBanner.fundo} />
              <Circle cx={cx} cy={745} r={58} fill="none" stroke={paletaBanner.bordaArte} strokeWidth={5} />
              <SvgText x={cx} y={762} fontSize={44} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
                {parada.valor}
              </SvgText>
              <SvgText x={cx} y={838} fontSize={28} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
                {parada.rotulo}
              </SvgText>
            </G>
          );
        })}
        {ctx.destaques.length > 0 ? (
          <DestaquesCartao
            ctx={ctx}
            centros={centros}
            topo={865}
            tamanho={160}
            corNome={cores.textoPrimario}
          />
        ) : (
          <SvgText x={540} y={950} fontSize={32} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
            {textoTotalConquistas(dados.totalConquistas)}
          </SvgText>
        )}
        {dados.textoProximoNivel ? (
          <SvgText x={540} y={1148} fontSize={29} fill={cores.textoSecundario} textAnchor="middle">
            {truncar(dados.textoProximoNivel, 56)}
          </SvgText>
        ) : null}
        {/* Rodape da rota: logo, QR e link. */}
        <Line x1={96} y1={1160} x2={984} y2={1160} stroke={cores.bordaSuave} strokeWidth={3} />
        <LogoNoPonto cx={140} cy={1238} raio={40} />
        <SvgText x={196} y={1254} fontSize={44} fontWeight="900" fill={cores.textoPrimario}>
          NoPonto
        </SvgText>
        <SvgText x={196} y={1292} fontSize={24} fontWeight="700" fill={cores.textoSecundario}>
          {linkCurto}
        </SvgText>
        <QrNoPonto x={822} y={1168} tamanho={124} />
      </MolduraCartao>
    </G>
  );
}


// Modelos aprovados adaptados ao perfil real: mesma estrutura de
// leitura (foto com borda, @, nivel, XP, destaques e rodape),
// mudando cenario e paleta como nas referencias.
function DesenhoModelo({ ctx, variante }: { ctx: ContextoCartao; variante: "mapa" | "rio" | "noite" | "medalha" }) {
  const { dados, nomeExibido } = ctx;
  const escuroModelo = variante === "mapa" || variante === "noite";
  const fundo = variante === "mapa" ? "#0B2340" : variante === "noite" ? "#101826" : variante === "medalha" ? "#FFF3D6" : "#DDF2FF";
  const painel = escuroModelo ? "rgba(255,255,255,.08)" : "rgba(255,255,255,.82)";
  const texto = escuroModelo ? "#FFFFFF" : "#17202A";
  const secundario = escuroModelo ? "#C7D2E0" : "#526173";
  const centros = centrosDestaques(ctx.destaques.length);
  const fonteNome = nomeExibido.length <= 16 ? 54 : nomeExibido.length <= 22 ? 44 : 37;
  return (
    <G>
      <DefsCartao ctx={ctx} avatar={{ cx: 205, cy: 250, raio: 104 }}
        banner={{ cx: 880, cy: 250, raio: 170 }}
        destaques={{ centros, topo: 800, tamanho: 220 }} />
      <MolduraCartao ctx={ctx}>
        <Rect x={56} y={48} width={968} height={1254} fill={fundo} />
        {variante === "mapa" && <>
          <Path d="M56 520 C300 430 420 610 650 500 S940 360 1024 430" fill="none" stroke="#1D4E79" strokeWidth={34} opacity={0.55} />
          <Path d="M120 650 C360 520 560 700 820 540 S980 430 1024 460" fill="none" stroke={DOURADO} strokeWidth={8} strokeDasharray="2 22" strokeLinecap="round" />
          <Circle cx={880} cy={180} r={34} fill={DOURADO} /><Path d="M880 252 L852 202 A34 34 0 1 1 908 202 Z" fill={DOURADO} />
        </>}
        {variante === "rio" && <>
          <Circle cx={880} cy={150} r={70} fill="#FFFFFF" opacity={0.8} />
          <Path d="M56 620 L300 430 L520 610 L760 400 L1024 600 L1024 720 L56 720 Z" fill="#7DB8D9" opacity={0.75} />
          <Path d="M56 700 Q300 610 540 700 T1024 690 L1024 780 L56 780 Z" fill="#2E86AB" opacity={0.8} />
        </>}
        {variante === "noite" && <>
          <Circle cx={900} cy={180} r={120} fill="#24344D" />
          <Rect x={610} y={430} width={330} height={150} rx={36} fill="#FFC107" />
          <Rect x={650} y={465} width={210} height={62} rx={16} fill="#17202A" />
          <Circle cx={680} cy={590} r={24} fill="#17202A" /><Circle cx={870} cy={590} r={24} fill="#17202A" />
        </>}
        {variante === "medalha" && <>
          <Circle cx={205} cy={250} r={178} fill="#FFE29A" opacity={0.75} />
          <Path d="M56 1120 Q420 1030 1024 1140 L1024 1302 L56 1302 Z" fill="#FFD66B" opacity={0.8} />
        </>}
        <AvatarCartao ctx={ctx} cx={205} cy={250} raio={104} anel={escuroModelo ? "#FFFFFF" : "#FFFFFF"} />
        <SvgText x={360} y={225} fontSize={fonteNome} fontWeight="900" fill={texto}>{nomeExibido}</SvgText>
        <SvgText x={362} y={272} fontSize={30} fill={secundario}>Seu perfil no NoPonto</SvgText>
        <PilulaNivel ctx={ctx} x={360} y={300} />
        <SvgText x={96} y={560} fontSize={82} fontWeight="900" fill={texto}>{`${dados.xp} XP`}</SvgText>
        <BarraXpCartao ctx={ctx} x={96} y={592} largura={888} />
        {dados.textoProximoNivel ? <SvgText x={96} y={668} fontSize={30} fill={secundario}>{truncar(dados.textoProximoNivel, 54)}</SvgText> : null}
        <Rect x={80} y={720} width={920} height={390} rx={36} fill={painel} />
        {ctx.destaques.length > 0 ? <DestaquesCartao ctx={ctx} centros={centros} topo={800} tamanho={220} corNome={texto} /> : <>
          <FileiraModais cy={900} raio={46} escuro={escuroModelo} corRotulo={secundario} />
          <SvgText x={540} y={1035} fontSize={31} fontWeight="700" fill={secundario} textAnchor="middle">{textoTotalConquistas(dados.totalConquistas)}</SvgText>
        </>}
        <LogoNoPonto cx={140} cy={1215} raio={42} />
        <SvgText x={200} y={1232} fontSize={46} fontWeight="900" fill={texto}>NoPonto</SvgText>
        <SvgText x={200} y={1272} fontSize={24} fontWeight="700" fill={secundario}>{ctx.linkCurto}</SvgText>
        <QrNoPonto x={840} y={1150} tamanho={140} />
      </MolduraCartao>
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
  const ctx = contextoCartao(dados, id);
  if (estilo === "rota") return <DesenhoRota ctx={ctx} />;
  if (estilo === "classico") return <DesenhoClassico ctx={ctx} />;
  return <DesenhoModelo ctx={ctx} variante={estilo} />;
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
      style={{ position: "absolute", left: -2200, top: 0, width: 360, height: 450 }}
    >
      <Svg ref={svgRef} width={360} height={450} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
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
      style={{ width: largura, height: (largura * ALTURA) / LARGURA }}
    >
      <Svg
        width={largura}
        height={(largura * ALTURA) / LARGURA}
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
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
