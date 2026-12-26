import { gateway } from "./gateway";
import { registrarEventoDiagnostico } from "./diagnostico";

// Perfil público/privado e denúncias. O perfil nasce privado: só
// vira público quando a pessoa liga a chave e escolhe um nome de
// perfil. Login nunca passa por aqui; o que aparece para outras
// pessoas é nomePerfil (o mesmo nome de exibição das avaliações),
// avatar e, se a pessoa quiser, o Instagram.

export type AvatarTipo = "iniciais" | "opcao";

export const OPCOES_AVATAR = [
  { id: "onibus", rotulo: "Ônibus sorridente" },
  { id: "vlt", rotulo: "VLT animado" },
  { id: "trem", rotulo: "Trem apressado" },
  { id: "barca", rotulo: "Barca tranquila" },
  { id: "ponto", rotulo: "Ponto esperto" },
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
  publico: boolean;
  instagram: string;
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
};

export const PERFIL_PUBLICO_PADRAO: PerfilPublicoConta = {
  nomePerfil: "",
  publico: false,
  instagram: "",
  avatarTipo: "iniciais",
  avatarCor: CORES_AVATAR[0],
  avatarOpcao: "onibus",
};

// O que outra pessoa pode ver. Campos fora desta lista (login,
// e-mail, localização) são descartados na leitura, mesmo que o
// servidor os mande.
export type PerfilUsuario = {
  nomeExibicao: string;
  publico: boolean;
  instagram: string | null;
  avatarTipo: AvatarTipo;
  avatarCor: string;
  avatarOpcao: AvatarOpcao;
  membroDesde?: string;
  totalAvaliacoes?: number;
};

export const MOTIVOS_DENUNCIA = [
  { valor: "racismo", rotulo: "Racismo" },
  { valor: "preconceito", rotulo: "Preconceito" },
  { valor: "assedio", rotulo: "Assédio" },
  { valor: "spam", rotulo: "Spam" },
  { valor: "nome_ofensivo", rotulo: "Nome ofensivo" },
  { valor: "outro", rotulo: "Outro motivo" },
] as const;

export type MotivoDenuncia = (typeof MOTIVOS_DENUNCIA)[number]["valor"];

export type PedidoDenuncia = {
  tipo: "comentario" | "perfil";
  avaliacaoId?: string;
  nomeExibicaoAlvo?: string;
  motivo: MotivoDenuncia;
  descricao?: string;
};

export const DESCRICAO_DENUNCIA_MAXIMA = 500;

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
  return valor.trim().replace(/^@+/, "").replace(/\s+/g, "");
}

export function validarPerfilPublico(
  perfil: PerfilPublicoConta,
): string | null {
  const nome = perfil.nomePerfil.trim();
  if (perfil.publico && !nome) {
    return "Escolha um nome de perfil para deixar o perfil público.";
  }
  if (nome && !/^[A-Za-zÀ-ÖØ-öø-ÿ0-9_]{3,20}$/.test(nome)) {
    return "O nome de perfil precisa ter de 3 a 20 caracteres: letras, números e _.";
  }
  const instagram = normalizarInstagram(perfil.instagram);
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) {
    return "Confira o Instagram: só letras, números, ponto e _, sem espaços.";
  }
  if (instagram.startsWith(".") || instagram.endsWith(".")) {
    return "Confira o Instagram: ele não começa nem termina com ponto.";
  }
  return null;
}

export function validarDenuncia(pedido: PedidoDenuncia): string | null {
  if (!MOTIVOS_DENUNCIA.some((item) => item.valor === pedido.motivo)) {
    return "Escolha o motivo da denúncia.";
  }
  if ((pedido.descricao ?? "").trim().length > DESCRICAO_DENUNCIA_MAXIMA) {
    return `A descrição pode ter no máximo ${DESCRICAO_DENUNCIA_MAXIMA} caracteres.`;
  }
  if (pedido.tipo === "comentario" && !pedido.avaliacaoId) {
    return "Não foi possível identificar o comentário. Feche e tente de novo.";
  }
  if (pedido.tipo === "perfil" && !pedido.nomeExibicaoAlvo) {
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
    nomePerfil:
      texto(registro.nomePerfil) || texto(registro.nomeExibicao),
    // Sem o campo, o padrão é privado.
    publico: registro.publico === true,
    instagram: normalizarInstagram(texto(registro.instagram)),
    avatarTipo: avatarTipoValido(registro.avatarTipo),
    avatarCor: avatarCorValida(registro.avatarCor),
    avatarOpcao: avatarOpcaoValida(registro.avatarOpcao),
  };
}

export function interpretarPerfilUsuario(
  valor: unknown,
  nomePedido: string,
): PerfilUsuario {
  const corpo = objeto(valor) ?? {};
  const registro = objeto(corpo.perfil) ?? corpo;
  const publico =
    registro.publico === true && registro.privado !== true;
  const total = Number(
    registro.totalAvaliacoes ?? registro.avaliacoes ?? NaN,
  );
  return {
    nomeExibicao:
      texto(registro.nomeExibicao) ||
      texto(registro.nomePerfil) ||
      nomePedido,
    publico,
    // Perfil privado não expõe Instagram nem contagens, mesmo que
    // a resposta traga os campos.
    instagram: publico
      ? normalizarInstagram(texto(registro.instagram)) || null
      : null,
    avatarTipo: avatarTipoValido(registro.avatarTipo),
    avatarCor: avatarCorValida(registro.avatarCor),
    avatarOpcao: avatarOpcaoValida(registro.avatarOpcao),
    membroDesde: publico
      ? texto(registro.membroDesde) || texto(registro.criadoEm) || undefined
      : undefined,
    totalAvaliacoes:
      publico && Number.isFinite(total) && total >= 0
        ? Math.floor(total)
        : undefined,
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
    "O nome de perfil precisa ter de 3 a 20 caracteres: letras, números e _.",
  instagram_invalido:
    "Confira o Instagram: só letras, números, ponto e _, sem espaços.",
  perfil_nao_encontrado: "Esse perfil não foi encontrado.",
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
    const mensagem =
      (codigo && MENSAGENS_CODIGO[codigo]) ||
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
          nomePerfil: perfil.nomePerfil.trim(),
          publico: perfil.publico,
          instagram: normalizarInstagram(perfil.instagram),
          avatarTipo: perfil.avatarTipo,
          avatarCor: perfil.avatarCor,
          avatarOpcao: perfil.avatarOpcao,
        },
      });
      // Resposta vazia confirma o que foi enviado.
      return corpo && objeto(corpo)
        ? interpretarPerfilPublicoConta(corpo)
        : { ...perfil, instagram: normalizarInstagram(perfil.instagram) };
    },
    async perfilDe(nomeExibicao, token) {
      const corpo = await chamar(
        "GET",
        `/perfis/${encodeURIComponent(nomeExibicao)}`,
        { token },
      );
      return interpretarPerfilUsuario(corpo, nomeExibicao);
    },
    async denunciar(pedido, token) {
      const invalido = validarDenuncia(pedido);
      if (invalido) throw new ErroPerfilPublico(invalido);
      await chamar("POST", "/denuncias", {
        token,
        corpo: {
          tipo: pedido.tipo,
          ...(pedido.avaliacaoId
            ? { avaliacaoId: pedido.avaliacaoId }
            : {}),
          ...(pedido.nomeExibicaoAlvo
            ? { nomeExibicaoAlvo: pedido.nomeExibicaoAlvo }
            : {}),
          motivo: pedido.motivo,
          ...(pedido.descricao?.trim()
            ? { descricao: pedido.descricao.trim() }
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
