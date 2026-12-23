// Постройки провинции (ближний вид). Источник — код theocracy.real 📖, место картинки ✅ (храм кадра province-new):
//   FUN_081b0a10 — прямоугольник постройки в мире по клетке (x, y) и размеру (w, h) (поля +0x98…+0xa4 = Building.x,y,w,h):
//     left = CELL_W/2 + x·CELL_W − (y нечётная ? CELL_W/2 : 0) − h·CELL_W/2, top = y·CELL_H/2 − CELL_H/2,
//     ширина = CELL_W·(w + h)/2, высота = CELL_H·(w + h)/2;
//   FUN_081b0bf0 — проход 1 (рисует саму постройку): сдвиг картинки от левого верхнего угла прямоугольника по маске
//     занятых клеток (+0x5c, w×h): l1 — номер первой диагонали снизу-слева с занятой клеткой (+1), l2 — первой
//     диагонали сверху; dx = l1·0x30 − 0x60, dy = (h − l2)·0x1e − 0x1e (сохраняются в +0x85/+0x89 для анимаций);
//     картинка — кадр 0 набора +0x6c[стадия·2] (стадия +0xa8 = Building.stage), палитра GetPalette(картинка,
//     2·племя + (видима ? 0 : 1)) (племя +0x3c = Building.tribe; «видима» +0x15 — состояние видимости, в сохранении нет:
//     порт пересчитывает его — fog.ts, litBuilding ✅ дальний вид), режим cGD vslot 0x34 (ключ 0);
//   FUN_081b20f0 — проход 2: анимации постройки (bldanims) поверх — bldanim.ts (этап 25); места слоёв для масок тестов —
//     animRects.
// Порядок: все постройки списка провинции (+0x40b34 — порядок списка сохранения) проходом 1, потом проходом 2
// (cProvince::Paint 0x81d93b0: FUN_0813c200, затем FUN_0813be20); люди — после построек.

import type { Building } from '../../core/index.ts';
import { blit, type Frame, type Indexed } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { NEAR, type Pt, type Rect, type Scale } from './geometry.ts';
import { BUILDING_GFX, type BuildingGfx } from './tables.gen.ts';
import { BLD_ANIM_CLASSES } from './anim-tables.gen.ts';

/** Сдвиг картинки по маске: ближний вид FUN_081b0bf0 (0x30, 0x60, 0x1e), дальний FUN_081b16c0 (9, 0x13, 6). */
const DIAG = {
  near: { sx: 0x30, bx: 0x60, sy: 0x1e }, // число: FUN_081b0bf0 — l1·0x30 − 0x60, (h − l2)·0x1e − 0x1e
  far: { sx: 9, bx: 0x13, sy: 6 }, // число: FUN_081b16c0 — l1·9 − 0x13, (h − l2)·6 − 6
};
const BOSS_TYPE = 38; // число: тип Bossbld (BUILDING_TYPES) — набор картинок зависит от «улучшен» (+0x230)

export const gfxOf = (type: number): BuildingGfx | undefined => BUILDING_GFX[type];

/** FUN_081b0a10 (ближний вид), FUN_081b0b00 (дальний): прямоугольник постройки в мире. */
export function buildingRect(b: Pick<Building, 'x' | 'y' | 'w' | 'h'>, s: Scale = NEAR): Rect {
  let left = b.x * s.cw;
  if (b.y & 1) left -= s.cw >> 1;
  return {
    x: (s.cw >> 1) + left - ((b.h * s.cw) >> 1),
    y: (s.ch >> 1) * b.y - (s.ch >> 1),
    w: (s.cw * (b.w + b.h)) >> 1,
    h: ((b.w + b.h) * s.ch) >> 1,
  };
}

/** FUN_081b0bf0: сдвиг картинки по маске занятых клеток (маска — w×h по строкам, размеры — у постройки). */
export function maskOffset(mask: readonly number[], w: number, h: number, s: Scale = NEAR): Pt {
  return diagOffset(mask, w, h, DIAG[s.id]);
}

function diagOffset(mask: readonly number[], w: number, h: number, d: { sx: number; bx: number; sy: number }): Pt {
  const at = (row: number, col: number) => mask[row * w + col] ?? 0; // плоский индекс, как в коде: row·w + col
  let found = false, l1 = 1;
  if (h !== 0) {
    do {
      for (let k = 0; k < l1 && !found; k++) found = at(h - l1 + k, k) !== 0;
      l1++;
    } while (l1 <= h && !found);
  }
  found = false;
  let l2 = h;
  if (h > 0) {
    do {
      for (let k = 0; !found; k++) {
        found = at(h - l2 - k, k) !== 0;
        if (k + 1 > h - l2) break;
      }
      l2--;
    } while (l2 > 0 && !found);
  }
  return { x: l1 * d.sx - d.bx, y: (h - l2) * d.sy - d.sy };
}

