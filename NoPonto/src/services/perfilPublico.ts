import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";
import {
  ehBannerServidorId,
  ehCorBannerServidorId,
  interpretarConquistasPublicas,
  type BannerPerfilServidorId,
  type ConquistasPublicasServidor,
  type CorBannerPerfilServidorId,
} from "./conquistasConta";

export type { ConquistasPublicasServidor } from "./conquistasConta";

// Perfil público/privado e denúncias. O perfil nasce privado: só
// vira público quando a pessoa liga a chave e escolhe um nome de
// perfil. Login nunca passa por aqui; o que aparece para outras
// pessoas é nomePerfil (o mesmo nome de exibição das avaliações),
// avatar e, se a pessoa quiser, o Instagram.

export type AvatarTipo = "iniciais" | "opcao";

// Os códigos são os mesmos já aceitos pelo servidor; os rótulos
// descrevem as cinco imagens atuais do seletor.
export const OPCOES_AVATAR = [
  { id: "vlt", rotulo: "Fone e boné" },
  { id: "barca", rotulo: "Rio ao pôr do sol" },
  { id: "trem", rotulo: "Celular na mão" },
  { id: "onibus", rotulo: "Ônibus no Rio" },
  { id: "ponto", rotulo: "Música à noite" },
] as const;

export type AvatarOpcao = (typeof OPCOES_AVATAR)[number]["id"];

export const CORES_AVATAR = [
  "#14634C",
  "#315AA0",
  "#74519B",
  "#94571A",
  "#A03C58",
  "#0E7490",
  "#B45309",
  "#3F6212",
] as const;

export type PerfilPublicoConta = {
  nomePerfil: string;
  // Nome de exibição das avaliações e aviso de troca obrigatória vêm
  // junto na leitura do próprio perfil; não são editados aqui.
  nomeExibicao?: string;
  trocaNomeObrigatoria?: boolean;
  publico: boolean;
  // Favoritos só aparecem para outras pessoas com o perfil público
  // e esta chave ligada; desligada é o padrão.
  mostrarFavoritosPublico: boolean;
  instagram: string;
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
  // Banner/cor guardados na conta, quando o servidor ja os manda
  // na leitura do proprio perfil. Quem manda na escolha e a
  // sincronizacao de conquistas (PUT /conta/conquistas); aqui e
  // so leitura, para nao desfazer troca pendente deste aparelho.
  banner?: BannerPerfilServidorId;
  corBanner?: CorBannerPerfilServidorId;
};

export const PERFIL_PUBLICO_PADRAO: PerfilPublicoConta = {
  nomePerfil: "",
  publico: false,
  mostrarFavoritosPublico: false,
  instagram: "",
  avatarTipo: "iniciais",
  avatarCor: CORES_AVATAR[0],
  avatarOpcao: "onibus",
};

// O que outra pessoa pode ver. Campos fora desta lista (login,
// e-mail, localização) são descartados na leitura, mesmo que o
// servidor os mande.
// Linha favorita que a pessoa escolheu mostrar no perfil público.
export type FavoritaPublica = {
  codigo: string;
  nome: string;
  modal: string;
};

export type PerfilUsuario = {
  nomeExibicao: string;
  nomePerfil?: string;
  publico: boolean;
  // Só vem preenchido em perfil público com a chave de favoritos
  // ligada no servidor; privado nunca expõe favoritos.
  favoritos?: FavoritaPublica[];
  instagram: string | null;
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
  membroDesde?: string;
  totalAvaliacoes?: number;
  // Conquistas reais daquela conta (destaque, XP, nivel, banner
  // e cor), so com o perfil publico ligado. Servidor antigo nao
  // manda o bloco: fica undefined e a tela nao inventa nivel
  // nem destaque de outra pessoa.
  conquistas?: ConquistasPublicasServidor;
};

