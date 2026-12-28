// Файловая система ISO 9660 (+ Joliet) в браузере (этап 59): описатели тома с сектора 16, обход каталогов, файлы —
// окна источника (RandomAccess), без чтения образа целиком.
//   Описатель: тип @0, «CD001» @1; первичный (1) и дополнительный (2) — корневая запись каталога @156 (34 байта),
//   число блоков тома @80, длина блока @128. Joliet — дополнительный описатель с escape-последовательностью
//   «%/@», «%/C» или «%/E» @88; имена в нём — UCS-2 BE. Есть Joliet — берутся его имена (как при монтировании).
//   Запись каталога: длина @0 (0 — добивка до конца сектора), экстент LBA @2, размер @10, флаги @25 (2 — каталог,
//   0x80 — не последний экстент файла), длина имени @32, имя @33; «.» и «..» — имена 0x00 и 0x01. Версия «;1» и точка
//   в конце имени отбрасываются.
// Защита от мусора: пределы глубины, числа записей и размера каталога, каталог дважды не обходится.

import { concatSource, LOGICAL, sliceSource } from './cd-sectors.ts';
import type { RandomAccess } from './zip.ts';

export class IsoError extends Error {
  constructor(msg: string) { super(msg); this.name = 'IsoError'; }
}

export interface IsoFile {
  /** Путь от корня тома, через «/», без версии. */
  readonly path: string;
  readonly size: number;
  /** Первый блок (для отчёта и сортировки). */
  readonly lba: number;
  /** Файл кусками (окно образа). */
  access(): RandomAccess;
  read(): Promise<Uint8Array>;
}

export interface IsoVolume {
  label: string;
  joliet: boolean;
  /** Блоков в томе по описателю. */
  blocks: number;
  /** Образ короче, чем заявляет описатель: файлы за концом не прочитать. */
  truncated: boolean;
  files: IsoFile[];
}

/** maxTotalDirBytes — сколько всего байт каталогов прочитать (этап 59: битый образ с тысячами «каталогов» по 16 МБ). */
export interface IsoLimits { maxDepth?: number; maxEntries?: number; maxDirBytes?: number; maxTotalDirBytes?: number }
const DEFAULTS: Required<IsoLimits> = { maxDepth: 64, maxEntries: 500_000, maxDirBytes: 16 << 20, maxTotalDirBytes: 64 << 20 };

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const ascii = (b: Uint8Array) => String.fromCharCode(...b);
function ucs2be(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i] << 8) | b[i + 1]);
  return s;
}

/** Есть ли в источнике описатель тома ISO 9660 (сектор 16, «CD001»). */
export async function isIso(src: RandomAccess): Promise<boolean> {
  const d = await src.read(16 * LOGICAL, 6);
  return d.length === 6 && ascii(d.subarray(1, 6)) === 'CD001';
}

