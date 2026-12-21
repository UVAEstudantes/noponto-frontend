// Logica pura da atualizacao dentro do app: sem rede, sem arquivo, sem UI.
//
// Contrato esperado do backend em GET /app/versao, alem dos campos que ja
// existiam (versaoRecente, versaoMinimaSuportada, urlAtualizacao):
//   urlApk: string | null          URL direta do APK da versao anunciada
//   tamanhoBytes: number | null tamanho exato do APK, em bytes
//   sha256: string | null       SHA-256 do APK, hexadecimal
// Sem os tres campos validos nao ha download interno: o app mantem o
// comportamento antigo e abre urlAtualizacao (site) como antes.

export const PACOTE_PRODUCAO = 'com.guilhermedesales.nononto';

export interface AtualizacaoApk {
  versao: string;
  urlApk: string;
  tamanhoBytes: number;
  sha256: string;
}

// Forma minima da resposta de GET /app/versao que interessa aqui.
export interface VersaoAnunciada {
  versaoRecente?: string | null;
  urlApk?: string | null;
  tamanhoBytes?: number | null;
  sha256?: string | null;
}

// So o canal de producao atualiza por dentro. O pacote dev
// (com.guilhermedesales.nononto.dev) e os demais variantes ficam fora.
export function ehCanalProducao(pacote: string | null | undefined): boolean {
  return pacote === PACOTE_PRODUCAO;
}

// Valida o anuncio antes de confiar nele para baixar e instalar. Qualquer
// campo ausente ou fora do formato retorna null e o fluxo cai no site.
export function extrairAtualizacaoApk(
  info: VersaoAnunciada | null | undefined,
): AtualizacaoApk | null {
  if (!info?.versaoRecente?.trim()) return null;

  const urlApk = typeof info.urlApk === 'string' ? info.urlApk.trim() : '';
  let url: URL;
  try {
    url = new URL(urlApk);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;

  const tamanhoBytes = info.tamanhoBytes;
  if (
    typeof tamanhoBytes !== 'number' ||
    !Number.isInteger(tamanhoBytes) ||
    tamanhoBytes <= 0
  ) {
    return null;
  }

  const sha256 = typeof info.sha256 === 'string' ? info.sha256.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(sha256)) return null;

  return { versao: info.versaoRecente.trim(), urlApk, tamanhoBytes, sha256 };
}

export function formatarBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

// SHA-256 incremental em TypeScript puro. O APK tem dezenas de MB e o
// expo-crypto so faz digest de dados ja carregados na memoria; aqui o
// arquivo e lido em pedacos e cada pedaco entra no calculo, sem segurar
// o APK inteiro. Implementacao padrao do FIPS 180-4.
const K_SHA256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function girarDireita(valor: number, bits: number): number {
  return (valor >>> bits) | (valor << (32 - bits));
}

export class Sha256 {
  private estado = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);
  private pendente = new Uint8Array(64);
  private pendenteTamanho = 0;
  private totalBytes = 0;
  private finalizado = false;

  atualizar(dados: Uint8Array): void {
    if (this.finalizado) throw new Error('SHA-256 ja finalizado.');
    this.totalBytes += dados.length;
    let offset = 0;

    if (this.pendenteTamanho > 0) {
      const completar = Math.min(64 - this.pendenteTamanho, dados.length);
      this.pendente.set(dados.subarray(0, completar), this.pendenteTamanho);
      this.pendenteTamanho += completar;
      offset += completar;
      if (this.pendenteTamanho === 64) {
        this.processarBloco(this.pendente, 0);
        this.pendenteTamanho = 0;
      }
    }

    while (offset + 64 <= dados.length) {
      this.processarBloco(dados, offset);
      offset += 64;
    }

    if (offset < dados.length) {
      this.pendente.set(dados.subarray(offset), 0);
      this.pendenteTamanho = dados.length - offset;
    }
  }

  // Fecha o calculo e devolve o hash em hexadecimal minusculo.
  hex(): string {
    if (this.finalizado) throw new Error('SHA-256 ja finalizado.');
    this.finalizado = true;

    const bits = this.totalBytes * 8;
    const resto = this.pendenteTamanho;
    // Padding: 0x80, zeros ate sobrarem 8 bytes para o tamanho em bits.
    const tamanhoFinal = resto < 56 ? 64 : 128;
    const bloco = new Uint8Array(tamanhoFinal);
    bloco.set(this.pendente.subarray(0, resto), 0);
    bloco[resto] = 0x80;
    const visao = new DataView(bloco.buffer);
    visao.setUint32(tamanhoFinal - 4, bits >>> 0);
    visao.setUint32(tamanhoFinal - 8, Math.floor(bits / 0x100000000));
    for (let offset = 0; offset < tamanhoFinal; offset += 64) {
      this.processarBloco(bloco, offset);
    }

    return Array.from(this.estado, valor => valor.toString(16).padStart(8, '0')).join('');
  }

  private processarBloco(dados: Uint8Array, offset: number): void {
    const w = new Uint32Array(64);
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = (dados[j] << 24) | (dados[j + 1] << 16) | (dados[j + 2] << 8) | dados[j + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = girarDireita(w[i - 15], 7) ^ girarDireita(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = girarDireita(w[i - 2], 17) ^ girarDireita(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, h] = this.estado;
    for (let i = 0; i < 64; i++) {
      const soma1 = girarDireita(e, 6) ^ girarDireita(e, 11) ^ girarDireita(e, 25);
      const escolha = (e & f) ^ (~e & g);
      const temp1 = (h + soma1 + escolha + K_SHA256[i] + w[i]) | 0;
      const soma0 = girarDireita(a, 2) ^ girarDireita(a, 13) ^ girarDireita(a, 22);
      const maioria = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (soma0 + maioria) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    const valores = [a, b, c, d, e, f, g, h];
    for (let i = 0; i < 8; i++) {
      this.estado[i] = (this.estado[i] + valores[i]) | 0;
    }
  }
}
