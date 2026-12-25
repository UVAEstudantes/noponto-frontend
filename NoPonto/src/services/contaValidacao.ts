// Validação local da conta: a mesma regra aparece na tela antes da
// chamada ao servidor, sem transformar o formulário em bloqueio. O
// login (campo `nick` no contrato) é privado, só para entrar; o nome
// de exibição é o nome público. Os dois seguem o mesmo formato e não
// podem ser iguais. O servidor continua sendo a fonte final,
// principalmente para nome reservado e senha comum.

export const NICK_MINIMO = 3;
export const NICK_MAXIMO = 20;
export const SENHA_MINIMA = 10;
export const SENHA_MAXIMA = 128;

const NICKS_RESERVADOS = new Set([
  "admin",
  "administrador",
  "noponto",
  "equipe",
  "moderacao",
  "suporte",
  "oficial",
  "sistema",
  "root",
]);

const SENHAS_COMUNS = new Set([
  "1234567890",
  "12345678910",
  "senha12345",
  "password123",
  "qwerty1234",
  "abcdefghij",
  "1111111111",
  "0000000000",
  "noponto123",
]);

export function normalizarNick(nick: string): string {
  return nick.trim().replace(/^@+/, "").toLocaleLowerCase("pt-BR");
}

// Nome de exibição aceita acento; o servidor normaliza na gravação.
// Aqui só caixa e @ são ajustados, o acento digitado é preservado.
export function normalizarNomeExibicao(nome: string): string {
  return nome.trim().replace(/^@+/, "").toLocaleLowerCase("pt-BR");
}

