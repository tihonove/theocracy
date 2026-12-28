// Спрайты (cAnimBitmap): `.spn`, `.sp0`, `.sp1`. Формат определяется по СИГНАТУРЕ, а не по расширению
// (в `.sp1` встречаются и SPN, и SPR1/SPR2/SPR3). Все числа — little-endian. 📖 = по коду libmvos.so.0.9.
//
// Родной загрузчик (сверено с принятой `code-map.md` (тег s1-1-code-map)): cData_AnimBitmap::Load() — `Load__16cData_AnimBitmap`,
// libmvos.so.0.9 0x4e280. Порядок проверок: "MVOSANIM" (в data/ нет) → "mhwanh" (см. mhwanh.ts) →
// "SPR\0" (LastChance_SPR0::MakeAnimBitmap 0x4d9d0) → "SPR1" (sSPR1::MakeAnimBitmap 0x4dc90) →
// "SPR2" (sSPR1::MakeAnimBitmap2 0x4dd90) → "TER1" (sTER1::MakeAnimBitmap 0x4e140, в data/ нет) →
// "SPR3" (sSPR1::MakeAnimBitmap3 0x4de90 + sSPR1::MakePalette 0x4df90) → "SPN" (cData_AnimBitmap::LoadMP 0x4eac0).
// Иначе Fatal "Unable to Indetify Anim Data".
//
// Результат родного загрузчика — cAnimBitmap (cAnimBitmap::Construct(nframes, size, eBMType) 0x4b280):
//   +0x34 eBMType: 2 — 8 бит без сжатия, 8 — 8 бит со сжатием C1 (оба 1 байт/пиксель, таблица GetPixelSize 0x9b431);
//   +0x38 число кадров; +0x3c u32[n] смещения кадров в буфере данных; +0x40 cRectangle[n] = {x, y, w, h} (i32);
//   буфер данных (cMemBlock +0x0c) — байты кадров КАК В ФАЙЛЕ (сжатые для типа 8), палитры — в +0x48/+0x58.
// Поля Sprite ниже названы так, чтобы на уровне 2 сравнивать один в один: bmType, frames[i].offset/x/y/width/height,
// data (первые data.length байт буфера), palettes.
//
// --- SPN (LoadMP, вход — файл с позиции 3) ---
//   0x00 "SPN"; 0x03 u16 0xC1B0 📖; 0x05 u32 размер файла 📖 (сверяется); 0x09 u8 сжатие (≠0 → тип 8, иначе 2) 📖;
//   0x0A u16 0xC2B0 📖; 0x0C u32 длина блока кадров от 0x0A до конца кадров ❓(по данным; игра берёт её −10−9n как размер буфера);
//   0x10 u32 n; затем n кадров: u8 0xFF 📖, u16 w, u16 h, i16 hx, i16 hy, u32 len, len байт данных.
//     Прямоугольник кадра {−hx, −hy, w, h} 📖; смещения кадров в буфере — нарастающая сумма len 📖.
//     Буфер игры = len_блока − 10 − 9n = Σlen + 4n байт: в конце 4n байт запаса (не заполняются) 📖.
//   Затем блок палитр 📖 (читается, если у объекта ещё нет палитр — при загрузке файла всегда):
//     u16 0xC2B2; u32 длина блока палитр от 0xC2B2 ❓(по данным, игрой пропускается); u32 число палитр P;
//     P × { u8 0xFF, u16 число цветов C, C × RGB }.
// --- SPR\0 (LastChance_SPR0) ---
//   0x00 "SPR\0"; 0x04 u16 a, u16 b — кадров n = a·b 📖 (a — число направлений? 8 у юнитов ❓);
//   0x08 n × 14 байт: u32 смещение (от начала данных), u16 w, u16 h, i16 hx, i16 hy, u16 флаги 📖;
//     флаги берутся только у кадра 0: бит 0 — сжатие C1 (тип 8, иначе 2), бит 1 — прямоугольник {0,0,w,h}
//     вместо {−hx,−hy,w,h} 📖; у остальных кадров флаги игрой не читаются.
//   0x08+14n данные до конца файла (копируются целиком с позиции 0x08+14n+смещение_кадра_0; оно всегда 0).
// --- SPR1 / SPR2 / SPR3 / TER1 (sSPR1/sTER1) ---
//   0x00 сигнатура; 0x04 u32 n; 0x08 n × 20 байт: u32 смещение, i32 x, i32 y, i32 w, i32 h (прямоугольник как есть) 📖;
//   0x08+20n данные до конца (у SPR3 — до конца минус 768: там палитра 256×RGB) 📖.
//   Тип: SPR1/SPR3/TER1 — 8 (C1), SPR2 — 2 📖.
// SPR\0/SPR1/SPR2 палитры не содержат — её даёт игра (❓ для SPR\0 в spell/ рядом лежат .raw с тем же именем).
//
// --- Сжатие C1 (тип 8) --- 📖 по блиттеру LFB16_PutBitmap8C1_AMask (libmvos 0x5cbb0):
//   поток пар; байт k, затем смотрим следующий байт: 0 → пропуск k прозрачных пикселей (оба байта съедены);
//   иначе k байт пикселей «как есть» (байт 0 внутри — тоже прозрачный). Пиксели идут по строкам, серия может
//   переходить на следующую строку. Кадр кончается, когда выведено w·h пикселей; серия, вылезающая за конец
//   кадра, обрезается. Блиттер не знает длины кадра — читает буфер данных дальше, в следующий кадр.
// Индекс 0 — прозрачный (для обоих типов).
//
// --- Как сходится длина кадра (по данным: проверено на всех 968 спрайтах data/) ---
//   Обычно поток C1 кончается ровно на конце кадра (c1: 'exact'). В 47 SPN (и у части кадров) длина кадра = w·h, хотя
//   сжатый поток другой длины — кодировщик, видимо, писал кадр в буфер w·h байт:
//     'padded'    — поток короче w·h, хвост кадра (unusedTail байт) игрой не читается ❓ (там остатки прежних данных);
//     'truncated' — поток длиннее w·h и обрезан: игра дочитывает недостающее из СЛЕДУЮЩЕГО кадра (мусор внизу кадра);
//                   мы повторяем это поведение (borrowed байт). Если буфер кончился — остаток прозрачный ('exhausted').
//   Любое другое расхождение длины — FormatError. Кадр без сжатия (тип 2) обязан быть ровно w·h байт.
// SPR\0: флаги есть у каждого кадра, игра берёт только флаги кадра 0. В 8/musi.sp0 кадр 82 без бита сжатия и
//   хранится несжатым (w·h байт); игра нарисовала бы его как C1 (мусор). Мы распаковываем по флагу самого кадра
//   и отмечаем ownFlagsDiffer ❓. Файла нет в Prophecy.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export type SpriteKind = 'SPN' | 'SPR0' | 'SPR1' | 'SPR2' | 'SPR3' | 'TER1';
export type C1Fit = 'exact' | 'padded' | 'truncated';