/** Файл картинки постройки для стадии (ближний вид — [стадия·2]). */
export function buildingFile(b: Building, far = false): string | null {
  const g = gfxOf(b.type);
  if (!g) return null;
  const set = b.type === BOSS_TYPE && b.upgraded ? g.sets[1] ?? g.sets[0] : g.sets[0];
  return set[b.stage * 2 + (far ? 1 : 0)] ?? null; // число: набор +0x6c — по 2 картинки на стадию (ближний, дальний)
}

export function buildingFiles(bs: readonly Building[]): string[] {
  return [...new Set(bs.flatMap(b => [buildingFile(b), buildingFile(b, true)]).filter((x): x is string => !!x))];
}

/** Левый верхний угол картинки постройки в мире (без {x, y} кадра). */
export function buildingImagePos(b: Building, s: Scale = NEAR): Pt {
  const r = buildingRect(b, s), g = gfxOf(b.type);
  const o = g ? maskOffset(g.mask, b.w, b.h, s) : { x: 0, y: 0 };
  return { x: r.x + o.x, y: r.y + o.y };
}

/** Проход 1 по всем постройкам (FUN_0813c200 → FUN_081b0bf0; дальний вид FUN_0813c250 → FUN_081b16c0 — картинка
 *  набора [стадия·2 + 1]). */
export function paintBuildings(f: Frame, res: Resources, bs: readonly Building[], view: Pt, win: Rect, s: Scale = NEAR, dark = false, lit?: Uint8Array,
  keyBackground = false): void {
  for (const [k, b] of bs.entries()) {
    const file = buildingFile(b, s.id === 'far');
    if (!file || !res.has(file)) continue;
    const sp = res.sprite(file), fr0 = sp.sprite.frames[0], fr = keyBackground ? { ...fr0, ...keyedBackground(fr0) } : fr0;
    const p = buildingImagePos(b, s);
    const pal = sp.pal[2 * b.tribe + (dark || (lit && !lit[k]) ? 1 : 0)] ?? sp.pal[0]; // число: GetPalette(картинка, 2·племя + (+0x15 ? 0 : 1))
    blit(f, fr, win.x + p.x - view.x + fr.x, win.y + p.y - view.y + fr.y, pal, 'key', win);
  }
}

const keyed = new WeakMap<Indexed, Indexed>();
/** Этап 92 (замечание 59) — модификация вида для веб-режима (ViewMode.keyBuildingBackground): у картинки, все четыре угла которой —
 *  один и тот же непрозрачный индекс (фон записан цветом, а не ключом 0: из 380 картинок построек так только 1bbar-d.spn и
 *  s1bbar-d.spn — развалины Barrackb3, индекс 238, чёрный во всех палитрах), связная с краем область этого индекса становится
 *  прозрачной (0). Оригинал рисует фон как есть — чёрный прямоугольник ✅ (эталон этапа 92: work/92-black-buildings/oracle-b).
 *  Внутренние пиксели того же индекса (у 1bbar-d — 32) остаются. Без такого фона — та же картинка. */
export function keyedBackground(fr: Indexed): Indexed {
  let q = keyed.get(fr);
  if (q) return q;
  const { width: w, height: h, pixels: px } = fr, bg = px[0];
  if (!w || !h || bg === 0 || px[w - 1] !== bg || px[(h - 1) * w] !== bg || px[h * w - 1] !== bg) { keyed.set(fr, fr); return fr; }
  const out = px.slice(), st: number[] = [];
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) {
    const i = st.pop()!;
    if (out[i] !== bg) continue;
    out[i] = 0;
    const x = i % w;
    if (x > 0) st.push(i - 1);
    if (x < w - 1) st.push(i + 1);
    if (i >= w) st.push(i - w);
    if (i + w < w * h) st.push(i + w);
  }
  q = { width: w, height: h, pixels: out };
  keyed.set(fr, q);
  return q;
}

/** Где рисуются анимации постройки (проход 2): прямоугольники на экране по всем кадрам каждого слоя (для маски тестов). Места
 *  слоёв — BLD_ANIM_CLASSES (таблицы классов, этап 25 ✅ память эталона); у BUILDING_GFX.anims места сдвинуты на поле. */
export function animRects(res: Resources, b: Building, view: Pt, win: Rect): Rect[] {
  const C = BLD_ANIM_CLASSES[b.type];
  if (!C) return [];
  const p = buildingImagePos(b), out: Rect[] = [];
  for (const [file, x, y] of C.layers) {
    if (x === null || y === null || !res.has(file)) continue;
    // FUN_081b20f0: прямоугольник постройки − камера + место слоя (+0xb, +0xf) + сдвиг маски (+0x85, +0x89)
    const ox = win.x + p.x - view.x + x, oy = win.y + p.y - view.y + y;
    for (const fr of res.sprite(file).sprite.frames) if (fr.width) out.push({ x: ox + fr.x, y: oy + fr.y, w: fr.width, h: fr.height });
  }
  return out;
}