// Motivos fechados do backend, separados por tipo de alvo. A lista
// da tela começa com estes códigos e é conferida em
// GET /denuncias/motivos, sem bloquear a abertura do painel.
export const MOTIVOS_DENUNCIA_COMENTARIO = [
  { valor: "spam", rotulo: "Spam" },
  { valor: "ofensivo", rotulo: "Ofensivo" },
  { valor: "assedio", rotulo: "Assédio" },
  { valor: "discurso_odio", rotulo: "Discurso de ódio" },
  { valor: "dados_pessoais", rotulo: "Dados pessoais" },
  { valor: "informacao_falsa", rotulo: "Informação falsa" },
  { valor: "outro", rotulo: "Outro motivo" },
] as const;

export const MOTIVOS_DENUNCIA_PERFIL = [
  { valor: "nome_inadequado", rotulo: "Nome inadequado" },
  { valor: "instagram_inadequado", rotulo: "Instagram inadequado" },
  { valor: "avatar_inadequado", rotulo: "Avatar inadequado" },
  { valor: "impersonacao", rotulo: "Se passando por outra pessoa" },
  { valor: "assedio", rotulo: "Assédio" },
  { valor: "spam", rotulo: "Spam" },
  { valor: "outro", rotulo: "Outro motivo" },
] as const;

export type TipoAlvoDenuncia = "comentario" | "perfil";

export type MotivoDenuncia =
  | (typeof MOTIVOS_DENUNCIA_COMENTARIO)[number]["valor"]
  | (typeof MOTIVOS_DENUNCIA_PERFIL)[number]["valor"];

export type MotivoDenunciaOpcao = { valor: MotivoDenuncia; rotulo: string };

export function motivosDenuncia(
  tipoAlvo: TipoAlvoDenuncia,
): readonly MotivoDenunciaOpcao[] {
  return tipoAlvo === "perfil"
    ? MOTIVOS_DENUNCIA_PERFIL
    : MOTIVOS_DENUNCIA_COMENTARIO;
}

// Leitura tolerante de GET /denuncias/motivos: { comentario: [...],
// perfil: [...] } com códigos; código desconhecido ganha rótulo
// legível e lista vazia ou fora do formato mantém a lista conhecida.
export function interpretarMotivosDenuncia(valor: unknown): {
  comentario: MotivoDenunciaOpcao[];
  perfil: MotivoDenunciaOpcao[];
} {
  const corpo = objeto(valor) ?? {};
  const rotulos = new Map<string, string>(
    [...MOTIVOS_DENUNCIA_COMENTARIO, ...MOTIVOS_DENUNCIA_PERFIL].map(
      (item) => [item.valor, item.rotulo],
    ),
  );
  const lista = (
    bruto: unknown,
    padrao: readonly MotivoDenunciaOpcao[],
  ): MotivoDenunciaOpcao[] => {
    if (!Array.isArray(bruto)) return [...padrao];
    const codigos = bruto
      .map((item) =>
        typeof item === "string"
          ? item.trim().toLowerCase()
          : texto(objeto(item)?.valor ?? objeto(item)?.codigo),
      )
      .filter(Boolean);
    if (codigos.length === 0) return [...padrao];
    return [...new Set(codigos)].map((valor) => ({
      valor: valor as MotivoDenuncia,
      rotulo:
        rotulos.get(valor) ??
        valor.replace(/_/g, " ").replace(/^./, (letra) => letra.toUpperCase()),
    }));
  };
  return {
    comentario: lista(corpo.comentario, MOTIVOS_DENUNCIA_COMENTARIO),
    perfil: lista(corpo.perfil, MOTIVOS_DENUNCIA_PERFIL),
  };
}

export type PedidoDenuncia = {
  tipoAlvo: TipoAlvoDenuncia;
  avaliacaoId?: string;
  nomeExibicao?: string;
  motivo: MotivoDenuncia;
  detalhe?: string;
};

export const DETALHE_DENUNCIA_MAXIMO = 280;