export interface SpriteFrame {
  offset: number;        // смещение кадра в буфере данных (cAnimBitmap +0x3c)
  x: number;             // прямоугольник кадра (cAnimBitmap +0x40) {x, y, w, h}; x, y — сдвиг левого верха от точки привязки
  y: number;
  width: number;
  height: number;
  length: number;        // байт кадра в буфере данных (SPN — len из файла; SPR — до следующего смещения)
  compressed: boolean;   // как распакован кадр (C1 или нет)
  flags?: number;        // SPR\0: u16 флагов записи кадра
  ownFlagsDiffer?: boolean; // SPR\0: флаги кадра расходятся с флагами кадра 0 (игра берёт кадр 0)
  c1?: C1Fit;            // для сжатых: как поток сошёлся с длиной кадра
  unusedTail?: number;   // 'padded': байт в конце кадра, которые не читаются
  borrowed?: number;     // 'truncated': байт, дочитанных из следующих кадров
  exhausted?: boolean;   // 'truncated': буфер кончился, остаток кадра — прозрачный
  encoded: Uint8Array;   // байты кадра (length штук) — подмассив файла
  pixels: Uint8Array;    // распакованные width×height индексов палитры, 0 — прозрачный
}

export interface Sprite {
  kind: SpriteKind;
  bmType: 2 | 8;          // eBMType: 2 — несжатый 8 бит, 8 — C1
  frames: SpriteFrame[];
  /** Содержимое буфера данных cAnimBitmap, как его заполняет игра (без хвостового запаса SPN). */
  data: Uint8Array;
  /** Размер буфера, который выделяет игра (Construct): у SPN больше data.length на 4·n. */
  nativeDataSize: number;
  palettes: Uint8Array[]; // по C×3 байт RGB; у SPR\0/1/2 — пусто
  // заголовочные поля (для сверки и отчёта)
  spnSize?: number;        // SPN: u32 размер файла
  spnCompressed?: number;  // SPN: u8 флаг сжатия
  spnFramesBlock?: number; // SPN: u32 длина блока кадров
  spnPaletteBlock?: number;// SPN: u32 длина блока палитр
  sprGrid?: [number, number]; // SPR\0: a, b (кадров a·b)
}

