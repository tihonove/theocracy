// Формулы звука оригинала — чистые функции (stages/21-sound/out/sound-code.md; адреса — theocracy.real / libmvos). Числа
// баланса и делители — из table.gen.ts; здесь только геометрия кода с пометками. 📖 по коду, ✅ эталон, ❓ предположение.

import type { ProvinceTerrain, SoundListener } from '../core/index.ts';
import { AMBIENT, POSITIONAL } from './table.gen.ts';

export interface Vol { L: number; R: number }
export const SILENT: Vol = { L: 0, R: 0 };

const s16 = (v: number): number => (v << 16) >> 16; // число: обрезка до short (16 бит)
const u16 = (v: number): number => v & 0xffff; // число: u16
const VIEW_NEAR = 0, VIEW_FAR = 1; // число: cProvince+0x40b30 — 0 ближний, 1 дальний

/** cAO::GetImportance libmvos+0x82eb0 📖 ✅ (key журнала эталона): prio·65536 + (L+R)/2 — ключ вытеснения канала. */
export function importance(pri: number, L: number, R: number): number {
  return s16(pri) * 0x10000 + ((u16(L) + u16(R)) >> 1); // число: prio << 16
}

/** (L+R)>>1 как short — «слышно ли» (cVolume::Get libmvos+0x903a0; проверки `(short)((L+R)>>1) != 0` в коде). */
export const loudness = (v: Vol): number => s16((u16(v.L) + u16(v.R)) >> 1);

/**
 * FUN_081a2360 — громкость и панорама по смещению источника от центра (dx, dy), делителю `div` и радиусу `r` 📖 (дизассемблер,
 * sound-code.md §4): s = |dx| + |dy| > 2r → тишина; base = (2r − s)/2; ближнее ухо base/div, дальнее (base − |dx|/3)/div (не
 * меньше 0); источник справа (dx ≥ 0) тише слева. Деление C — с отсечением; аргументы — short.
 */
export function pan(dx0: number, dy0: number, div0: number, r0: number): Vol {
  const dx = s16(dx0), dy = s16(dy0), div = s16(div0), r = s16(r0);
  const ax = Math.abs(dx), s = ax + Math.abs(dy);
  if (s > r * 2 || div === 0) return SILENT; // число: диаметр 2r (FUN_081a2360)
  const base = Math.trunc((r * 2 - s) / 2); // число: (2r − s)/2 (FUN_081a2360)
  const near = s16(Math.trunc(base / div));
  const f = base - Math.trunc(ax / 3); // число: |dx|/3 — ослабление дальнего уха (FUN_081a2360)
  const far = f < 0 ? 0 : s16(Math.trunc(f / div));
  return dx >= 0 ? { L: far, R: near } : { L: near, R: far };
}

/** Клетка дальнего вида под камерой (FUN_081a2900 0x81a2a31…0x81a2c24 📖): сетка полуклеток 9×6 (клетка 18×12) с ромбовой
 *  поправкой; X0 = col·96 − (row нечётн. ? 48 : 0), Y0 = row·30 — пиксели ближнего вида. */
export function farOrigin(vx: number, vy: number): { x: number; y: number } {
  const HW = 9, HH = 6, CW = 0x12, CH = 0xc; // число: полуклетка и клетка дальнего вида (FUN_081a2900: /9, %6, ·0xc, ·0x12)
  const a = Math.trunc((vx >>> 0) / HW), u = (vx >>> 0) % HW, b = Math.trunc((vy >>> 0) / HH), v = (vy >>> 0) % HH;
  let col = a >> 1, row = b;
  if ((a & 1) === 0) {
    if ((b & 1) === 0) { if (u * CH < v * CW) row++; } else if ((HW - u) * CH < v * CW) row++;
  } else if ((b & 1) === 0) {
    if ((HW - u) * CH < v * CW) { col++; row++; }
  } else if (u * CH < v * CW) row++;
  else col++;
  const NEAR_W = 0x60, NEAR_HALF = 0x30, NEAR_ROW = 0x1e; // число: клетка ближнего вида 96, полклетки 48, строка 30 (FUN_081a2900)
  return { x: col * NEAR_W - ((row & 1) ? NEAR_HALF : 0), y: row * NEAR_ROW };
}

/**
 * FUN_081a2900 — громкость источника в пикселе ближнего вида (px, py) для слушателя 📖 (sound-code.md §4): ближний вид —
 * смещение от центра окна, pan(…, div, 256); дальний — от клетки под камерой со смещением (−2100, −1300), pan(…, div·40, 1344);
 * карта и прочее — тишина. `off` — смещение ближнего вида (у постройки (0, h·30)).
 */
export function positional(px: number, py: number, div: number, l: SoundListener, off: { x: number; y: number } = { x: 0, y: 0 }): Vol {
  if (l.view === VIEW_NEAR) {
    const dx = s16(s16(s16(px) - s16(l.x) - s16(l.w >> 1)) + off.x);
    const dy = s16(s16(s16(py) - s16(l.y) - s16(l.h >> 1)) + off.y);
    return pan(dx, dy, div, POSITIONAL.nearR);
  }
  if (l.view === VIEW_FAR) {
    const o = farOrigin(l.x, l.y);
    const dx = s16(s16(px - o.x) + POSITIONAL.farOffX), dy = s16(s16(py - o.y) + POSITIONAL.farOffY);
    return pan(dx, dy, s16(div * POSITIONAL.farMul), POSITIONAL.farR);
  }
  return SILENT;
}

