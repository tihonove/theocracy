// Люди провинции (ближний вид). Источник — код theocracy.real 📖, места ✅ (кадры провинции, tests/province-view.test.ts).
//
// Обход (FUN_08148720, «--paintpeople» в cProvince::Paint 0x81d93b0): матрица людей cManMatrix (cMap+0x40098, клетка
// MAN_W×MAN_H, в клетке — номер одного человека) обходится как земля (строки сверху вниз, клетки слева направо), с запасом
// 3·MAN_H пикселей вниз (высокие спрайты стоящих ниже окна); для каждой клетки с человеком — cMan::Paint 0x8099c00 в
// центре клетки. Человек в матрице — клетка (Man.x, Man.y) (+0xeb/+0xed); в постройке (Man.building ≠ 0, +0xe9) — не на
// карте (так строит матрицу ❓ — проверено кадрами: люди в постройках не видны); призрак (doing = 10) — не рисуется.
//
// cMan::Paint 0x8099c00 (ближний вид, видимый человек, FUN_08099a30 = 0):
//   1. выделение — data/8/select.raw (cGD vslot 0x30, ключ 0) в (центр − (12, 24)); у Dragonkiller — selectdragonkiller.raw
//      в (центр − (20, 6)); выделенный в отряде — тот же рисунок полупрозрачно (vslot 0x20, alfa). Признак выделения
//      оригинал хранит в объекте человека (+0xf8 бит 7) и отряда; в порте — в состоянии оболочки (ShellState.selection);
//   2. знак верховного жреца (vslot 0x8c = cMan_JudasPriest*+0x210) — data/8/gl<сфера>.sp1 в (центр − (0, 20)),
//      кадр — общий счётчик кадров экрана 0x84c76e6 (настоящее время, Д-39), режим Add (vslot 0x40);
//   3. сам человек (cMan::vslot46 0x809b340): картинка набора касты PTR_DAT_084c9ee0[каста +0xb3] → вариант +0xb1
//      (чем нагружен) → действие +0x11c (Man.doing; 0 стоит, 1 идёт, 2 умирает…) — .spn и .idx (CASTE_ANIMS);
//      кадр = idx[шаг +0x120]·8 + направление +0xf7 (FUN_08099990); палитра — племя +0xb2 (не больше 7);
//      сдвиг идущего между клетками (FUN_080997e0) — от шага +0x120/+0x121/+0x168;
//   4. магический предмет (+0xd8 ≠ 0) — data/8/jel.raw в (центр − (5, 45)), ключ 0.
// Шаг анимации +0x120 и прогресс шага +0x168 — состояние времени выполнения (в сохранении нет): в порте шаг задаётся
// снаружи (по умолчанию 0, ❓ assumptions.md); тесты кадров ищут шаг каждого человека перебором (Д-39).

import { menOf, type Man, type Province } from '../../core/index.ts';
import { blit, intersect, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellCenter, FAR, MAN_H, MAN_W, walkCells, type Pt, type Rect } from './geometry.ts';
import { CASTE_ANIMS } from './tables.gen.ts';

export const SELECT_RAW = 'data/8/select.raw';
export const SELECT_DK_RAW = 'data/8/selectdragonkiller.raw';
export const ITEM_RAW = 'data/8/jel.raw';
/** Знаки сфер верховных жрецов (cMan.c 0x85a22c0 + сфера·0x5c): Sun, Moon, Stars, Nature, Soul. */
export const SPHERE_GLYPHS = ['data/8/glsun.sp1', 'data/8/glmoon.sp1', 'data/8/glstar.sp1', 'data/8/glnature.sp1', 'data/8/glsoul.sp1'];
/** Палитра экрана — у спрайтов без своей палитры (SPR1), этап 2 refs.md ✅. */
export const SCREEN_PALETTE = 'data/8/pointer.raw';

