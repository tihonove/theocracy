// Читатель потока сохранения поверх ByteReader: учёт байтов по трём категориям и дерево секций.
//   known   — поле с известным (или уверенно угаданным ❓) смыслом: счётчики, метки классов, id, координаты…
//   unknown — структурно разобранное поле фиксированного размера без известного смысла (unknownN);
//   opaque  — непрозрачный блок (известна только длина из кода).
// Чистый код: без fs/DOM.

import { ByteReader, FormatError } from '../../reader.ts';

export type ByteCategory = 'known' | 'unknown' | 'opaque';
export interface ByteStats { known: number; unknown: number; opaque: number }

/** Секция потока: смещение и длина в файле, функция родного загрузчика, число записей (если это массив). */
export interface Section {
  name: string;
  offset: number;
  length: number;
  fn?: string;          // адрес родной функции-читателя (theocracy.real), напр. '0x81fba80'
  count?: number;       // число записей (для массивов/коллекций)
  children?: Section[];
}

export class SaveReader {
  readonly r: ByteReader;
  readonly stats: ByteStats = { known: 0, unknown: 0, opaque: 0 };
  readonly root: Section[] = [];
  private stack: Section[][] = [this.root];
  private open: Section[] = [];
  /** Глубина, до которой секции попадают в дерево (глубже — только учёт байтов, чтобы дерево не разрасталось). */
  sectionDepth = 3;
  /** Значения, нужные дальше по потоку, но не хранящиеся там повторно (напр. число провинций для cAIProvince). */
  readonly ctx: { provinceCount?: number } = {};

  constructor(r: ByteReader) { this.r = r; }

  get pos(): number { return this.r.pos; }
  get remaining(): number { return this.r.remaining; }

  private add(cat: ByteCategory, n: number): void { this.stats[cat] += n; }

  // --- известные поля ---
  u8(): number { this.add('known', 1); return this.r.u8(); }
  u16(): number { this.add('known', 2); return this.r.u16(); }
  i16(): number { this.add('known', 2); return this.r.i16(); }
  u32(): number { this.add('known', 4); return this.r.u32(); }
  i32(): number { this.add('known', 4); return this.r.i32(); }
  bool(): boolean { return this.u8() !== 0; }
  bytes(n: number): Uint8Array { this.add('known', n); return this.r.take(n); }
  /** Строка фиксированной длины (latin1, до \0). */
  str(n: number): string { this.add('known', n); return this.r.str(n); }

  // --- структурно разобранные, смысл неизвестен ---
  x8(): number { this.add('unknown', 1); return this.r.u8(); }
  x16(): number { this.add('unknown', 2); return this.r.u16(); }
  x32(): number { this.add('unknown', 4); return this.r.u32(); }
  xbytes(n: number): Uint8Array { this.add('unknown', n); return this.r.take(n); }
  /** n полей u32 без смысла. */
  x32s(n: number): number[] { const a: number[] = []; for (let i = 0; i < n; i++) a.push(this.x32()); return a; }

  // --- непрозрачный блок ---
  blob(n: number): Uint8Array { this.add('opaque', n); return this.r.take(n); }

  /** Проверка инварианта, выведенного из кода (иначе FormatError с текущим смещением). */
  check(cond: boolean, what: string): void { if (!cond) throw new FormatError(`savestate: ${what}`, this.pos); }

  /** Секция: всё, что прочитано внутри fn, — одна именованная запись дерева. */
  sec<T>(name: string, fn: string | undefined, body: () => T, count?: number): T {
    const parent = this.stack[this.stack.length - 1];
    const deep = this.stack.length > this.sectionDepth;
    const s: Section = { name, offset: this.pos, length: 0, fn };
    if (count !== undefined) s.count = count;
    if (!deep) { parent.push(s); s.children = []; this.stack.push(s.children); }
    this.open.push(s);
    try { return body(); }
    finally {
      this.open.pop();
      s.length = this.pos - s.offset;
      if (!deep) { this.stack.pop(); if (!s.children!.length) delete s.children; }
    }
  }

  /** Число записей текущей (открытой) секции — когда счётчик читается внутри неё. */
  setCount(n: number): void { const s = this.open[this.open.length - 1]; if (s) s.count = n; }

  /** Массив из n записей; секция с count. */
  arr<T>(name: string, fn: string | undefined, n: number, item: (i: number) => T): T[] {
    return this.sec(name, fn, () => { const a: T[] = []; for (let i = 0; i < n; i++) a.push(item(i)); return a; }, n);
  }
}

/** Сводка учёта: доли трёх категорий (от длины потока после заголовка). */
export function statsSummary(s: ByteStats): string {
  const t = s.known + s.unknown + s.opaque;
  const p = (x: number) => (t ? (100 * x / t).toFixed(1) : '0') + '%';
  return `известно ${s.known} (${p(s.known)}), структура без смысла ${s.unknown} (${p(s.unknown)}), непрозрачно ${s.opaque} (${p(s.opaque)}), всего ${t}`;
}
