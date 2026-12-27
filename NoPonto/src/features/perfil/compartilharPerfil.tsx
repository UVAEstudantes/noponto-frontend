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
export type EstiloCartaoPerfil = "classico" | "bilhete" | "rota";

export const ESTILOS_CARTAO_PERFIL: {
  id: EstiloCartaoPerfil;
  rotulo: string;
  descricao: string;
}[] = [
  {
    id: "classico",
    rotulo: "Clássico",
    descricao: "Banner no topo, XP e conquistas em destaque.",
  },
  {
    id: "bilhete",
    rotulo: "Bilhete",
    descricao: "Cartão de embarque na cor do seu banner, com QR.",
  },
  {
    id: "rota",
    rotulo: "Rota pelo Rio",
    descricao: "Sua jornada como linha, com paradas e modais.",
  },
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

function GlifoModal({ id, cor }: { id: string; cor: string }) {
  const traco = {
    fill: "none",
    stroke: cor,
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (id) {
    case "brt":
      return (
        <G {...traco}>
          <Rect x={2.5} y={6} width={19} height={9.5} rx={2} />
          <Path d="M2.5 11.5h19M8 6v5.5M13.5 6v5.5" />
          <Circle cx={7.5} cy={17.8} r={1.7} fill={cor} stroke="none" />
          <Circle cx={16.5} cy={17.8} r={1.7} fill={cor} stroke="none" />
        </G>
      );
    case "vlt":
      return (
        <G {...traco}>
          <Path d="M12 2.2 8.2 6M12 2.2 15.8 6M8.2 6h7.6" />
          <Rect x={5.5} y={6.5} width={13} height={11} rx={2} />
          <Path d="M5.5 11.5h13M7 21l3-3.5M17 21l-3-3.5" />
          <Circle cx={9} cy={14.8} r={1.1} fill={cor} stroke="none" />
          <Circle cx={15} cy={14.8} r={1.1} fill={cor} stroke="none" />
        </G>
      );
    case "trem":
      return (
        <G {...traco}>
          <Rect x={4.5} y={3.5} width={15} height={14} rx={3} />
          <Rect x={7} y={6} width={4} height={4.2} rx={0.8} />
          <Rect x={13} y={6} width={4} height={4.2} rx={0.8} />
          <Path d="M6 21l4-3.5M18 21l-4-3.5" />
          <Circle cx={8.5} cy={14.5} r={1.1} fill={cor} stroke="none" />
          <Circle cx={15.5} cy={14.5} r={1.1} fill={cor} stroke="none" />
        </G>
      );
    case "metro":
      return (
        <G {...traco}>
          <Path d="M4 20.5V12a8 8 0 0 1 16 0v8.5" />
          <Rect x={8} y={10} width={8} height={7.5} rx={1.5} />
          <Path d="M8 13.5h8" />
          <Circle cx={10.2} cy={15.8} r={0.9} fill={cor} stroke="none" />
          <Circle cx={13.8} cy={15.8} r={0.9} fill={cor} stroke="none" />
        </G>
      );
    case "barca":
      return (
        <G {...traco}>
          <Path d="M15.5 5V3h2.2v2" />
          <Rect x={7.5} y={5} width={9} height={5} rx={1} />
          <Path d="M7.5 7.5h9" />
          <Path d="M3 12.5h18l-2.6 5H5.6Z" />
          <Path d="M2 21q2.5-2 5 0t5 0 5 0 5 0" />
        </G>
      );
    default:
      // Onibus de frente.
      return (
        <G {...traco}>
          <Rect x={5} y={4} width={14} height={13} rx={2.5} />
          <Path d="M5 10h14M9.5 6.8h5" />
          <Path d="M8 17v2.8M16 17v2.8" />
          <Circle cx={8.5} cy={13.8} r={1.1} fill={cor} stroke="none" />
          <Circle cx={15.5} cy={13.8} r={1.1} fill={cor} stroke="none" />
        </G>
      );
  }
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
// Estilo 2 -- Bilhete: cartao de embarque na cor do banner, foto
// grande no centro, picote tracejado e canhoto com QR + link.
function DesenhoBilhete({ ctx }: { ctx: ContextoCartao }) {
  const { dados, paletaBanner, nomeExibido, linkCurto } = ctx;
  const { cores } = dados;
  const fonteNome =
    nomeExibido.length <= 16 ? 58 : nomeExibido.length <= 22 ? 48 : 40;
  const centros = centrosDestaques(ctx.destaques.length);
  return (
    <G>
      <DefsCartao
        ctx={ctx}
        avatar={{ cx: 540, cy: 385, raio: 140 }}
        banner={{ cx: 888, cy: 215, raio: 150 }}
        destaques={{ centros, topo: 855, tamanho: 140 }}
      />
      <MolduraCartao ctx={ctx}>
        <Rect x={56} y={48} width={968} height={1254} fill={paletaBanner.fundo} />
        <Circle cx={120} cy={60} r={280} fill={paletaBanner.mancha} />
        <Circle cx={980} cy={760} r={240} fill={paletaBanner.mancha} />
        {/* Cabecalho do bilhete: logo oficial e selo do perfil. */}
        <LogoNoPonto cx={140} cy={140} raio={44} />
        <SvgText x={200} y={158} fontSize={46} fontWeight="900" fill={cores.textoPrimario}>
          NoPonto
        </SvgText>
        <Rect x={96} y={206} width={150} height={54} rx={27} fill={DOURADO} />
        <SvgText x={171} y={243} fontSize={27} fontWeight="900" fill={SOBRE_DOURADO} textAnchor="middle">
          PERFIL
        </SvgText>
        <ArteBannerCartao ctx={ctx} cx={888} cy={215} raio={150} />
        <AvatarCartao ctx={ctx} cx={540} cy={385} raio={140} />
        <SvgText x={540} y={612} fontSize={fonteNome} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
          {nomeExibido}
        </SvgText>
        <PilulaNivel ctx={ctx} x={540} y={638} centralizada />
        {/* XP como valor do bilhete, com a barra embaixo. */}
        <SvgText x={540} y={782} fontSize={64} fontWeight="900" fill={cores.textoPrimario} textAnchor="middle">
          {`${dados.xp} XP`}
        </SvgText>
        <BarraXpCartao ctx={ctx} x={190} y={812} largura={700} />
        {ctx.destaques.length > 0 ? (
          <DestaquesCartao
            ctx={ctx}
            centros={centros}
            topo={855}
            tamanho={140}
            corNome={cores.textoPrimario}
          />
        ) : (
          <>
            <FileiraModais cy={925} raio={40} escuro={dados.escuro} />
            <SvgText x={540} y={1020} fontSize={29} fontWeight="700" fill={cores.textoSecundario} textAnchor="middle">
              {textoTotalConquistas(dados.totalConquistas)}
            </SvgText>
          </>
        )}
        {/* Picote do canhoto. */}
        <Line x1={96} y1={1088} x2={984} y2={1088} stroke={cores.textoSecundario} strokeWidth={4} strokeDasharray="14 14" strokeLinecap="round" opacity={0.55} />
        <Circle cx={56} cy={1088} r={26} fill={dados.escuro ? "#0B0F14" : "#EFF1F4"} />
        <Circle cx={1024} cy={1088} r={26} fill={dados.escuro ? "#0B0F14" : "#EFF1F4"} />
        {/* Canhoto: QR para o site e o link escrito ao lado. */}
        <QrNoPonto x={110} y={1112} tamanho={164} />
        <SvgText x={320} y={1162} fontSize={36} fontWeight="900" fill={cores.textoPrimario}>
          Aponte a câmera e conheça
        </SvgText>
        <SvgText x={320} y={1214} fontSize={27} fontWeight="700" fill={cores.textoSecundario}>
          {linkCurto}
        </SvgText>
        <SvgText x={320} y={1258} fontSize={27} fill={cores.textoSecundario}>
          {textoTotalConquistas(dados.totalConquistas)}
        </SvgText>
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
  if (estilo === "bilhete") return <DesenhoBilhete ctx={ctx} />;
  if (estilo === "rota") return <DesenhoRota ctx={ctx} />;
  return <DesenhoClassico ctx={ctx} />;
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
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", left: -2200, top: 0, width: 360, height: 450 }}
    >
      <Svg ref={svgRef} width={360} height={450} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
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
