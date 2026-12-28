// Двусторонний поток для кодека сохранения: одно описание раскладки служит и чтению, и записи.
// Правило записи кодека: `io.u32(v?.поле)` — при чтении аргумент не нужен (undefined) и значение берётся из потока,
// при записи значение пишется и возвращается. Порядок вычисления свойств объектного литерала в JS — порядок в тексте,
// поэтому литерал `{ a: io.u8(v?.a), b: io.u32(v?.b) }` читает и пишет поля ровно в этом порядке.
//
// Учёт байтов (только при чтении): named — поле с именем по коду/эталону; struct — служебное (счётчик, метка класса,
// флаг «есть», \0, сигнатура); unknown — разобрано структурно, смысла нет
// (unk*); opaque — блок без внутренней раскладки. Чистый код: без fs/DOM.

export type ByteKind = 'named' | 'struct' | 'unknown' | 'opaque';
export interface ByteStats { named: number; struct: number; unknown: number; opaque: number }

export class SaveFormatError extends Error {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(`${message} (offset 0x${offset.toString(16)})`);
    this.name = 'SaveFormatError';
    this.offset = offset;
  }
}

export interface Io {
  readonly reading: boolean;
  readonly pos: number;
  readonly stats: ByteStats;
  u8(v: number | undefined, k?: ByteKind): number;
  u16(v: number | undefined, k?: ByteKind): number;
  u32(v: number | undefined, k?: ByteKind): number;
  i32(v: number | undefined, k?: ByteKind): number;
  /** short оригинала (2 байта дополнительным кодом): читается со знаком; пишется −0x8000…0xffff как есть (замечание 65). */
  i16(v: number | undefined, k?: ByteKind): number;
  /** n байт как массив чисел 0..255. */
  bytes(n: number, v: readonly number[] | undefined, k?: ByteKind): number[];
  /** Строка latin1 ровно из n байт (без обрезки по \0 — без потерь). */
  latin1(n: number, v: string | undefined, k?: ByteKind): string;
  /** Проверка инварианта из кода: при чтении — ошибка формата, при записи — ошибка состояния. */
  check(cond: boolean, what: string): void;
}

const u8s = (n: number) => new Array<number>(n);

export class ReadIo implements Io {
  readonly reading = true;
  readonly stats: ByteStats = { named: 0, struct: 0, unknown: 0, opaque: 0 };
  private p = 0;
  private readonly dv: DataView;
  private readonly buf: Uint8Array;
  constructor(buf: Uint8Array) { this.buf = buf; this.dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); }
  get pos(): number { return this.p; }
  get remaining(): number { return this.buf.byteLength - this.p; }
  private adv(n: number, k: ByteKind): number {
    const at = this.p;
    if (at + n > this.buf.byteLength) throw new SaveFormatError(`reading ${n} byte${n === 1 ? '' : 's'} past the end of the file (${this.buf.byteLength})`, at);
    this.p += n;
    this.stats[k] += n;
    return at;
  }
  u8(_v: number | undefined, k: ByteKind = 'named'): number { return this.dv.getUint8(this.adv(1, k)); }
  u16(_v: number | undefined, k: ByteKind = 'named'): number { return this.dv.getUint16(this.adv(2, k), true); }
  u32(_v: number | undefined, k: ByteKind = 'named'): number { return this.dv.getUint32(this.adv(4, k), true); }
  i32(_v: number | undefined, k: ByteKind = 'named'): number { return this.dv.getInt32(this.adv(4, k), true); }
  i16(_v: number | undefined, k: ByteKind = 'named'): number { return this.dv.getInt16(this.adv(2, k), true); }
  bytes(n: number, _v: readonly number[] | undefined, k: ByteKind = 'named'): number[] {
    const at = this.adv(n, k);
    const a = u8s(n);
    for (let i = 0; i < n; i++) a[i] = this.buf[at + i];
    return a;
  }
  latin1(n: number, _v: string | undefined, k: ByteKind = 'named'): string {
    const at = this.adv(n, k);
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.buf[at + i]);
    return s;
  }
  check(cond: boolean, what: string): void { if (!cond) throw new SaveFormatError(`save: ${what}`, this.p); }
}

