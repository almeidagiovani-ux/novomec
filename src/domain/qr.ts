// Gerador de QR Code (ISO/IEC 18004) só para o Pix de apoio: modo byte, correção M, versões 1 a 10.
// Sem dependência externa (docs/DECISIONS.md, R9). Convenção: x = coluna, y = linha.

type Block = { count: number; data: number }[];
const VERSIONS_M: { ec: number; blocks: Block; align: number[]; remainder: number }[] = [
  { ec: 10, blocks: [{ count: 1, data: 16 }], align: [], remainder: 0 },
  { ec: 16, blocks: [{ count: 1, data: 28 }], align: [6, 18], remainder: 7 },
  { ec: 26, blocks: [{ count: 1, data: 44 }], align: [6, 22], remainder: 7 },
  { ec: 18, blocks: [{ count: 2, data: 32 }], align: [6, 26], remainder: 7 },
  { ec: 24, blocks: [{ count: 2, data: 43 }], align: [6, 30], remainder: 7 },
  { ec: 16, blocks: [{ count: 4, data: 27 }], align: [6, 34], remainder: 7 },
  { ec: 18, blocks: [{ count: 4, data: 31 }], align: [6, 22, 38], remainder: 0 },
  { ec: 22, blocks: [{ count: 2, data: 38 }, { count: 2, data: 39 }], align: [6, 24, 42], remainder: 0 },
  { ec: 22, blocks: [{ count: 3, data: 36 }, { count: 2, data: 37 }], align: [6, 26, 46], remainder: 0 },
  { ec: 26, blocks: [{ count: 4, data: 43 }, { count: 1, data: 44 }], align: [6, 28, 50], remainder: 0 },
];

// Aritmética em GF(256) com o polinômio 0x11D.
const EXP = new Array<number>(512);
const LOG = new Array<number>(256);
{
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = value;
    LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255]!;
}
function multiply(a: number, b: number) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!;
}

/** Polinômio gerador de grau n (coeficientes do termo mais alto para o mais baixo, sem o 1 inicial). */
function generator(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j]!;
      next[j + 1] ^= multiply(poly[j]!, EXP[i]!);
    }
    poly = next;
  }
  return poly.slice(1);
}

/** Códigos de correção Reed–Solomon de um bloco. */
export function reedSolomon(data: readonly number[], degree: number) {
  const divisor = generator(degree);
  const result = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ result.shift()!;
    result.push(0);
    for (let i = 0; i < degree; i += 1) result[i] ^= multiply(divisor[i]!, factor);
  }
  return result;
}

function utf8(text: string) {
  return [...new TextEncoder().encode(text)];
}

function chooseVersion(length: number) {
  for (let version = 1; version <= VERSIONS_M.length; version += 1) {
    const info = VERSIONS_M[version - 1]!;
    const capacityBits = info.blocks.reduce((sum, block) => sum + block.count * block.data, 0) * 8;
    const countBits = version <= 9 ? 8 : 16;
    if (4 + countBits + length * 8 <= capacityBits) return version;
  }
  throw new Error("Texto longo demais para o QR Code do Pix.");
}

/** Palavras de dados com cabeçalho, terminador e preenchimento. */
export function dataCodewords(bytes: readonly number[], version: number) {
  const info = VERSIONS_M[version - 1]!;
  const capacity = info.blocks.reduce((sum, block) => sum + block.count * block.data, 0);
  const bits: number[] = [];
  const push = (value: number, length: number) => { for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  for (let pad = 0; words.length < capacity; pad += 1) words.push(pad % 2 ? 0x11 : 0xec);
  return words;
}

/** Divide em blocos, calcula a correção e intercala, como a norma pede. */
export function finalCodewords(data: readonly number[], version: number) {
  const info = VERSIONS_M[version - 1]!;
  const blocks: { data: number[]; ec: number[] }[] = [];
  let offset = 0;
  for (const group of info.blocks) {
    for (let i = 0; i < group.count; i += 1) {
      const slice = data.slice(offset, offset + group.data);
      offset += group.data;
      blocks.push({ data: slice, ec: reedSolomon(slice, info.ec) });
    }
  }
  const result: number[] = [];
  const longest = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < longest; i += 1) for (const block of blocks) if (i < block.data.length) result.push(block.data[i]!);
  for (let i = 0; i < info.ec; i += 1) for (const block of blocks) result.push(block.ec[i]!);
  return result;
}

