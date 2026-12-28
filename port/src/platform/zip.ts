// Свой разбор zip для браузера (и node): центральный каталог, методы stored (0) и deflate (8, через
// DecompressionStream('deflate-raw')), zip64 (EOCD64 + доп. поле 0x0001). Шифрование, многотомные архивы и прочие
// методы — внятная ошибка ZipError. Архив читается кусками (RandomAccess), целиком в память не грузится.

export class ZipError extends Error {
  constructor(msg: string) { super(msg); this.name = 'ZipError'; }
}

/** Чтение по смещению: Blob/File в браузере, байты в тестах. */
export interface RandomAccess {
  readonly size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export function bytesSource(b: Uint8Array): RandomAccess {
  // копия, не вид (этап 59): прочитанное уходит в IndexedDB, а вид клонировался бы туда вместе со всем буфером (образ в zip)
  return { size: b.length, read: async (o, n) => b.slice(o, Math.min(o + n, b.length)) };
}

export function blobSource(b: Blob): RandomAccess {
  return { size: b.size, read: async (o, n) => new Uint8Array(await b.slice(o, o + n).arrayBuffer()) };
}

export interface ZipEntry {
  /** Путь внутри архива, разделитель «/». */
  readonly path: string;
  readonly size: number;
  readonly compressedSize: number;
  readonly method: number;
  readonly crc32: number;
  /** Распаковать (сверка размера и CRC-32). */
  read(): Promise<Uint8Array>;
}

const SIG_EOCD = 0x06054b50, SIG_EOCD64 = 0x06064b50, SIG_LOC64 = 0x07064b50, SIG_CEN = 0x02014b50, SIG_LOC = 0x04034b50;
const U32 = 0xffffffff, U16 = 0xffff;

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u64 = (v: DataView, o: number) => {
  const n = v.getUint32(o, true) + v.getUint32(o + 4, true) * 0x100000000;
  if (!Number.isSafeInteger(n)) throw new ZipError('zip64: offset above 2^53');
  return n;
};

let crcTable: Uint32Array | undefined;
export function crc32(b: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[i] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** CP437 для имён без флага UTF-8: ASCII как есть, остальное — по таблице (имена файлов игры — ASCII). */
const CP437_HI = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';
function decodeName(b: Uint8Array, utf8: boolean): string {
  if (utf8) return new TextDecoder('utf-8').decode(b);
  let s = '';
  for (const c of b) s += c < 0x80 ? String.fromCharCode(c) : CP437_HI[c - 0x80];
  return s;
}

/** Найти запись конца центрального каталога (с конца, учитывая комментарий до 64 КБ). */
async function findEocd(src: RandomAccess): Promise<{ pos: number; tail: Uint8Array; tailStart: number }> {
  if (src.size < 22) throw new ZipError('not a zip: the file is shorter than the end-of-directory record');
  const tailStart = Math.max(0, src.size - (22 + 0xffff + 20));
  const tail = await src.read(tailStart, src.size - tailStart);
  const v = view(tail);
  for (let i = tail.length - 22; i >= 0; i--)
    if (v.getUint32(i, true) === SIG_EOCD) return { pos: i, tail, tailStart };
  throw new ZipError('not a zip: no end-of-central-directory record');
}

/** Прочитать оглавление архива. */
export async function readZip(src: RandomAccess): Promise<ZipEntry[]> {
  const { pos, tail, tailStart } = await findEocd(src);
  const v = view(tail);
  if (v.getUint16(pos + 4, true) !== 0 || v.getUint16(pos + 6, true) !== 0) throw new ZipError('multi-volume zip is not supported');
  let count = v.getUint16(pos + 10, true);
  let cdSize = v.getUint32(pos + 12, true);
  let cdOffset = v.getUint32(pos + 16, true);
  if (count === U16 || cdSize === U32 || cdOffset === U32) {
    const lp = pos - 20;
    if (lp < 0 || v.getUint32(lp, true) !== SIG_LOC64) throw new ZipError('zip64: no EOCD64 locator');
    const e64off = u64(v, lp + 8);
    const e64 = view(await src.read(e64off, 56));
    if (e64.byteLength < 56 || e64.getUint32(0, true) !== SIG_EOCD64) throw new ZipError('zip64: damaged EOCD64 record');
    count = u64(e64, 32);
    cdSize = u64(e64, 40);
    cdOffset = u64(e64, 48);
  }
  if (cdOffset + cdSize > src.size) throw new ZipError('damaged zip: the central directory lies past the end of the file');
  const cd = cdOffset >= tailStart && cdOffset + cdSize <= tailStart + tail.length
    ? tail.subarray(cdOffset - tailStart, cdOffset - tailStart + cdSize) : await src.read(cdOffset, cdSize);
  const c = view(cd);
  const out: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || c.getUint32(p, true) !== SIG_CEN) throw new ZipError(`damaged zip: directory record ${i} is misplaced`);
    const flags = c.getUint16(p + 8, true);
    const method = c.getUint16(p + 10, true);
    const crc = c.getUint32(p + 16, true);
    let csize = c.getUint32(p + 20, true);
    let usize = c.getUint32(p + 24, true);
    const nameLen = c.getUint16(p + 28, true), extraLen = c.getUint16(p + 30, true), commentLen = c.getUint16(p + 32, true);
    let local = c.getUint32(p + 42, true);
    const end = p + 46 + nameLen + extraLen + commentLen;
    if (end > cd.length) throw new ZipError(`damaged zip: directory record ${i} is truncated`);
    const path = decodeName(cd.subarray(p + 46, p + 46 + nameLen), (flags & 0x800) !== 0).replace(/\\/g, '/');
    // zip64: доп. поле 0x0001 — только те значения, что в записи равны 0xFFFFFFFF, по порядку usize, csize, offset
    for (let x = p + 46 + nameLen; x + 4 <= p + 46 + nameLen + extraLen;) {
      const id = c.getUint16(x, true), len = c.getUint16(x + 2, true);
      if (id === 0x0001) {
        let q = x + 4;
        if (usize === U32) { usize = u64(c, q); q += 8; }
        if (csize === U32) { csize = u64(c, q); q += 8; }
        if (local === U32) { local = u64(c, q); }
      }
      x += 4 + len;
    }
    p = end;
    if (path.endsWith('/')) continue; // каталог
    const enc = (flags & 1) !== 0;
    const localOffset = local;
    out.push({
      path, size: usize, compressedSize: csize, method, crc32: crc,
      async read() {
        if (enc) throw new ZipError(`“${path}”: encrypted entries are not supported`);
        if (method !== 0 && method !== 8) throw new ZipError(`“${path}”: compression method ${method} is not supported (only stored and deflate are)`);
        const h = view(await src.read(localOffset, 30));
        if (h.byteLength < 30 || h.getUint32(0, true) !== SIG_LOC) throw new ZipError(`damaged zip: no local header for “${path}”`);
        const start = localOffset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        if (start + csize > src.size) throw new ZipError(`damaged zip: the data of “${path}” lies past the end of the file`);
        const raw = await src.read(start, csize);
        let data: Uint8Array;
        if (method === 0) data = raw;
        else {
          try { data = await inflateRaw(raw); } catch (e) { throw new ZipError(`damaged zip: could not unpack “${path}” (${(e as Error).message})`); }
        }
        if (data.length !== usize) throw new ZipError(`damaged zip: size of “${path}” ${data.length} ≠ ${usize}`);
        if (crc32(data) !== crc) throw new ZipError(`damaged zip: CRC-32 mismatch for “${path}”`);
        return data;
      },
    });
  }
  return out;
}