function semAcento(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function validarNick(
  nickBruto: string,
  opcoes: { criacao?: boolean } = {},
): string | null {
  const nick = normalizarNick(nickBruto);
  if (!nick) return "Digite seu login.";
  if (nick.length < NICK_MINIMO || nick.length > NICK_MAXIMO) {
    return `Use de ${NICK_MINIMO} a ${NICK_MAXIMO} caracteres.`;
  }
  if (!/^[a-z0-9_]+$/.test(nick)) {
    return "Use só letras sem acento, números e _.";
  }
  if (!opcoes.criacao) return null;
  if (nick.startsWith("_") || nick.endsWith("_")) {
    return "Não comece nem termine com _.";
  }
  if (nick.includes("__")) return "Não use __ seguido.";
  if (NICKS_RESERVADOS.has(nick.replace(/_/g, ""))) {
    return "Esse nome está indisponível.";
  }
  return null;
}

// Nome de exibição público: mesmo formato do login, mas precisa ser
// diferente dele, para o login nunca virar o nome que outras pessoas
// veem. A comparação é local e não revela nada sobre outras contas.
export function validarNomeExibicao(
  nomeBruto: string,
  login = "",
): string | null {
  const nome = normalizarNomeExibicao(nomeBruto);
  if (!nome) return "Digite um nome de exibição.";
  if (nome.length < NICK_MINIMO || nome.length > NICK_MAXIMO) {
    return `Use de ${NICK_MINIMO} a ${NICK_MAXIMO} caracteres.`;
  }
  if (!/^[a-zà-ÿ0-9_]+$/.test(nome)) {
    return "Use só letras, números e _.";
  }
  if (nome.startsWith("_") || nome.endsWith("_")) {
    return "Não comece nem termine com _.";
  }
  if (nome.includes("__")) return "Não use __ seguido.";
  if (NICKS_RESERVADOS.has(semAcento(nome).replace(/_/g, ""))) {
    return "Esse nome está indisponível.";
  }
  // Comparação sem acento: como o servidor normaliza, "aná" e o
  // login "ana" virariam o mesmo nome público.
  if (login && semAcento(nome) === semAcento(normalizarNick(login))) {
    return "O nome de exibição precisa ser diferente do login, porque o login é privado e não pode aparecer para outras pessoas.";
  }
  return null;
}

export function validarSenha(
  senha: string,
  opcoes: { criacao?: boolean; nick?: string } = {},
): string | null {
  if (!senha) return "Digite sua senha.";
  if (senha.length > SENHA_MAXIMA) {
    return `A senha pode ter no máximo ${SENHA_MAXIMA} caracteres.`;
  }
  // O mínimo vale também para entrar: senha menor que isso nunca
  // poderia ser a da conta, então nem chama o servidor.
  if (senha.length < SENHA_MINIMA) {
    return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
  }
  if (!opcoes.criacao) return null;
  const nick = opcoes.nick ? normalizarNick(opcoes.nick) : "";
  if (nick && senha.toLocaleLowerCase("pt-BR") === nick) {
    return "A senha não pode ser igual ao login.";
  }
  if (SENHAS_COMUNS.has(senha.toLocaleLowerCase("pt-BR"))) {
    return "Essa senha é muito comum. Escolha outra.";
  }
  return null;
}

export type ForcaSenha = {
  nivel: 0 | 1 | 2 | 3 | 4;
  rotulo: string;
  dica: string;
};

// Força simples e explicável: comprimento pesa mais que misturar
// símbolos, para uma frase longa não parecer fraca só por não ter
// caractere especial.
export function avaliarForcaSenha(senha: string, nick = ""): ForcaSenha {
  if (!senha) {
    return {
      nivel: 0,
      rotulo: "Força da senha",
      dica: `Use pelo menos ${SENHA_MINIMA} caracteres. Uma frase que só você sabe funciona bem.`,
    };
  }
  if (validarSenha(senha, { criacao: true, nick })) {
    return {
      nivel: 1,
      rotulo: "Senha fraca",
      dica:
        senha.length < SENHA_MINIMA
          ? `Faltam ${SENHA_MINIMA - senha.length} caracteres para o mínimo.`
          : "Troque essa senha por uma menos óbvia.",
    };
  }

  let pontos = 1;
  if (senha.length >= 14) pontos += 1;
  if (senha.length >= 20) pontos += 1;
  const classes = [
    /[a-zà-ÿ]/.test(senha),
    /[A-ZÀ-Ÿ]/.test(senha),
    /\d/.test(senha),
    /[^\p{L}\p{N}\s]/u.test(senha),
    /\s/.test(senha),
  ].filter(Boolean).length;
  if (classes >= 3) pontos += 1;
  if (/^(.)\1+$/.test(senha)) pontos = 1;

  const nivel = Math.min(4, Math.max(2, pontos)) as ForcaSenha["nivel"];
  if (nivel === 2) {
    return {
      nivel,
      rotulo: "Senha razoável",
      dica: "Mais alguns caracteres deixam a senha bem melhor.",
    };
  }
  if (nivel === 3) {
    return {
      nivel,
      rotulo: "Senha boa",
      dica: "Boa. Guarde a senha em um lugar seguro.",
    };
  }
  return {
    nivel,
    rotulo: "Senha forte",
    dica: "Ótima. Guarde a senha em um lugar seguro.",
  };
}

// Código de recuperação: 16 caracteres em 4 blocos. A pessoa pode
// colar com ou sem os traços e em minúsculas; o envio vai sempre no
// formato canônico XXXX-XXXX-XXXX-XXXX.
export function normalizarCodigoRecuperacao(codigo: string): string {
  const limpo = codigo.replace(/[^a-z0-9]/gi, "").toUpperCase();
  if (limpo.length !== 16) return codigo.trim().toUpperCase();
  return [0, 4, 8, 12].map((inicio) => limpo.slice(inicio, inicio + 4)).join("-");
}

export function validarCodigoRecuperacao(codigo: string): string | null {
  if (!codigo.trim()) return "Digite o código de recuperação.";
  const limpo = codigo.replace(/[^a-z0-9]/gi, "");
  if (limpo.length !== 16 || /[^a-z0-9\s-]/i.test(codigo)) {
    return "O código tem 16 caracteres, em 4 blocos como XXXX-XXXX-XXXX-XXXX.";
  }
  return null;
}