export interface C1Result {
  pixels: Uint8Array;
  consumed: number;      // прочитано байт от start
  clipped: boolean;      // последняя серия обрезана по концу кадра
  exhausted: boolean;    // данные (до limit) кончились раньше, чем кадр; остаток прозрачный
}

/** Распаковать C1 с позиции `start`, читая не дальше `limit` — как это делает блиттер игры. */
export function decodeC1(src: Uint8Array, start: number, width: number, height: number, limit = src.length): C1Result {
  const total = width * height;
  const out = new Uint8Array(total);
  let p = start, px = 0, clipped = false, exhausted = false;
  while (px < total) {
    if (p + 2 > limit) { exhausted = true; break; }
    const k = src[p++];
    if (src[p] === 0) {
      p++;
      if (px + k > total) clipped = true;
      px += k;
    } else {
      let n = k;
      if (px + n > total) { n = total - px; clipped = true; }
      if (p + n > limit) { n = limit - p; exhausted = true; }
      out.set(src.subarray(p, p + n), px);
      p += n; px += n;
      if (exhausted) break;
    }
  }
  return { pixels: out, consumed: Math.min(p, limit) - start, clipped, exhausted };
}

/**
 * Кадр из буфера данных `buf` (так он лежит в памяти игры): с позиции `off`, длина `len`.
 * `fileAt` — где эти байты лежат в файле (для учёта покрытия).
 */
function frameFrom(r: ByteReader, buf: Uint8Array, fileAt: number, off: number, len: number, w: number, h: number, compressed: boolean, what: string):
  Pick<SpriteFrame, 'compressed' | 'c1' | 'unusedTail' | 'borrowed' | 'exhausted' | 'encoded' | 'pixels' | 'length'> {
  if (off + len > buf.length) throw new FormatError(`${what}: frame past the end of the data`, fileAt);
  const encoded = r.bytesAt(fileAt, len);
  if (!compressed) {
    if (len !== w * h) throw new FormatError(`${what}: uncompressed frame: length ${len}, but w·h = ${w * h}`, fileAt);
    return { compressed, encoded, pixels: encoded, length: len };
  }
  const d = decodeC1(buf, off, w, h, buf.length);
  if (d.consumed === len && !d.clipped && !d.exhausted) return { compressed, c1: 'exact', encoded, pixels: d.pixels, length: len };
  if (len !== w * h)
    throw new FormatError(`${what}: C1 stream of ${d.consumed} bytes${d.clipped ? ' (a run goes past the end of the frame)' : ''}, frame length ${len} ≠ w·h`, fileAt);
  if (d.consumed <= len && !d.exhausted && !d.clipped)
    return { compressed, c1: 'padded', unusedTail: len - d.consumed, encoded, pixels: d.pixels, length: len };
  return { compressed, c1: 'truncated', borrowed: Math.max(0, d.consumed - len), exhausted: d.exhausted, encoded, pixels: d.pixels, length: len };
}

