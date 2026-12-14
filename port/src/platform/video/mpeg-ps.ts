// Этап 61: разборщик MPEG program stream (ISO/IEC 11172-1 «system stream»; MPEG-2 PS — тоже, для заголовка пачки).
// Потоковый: push(кусок) → готовые PES-пакеты; хвост держится до следующего куска. Чистый код, без DOM и Node.

/** PES-пакет: номер потока (0xE0 — видео, 0xC0 — аудио, …), PTS в тиках 90 кГц (если есть) и полезные байты. */
export interface PesPacket { stream: number; pts?: number; dts?: number; data: Uint8Array }

const PACK = 0xba, SYSTEM = 0xbb, END = 0xb9, PADDING = 0xbe, PRIVATE2 = 0xbf;

/** 33-битная метка времени из 5 байт (маркеры игнорируются). */
export function readTimestamp(b: Uint8Array, i: number): number {
  return ((b[i] >> 1) & 7) * 0x40000000 + ((b[i + 1] << 22) | ((b[i + 2] >> 1) << 15) | (b[i + 3] << 7) | (b[i + 4] >> 1));
}

export class PsDemuxer {
  private buf: Uint8Array = new Uint8Array(0);
  /** Байт пропущено как мусор между пачками (для диагностики). */
  junk = 0;
  ended = false;

  /** Добавить кусок; вернуть пакеты, которые в нём завершились. */
  push(chunk: Uint8Array): PesPacket[] {
    const b = this.buf.length ? concat(this.buf, chunk) : chunk;
    const out: PesPacket[] = [];
    let i = 0;
    while (!this.ended) {
      // ищем 00 00 01
      let j = i;
      while (j + 3 < b.length && !(b[j] === 0 && b[j + 1] === 0 && b[j + 2] === 1)) j++;
      this.junk += j - i;
      i = j;
      if (i + 4 > b.length) break;
      const code = b[i + 3];
      if (code === END) { this.ended = true; i += 4; break; }
      if (code === PACK) {
        if (i + 5 > b.length) break;
        let len: number;
        if ((b[i + 4] & 0xc0) === 0x40) { // MPEG-2: 10 байт + набивка
          if (i + 14 > b.length) break;
          len = 14 + (b[i + 13] & 7);
        } else len = 12; // MPEG-1: 0010 …, 8 байт после кода
        if (i + len > b.length) break;
        i += len;
        continue;
      }
      if (code < 0xbb) { i += 4; continue; } // не системный код (не пачка, не заголовок системы, не PES) — мусор
      if (i + 6 > b.length) break;
      const len = (b[i + 4] << 8) | b[i + 5];
      if (i + 6 + len > b.length) break;
      if (code !== SYSTEM && code !== PADDING && code !== PRIVATE2) {
        const p = parsePes(b, i + 6, i + 6 + len, code);
        if (p) out.push(p);
      }
      i += 6 + len;
    }
    this.buf = b.slice(i); // копия хвоста — входной кусок не держим
    return out;
  }
}

/** Заголовок PES: MPEG-1 (набивка 0xFF, STD-буфер, PTS/DTS) или MPEG-2 (10xx xxxx). */
function parsePes(b: Uint8Array, s: number, e: number, stream: number): PesPacket | undefined {
  let i = s;
  if ((b[i] & 0xc0) === 0x80) { // MPEG-2 PES
    const flags = b[i + 1] >> 6, hl = b[i + 2];
    const h = i + 3;
    const pts = flags & 2 ? readTimestamp(b, h) : undefined;
    const dts = flags === 3 ? readTimestamp(b, h + 5) : undefined;
    return { stream, pts, dts, data: b.slice(h + hl, e) };
  }
  while (i < e && b[i] === 0xff) i++;
  if (i < e && (b[i] & 0xc0) === 0x40) i += 2; // STD_buffer
  let pts: number | undefined, dts: number | undefined;
  const t = b[i] >> 4;
  if (t === 2) { pts = readTimestamp(b, i); i += 5; }
  else if (t === 3) { pts = readTimestamp(b, i); dts = readTimestamp(b, i + 5); i += 10; }
  else i += 1; // 0000 1111
  if (i > e) return undefined;
  return { stream, pts, dts, data: b.slice(i, e) };
}

export function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const r = new Uint8Array(a.length + b.length);
  r.set(a, 0); r.set(b, a.length);
  return r;
}
