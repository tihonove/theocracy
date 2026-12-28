// Анимации на карте Realm: `map/realm/mapNN.anim` (кампания, сценарии). Little-endian. 📖 по theocracy.real
// (бинарник без символов, адреса сверено с принятой `code-map.md` (тег s1-1-code-map)):
//   загрузчик списка 0x814e3d0 (печатает "Couldn't open map-anim file…"), запись — конструктор объекта
//   «cMapAnim» (класс по RTTI-строке "8cMapAnim") 0x814d2d0, читает поля через cFile::Read.
//
//   0x00 u32 ❓ — читается и выбрасывается (всегда 0)
//   0x04 u32 n — число записей
//   далее n записей:
//     u32 ❓ — читается и выбрасывается (всегда 0)
//     u32 len — длина пути вместе с \0
//     char[len] путь спрайта ("data/mapanim/chick2.spn\0") → cData_AnimBitmap(путь)
//     u32 x, u32 y — место на карте (→ +0x14, +0x18; в пикселях карты ❓)
//     u8  ❓ (→ +0x1c; видели 0 и 3)
//     u8  режим старта (→ +0x20): 0 — с кадра 0, 1 — со случайного кадра (Rnd·число кадров) 📖 0x814d600
//     u32 пауза (→ +0x29; копится в счётчик +0x2d, пока он не 0, кадр не меняется ❓) — видели 0..123
// Записи с путями из списка исключений игры (0x84c9480: mos1, mos2, …) после чтения удаляются — это поведение, не формат.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface MapAnimEntry {
  unknown0: number;   // ❓ всегда 0
  path: string;       // путь спрайта от каталога игры
  x: number;
  y: number;
  unknown1: number;   // ❓ u8, 0 или 3
  startMode: number;  // 0 — с кадра 0, 1 — случайный кадр
  pause: number;      // ❓ u32
}

export interface MapAnim {
  unknown0: number;   // ❓ всегда 0
  entries: MapAnimEntry[];
}

export function readMapAnim(r: ByteReader): MapAnim {
  const unknown0 = r.u32();
  const n = r.u32();
  if (n * 22 > r.remaining) throw new FormatError(`.anim: ${n} records do not fit in the file`, 4);
  const entries: MapAnimEntry[] = [];
  for (let i = 0; i < n; i++) {
    const u = r.u32();
    const len = r.u32();
    if (len < 1 || len > r.remaining) throw new FormatError(`.anim: record ${i}: path length ${len}`, r.pos - 4);
    const at = r.pos;
    const raw = r.take(len);
    if (raw[len - 1] !== 0 || raw.indexOf(0) !== len - 1) throw new FormatError(`.anim: record ${i}: the path does not end with a single \\0`, at);
    const path = String.fromCharCode(...raw.subarray(0, len - 1));
    entries.push({ unknown0: u, path, x: r.u32(), y: r.u32(), unknown1: r.u8(), startMode: r.u8(), pause: r.u32() });
  }
  r.expectEnd();
  return { unknown0, entries };
}

export function parseMapAnim(bytes: Uint8Array): MapAnim {
  return parseStrict(bytes, readMapAnim, '.anim');
}