function readSpn(r: ByteReader): Sprite {
  r.expectMagic('SPN');
  if (r.u16() !== 0xc1b0) throw new FormatError('SPN: no 0xC1B0 mark', 3);
  const spnSize = r.u32();
  if (spnSize !== r.length) throw new FormatError(`SPN: header size ${spnSize}, file size ${r.length}`, 5);
  const spnCompressed = r.u8();
  const bmType: 2 | 8 = spnCompressed ? 8 : 2;
  if (r.u16() !== 0xc2b0) throw new FormatError('SPN: no 0xC2B0 mark', 10);
  const spnFramesBlock = r.u32();
  const n = r.u32();
  // проход 1: заголовки кадров и буфер данных (как его собирает LoadMP)
  const heads: { w: number; h: number; hx: number; hy: number; len: number; at: number; off: number }[] = [];
  let off = 0;
  for (let i = 0; i < n; i++) {
    const at = r.pos;
    if (r.u8() !== 0xff) throw new FormatError(`SPN: frame ${i} without the 0xFF mark`, at);
    const w = r.u16(), h = r.u16(), hx = r.i16(), hy = r.i16(), len = r.u32();
    if (r.pos + len > r.length) throw new FormatError(`SPN: frame ${i} is past the end of the file`, r.pos);
    heads.push({ w, h, hx, hy, len, at: r.pos, off });
    off += len;
    r.seek(r.pos + len);
  }
  if (spnFramesBlock !== r.pos - 10) throw new FormatError(`SPN: frame block length ${spnFramesBlock}, actual ${r.pos - 10}`, 12);
  const nativeDataSize = spnFramesBlock - 10 - 9 * n;
  const data = new Uint8Array(off);
  for (const f of heads) data.set(r.bytes.subarray(f.at, f.at + f.len), f.off);
  // проход 2: кадры
  const frames: SpriteFrame[] = heads.map((f, i) => ({
    offset: f.off, x: 0 - f.hx, y: 0 - f.hy, width: f.w, height: f.h,
    ...frameFrom(r, data, f.at, f.off, f.len, f.w, f.h, bmType === 8, `SPN, frame ${i}`),
  }));
  // палитры
  const palStart = r.pos;
  if (r.u16() !== 0xc2b2) throw new FormatError('SPN: no 0xC2B2 palette mark', palStart);
  const spnPaletteBlock = r.u32();
  const np = r.u32();
  const palettes: Uint8Array[] = [];
  for (let i = 0; i < np; i++) {
    const at = r.pos;
    if (r.u8() !== 0xff) throw new FormatError(`SPN: palette ${i} without the 0xFF mark`, at);
    const c = r.u16();
    palettes.push(r.take(c * 3));
  }
  if (spnPaletteBlock !== r.pos - palStart) throw new FormatError(`SPN: palette block length ${spnPaletteBlock}, actual ${r.pos - palStart}`, palStart + 2);
  r.expectEnd();
  return { kind: 'SPN', bmType, frames, data, nativeDataSize, palettes, spnSize, spnCompressed, spnFramesBlock, spnPaletteBlock };
}

/** Длины кадров по смещениям: до следующего большего смещения или до конца данных. */
function spans(offsets: number[], end: number): number[] {
  const u = [...new Set(offsets)].sort((a, b) => a - b);
  return offsets.map(o => { const i = u.indexOf(o); return (i + 1 < u.length ? u[i + 1] : end) - o; });
}