const DOING_GHOST = 10; // число: cMan.doing призрака (cMan::Paint: return)
const DIRS = 8; // число: направлений в наборе кадров (FUN_08099990: ·8)
const MAX_TRIBE_PAL = 7; // число: палитра племени — не больше 7 (cMan::vslot46)
const CASTE_DRAGONKILLER = 40; // число: каста '(' = 0x28 (cMan::Paint 0x8099c00)
const SELECT_OFF: Pt = { x: 12, y: 24 }; // число: cMan::Paint — select.raw в центр − (0xc, 0x18)
const SELECT_DK_OFF: Pt = { x: 20, y: 6 }; // число: cMan::Paint — selectdragonkiller.raw в центр − (0x14, 6)
const GLYPH_DY = 20; // число: cMan::Paint — знак жреца в центр − (0, 0x14)
const ITEM_OFF: Pt = { x: 5, y: 45 }; // число: cMan::Paint — jel.raw в центр − (5, 0x2d)
const EXTRA_ROWS = 3; // число: FUN_08148720 — запас обхода вниз 3·MAN_H
const PRIEST_CASTES = new Set([0, 21, 22, 23, 24]); // число: JudasPriest…JudasPriest5 — vslot33 = isHighPriest (+0x210)

/** Анимация человека: .spn и .idx для касты, варианта, действия (действия нет — стоит ❓). */
export function manAnim(m: Pick<Man, 'caste' | 'unkB1' | 'doing'>): { spn: string; idx: string } | null {
  const vs = CASTE_ANIMS[m.caste];
  if (!vs || !vs.length) return null;
  const v = vs[m.unkB1] ?? vs[0];
  const spn = v[m.doing] ?? v[0];
  return spn ? { spn, idx: spn.replace(/\.spn$/, '.idx') } : null;
}

/** Люди на карте провинции: все списки племён (отряды и одиночки), кроме тех, кто в постройке. */
export function menOnMap(p: Province): Man[] {
  return p.men.flatMap(menOf).filter(m => m.building === 0);
}

export function peopleFiles(p: Province): string[] {
  const s = new Set<string>([SELECT_RAW, SELECT_DK_RAW, ITEM_RAW, SCREEN_PALETTE, ...SPHERE_GLYPHS]);
  for (const m of menOnMap(p)) { const a = manAnim(m); if (a) { s.add(a.spn); s.add(a.idx); } }
  return [...s];
}

/** Матрица людей: клетка (x, y) → человек; в клетке один человек (последний из списков ❓ — совпадений в образцах нет). */
export function manMatrix(men: readonly Man[]): Map<number, Man> {
  const mm = new Map<number, Man>();
  for (const m of men) mm.set(key(m.x, m.y), m);
  return mm;
}
const key = (x: number, y: number) => y * 0x10000 + x; // число: ключ клетки (x < 65536)

/** Центр людской клетки человека в мире. */
export const manCenter = (m: Pick<Man, 'x' | 'y'>): Pt => cellCenter(m.x, m.y, MAN_W, MAN_H);

/** Номер кадра .spn: idx[шаг]·8 + направление (FUN_08099990). */
export function manFrame(res: Resources, m: Man, step = 0, dir = m.dir): number | null {
  const a = manAnim(m);
  if (!a || !res.has(a.idx)) return null;
  const fr = res.idx(a.idx).frames;
  if (!fr.length) return null;
  return fr[((step % fr.length) + fr.length) % fr.length].frame * DIRS + (dir & (DIRS - 1));
}

export interface PeopleOptions {
  /** Поза каждого человека: шаг анимации +0x120 (нет — 0) и направление +0xf7 (нет — из сохранения). Стоящие
   *  люди оригинала по настоящему времени листают кадры и поворачиваются (Д-39) — тесты кадров подбирают позу. */
  pose?: (m: Man) => { step: number; dir: number } | undefined;
  /** Выделенные люди (по Man.index): в оригинале — бит 7 cMan+0xf8. */
  selected?: ReadonlySet<number>;
  /** Племя игрока (выделение рисуется только у своих, cMan::Paint). */
  playerTribe?: number;
  /** Рисовать только внутри этого прямоугольника (обход — по окну): для быстрой перерисовки части кадра. */
  clip?: Rect;
}

