// Статический разбор бинарников игры для уровня 3 (использование ресурсов): ELF32 i386 без символов.
// Что умеет: секции; строки .rodata (адрес → текст); кто ссылается на адрес — 4-байтовое значение адреса
// в .text (код: push $imm / mov $imm) или в .data (таблица указателей); начало функции — ближайший
// пролог `55 89 e5` (push %ebp; mov %esp,%ebp) не дальше ссылки. Всё детерминированно, без objdump/Ghidra.
// Только node.

export interface Section { name: string; addr: number; offset: number; size: number }

export interface Elf {
  bytes: Uint8Array;
  sections: Map<string, Section>;
}

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

export function parseElf(bytes: Uint8Array): Elf {
  const v = dv(bytes);
  if (v.getUint32(0, false) !== 0x7f454c46 || bytes[4] !== 1) throw new Error('не ELF32');
  const shoff = v.getUint32(0x20, true), shentsize = v.getUint16(0x2e, true);
  const shnum = v.getUint16(0x30, true), shstrndx = v.getUint16(0x32, true);
  const raw: { nameOff: number; addr: number; offset: number; size: number }[] = [];
  for (let i = 0; i < shnum; i++) {
    const o = shoff + i * shentsize;
    raw.push({ nameOff: v.getUint32(o, true), addr: v.getUint32(o + 12, true), offset: v.getUint32(o + 16, true), size: v.getUint32(o + 20, true) });
  }
  const strtab = raw[shstrndx];
  const sections = new Map<string, Section>();
  for (const s of raw) {
    let e = strtab.offset + s.nameOff;
    while (bytes[e]) e++;
    const name = Buffer.from(bytes.subarray(strtab.offset + s.nameOff, e)).toString('latin1');
    if (name) sections.set(name, { name, addr: s.addr, offset: s.offset, size: s.size });
  }
  return { bytes, sections };
}

export function section(elf: Elf, name: string): Section {
  const s = elf.sections.get(name);
  if (!s) throw new Error(`нет секции ${name}`);
  return s;
}

/** Печатные строки (≥ minLen, оканчиваются \0) секции: адрес → текст. */
// `tails`: ещё и «хвосты» строки, начинающиеся с этих подстрок не в начале (код может ссылаться внутрь
// строки: «Cdata/radar/back800.raw» — ссылка на «data/radar/back800.raw» с адреса +1).
export function sectionStrings(elf: Elf, name: string, minLen = 4, tails: string[] = []): Map<number, string> {
  const s = section(elf, name);
  const out = new Map<number, string>();
  const b = elf.bytes;
  let start = -1;
  for (let i = s.offset; i < s.offset + s.size; i++) {
    const c = b[i];
    if ((c >= 0x20 && c <= 0x7e) || c === 0x09 || c === 0x0a) { if (start < 0) start = i; continue; }
    if (c === 0 && start >= 0 && i - start >= minLen) {
      const t = Buffer.from(b.subarray(start, i)).toString('latin1');
      out.set(s.addr + (start - s.offset), t);
      for (const tail of tails) for (let k = t.indexOf(tail, 1); k > 0; k = t.indexOf(tail, k + 1))
        out.set(s.addr + (start - s.offset) + k, t.slice(k));
    }
    start = -1;
  }
  return out;
}

/** Строка по виртуальному адресу (до \0), если адрес попадает в секцию. */
export function stringAt(elf: Elf, addr: number): string | null {
  for (const s of elf.sections.values()) {
    if (addr < s.addr || addr >= s.addr + s.size || s.offset === 0) continue;
    const o = s.offset + (addr - s.addr);
    let e = o;
    while (e < elf.bytes.length && elf.bytes[e]) e++;
    return Buffer.from(elf.bytes.subarray(o, e)).toString('latin1');
  }
  return null;
}

export function u32At(elf: Elf, addr: number): number | null {
  for (const s of elf.sections.values()) {
    if (addr < s.addr || addr + 4 > s.addr + s.size || s.offset === 0) continue;
    return dv(elf.bytes).getUint32(s.offset + (addr - s.addr), true);
  }
  return null;
}

/** Все места секции, где лежит 4-байтовое значение из targets: значение → адреса мест. */
export function findU32(elf: Elf, sectionName: string, targets: Set<number>): Map<number, number[]> {
  const s = section(elf, sectionName);
  const v = dv(elf.bytes);
  const out = new Map<number, number[]>();
  for (let i = s.offset; i + 4 <= s.offset + s.size; i++) {
    const x = v.getUint32(i, true);
    if (!targets.has(x)) continue;
    const a = s.addr + (i - s.offset);
    const l = out.get(x);
    if (l) l.push(a); else out.set(x, [a]);
  }
  return out;
}

/** Начала функций в .text по прологу `55 89 e5`, по возрастанию. */
export function functionStarts(elf: Elf): number[] {
  const s = section(elf, '.text');
  const b = elf.bytes;
  const out: number[] = [];
  for (let i = s.offset; i + 3 <= s.offset + s.size; i++)
    if (b[i] === 0x55 && b[i + 1] === 0x89 && b[i + 2] === 0xe5) out.push(s.addr + (i - s.offset));
  return out;
}

/** Функция, которой принадлежит адрес: ближайшее начало ≤ addr (бинарный поиск). */
export function enclosing(starts: number[], addr: number): number {
  let lo = 0, hi = starts.length - 1, best = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (starts[m] <= addr) { best = starts[m]; lo = m + 1; } else hi = m - 1;
  }
  return best;
}

export const hex = (n: number): string => '0x' + n.toString(16);