function readSpr0(r: ByteReader): Sprite {
  r.expectMagic('SPR\0');
  const a = r.u16(), b = r.u16();
  const n = a * b;
  const dataStart = 8 + 14 * n;
  if (dataStart > r.length) throw new FormatError(`SPR\\0: the table of ${n} frames runs past the end of the file`, 4);
  const ents: { off: number; w: number; h: number; hx: number; hy: number; flags: number }[] = [];
  for (let i = 0; i < n; i++) ents.push({ off: r.u32(), w: r.u16(), h: r.u16(), hx: r.i16(), hy: r.i16(), flags: r.u16() });
  const flags0 = n ? ents[0].flags : 0;
  if (n && ents[0].off !== 0) throw new FormatError(`SPR\\0: offset of frame 0 = ${ents[0].off} (the game copies data from there to the end of the file)`, 8);
  const bmType: 2 | 8 = flags0 & 1 ? 8 : 2;
  const data = r.bytes.subarray(dataStart);
  const len = spans(ents.map(e => e.off), data.length);
  const frames = ents.map((e, i): SpriteFrame => {
    const rect = flags0 & 2 ? { x: 0, y: 0 } : { x: 0 - e.hx, y: 0 - e.hy };
    const f = frameFrom(r, data, dataStart + e.off, e.off, len[i], e.w, e.h, (e.flags & 1) === 1, `SPR\\0, frame ${i}`);
    return { offset: e.off, ...rect, width: e.w, height: e.h, flags: e.flags, ...(e.flags !== flags0 ? { ownFlagsDiffer: true } : {}), ...f };
  });
  return { kind: 'SPR0', bmType, frames, data, nativeDataSize: data.length, palettes: [], sprGrid: [a, b] };
}

function readSpr1(r: ByteReader, kind: 'SPR1' | 'SPR2' | 'SPR3' | 'TER1'): Sprite {
  r.expectMagic(kind);
  const n = r.u32();
  const dataStart = 8 + 20 * n;
  const dataEnd = r.length - (kind === 'SPR3' ? 768 : 0);
  if (dataStart > dataEnd) throw new FormatError(`${kind}: the table of ${n} frames runs past the end of the file`, 4);
  const bmType: 2 | 8 = kind === 'SPR2' ? 2 : 8;
  const ents: { off: number; x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < n; i++) {
    const e = { off: r.u32(), x: r.i32(), y: r.i32(), w: r.i32(), h: r.i32() };
    if (e.w < 0 || e.h < 0) throw new FormatError(`${kind}: frame ${i} has a negative size`, r.pos - 8);
    ents.push(e);
  }
  const data = r.bytes.subarray(dataStart, dataEnd);
  const len = spans(ents.map(e => e.off), data.length);
  const frames = ents.map((e, i): SpriteFrame => ({
    offset: e.off, x: e.x, y: e.y, width: e.w, height: e.h,
    ...frameFrom(r, data, dataStart + e.off, e.off, len[i], e.w, e.h, bmType === 8, `${kind}, frame ${i}`),
  }));
  const palettes = kind === 'SPR3' ? [r.bytesAt(dataEnd, 768)] : [];
  return { kind, bmType, frames, data, nativeDataSize: data.length, palettes };
}

/** Сигнатура спрайта по первым байтам (или null). */
export function spriteKind(bytes: Uint8Array): SpriteKind | null {
  const s = String.fromCharCode(...bytes.subarray(0, 4));
  if (s === 'SPR\0') return 'SPR0';
  if (s === 'SPR1' || s === 'SPR2' || s === 'SPR3' || s === 'TER1') return s;
  if (s.startsWith('SPN')) return 'SPN';
  return null;
}

export function readSprite(r: ByteReader): Sprite {
  const k = spriteKind(r.bytes);
  switch (k) {
    case 'SPN': return readSpn(r);
    case 'SPR0': return readSpr0(r);
    case 'SPR1': case 'SPR2': case 'SPR3': case 'TER1': return readSpr1(r, k);
    default: throw new FormatError(`sprite: unknown signature ${JSON.stringify(String.fromCharCode(...r.bytes.subarray(0, 4)))}`, 0);
  }
}

/** Разобрать .spn/.sp0/.sp1; бросает FormatError, если формат не тот или хоть один байт не учтён. */
export function parseSprite(bytes: Uint8Array): Sprite {
  return parseStrict(bytes, readSprite, 'sprite');
}