/** Нарисовать одного человека: центр клетки на экране — `c` (cMan::Paint 0x8099c00). */
export function paintMan(f: Frame, res: Resources, m: Man, c: Pt, win: Rect, o: PeopleOptions = {}): void {
  if (m.doing === DOING_GHOST) return;
  if (o.selected?.has(m.index) && m.tribe === (o.playerTribe ?? m.tribe) && m.cur[0] > 0) {
    const dk = m.caste === CASTE_DRAGONKILLER, file = dk ? SELECT_DK_RAW : SELECT_RAW, off = dk ? SELECT_DK_OFF : SELECT_OFF;
    if (res.has(file)) { const img = res.image(file); blit(f, img, c.x - off.x, c.y - off.y, img.pal, 'key', win); }
  }
  if (PRIEST_CASTES.has(m.caste) && m.isHighPriest && res.has(SPHERE_GLYPHS[m.sphere] ?? '')) {
    const g = res.sprite(SPHERE_GLYPHS[m.sphere]), fr = g.sprite.frames[0];
    blit(f, fr, c.x + fr.x, c.y - GLYPH_DY + fr.y, g.pal[0] ?? res.image(SCREEN_PALETTE).pal, 'add', win); // палитра — своя у .sp1 ✅ кадр v1-hp/hp этапа 16 (палитрой экрана — 3 из 1209 пикс.)
  }
  const pose = o.pose?.(m);
  const a = manAnim(m), k = manFrame(res, m, pose?.step ?? 0, pose?.dir ?? m.dir);
  if (a && k !== null && res.has(a.spn)) {
    const s = res.sprite(a.spn), fr = s.sprite.frames[k];
    if (fr) blit(f, fr, c.x + fr.x, c.y + fr.y, s.pal[Math.min(m.tribe, MAX_TRIBE_PAL)] ?? s.pal[0], 'key', win);
  }
  if (m.items.length && res.has(ITEM_RAW)) { const img = res.image(ITEM_RAW); blit(f, img, c.x - ITEM_OFF.x, c.y - ITEM_OFF.y, img.pal, 'key', win); }
}

/** FUN_08148720: обход матрицы людей окна и cMan::Paint каждого. */
export function paintPeople(f: Frame, res: Resources, p: Province, view: Pt, win: Rect, o: PeopleOptions = {}): void {
  const mm = manMatrix(menOnMap(p));
  const clip = o.clip ? intersect(win, o.clip) : win;
  walkCells(view, win, MAN_W, MAN_H, (x, y, sx, sy) => {
    const m = mm.get(key(x, y));
    if (m) paintMan(f, res, m, { x: sx + (MAN_W >> 1), y: sy + (MAN_H >> 1) }, clip, o);
  }, EXTRA_ROWS * MAN_H);
}

/** Где на экране каждый человек окна: центр клетки (для тестов и попадания). */
export function peopleOnScreen(p: Province, view: Pt, win: Rect): { man: Man; c: Pt }[] {
  const out: { man: Man; c: Pt }[] = [];
  const mm = manMatrix(menOnMap(p));
  walkCells(view, win, MAN_W, MAN_H, (x, y, sx, sy) => {
    const m = mm.get(key(x, y));
    if (m && m.doing !== DOING_GHOST) out.push({ man: m, c: { x: sx + (MAN_W >> 1), y: sy + (MAN_H >> 1) } });
  }, EXTRA_ROWS * MAN_H);
  return out;
}

