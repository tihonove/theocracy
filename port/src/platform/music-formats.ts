// Музыка (этап 22): разбор заголовков файлов дорожек без декодирования — WAV (RIFF), FLAC (STREAMINFO), Ogg (Opus/Vorbis).
// Хватает начала файла (и для Ogg — хвоста): длина, частота, каналы, у FLAC — MD5 несжатого PCM из STREAMINFO.
// Чистый код для браузера и node.

/** Формат CD-DA (Red Book): 44100 Гц, 16 бит, стерео; сектор — 2352 байта = 588 стереоотсчётов. */
export const CDDA = { rate: 44100, channels: 2, bits: 16, sector: 2352 } as const;
export const CDDA_FRAME = CDDA.channels * CDDA.bits / 8; // байт на стереоотсчёт (4)

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// ---------------------------------------------------------------- WAV

export interface WavInfo { rate: number; channels: number; bits: number; /** формат fmt (1 — PCM, 0xFFFE — extensible) */ format: number; dataOffset: number; dataSize: number }

/** Заголовок WAV: обход чанков до `data`. `head` — начало файла (64 КБ хватает); `fileSize` — обрезать `data` по файлу. */
export function parseWav(head: Uint8Array, fileSize = Infinity): WavInfo | null {
  if (head.length < 12 || ascii(head, 0, 4) !== 'RIFF' || ascii(head, 8, 4) !== 'WAVE') return null;
  const v = dv(head);
  let fmt: Omit<WavInfo, 'dataOffset' | 'dataSize'> | null = null;
  for (let o = 12; o + 8 <= head.length;) {
    const id = ascii(head, o, 4), size = v.getUint32(o + 4, true);
    if (id === 'fmt ' && o + 24 <= head.length)
      fmt = { format: v.getUint16(o + 8, true), channels: v.getUint16(o + 10, true), rate: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    if (id === 'data') {
      if (!fmt) return null;
      const dataOffset = o + 8;
      return { ...fmt, dataOffset, dataSize: Math.min(size, Math.max(0, fileSize - dataOffset)) };
    }
    o += 8 + size + (size & 1); // чанки выровнены на 2
  }
  return null;
}

/** PCM WAV — 16 бит, PCM (1) или extensible (0xFFFE). */
export const isPcm16 = (w: WavInfo) => (w.format === 1 || w.format === 0xfffe) && w.bits === 16;

/** 44-байтный заголовок WAV PCM для `dataSize` байт данных (дорожки, вырезанные из образа). */
export function wavHeader(dataSize: number, rate: number = CDDA.rate, channels: number = CDDA.channels, bits: number = CDDA.bits): Uint8Array {
  const h = new Uint8Array(44), v = dv(h);
  const put = (o: number, s: string) => { for (let i = 0; i < s.length; i++) h[o + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); put(8, 'WAVE');
  put(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * channels * bits / 8, true); v.setUint16(32, channels * bits / 8, true); v.setUint16(34, bits, true);
  put(36, 'data'); v.setUint32(40, dataSize, true);
  return h;
}

// ---------------------------------------------------------------- FLAC

export interface FlacInfo { rate: number; channels: number; bits: number; samples: number; /** MD5 несжатого PCM (hex; нули — кодировщик не посчитал) */ md5: string }

/** STREAMINFO: первый блок метаданных после «fLaC» (34 байта). ID3v2 перед «fLaC» пропускается. */
export function parseFlac(head: Uint8Array): FlacInfo | null {
  let o = 0;
  if (head.length >= 10 && ascii(head, 0, 3) === 'ID3') // синхсейф-размер тега
    o = 10 + ((head[6] & 0x7f) << 21 | (head[7] & 0x7f) << 14 | (head[8] & 0x7f) << 7 | (head[9] & 0x7f));
  if (head.length < o + 42 || ascii(head, o, 4) !== 'fLaC' || (head[o + 4] & 0x7f) !== 0) return null;
  const s = head.subarray(o + 8, o + 42);
  const rate = (s[10] << 12) | (s[11] << 4) | (s[12] >> 4);
  const channels = ((s[12] >> 1) & 7) + 1;
  const bits = (((s[12] & 1) << 4) | (s[13] >> 4)) + 1;
  const samples = (s[13] & 0x0f) * 2 ** 32 + ((s[14] << 24) >>> 0) + (s[15] << 16) + (s[16] << 8) + s[17];
  let md5 = '';
  for (const b of s.subarray(18, 34)) md5 += b.toString(16).padStart(2, '0');
  return { rate, channels, bits, samples, md5 };
}

// ---------------------------------------------------------------- Ogg (Opus / Vorbis)

export interface OggInfo { codec: 'opus' | 'vorbis'; channels: number; /** частота исходника (Opus — из OpusHead, декодер даёт 48000) */ rate: number; seconds: number }

/** Первая страница Ogg (заголовок кодека) + хвост файла (последняя страница — гранула конца). */
export function parseOgg(head: Uint8Array, tail: Uint8Array): OggInfo | null {
  if (head.length < 28 || ascii(head, 0, 4) !== 'OggS') return null;
  const nseg = head[26];
  const p = 27 + nseg; // начало первого пакета
  if (head.length < p + 19) return null;
  let codec: OggInfo['codec'], channels: number, rate: number, skip = 0, clock: number;
  if (ascii(head, p, 8) === 'OpusHead') {
    codec = 'opus'; channels = head[p + 9]; skip = dv(head).getUint16(p + 10, true); rate = dv(head).getUint32(p + 12, true); clock = 48000; // число: гранула Opus всегда в 48 кГц (RFC 7845)
  } else if (head[p] === 1 && ascii(head, p + 1, 6) === 'vorbis') {
    codec = 'vorbis'; channels = head[p + 11]; rate = dv(head).getUint32(p + 12, true); clock = rate;
  } else return null;
  // последняя страница в хвосте: ищем «OggS» с конца
  let g = -1;
  for (let i = tail.length - 27; i >= 0; i--)
    if (tail[i] === 0x4f && ascii(tail, i, 4) === 'OggS') { const v = dv(tail); g = v.getUint32(i + 6, true) + v.getUint32(i + 10, true) * 2 ** 32; break; }
  if (g < 0 || !clock) return null;
  return { codec, channels, rate, seconds: Math.max(0, g - skip) / clock };
}

// ---------------------------------------------------------------- имя файла

/** Номер дорожки из имени: первое отдельно стоящее число из 1–2 цифр («track02.wav», «02 - Theocracy.flac», «Track 2.ogg»). */
export function trackFromName(name: string): number | null {
  const base = name.replace(/\\/g, '/').split('/').pop()!.replace(/\.[^.]*$/, '');
  const m = /(?:^|\D)(\d{1,2})(?!\d)/.exec(base);
  return m ? Number(m[1]) : null;
}