export class WriteIo implements Io {
  readonly reading = false;
  readonly stats: ByteStats = { named: 0, struct: 0, unknown: 0, opaque: 0 };
  private buf = new Uint8Array(1 << 20);
  private dv = new DataView(this.buf.buffer);
  private p = 0;
  get pos(): number { return this.p; }
  private room(n: number): number {
    if (this.p + n > this.buf.length) {
      let size = this.buf.length * 2;
      while (size < this.p + n) size *= 2;
      const b = new Uint8Array(size);
      b.set(this.buf.subarray(0, this.p));
      this.buf = b;
      this.dv = new DataView(b.buffer);
    }
    const at = this.p;
    this.p += n;
    return at;
  }
  private need<T>(v: T | undefined): T {
    if (v === undefined) throw new SaveFormatError('write: missing field value', this.p);
    return v;
  }
  private int(v: number | undefined, lo: number, hi: number): number {
    const x = this.need(v);
    if (!Number.isInteger(x) || x < lo || x > hi) throw new SaveFormatError(`write: value ${x} is outside [${lo}, ${hi}]`, this.p);
    return x;
  }
  // room() при росте подменяет this.dv — место брать ДО обращения к this.dv (замечание 41)
  u8(v: number | undefined): number { const x = this.int(v, 0, 0xff); const at = this.room(1); this.dv.setUint8(at, x); return x; }
  u16(v: number | undefined): number { const x = this.int(v, 0, 0xffff); const at = this.room(2); this.dv.setUint16(at, x, true); return x; }
  u32(v: number | undefined): number { const x = this.int(v, 0, 0xffffffff); const at = this.room(4); this.dv.setUint32(at, x, true); return x; }
  i32(v: number | undefined): number { const x = this.int(v, -0x80000000, 0x7fffffff); const at = this.room(4); this.dv.setInt32(at, x, true); return x; }
  // число: short — и знаковое −0x8000…−1, и то же беззнаковым 0x8000…0xffff (байты одни); в ответ — знаковое, как прочтётся
  i16(v: number | undefined): number { const x = this.int(v, -0x8000, 0xffff); const at = this.room(2); this.dv.setUint16(at, x & 0xffff, true); return (x << 16) >> 16; }
  bytes(n: number, v: readonly number[] | undefined): number[] {
    const a = this.need(v);
    if (a.length !== n) throw new SaveFormatError(`write: expected ${n} bytes, got ${a.length}`, this.p);
    const at = this.room(n);
    for (let i = 0; i < n; i++) {
      const x = a[i];
      if (!Number.isInteger(x) || x < 0 || x > 0xff) throw new SaveFormatError(`write: byte ${x}`, at + i);
      this.buf[at + i] = x;
    }
    return a as number[];
  }
  latin1(n: number, v: string | undefined): string {
    const s = this.need(v);
    if (s.length !== n) throw new SaveFormatError(`write: string of length ${s.length}, expected ${n}`, this.p);
    const at = this.room(n);
    for (let i = 0; i < n; i++) {
      const c = s.charCodeAt(i);
      if (c > 0xff) throw new SaveFormatError(`write: character outside latin1 (${c})`, at + i);
      this.buf[at + i] = c;
    }
    return s;
  }
  check(cond: boolean, what: string): void { if (!cond) throw new SaveFormatError(`state: ${what}`, this.p); }
  result(): Uint8Array { return this.buf.slice(0, this.p); }
}

/** Массив из n записей: при записи n = длина массива в состоянии. */
export function list<T>(io: Io, n: number, v: readonly T[] | undefined, item: (x: T | undefined, i: number) => T): T[] {
  const a: T[] = [];
  for (let i = 0; i < n; i++) a.push(item(v?.[i], i));
  return a;
}

/** n однотипных полей. */
export function nums(io: Io, n: number, v: readonly number[] | undefined, f: (io: Io, x: number | undefined) => number): number[] {
  if (!io.reading && v?.length !== n) io.check(false, `expected ${n} numbers, got ${v?.length}`);
  return list(io, n, v, x => f(io, x));
}

export const u8 = (k: ByteKind = 'named') => (io: Io, x: number | undefined) => io.u8(x, k);
export const u16 = (k: ByteKind = 'named') => (io: Io, x: number | undefined) => io.u16(x, k);
export const u32 = (k: ByteKind = 'named') => (io: Io, x: number | undefined) => io.u32(x, k);
export const i16 = (k: ByteKind = 'named') => (io: Io, x: number | undefined) => io.i16(x, k);