// ---------------------------------------------------------------- дальний вид
// FUN_08148d00 (вид 1): обход не матрицы, а списков людей провинции по племенам 0…10 (+0x40b98 + племя·0x30): отряд —
// сначала члены, потом командир; затем одиночки (+0x40bb0). Каждый — FUN_0809b6e0: квадрат 2×2 цвета племени
// (таблица 0x85a1fd8, выделенный свой — 0x85a1fc0; племя ≥ 8 — 0x85a1fd5) в (mx·6 − (my нечётная ? 3 : 0) + 2,
// 2·my − 2) − камера + окно, вокруг — кольцо 12 пикселей (рамка квадрата 4×4): серое 0x646464, с предметом
// (+0xd8 ≠ 0) — 0xc8c8c8. Цвета — статическая инициализация cMan.c (0x85a1fc0… = 0x3b, 0x6b, 0xeb, …).
/** RGB невыделенных людей по племени 0…7 (0x85a1fd8) и чужих ≥ 8 (0x85a1fd5). */
export const FAR_COLORS = [
  [0x00, 0x1f, 0x6f], [0x4b, 0x17, 0x53], [0x5b, 0x3b, 0x00], [0x1b, 0x3b, 0x07], // число: таблица 0x85a1fd8 (cMan.c)
  [0x4b, 0x00, 0x00], [0x13, 0x3f, 0x43], [0x00, 0x00, 0x00], [0x3b, 0x3b, 0x3b], // число: то же
];
export const FAR_COLOR_OTHER = [0x97, 0x97, 0x97]; // число: 0x85a1fd5 — племя ≥ 8
/** RGB выделенных своих (0x85a1fc0). */
export const FAR_COLORS_SELECTED = [
  [0x3b, 0x6b, 0xeb], [0x8b, 0x17, 0x9f], [0xd3, 0xa3, 0x00], [0x57, 0xab, 0x17], // число: таблица 0x85a1fc0 (cMan.c)
  [0xbb, 0x00, 0x00], [0x6f, 0xaf, 0xa3], [0x4f, 0x4f, 0x4f], [0x97, 0x97, 0x97], // число: то же (последняя — 0x85a1fd5)
];
const RING_PLAIN = [0x64, 0x64, 0x64]; // число: FUN_0809b6e0 — кольцо 0x646464
const RING_ITEM = [0xc8, 0xc8, 0xc8]; // число: FUN_0809b6e0 — кольцо 0xc8c8c8 (есть предмет)
const FAR_DX = 2, FAR_DY = 2; // число: FUN_08148d00 — сдвиг точки (+2, −2)
const MAX_TRIBE_COLOR = 7; // число: FUN_0809b6e0 — племя < 8 — своя таблица

const rgb = (c: readonly number[]) => ((c[0] >> 3) << 11) | ((c[1] >> 2) << 5) | (c[2] >> 3); // число: RGB → 565

/** Люди дальнего вида в порядке FUN_08148d00. */
export function menFarOrder(p: Province): Man[] {
  const out: Man[] = [];
  for (const l of p.men) {
    for (const g of l.groups) out.push(...g.members, g.leader);
    out.push(...l.singles);
  }
  return out.filter(m => m.doing !== DOING_GHOST && m.building === 0);
}

export function paintPeopleFar(f: Frame, p: Province, view: Pt, win: Rect, o: PeopleOptions = {}): void {
  const put = (x: number, y: number, c: number) => {
    if (x >= win.x && y >= win.y && x < win.x + win.w && y < win.y + win.h && x < f.width && y < f.height && x >= 0 && y >= 0) f.px[y * f.width + x] = c;
  };
  for (const m of menFarOrder(p)) {
    const x = win.x + m.x * FAR.mw - (m.y & 1 ? FAR.mw >> 1 : 0) - view.x + FAR_DX;
    const y = win.y + (FAR.mh >> 1) * m.y - view.y - FAR_DY;
    const sel = o.selected?.has(m.index) && m.tribe === o.playerTribe && m.cur[0] > 0;
    const col = m.tribe > MAX_TRIBE_COLOR ? FAR_COLOR_OTHER : (sel ? FAR_COLORS_SELECTED : FAR_COLORS)[m.tribe];
    const c = rgb(col);
    put(x, y, c); put(x + 1, y, c); put(x, y + 1, c); put(x + 1, y + 1, c);
    const r = rgb(m.items.length ? RING_ITEM : RING_PLAIN);
    for (const [dx, dy] of RING) put(x + dx, y + dy, r);
  }
}
const RING: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [2, 0], [-1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [2, 2], // число: кольцо FUN_0809b6e0 — 12 пикселей вокруг 2×2
];