export class ErroPerfilPublico extends Error {
  readonly status: number;
  readonly codigo?: string;
  constructor(
    mensagem: string,
    opcoes: { status?: number; codigo?: string } = {},
  ) {
    super(mensagem);
    this.name = "ErroPerfilPublico";
    this.status = opcoes.status ?? 0;
    this.codigo = opcoes.codigo;
  }
}

export function normalizarInstagram(valor: string): string {
  return valor.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase();
}

export function validarPerfilPublico(
  perfil: PerfilPublicoConta,
): string | null {
  const nome = perfil.nomePerfil.trim();
  if (perfil.publico && !nome) {
    return "Escolha um nome de perfil para deixar o perfil público.";
  }
  if (
    nome &&
    (nome.length < 2 ||
      nome.length > 40 ||
      !/^[\p{L}0-9](?:[\p{L}0-9 ._-]*[\p{L}0-9])?$/u.test(nome) ||
      nome.includes("..") ||
      nome.includes("__"))
  ) {
    return "O nome de perfil precisa ter de 2 a 40 caracteres: letras, números, espaço, ponto, hífen e _.";
  }
  const instagram = normalizarInstagram(perfil.instagram);
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) {
    return "Confira o Instagram: só letras, números, ponto e _, sem espaços.";
  }
  if (
    instagram &&
    (!/^[a-z0-9](?:[a-z0-9._]*[a-z0-9])?$/.test(instagram) ||
      instagram.includes(".."))
  ) {
    return "Confira o Instagram: ele começa e termina com letra ou número, sem pontos seguidos.";
  }
  return null;
}