/** Постройка «в руке» (cProvince+0x40998 placingBuilding: cBldReg_<тип>::CreateAt — cProvince::vslot10 0x81d0960 / лагерь
 *  FUN_081afeb0 из cVOProvince::Notify 0xc5): тип, племя игрока (+0x3c), клетка под курсором (FUN_081dcb50 — app), годно ли
 *  место (vtable+0x1c = cBuilding::vslot5 0x81b3900 — код места 0; считает app по экономике). Стадия +0xa8 — 0 (конструктор
 *  cBuilding::cBuilding 0x81b4db0 и cBld_Tent). */
/** `stage` — стадия картинки +0xa8 постройки «в руке» (набор +0x6c[стадия·2]): кнопка стройки cVOBuildings 0x80da… ставит 2
 *  (cVOBuildings.c: `*(placingBuilding + 0xa8) = 2` после cProvince vslot10), лагерь (cVOProvince 0xc5) — конструктор, 0 📖;
 *  нет — 0. */
export interface Ghost { type: number; tribe: number; x: number; y: number; ok: boolean; stage?: number }
/** Палитра «нельзя» (GetPalette(картинка, 0x10) в FUN_081b10a0 / FUN_081b1ae0 при vslot5 = 0): 17-я палитра файла постройки. */
const GHOST_BAD_PAL = 0x10; // число: FUN_081b10a0 — GetPalette(…, 0x10)
/** Сдвиг картинки призрака в дальнем виде — FUN_081b1ae0: l1·9 − 0x15 (у FUN_081b16c0 обычной постройки − 0x13). */
const GHOST_FAR = { sx: 9, bx: 0x15, sy: 6 }; // число: FUN_081b1ae0 — l1·9 − 0x15, (h − l2)·6 − 6

/** Файлы картинки призрака стадии `stage` (ближний и дальний). */
export function ghostFiles(type: number, stage = 0): string[] {
  const g = gfxOf(type);
  return g ? [g.sets[0][stage * 2], g.sets[0][stage * 2 + 1]].filter((x): x is string => !!x) : []; // число: по 2 картинки на стадию
}

/** Призрак постройки «в руке» — cProvince::Paint 0x81d93b0 шаг 7 (после людей и снарядов; showPlacing +0x40e1d, placingOnMap
 *  +0x40e1e — решает app): ближний FUN_081b10a0, дальний FUN_081b1ae0. Прямоугольник — FUN_081b0a10 / FUN_081b0b00 по клетке,
 *  сдвиг по маске (как проход 1, в дальнем — свой), картинка набора [стадия·2 + дальний] (стадия +0xa8 — Ghost.stage), палитра — vslot5 ? 2·племя :
 *  0x10, вывод — cGD vslot 0x3c (PutAnimBitmapAlfa_I: (экран + источник) >> 1), отсечение окном карты. */
export function paintGhost(f: Frame, res: Resources, g: Ghost, view: Pt, win: Rect, s: Scale = NEAR): void {
  const at = ghostPlace(res, g, view, win, s);
  if (!at) return;
  const pal = at.sp.pal[g.ok ? 2 * g.tribe : GHOST_BAD_PAL] ?? at.sp.pal[0]; // число: 2·племя (+0x3c · 2), видима
  blit(f, at.sp.sprite.frames[0], at.rect.x, at.rect.y, pal, 'alfa', win);
}

/** Прямоугольник картинки призрака на экране (до отсечения окном); нет картинки — null. */
export function ghostRect(res: Resources, g: Ghost, view: Pt, win: Rect, s: Scale = NEAR): Rect | null {
  return ghostPlace(res, g, view, win, s)?.rect ?? null;
}

function ghostPlace(res: Resources, g: Ghost, view: Pt, win: Rect, s: Scale): { sp: ReturnType<Resources['sprite']>; rect: Rect } | null {
  const gfx = gfxOf(g.type);
  if (!gfx) return null;
  const far = s.id === 'far', file = gfx.sets[0][(g.stage ?? 0) * 2 + (far ? 1 : 0)]; // число: набор +0x6c[стадия·2 + дальний]
  if (!file || !res.has(file)) return null;
  const r = buildingRect({ x: g.x, y: g.y, w: gfx.w, h: gfx.h }, s);
  const o = far ? diagOffset(gfx.mask, gfx.w, gfx.h, GHOST_FAR) : maskOffset(gfx.mask, gfx.w, gfx.h, s);
  const sp = res.sprite(file), fr = sp.sprite.frames[0];
  return { sp, rect: { x: win.x + r.x + o.x - view.x + fr.x, y: win.y + r.y + o.y - view.y + fr.y, w: fr.width, h: fr.height } };
}

export function animFiles(bs: readonly Building[]): string[] {
  return [...new Set(bs.flatMap(b => BLD_ANIM_CLASSES[b.type]?.layers.map(l => l[0]) ?? []))];
}
