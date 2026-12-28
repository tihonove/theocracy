// Этап 61: битовый читатель (старший бит первым) и таблицы кодов переменной длины для MPEG-1 (ISO 11172-2/-3).
// Чистые функции и простые классы — работают и в Node (тесты), и в браузере/воркере.

/** Читатель битов поверх куска байт [start, end). За концом читает нули. */
export class BitReader {
  data: Uint8Array;
  pos: number; // в битах от начала data
  end: number; // граница в битах
  constructor(data: Uint8Array, start = 0, end = data.length) {
    this.data = data; this.pos = start * 8; this.end = end * 8;
  }
  /** 32 бита начиная с бита p (за концом — нули). */
  private word(p: number): number {
    const d = this.data, i = p >> 3, lim = this.end >> 3;
    const b0 = i < lim ? d[i] : 0, b1 = i + 1 < lim ? d[i + 1] : 0, b2 = i + 2 < lim ? d[i + 2] : 0, b3 = i + 3 < lim ? d[i + 3] : 0;
    const b4 = i + 4 < lim ? d[i + 4] : 0, s = p & 7;
    const w = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
    return s === 0 ? w : ((w << s) | (b4 >>> (8 - s))) >>> 0;
  }
  /** Следующие n бит (1..32) без сдвига. */
  peek(n: number): number { return n === 32 ? this.word(this.pos) : this.word(this.pos) >>> (32 - n); }
  read(n: number): number { const v = this.peek(n); this.pos += n; return v; }
  bit(): number { return this.read(1); }
  skip(n: number): void { this.pos += n; }
  left(): number { return this.end - this.pos; }
  /** Подровнять к байту. */
  align(): void { this.pos = (this.pos + 7) & ~7; }
}

/**
 * Таблица кода переменной длины: индекс — следующие `bits` бит, значение — (value << 8) | длина (0 — нет такого кода).
 * Коды задаются строками из 0/1 (пробелы игнорируются), как в таблицах стандарта.
 */
export interface Vlc { bits: number; table: Int32Array }

export function buildVlc(codes: readonly (readonly [string, number])[], bits?: number): Vlc {
  const list = codes.map(([c, v]) => [c.replace(/ /g, ''), v] as const);
  const max = bits ?? Math.max(...list.map(([c]) => c.length));
  const table = new Int32Array(1 << max);
  for (const [c, v] of list) {
    if (c.length > max) throw new Error(`code ${c} is longer than the table`);
    const base = parseInt(c, 2) << (max - c.length), n = 1 << (max - c.length);
    for (let i = 0; i < n; i++) {
      if (table[base + i] !== 0) throw new Error(`codes overlap: ${c}`);
      table[base + i] = (v << 8) | c.length;
    }
  }
  return { bits: max, table };
}

/** Прочитать значение кода; -1 — нет такого кода (поток испорчен). */
export function readVlc(r: BitReader, v: Vlc): number {
  const e = v.table[r.peek(v.bits)];
  if (e === 0) return -1;
  r.pos += e & 0xff;
  return e >> 8;
}

/** Сумма Крафта 2^-длина по кодам — для проверки таблиц (полный префиксный код даёт 1). */
export function kraft(codes: readonly (readonly [string, number])[]): number {
  let s = 0;
  for (const [c] of codes) s += 2 ** -c.replace(/ /g, '').length;
  return s;
}