export function validarDenuncia(pedido: PedidoDenuncia): string | null {
  if (
    !motivosDenuncia(pedido.tipoAlvo).some(
      (item) => item.valor === pedido.motivo,
    )
  ) {
    return "Escolha o motivo da denúncia.";
  }
  if ((pedido.detalhe ?? "").trim().length > DETALHE_DENUNCIA_MAXIMO) {
    return `O detalhe pode ter no máximo ${DETALHE_DENUNCIA_MAXIMO} caracteres.`;
  }
  if (pedido.tipoAlvo === "comentario" && !pedido.avaliacaoId) {
    return "Não foi possível identificar o comentário. Feche e tente de novo.";
  }
  if (pedido.tipoAlvo === "perfil" && !pedido.nomeExibicao) {
    return "Não foi possível identificar o perfil. Feche e tente de novo.";
  }
  return null;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function avatarTipoValido(valor: unknown): AvatarTipo {
  return valor === "opcao" ? "opcao" : "iniciais";
}

function avatarOpcaoValida(valor: unknown): AvatarOpcao {
  return OPCOES_AVATAR.some((item) => item.id === valor)
    ? (valor as AvatarOpcao)
    : "onibus";
}

function avatarCorValida(valor: unknown): string {
  const cor = texto(valor);
  return /^#[0-9A-Fa-f]{6}$/.test(cor) ? cor : CORES_AVATAR[0];
}

export function interpretarPerfilPublicoConta(
  valor: unknown,
): PerfilPublicoConta {
  const corpo = objeto(valor) ?? {};
  const registro = objeto(corpo.perfil) ?? corpo;
  return {
    nomePerfil: texto(registro.nomePerfil),
    nomeExibicao: texto(registro.nomeExibicao) || undefined,
    trocaNomeObrigatoria: registro.trocaNomeObrigatoria === true,
    // Sem o campo, o padrão é privado.
    publico: registro.publico === true,
    mostrarFavoritosPublico: registro.mostrarFavoritosPublico === true,
    instagram: normalizarInstagram(texto(registro.instagram)),
    avatarTipo: avatarTipoValido(registro.avatarTipo),
    avatarCor: avatarCorValida(registro.avatarCor),
    avatarOpcao: avatarOpcaoValida(registro.avatarOpcao),
    banner: ehBannerServidorId(registro.banner)
      ? registro.banner
      : undefined,
    corBanner: ehCorBannerServidorId(registro.corBanner)
      ? registro.corBanner
      : undefined,
  };
}

function interpretarFavoritasPublicas(
  valor: unknown,
): FavoritaPublica[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  const favoritas: FavoritaPublica[] = [];
  for (const item of valor) {
    if (typeof item === "string") {
      const codigo = item.trim();
      if (codigo) favoritas.push({ codigo, nome: "", modal: "onibus" });
      continue;
    }
    const registro = objeto(item);
    if (!registro) continue;
    const codigo = texto(
      registro.codigo ?? registro.linha ?? registro.linhaId ?? registro.id,
    );
    if (!codigo) continue;
    favoritas.push({
      codigo,
      nome: texto(registro.nome ?? registro.destino ?? registro.titulo),
      modal: texto(registro.modal).toLowerCase() || "onibus",
    });
  }
  return favoritas;
}

export function interpretarPerfilUsuario(
  valor: unknown,
  nomePedido: string,
): PerfilUsuario {
  const corpo = objeto(valor) ?? {};
  const registro = objeto(corpo.perfil) ?? corpo;
  // A rota pública só responde perfil público, sem campo "publico":
  // nomePerfil, membroDesdeMesAno ou o total de avaliações marcam o
  // perfil como público. "publico: false" explícito continua privado.
  const publico =
    registro.privado !== true &&
    registro.publico !== false &&
    (registro.publico === true ||
      texto(registro.nomePerfil) !== "" ||
      texto(registro.membroDesdeMesAno) !== "" ||
      registro.avaliacoes !== undefined ||
      registro.totalAvaliacoes !== undefined ||
      registro.total !== undefined ||
      registro.conquistas !== undefined);
  const total = Number(
    registro.avaliacoes ??
      registro.totalAvaliacoes ??
      registro.total ??
      NaN,
  );
  return {
    nomeExibicao:
      texto(registro.nomeExibicao) ||
      texto(registro.nomePerfil) ||
      nomePedido,
    nomePerfil: publico
      ? texto(registro.nomePerfil) || undefined
      : undefined,
    publico,
    favoritos: publico
      ? interpretarFavoritasPublicas(
          registro.favoritos ?? registro.linhasFavoritas,
        )
      : undefined,
    // Perfil privado não expõe Instagram nem contagens, mesmo que
    // a resposta traga os campos.
    instagram: publico
      ? normalizarInstagram(texto(registro.instagram)) || null
      : null,
    avatarTipo: avatarTipoValido(registro.avatarTipo),
    avatarCor: avatarCorValida(registro.avatarCor),
    avatarOpcao: avatarOpcaoValida(registro.avatarOpcao),
    membroDesde: publico
      ? texto(registro.membroDesdeMesAno) ||
        texto(registro.membroDesde) ||
        texto(registro.criadoEm) ||
        undefined
      : undefined,
    totalAvaliacoes:
      publico && Number.isFinite(total) && total >= 0
        ? Math.floor(total)
        : undefined,
    // Privado nao expoe conquista, XP, nivel, banner nem
    // destaque, mesmo que a resposta traga o bloco.
    conquistas: publico
      ? interpretarConquistasPublicas(registro.conquistas)
      : undefined,
  };
}

// Perfil privado, suspenso, banido ou inexistente respondem o mesmo
// 404: a tela mostra privado/indisponível, sem confirmar se a conta
// existe e sem expor campo nenhum além do nome já visto no comentário.
export function perfilPrivadoIndisponivel(
  nomeExibicao: string,
): PerfilUsuario {
  return {
    nomeExibicao,
    publico: false,
    instagram: null,
    avatarTipo: "iniciais",
    avatarCor: CORES_AVATAR[0],
    avatarOpcao: "onibus",
  };
}

// Avatar do autor dentro de uma avaliação: mesmos campos do perfil,
// com iniciais como padrão quando o servidor ainda não os manda.
export type AvatarAutor = {
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
};

export function interpretarAvatarAutor(
  registro: Record<string, unknown>,
): AvatarAutor {
  const avatar = objeto(registro.avatar) ?? registro;
  return {
    avatarTipo: avatarTipoValido(avatar.avatarTipo ?? avatar.tipo),
    avatarCor: avatarCorValida(avatar.avatarCor ?? avatar.cor),
    avatarOpcao: avatarOpcaoValida(avatar.avatarOpcao ?? avatar.opcao),
  };
}

const MENSAGENS_CODIGO: Record<string, string> = {
  sessao_invalida: "Sua sessão expirou. Entre de novo nas Configurações.",
  nao_autorizado: "Entre na sua conta nas Configurações para continuar.",
  nome_em_uso: "Esse nome está indisponível.",
  nome_exibicao_em_uso: "Esse nome está indisponível.",
  nome_perfil_em_uso: "Esse nome está indisponível.",
  nome_indisponivel: "Esse nome está indisponível.",
  nome_perfil_obrigatorio:
    "Escolha um nome de perfil para deixar o perfil público.",
  nome_perfil_invalido:
    "O nome de perfil precisa ter de 2 a 40 caracteres: letras, números, espaço, ponto, hífen e _.",
  instagram_invalido:
    "Confira o Instagram: só letras, números, ponto e _, sem espaços.",
  perfil_nao_encontrado: "Esse perfil é privado ou não está disponível.",
  alvo_nao_encontrado:
    "Esse conteúdo não está mais disponível para denúncia.",
  denuncia_propria: "Você não pode denunciar o próprio perfil ou comentário.",
  denuncia_duplicada:
    "Você já denunciou isso. A equipe já está com o caso.",
  limite_denuncias:
    "Muitas denúncias em pouco tempo. Aguarde um pouco e tente de novo.",
};

type Transporte = (url: string, init: RequestInit) => Promise<Response>;

export type PerfilPublicoApi = {
  obter: (token: string) => Promise<PerfilPublicoConta>;
  salvar: (
    token: string,
    perfil: PerfilPublicoConta,
  ) => Promise<PerfilPublicoConta>;
  perfilDe: (
    nomeExibicao: string,
    token?: string,
  ) => Promise<PerfilUsuario>;
  denunciar: (pedido: PedidoDenuncia, token?: string) => Promise<void>;
  motivos: () => Promise<{
    comentario: MotivoDenunciaOpcao[];
    perfil: MotivoDenunciaOpcao[];
  }>;
};

export function criarPerfilPublicoApi(
  transporte: Transporte,
  baseUrl: () => string,
): PerfilPublicoApi {
  async function chamar(
    metodo: string,
    rota: string,
    opcoes: { corpo?: unknown; token?: string } = {},
  ): Promise<unknown> {
    const inicio = Date.now();
    let response: Response;
    try {
      response = await transporte(new URL(rota, baseUrl()).toString(), {
        method: metodo,
        headers: {
          "Content-Type": "application/json",
          ...(opcoes.token
            ? { Authorization: `Bearer ${opcoes.token}` }
            : {}),
        },
        body:
          opcoes.corpo === undefined
            ? undefined
            : JSON.stringify(opcoes.corpo),
      });
    } catch {
      registrarEventoDiagnostico(
        `${metodo} ${rota.split("?")[0]} -> 0 em ${Date.now() - inicio}ms`,
        "api",
      );
      throw new ErroPerfilPublico(
        "Sem conexão com o servidor. Confira a internet e tente de novo.",
        { codigo: "sem_conexao" },
      );
    }
    registrarEventoDiagnostico(
      `${metodo} ${rota.split("?")[0]} -> ${response.status} em ${Date.now() - inicio}ms`,
      "api",
    );
    const bruto = await response.text().catch(() => "");
    let corpo: unknown = null;
    if (bruto.trim()) {
      try {
        corpo = JSON.parse(bruto) as unknown;
      } catch {
        corpo = null;
      }
    }
    if (response.ok) return corpo;
    const registro = objeto(corpo);
    const codigo =
      texto(registro?.erro) || texto(registro?.codigo) || undefined;
    const erros = Array.isArray(registro?.erros)
      ? registro.erros.filter(
          (item): item is string =>
            typeof item === "string" && item.trim() !== "",
        )
      : [];
    const mensagem =
      (codigo && MENSAGENS_CODIGO[codigo]) ||
      erros[0] ||
      (response.status === 401
        ? MENSAGENS_CODIGO.nao_autorizado
        : response.status === 404
          ? MENSAGENS_CODIGO.perfil_nao_encontrado
          : response.status === 409
            ? "Esse nome está indisponível."
            : response.status === 429
              ? "Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo."
              : response.status >= 500
                ? "O servidor do NoPonto está indisponível agora. Tente de novo em instantes."
                : "Confira os dados e tente de novo.");
    throw new ErroPerfilPublico(mensagem, {
      status: response.status,
      codigo,
    });
  }

  return {
    async obter(token) {
      return interpretarPerfilPublicoConta(
        await chamar("GET", "/conta/perfil-publico", { token }),
      );
    },
    async salvar(token, perfil) {
      const invalido = validarPerfilPublico(perfil);
      if (invalido) throw new ErroPerfilPublico(invalido);
      const corpo = await chamar("PUT", "/conta/perfil-publico", {
        token,
        corpo: {
          // Campo nulo limpa o guardado no servidor; avatarOpcao só
          // vai com avatar de opção, iniciais limpa a opção.
          publico: perfil.publico,
          mostrarFavoritosPublico: perfil.mostrarFavoritosPublico,
          nomePerfil: perfil.nomePerfil.trim() || null,
          instagram: normalizarInstagram(perfil.instagram) || null,
          avatarTipo: perfil.avatarTipo,
          avatarCor: perfil.avatarCor,
          avatarOpcao:
            perfil.avatarTipo === "opcao" ? perfil.avatarOpcao : null,
        },
      });
      // Resposta vazia confirma o que foi enviado.
      return corpo && objeto(corpo)
        ? interpretarPerfilPublicoConta(corpo)
        : { ...perfil, instagram: normalizarInstagram(perfil.instagram) };
    },
    async perfilDe(nomeExibicao, token) {
      try {
        const corpo = await chamar(
          "GET",
          `/perfis/${encodeURIComponent(nomeExibicao)}`,
          { token },
        );
        return interpretarPerfilUsuario(corpo, nomeExibicao);
      } catch (falha) {
        // 404 é o mesmo para privado e inexistente: vira perfil
        // privado/indisponível, sem erro e sem expor nada.
        if (
          falha instanceof ErroPerfilPublico &&
          falha.status === 404
        ) {
          return perfilPrivadoIndisponivel(nomeExibicao);
        }
        throw falha;
      }
    },
    async motivos() {
      return interpretarMotivosDenuncia(
        await chamar("GET", "/denuncias/motivos"),
      );
    },
    async denunciar(pedido, token) {
      const invalido = validarDenuncia(pedido);
      if (invalido) throw new ErroPerfilPublico(invalido);
      if (!token) {
        throw new ErroPerfilPublico(
          "Entre na sua conta nas Configurações para denunciar.",
          { status: 401, codigo: "nao_autorizado" },
        );
      }
      await chamar("POST", "/denuncias", {
        token,
        corpo: {
          tipoAlvo: pedido.tipoAlvo,
          ...(pedido.tipoAlvo === "comentario"
            ? { avaliacaoId: pedido.avaliacaoId }
            : { nomeExibicao: pedido.nomeExibicao }),
          motivo: pedido.motivo,
          ...(pedido.detalhe?.trim()
            ? { detalhe: pedido.detalhe.trim() }
            : {}),
        },
      });
    },
  };
}

export const perfilPublicoApi = criarPerfilPublicoApi(
  (url, init) => gateway.request(url, init),
  () => gateway.base(),
);
