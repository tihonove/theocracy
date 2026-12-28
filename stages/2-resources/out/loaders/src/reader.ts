// Общий читатель байтов (little-endian) с учётом покрытия: каждый прочитанный байт помечается.
// Основа «уровня 1»: после разбора файла должно быть 0 неучтённых байтов (coverage().uncovered === 0).
// Чистый код: без fs/DOM, работает и в node, и в браузере.

export interface Range { start: number; end: number } // [start, end)

export interface Coverage {
  size: number;          // размер файла
  covered: number;       // байтов учтено хотя бы раз
  uncovered: number;     // байтов не учтено ни разу (для уровня 1 должно быть 0)
  gaps: Range[];         // неучтённые диапазоны (первые 32)
  overlapped: number;    // байтов, учтённых больше одного раза (не ошибка: общие данные, повторное чтение)
}

export class FormatError extends Error {
  readonly offset?: number;
  constructor(message: string, offset?: number) {
    super(offset === undefined ? message : `${message} (offset 0x${offset.toString(16)})`);
    this.name = 'FormatError';
    this.offset = offset;
  }
}

export class ByteReader {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  pos = 0;
  /** Если задан — журнал учтённых диапазонов по порядку: [start, length, start, length, …] (листовые поля разбора; уровень 2). */
  log?: number[];
  private readonly hits: Uint8Array; // сколько раз байт учтён (насыщение на 255)

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.hits = new Uint8Array(bytes.byteLength);
  }

  get length(): number { return this.bytes.byteLength; }
  get remaining(): number { return this.length - this.pos; }
  get eof(): boolean { return this.pos >= this.length; }

  /** Пометить диапазон как учтённый (без чтения). Для данных, разобранных «по месту». */
  mark(start: number, length: number): void {
    this.check(start, length);
    if (this.log) this.log.push(start, length);
    const h = this.hits;
    for (let i = start; i < start + length; i++) if (h[i] < 255) h[i]++;
  }

  seek(pos: number): this {
    if (pos < 0 || pos > this.length) throw new FormatError(`seek past the end of the file (${this.length})`, pos);
    this.pos = pos;
    return this;
  }

  /** Сырые байты (подмассив без копирования), помечаются учтёнными. */
  bytesAt(start: number, length: number): Uint8Array {
    this.mark(start, length);
    return this.bytes.subarray(start, start + length);
  }
  take(length: number): Uint8Array { const b = this.bytesAt(this.pos, length); this.pos += length; return b; }

  u8(): number { const p = this.adv(1); return this.view.getUint8(p); }
  i8(): number { const p = this.adv(1); return this.view.getInt8(p); }
  u16(): number { const p = this.adv(2); return this.view.getUint16(p, true); }
  i16(): number { const p = this.adv(2); return this.view.getInt16(p, true); }
  u32(): number { const p = this.adv(4); return this.view.getUint32(p, true); }
  i32(): number { const p = this.adv(4); return this.view.getInt32(p, true); }
  f32(): number { const p = this.adv(4); return this.view.getFloat32(p, true); }
  u16be(): number { const p = this.adv(2); return this.view.getUint16(p, false); }
  u32be(): number { const p = this.adv(4); return this.view.getUint32(p, false); }

  /** Строка фиксированной длины в latin1 (байт = символ); по умолчанию обрезается по первому \0. */
  str(length: number, cut0 = true): string {
    const b = this.take(length);
    let n = b.length;
    if (cut0) { const z = b.indexOf(0); if (z >= 0) n = z; }
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(b[i]);
    return s;
  }

  /** Строка до \0 включительно (терминатор учтён, в результат не входит). */
  cstr(): string {
    const z = this.bytes.indexOf(0, this.pos);
    if (z < 0) throw new FormatError('no \\0 at the end of the string', this.pos);
    return this.str(z - this.pos + 1);
  }

  /** Проверить сигнатуру (latin1) и учесть её байты. */
  expectMagic(magic: string): void {
    const at = this.pos;
    const got = this.str(magic.length, false);
    if (got !== magic) throw new FormatError(`expected signature ${JSON.stringify(magic)}, got ${JSON.stringify(got)}`, at);
  }

  /** Байты, которые обязаны быть нулями (выравнивание, резерв): учитываются, иначе ошибка. */
  zeros(length: number): void {
    const at = this.pos;
    const b = this.take(length);
    const i = b.findIndex(x => x !== 0);
    if (i >= 0) throw new FormatError(`expected zeros, got byte ${b[i]}`, at + i);
  }

  /** Конец разбора: позиция должна быть ровно в конце файла. */
  expectEnd(): void {
    if (this.pos !== this.length) throw new FormatError(`parsing finished with ${this.length - this.pos} bytes left`, this.pos);
  }

  coverage(): Coverage {
    const h = this.hits;
    let covered = 0, overlapped = 0;
    const gaps: Range[] = [];
    let gapStart = -1;
    for (let i = 0; i < h.length; i++) {
      if (h[i]) {
        covered++;
        if (h[i] > 1) overlapped++;
        if (gapStart >= 0) { if (gaps.length < 32) gaps.push({ start: gapStart, end: i }); gapStart = -1; }
      } else if (gapStart < 0) gapStart = i;
    }
    if (gapStart >= 0 && gaps.length < 32) gaps.push({ start: gapStart, end: h.length });
    return { size: h.length, covered, uncovered: h.length - covered, gaps, overlapped };
  }

  private check(start: number, length: number): void {
    if (length < 0 || start < 0 || start + length > this.length)
      throw new FormatError(`reading ${length} bytes past the end of the file (${this.length})`, start);
  }
  private adv(n: number): number { const p = this.pos; this.mark(p, n); this.pos += n; return p; }
}

/** Функция разбора формата поверх читателя. */
export type ReadFn<T> = (r: ByteReader) => T;

/** Разобрать и вернуть результат вместе с покрытием (не бросает из-за остатка — для отчётов уровня 1). */
export function measure<T>(bytes: Uint8Array, read: ReadFn<T>): { value: T; coverage: Coverage } {
  const r = new ByteReader(bytes);
  const value = read(r);
  return { value, coverage: r.coverage() };
}

/** Строгий разбор: бросает FormatError, если хоть один байт не учтён. На этом строятся parse<Имя>(). */
export function parseStrict<T>(bytes: Uint8Array, read: ReadFn<T>, what = 'file'): T {
  const { value, coverage } = measure(bytes, read);
  if (coverage.uncovered) {
    const g = coverage.gaps.slice(0, 4).map(x => `0x${x.start.toString(16)}..0x${x.end.toString(16)}`).join(', ');
    throw new FormatError(`${what}: ${coverage.uncovered} of ${coverage.size} bytes not accounted for (${g})`);
  }
  return value;
}