/** Пиксель клетки людей (FUN_080a0030, FUN_08259250 📖): a = ⌊y/2⌋ + x, b = ⌊(y+1)/2⌋ − x − 1; ((a − b)·16, (a + b)·10). */
export function manPixel(x: number, y: number): { x: number; y: number } {
  const PX = 0x10, PY = 10; // число: FUN_080a0030 — ·0x10, ·10
  const a = Math.floor(y / 2) + x, b = Math.floor((y + 1) / 2) - x - 1; // число: полстроки (FUN_080a0030)
  return { x: (a - b) * PX, y: (a + b) * PY };
}

/** Пиксель клетки карты (cBuilding::vslot55, cBld_Jaguarlair::vslot1 📖): x·96 − (y нечётн. ? 48 : 0), y·30. */
export function cellPixel(x: number, y: number): { x: number; y: number } {
  const W = 0x60, HALF = 0x30, ROW = 0x1e; // число: cBuilding::vslot55 — ·0x60, −0x30, ·0x1e
  return { x: x * W - ((y & 1) ? HALF : 0), y: y * ROW };
}

// ------------------------------------------------------------------ фон по местности (FUN_081d5310)

/** Клетка карты под камерой (FUN_081d5310 📖; сравнения ≤ — не как у FUN_081a2900): полуклетки cw/2 × ch/2. */
export function cornerCell(vx: number, vy: number, cw: number, ch: number): { x: number; y: number } {
  const hw = cw >> 1, hh = ch >> 1;
  const a = Math.trunc((vx >>> 0) / hw), u = (vx >>> 0) % hw, b = Math.trunc((vy >>> 0) / hh), v = (vy >>> 0) % hh;
  let col = Math.trunc(a / 2), row = b; // число: полуклетка → клетка
  if ((a & 1) === 0) {
    if ((b & 1) !== 0) { if (!(cw * v <= ch * (hw - u))) row++; } else if (!(cw * v <= ch * u)) row++;
  } else if ((b & 1) === 0) {
    if (!(cw * v <= ch * (hw - u))) { col++; row++; }
  } else if (cw * v <= ch * u) col++;
  else row++;
  return { x: col, y: row };
}

/** Счёт типов клеток (FUN_081e8b00 📖): w×h от (x, y) с шагом +1 по строке и +2W+1 (две строки) вниз, затем то же со сдвигом
 *  +W+1 (промежуточные строки). Байт клетки 1…8 → местность, 9 и 10 → 4. Индекс клетки — W·y + x + ⌊y/2⌋ (cMap); вне массива
 *  байт считается 0 ❓ (оригинал читает память за картой). Возврат: [всего, по местности 1…14]. */
export function countTerrain(t: ProvinceTerrain, x: number, y: number, w: number, h: number): number[] {
  const TYPES = 15; // число: FUN_081e8ad0 — 15 счётчиков (всего + 14)
  const c = new Array<number>(TYPES).fill(0);
  const W = t.w;
  if (x < 0 || x >= W || y < 0 || y >= t.h) { c[0] = 2 * w * h; return c; } // число: два прохода; у оригинала тут чтение по нулевому указателю ❓
  const start = W * y + x + (y >> 1);
  for (const base of [start, start + W + 1]) // число: второй проход — +0x40084 (W + 1)
    for (let r = 0; r < h; r++) {
      const row = base + r * (2 * W + 1); // число: +0x40088 = 2W + 1 (FUN_080781d0)
      for (let k = 0; k < w; k++) {
        const i = row + k;
        const b = i >= 0 && i < t.flags.length ? t.flags[i] : 0;
        const ter = AMBIENT.terrainOf[String(b)];
        if (ter !== undefined) c[ter]++;
        c[0]++;
      }
    }
  return c;
}

/** Окно в клетках и три полосы (FUN_081d5310 📖): cols = W/cw, rows = H/ch + 1; полосы шириной cols/3 с col0, col0 + cols/3,
 *  col0 + 2·cols/3. */
export function ambientStrips(l: SoundListener, t: ProvinceTerrain): number[][] {
  const NEAR = { cw: 0x60, ch: 0x3c }, FAR = { cw: 0x12, ch: 0xc }; // число: клетки видов cellW1/H1 и cellW2/H2 (cMap 0x8078590)
  const g = l.view === VIEW_FAR ? FAR : NEAR;
  const o = cornerCell(l.x, l.y, g.cw, g.ch);
  const cols = Math.trunc(l.w / g.cw), rows = Math.trunc(l.h / g.ch) + 1, third = Math.trunc(cols / 3); // число: три полосы
  return [o.x, o.x + third, o.x + Math.trunc((cols * 2) / 3)].map(x => countTerrain(t, x, o.y, third, rows)); // число: две трети
}

/** Громкость петли местности `ter` (FUN_081d5310 📖): L = ((mid>>1) + left)·amb / всего, R — с правой; дальний вид — ещё /
 *  (DAT_084c9752/10). Деление беззнаковое, результат — short. */
export function ambientVolume(strips: number[][], ter: number, amb: number, view: number): Vol {
  const [left, mid, right] = strips;
  const total = left[0] + mid[0] + right[0];
  if (total === 0) return SILENT;
  const side = (s: number[]) => Math.trunc((((mid[ter] >>> 1) + s[ter]) * s16(amb)) / total);
  const L = side(left), R = side(right);
  if (view === VIEW_FAR) {
    const d = s16(Math.trunc(POSITIONAL.farMul / 10)); // число: DAT_084c9752 / 10 (FUN_081d5310)
    return { L: s16(Math.trunc((L & 0xffff) / d)), R: s16(Math.trunc((R & 0xffff) / d)) }; // число: & 0xffff — u16
  }
  return { L: s16(L), R: s16(R) };
}