/** Разобрать том: все файлы (каталоги не выдаются). */
export async function readIso(src: RandomAccess, limits: IsoLimits = {}): Promise<IsoVolume> {
  const lim = { ...DEFAULTS, ...limits };
  let pvd: Uint8Array | null = null, svd: Uint8Array | null = null;
  for (let i = 16; i < 16 + 32; i++) {
    const d = await src.read(i * LOGICAL, LOGICAL);
    if (d.length < LOGICAL || ascii(d.subarray(1, 6)) !== 'CD001') {
      if (i === 16) throw new IsoError(d.length < LOGICAL
        ? 'not an ISO 9660 image: the file is shorter than 17 sectors'
        : 'not an ISO 9660 image: no volume descriptor in sector 16');
      break;
    }
    if (d[0] === 1 && !pvd) pvd = d;
    else if (d[0] === 2 && !svd && ['%/@', '%/C', '%/E'].includes(ascii(d.subarray(88, 91)))) svd = d;
    else if (d[0] === 255) break;
  }
  if (!pvd) throw new IsoError('ISO 9660 image without a primary volume descriptor');
  const pv = dv(pvd);
  if (pv.getUint16(128, true) !== LOGICAL) throw new IsoError(`ISO 9660: block length ${pv.getUint16(128, true)} is not supported (only 2048 is)`);
  const blocks = pv.getUint32(80, true);
  const vd = svd ?? pvd, joliet = !!svd;
  const label = (joliet ? ucs2be(vd.subarray(40, 72)) : ascii(vd.subarray(40, 72))).replace(/[\s\0]+$/, '');
  const root = dv(vd.subarray(156, 190));
  const files: IsoFile[] = [];
  const seen = new Set<number>();
  let entries = 0, dirBytes = 0;

  const extentEnd = (lba: number, size: number) => lba * LOGICAL + size;
  const mkFile = (path: string, ext: { lba: number; size: number }[]): IsoFile => {
    const size = ext.reduce((a, e) => a + e.size, 0);
    const beyond = ext.some(e => extentEnd(e.lba, e.size) > src.size);
    const access = () => {
      if (beyond) throw new IsoError(`“${path}” lies past the end of the image — the image is truncated`);
      return ext.length === 1 ? sliceSource(src, ext[0].lba * LOGICAL, size) : concatSource(ext.map(e => sliceSource(src, e.lba * LOGICAL, e.size)));
    };
    return {
      path, size, lba: ext[0].lba, access,
      async read() {
        const a = access();
        const b = await a.read(0, size);
        if (b.length !== size) throw new IsoError(`“${path}”: read ${b.length} of ${size} bytes — the image is truncated`);
        return b;
      },
    };
  };

  const walk = async (lba: number, size: number, dir: string, depth: number): Promise<void> => {
    if (depth > lim.maxDepth) throw new IsoError(`ISO 9660: directories nested deeper than ${lim.maxDepth} — damaged image`);
    if (seen.has(lba)) return; // петля в каталогах битого образа
    seen.add(lba);
    if (size > lim.maxDirBytes) throw new IsoError(`ISO 9660: directory “${dir || '/'}” is larger than ${lim.maxDirBytes} bytes — damaged image`);
    if (extentEnd(lba, size) > src.size) throw new IsoError(`ISO 9660: directory “${dir || '/'}” lies past the end of the image — the image is truncated`);
    if ((dirBytes += size) > lim.maxTotalDirBytes) throw new IsoError(`ISO 9660: directories exceed ${lim.maxTotalDirBytes} bytes in total — damaged image`);
    const d = await src.read(lba * LOGICAL, size);
    const v = dv(d);
    const subdirs: [number, number, string][] = [];
    let multi = null as { name: string; ext: { lba: number; size: number }[] } | null;
    for (let p = 0; p < d.length;) {
      const n = d[p];
      if (n === 0) { p = (Math.floor(p / LOGICAL) + 1) * LOGICAL; continue; }
      if (n < 34 || p + n > d.length) throw new IsoError(`ISO 9660: damaged record in directory “${dir || '/'}” (length ${n})`);
      if (++entries > lim.maxEntries) throw new IsoError(`ISO 9660: more than ${lim.maxEntries} records — damaged image`);
      const elba = v.getUint32(p + 2, true), esize = v.getUint32(p + 10, true), flags = d[p + 25], nl = d[p + 32];
      if (33 + nl > n) throw new IsoError(`ISO 9660: a name runs past the end of its record in directory “${dir || '/'}”`);
      const rawName = d.subarray(p + 33, p + 33 + nl);
      p += n;
      if (nl === 1 && rawName[0] <= 1) continue; // «.» и «..»
      let name = joliet ? ucs2be(rawName) : ascii(rawName);
      if (name.includes('/') || name === '.' || name === '..') throw new IsoError(`ISO 9660: invalid name “${name}”`);
      if (flags & 2) { subdirs.push([elba, esize, dir + name + '/']); continue; }
      name = name.replace(/;\d*$/, '').replace(/\.$/, '');
      if (multi && multi.name !== name) throw new IsoError(`ISO 9660: multi-extent file “${dir}${multi.name}” is incomplete`);
      const ext: { lba: number; size: number }[] = [...(multi ? multi.ext : []), { lba: elba, size: esize }];
      if (flags & 0x80) { multi = { name, ext }; continue; }
      multi = null;
      files.push(mkFile(dir + name, ext));
    }
    if (multi) throw new IsoError(`ISO 9660: multi-extent file “${dir}${multi.name}” is incomplete`);
    for (const [l, s, sub] of subdirs) await walk(l, s, sub, depth + 1);
  };
  await walk(root.getUint32(2, true), root.getUint32(10, true), '', 0);
  return { label, joliet, blocks, truncated: blocks * LOGICAL > src.size, files };
}