export function formatBits(mask: number) {
  const data = (0b00 << 3) | mask; // correção M = 00
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

export function versionBits(version: number) {
  let rem = version;
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class Matrix {
  readonly size: number;
  readonly modules: boolean[][];
  readonly reserved: boolean[][];
  readonly version: number;
  constructor(version: number) {
    this.version = version;
    this.size = version * 4 + 17;
    this.modules = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.reserved = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
  }
  set(x: number, y: number, dark: boolean) {
    this.modules[y]![x] = dark;
    this.reserved[y]![x] = true;
  }
  finder(cx: number, cy: number) {
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
      const x = cx + dx; const y = cy + dy;
      if (x < 0 || y < 0 || x >= this.size || y >= this.size) continue;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      this.set(x, y, distance !== 2 && distance !== 4);
    }
  }
  alignment(cx: number, cy: number) {
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) this.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  functionPatterns() {
    for (let i = 0; i < this.size; i += 1) { this.set(6, i, i % 2 === 0); this.set(i, 6, i % 2 === 0); }
    this.finder(3, 3); this.finder(this.size - 4, 3); this.finder(3, this.size - 4);
    const align = VERSIONS_M[this.version - 1]!.align;
    for (const ay of align) for (const ax of align) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === align.at(-1)) || (ax === align.at(-1) && ay === 6)) continue;
      this.alignment(ax, ay);
    }
    this.format(0); // reserva as posições; o valor real vem depois da máscara
    if (this.version >= 7) {
      const bits = versionBits(this.version);
      for (let i = 0; i < 18; i += 1) {
        const dark = ((bits >>> i) & 1) === 1;
        const a = this.size - 11 + (i % 3); const b = Math.floor(i / 3);
        this.set(a, b, dark); this.set(b, a, dark);
      }
    }
  }
  format(mask: number) {
    const bits = formatBits(mask);
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i += 1) this.set(8, i, bit(i));
    this.set(8, 7, bit(6)); this.set(8, 8, bit(7)); this.set(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) this.set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) this.set(this.size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) this.set(8, this.size - 15 + i, bit(i));
    this.set(8, this.size - 8, true); // módulo escuro fixo
  }
  place(codewords: readonly number[]) {
    let i = 0;
    const total = codewords.length * 8;
    for (let right = this.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < this.size; vert += 1) {
        for (let j = 0; j < 2; j += 1) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? this.size - 1 - vert : vert;
          if (this.reserved[y]![x]) continue;
          this.modules[y]![x] = i < total ? ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1 : false;
          i += 1;
        }
      }
    }
  }
  applyMask(mask: number) {
    const test = MASKS[mask]!;
    for (let y = 0; y < this.size; y += 1) for (let x = 0; x < this.size; x += 1) {
      if (!this.reserved[y]![x] && test(x, y)) this.modules[y]![x] = !this.modules[y]![x];
    }
  }
  penalty() {
    const m = this.modules; const n = this.size;
    let score = 0;
    const runs = (get: (i: number, j: number) => boolean) => {
      for (let i = 0; i < n; i += 1) {
        let run = 1;
        for (let j = 1; j <= n; j += 1) {
          if (j < n && get(i, j) === get(i, j - 1)) { run += 1; continue; }
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
    };
    runs((i, j) => m[i]![j]!);
    runs((i, j) => m[j]![i]!);
    for (let y = 0; y < n - 1; y += 1) for (let x = 0; x < n - 1; x += 1) {
      const c = m[y]![x];
      if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) score += 3;
    }
    const patterns = [[1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]];
    for (let i = 0; i < n; i += 1) for (let j = 0; j + 11 <= n; j += 1) {
      for (const pattern of patterns) {
        if (pattern.every((bit, k) => m[i]![j + k] === (bit === 1))) score += 40;
        if (pattern.every((bit, k) => m[j + k]![i] === (bit === 1))) score += 40;
      }
    }
    const dark = m.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
    score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return score;
  }
}

export type QrCode = { version: number; size: number; mask: number; modules: boolean[][] };

/** Gera o QR Code; sem `mask`, escolhe a de menor penalidade. */
export function encodeQr(text: string, forcedMask?: number): QrCode {
  const bytes = utf8(text);
  const version = chooseVersion(bytes.length);
  const codewords = finalCodewords(dataCodewords(bytes, version), version);
  let best: { mask: number; matrix: Matrix; score: number } | null = null;
  for (const mask of forcedMask === undefined ? [0, 1, 2, 3, 4, 5, 6, 7] : [forcedMask]) {
    const matrix = new Matrix(version);
    matrix.functionPatterns();
    matrix.place(codewords);
    matrix.applyMask(mask);
    matrix.format(mask);
    const score = matrix.penalty();
    if (!best || score < best.score) best = { mask, matrix, score };
  }
  return { version, size: best!.matrix.size, mask: best!.mask, modules: best!.matrix.modules };
}

/** Caminho SVG (um retângulo por módulo escuro, unidos por linha), com margem de 4 módulos. */
export function qrSvgPath(code: QrCode, quiet = 4) {
  const parts: string[] = [];
  code.modules.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) { x += 1; continue; }
      const start = x;
      while (x < row.length && row[x]) x += 1;
      parts.push(`M${start + quiet} ${y + quiet}h${x - start}v1h-${x - start}z`);
    }
  });
  return { path: parts.join(""), viewBox: `0 0 ${code.size + quiet * 2} ${code.size + quiet * 2}` };
}
