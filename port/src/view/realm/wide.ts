// Этап 57 (спайк, заход 2): «настоящий» широкий экран Realm в веб-режиме — варианты wide и wide-split (?realmfill=).
// Модификация порта (корневой CLAUDE.md, «Модификации для веба»). Чистый код вида: числа — параметр spec (app/web-mode.ts).
//
// Широкий фон W×600 (RealmWide.bg) собирается один раз на ширину и вариант из картинок игры, как у широкой провинции этапа 53:
//  • верхняя полоса ff.raw — левый конец (завиток) у левого края окна, правый конец — у правого; содержимое (кнопки, шкала,
//    дата, казна, кувшины) — wide: в середине (x + cx), wide-split: левая часть [0, cut) на месте, правая [cut, 800) у
//    правого края (x + dx, dx = W − 800); щели — зеркальный повтор ровной выемки той же картинки;
//  • нижняя полоса fopanel3.raw и линия dd2.raw над ней — как в широкой провинции (разрез + повтор с периодом картинки);
//  • украшения рамки карты f1, d1 — у левого края окна, d2 — у правого;
//  • камень под картой: середина [cx, cx + 800) — terkep.raw как есть, бока — зеркальное продолжение его крайних столбцов.
// Кадр 800 (живой: пергамент, провинции, отряды, кнопки, окна Realm) рисуется как обычно, но без курсора; в широкий кадр из
// него переносятся только пиксели, отличные от фона Realm 800 (realmBase): то, что нарисовано поверх фона, остаётся, а
// родные края полос и украшения у краёв картинки 800 (они равны фону) заменяются широким фоном. Курсор рисуется последним,
// прямо в широкий кадр — в точке мыши (может стоять и над камнем вне картинки).
import { blit, createFrame, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import type { Image } from '../resources.ts';
import { MAP_FRAME, REALM_BOTTOM, REALM_TOPBAR } from './realm.ts';
import { REALM_MAP } from './map.ts';
import { fromRgb565, lowPass, patchSites, planes, quilt, texture, toRgb565, type QuiltParams } from './synth.ts';

/** Повтор щели полосы: столбцы [from, to) той же картинки; pingpong — зеркально (туда-обратно), иначе подряд. */
export interface StripFill { from: number; to: number; pingpong: boolean }

/** Числа широкого Realm (app/web-mode.ts). */
export interface RealmWideSpec {
  /** Разрезной вариант (wide-split): правая часть верхней полосы у правого края окна. */
  split: boolean;
  /** Верхняя полоса ff.raw: [0, left) — левый конец, [right, 800) — правый конец; cut — разрез (wide-split); fill — щели. */
  top: { left: number; right: number; cut: number; fill: StripFill };
  /** Нижняя полоса fopanel3.raw и линия dd2.raw: [0, cut) на месте, [cut, …) со сдвигом dx, щель — fill (как WIDE_CHROME). */
  bottom: { cut: number; fill: StripFill };
  line: { cut: number; fill: StripFill };
  /** Камень под картой: strip крайних столбцов terkep.raw (до пергамента) — их средний цвет по строке задаёт яркость и оттенок
   *  камня боков; сам камень — бесшовная плитка tile, к шву (fade пикс.) переходит в зеркальное продолжение terkep.raw. */
  stone: { strip: number; tile: string; rect: { x: number; y: number; w: number; h: number }; fade: number; smooth: number };
  /** Заход 3: синтез камня лоскутами (synth.ts) — образец (прямоугольники камня terkep.raw без пергамента и его тени),
   *  наибольший бок (W 1440), параметры сшивания. */
  quilt: { sample: readonly { x: number; y: number; w: number; h: number }[]; maxSide: number; params: QuiltParams; floor: number };
}

/** Собранный широкий фон и всё, что нужно для переноса кадра 800. */
export interface RealmWide { w: number; h: number; cx: number; split: boolean; cut: number; topH: number; bg: Frame; base: Frame }

/** Зеркальный повтор: 0,1,…,n−1,n−1,…,0,0,1,… */
const pp = (d: number, n: number): number => { const m = d % (2 * n); return m < n ? m : 2 * n - 1 - m; }; // число: период — туда и обратно
const fillCol = (s: StripFill, d: number): number => s.from + (s.pingpong ? pp(d, s.to - s.from) : d % (s.to - s.from));

/** Куски строки полосы: [s0, s1) картинки — в точку dst окна; что не покрыто — щель (повтор fill от начала щели). */
type Piece = readonly [s0: number, s1: number, dst: number];
/** Столбец картинки для каждого x окна шириной w (null — пусто). */
function stripCols(w: number, pieces: readonly Piece[], fill: StripFill): Int32Array {
  const cols = new Int32Array(w).fill(-1);
  for (const [s0, s1, dst] of pieces) for (let s = s0; s < s1; s++) if (dst + s - s0 >= 0 && dst + s - s0 < w) cols[dst + s - s0] = s;
  let gap = 0;
  for (let x = 0; x < w; x++) { if (cols[x] >= 0) { gap = x + 1; continue; } cols[x] = fillCol(fill, x - gap); }
  return cols;
}
/** Картинка полосы по столбцам cols в кадр f со строки y (key — индекс 0 прозрачный, как PutBitmapAMask_I). */
function putStrip(f: Frame, im: Image, y: number, cols: Int32Array, key: boolean): void {
  for (let r = 0; r < im.height; r++) for (let x = 0; x < f.width; x++) {
    const i = im.pixels[r * im.width + cols[x]];
    if (!key || i) f.px[(y + r) * f.width + x] = im.pal[i];
  }
}

/** Куски верхней полосы: левый конец у левого края, правый — у правого; содержимое — по центру или разрезом. */
export function topPieces(s: RealmWideSpec, w: number): Piece[] {
  const cx = (w - 800) / 2, dx = w - 800, { left, right, cut } = s.top; // число: картинка 800; половина — по центру
  const ends: Piece[] = [[0, left, 0], [right, 800, right + dx]]; // число: ширина ff.raw
  return s.split ? [...ends, [left, cut, left], [cut, right, cut + dx]] : [...ends, [left, right, left + cx]];
}

/** Куда в окне идёт столбец x кадра 800 строки y (полоса wide-split — разрезом, остальное — по центру). */
export function wideDst(m: RealmWide, x: number, y: number): number {
  return m.split && y < m.topH ? (x < m.cut ? x : x + m.w - 800) : x + m.cx; // число: картинка 800
}

/** Фон Realm 800×h без живых частей (как realmBase в fill.ts). */
function base800(res: Resources, h: number): Frame {
  const f = createFrame(undefined, h);
  const top = res.image(REALM_TOPBAR), map = res.image(REALM_MAP), bottom = res.image(REALM_BOTTOM);
  blit(f, top, 0, 0, top.pal, 'copy');
  blit(f, map, 0, top.height, map.pal, 'copy');
  for (const d of MAP_FRAME) { const im = res.image(d.img); blit(f, im, d.x, d.y, im.pal, 'key'); }
  blit(f, bottom, 0, h - bottom.height, bottom.pal, 'copy');
  return f;
}

/** Картинки широкого Realm. */
export const realmWideFiles = (s: RealmWideSpec): string[] => [REALM_TOPBAR, REALM_BOTTOM, REALM_MAP, ...MAP_FRAME.map(m => m.img), s.stone.tile];

const R = (p: number): number => p >> 11, G = (p: number): number => (p >> 5) & 63, B = (p: number): number => p & 31; // число: каналы 565

/** Средний цвет (r, g, b в каналах 565) крайних strip столбцов каждой строки карты (обе стороны — свой край), сглаженный по
 *  строкам ±smooth. */
function edgeMeans(map: Image, strip: number, smooth: number, right: boolean): Float64Array[] {
  const raw = [0, 1, 2].map(() => new Float64Array(map.height)); // число: 3 канала
  for (let r = 0; r < map.height; r++) for (let i = 0; i < strip; i++) {
    const p = map.pal[map.pixels[r * map.width + (right ? map.width - 1 - i : i)]];
    raw[0][r] += R(p) / strip; raw[1][r] += G(p) / strip; raw[2][r] += B(p) / strip;
  }
  return raw.map(a => smoothArr(a, smooth));
}

const smoothArr = (a: Float64Array, k: number): Float64Array => a.map((_, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(a.length - 1, i + k); j++) { t += a[j]; n++; } return t / n; });

/** Камень карты у её краёв без виньетки: крайние strip столбцов terkep.raw с каждой стороны темнее к краю (столбец 0 — вдвое
 *  темнее 60-го) — столбец c умножается на (средняя яркость полосы) / (средняя яркость столбца c), по строкам карты. Так
 *  середина и бока сходятся без тёмной полосы на месте прежнего края картинки. */
export function flatEdge(map: Image, strip: number): (c: number, r: number) => number {
  const lum = (p: number): number => R(p) * 2 + G(p) + B(p) * 2; // число: каналы к общей шкале 0…63
  const W = map.width, col = new Float64Array(W);
  for (let r = 0; r < map.height; r++) for (let i = 0; i < strip; i++) {
    col[i] += lum(map.pal[map.pixels[r * W + i]]) / map.height;
    col[W - 1 - i] += lum(map.pal[map.pixels[r * W + W - 1 - i]]) / map.height;
  }
  let left = 0, right = 0;
  for (let i = 0; i < strip; i++) { left += col[i] / strip; right += col[W - 1 - i] / strip; }
  const gain = new Float64Array(W).fill(1);
  for (let i = 0; i < strip; i++) { gain[i] = left / Math.max(1, col[i]); gain[W - 1 - i] = right / Math.max(1, col[W - 1 - i]); }
  return (c, r) => {
    const p = map.pal[map.pixels[r * W + c]], g = gain[c];
    if (g === 1) return p;
    return (Math.min(31, Math.round(R(p) * g)) << 11) | (Math.min(63, Math.round(G(p) * g)) << 5) | Math.min(31, Math.round(B(p) * g)); // число: каналы 565
  };
}

/** Камень бока: пиксель куска tile (зеркальный повтор от шва), выровненный по своим средним строки и столбца (без своей
 *  виньетки) и приведённый к среднему цвету края terkep.raw в этой строке; у шва — смесь с зеркалом края карты. */
function stoneSide(map: Image, tile: Image, s: RealmWideSpec['stone'], right: boolean, edge: (c: number, r: number) => number): (d: number, r: number) => number {
  const m = edgeMeans(map, s.strip, s.smooth, right), t = s.rect;
  const lum = (p: number): number => R(p) * 2 + G(p) + B(p) * 2; // число: каналы к общей шкале 0…63
  const rows = new Float64Array(t.h), cols = new Float64Array(t.w);
  let all = 0;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) { const v = lum(tile.pal[tile.pixels[(t.y + y) * tile.width + t.x + x]]); rows[y] += v / t.w; cols[x] += v / t.h; all += v / (t.w * t.h); }
  const rs = smoothArr(rows, s.smooth), cs = smoothArr(cols, s.smooth);
  const tm = [0, 0, 0];
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) { const p = tile.pal[tile.pixels[(t.y + y) * tile.width + t.x + x]]; tm[0] += R(p); tm[1] += G(p); tm[2] += B(p); }
  for (let k = 0; k < 3; k++) tm[k] /= t.w * t.h; // число: 3 канала
  const MAX = [31, 63, 31]; // число: пределы каналов 565
  return (d, r) => {
    const tx = pp(d, t.w), ty = pp(r, t.h), flat = all * all / (rs[ty] * cs[tx]);
    const tp = tile.pal[tile.pixels[(t.y + ty) * tile.width + t.x + (right ? tx : t.w - 1 - tx)]];
    const c = [R(tp), G(tp), B(tp)].map((v, k) => Math.min(MAX[k], v * flat * m[k][r] / tm[k]));
    if (d < s.fade) { // у шва — к зеркалу края карты: шва нет
      const mp = edge(right ? map.width - 1 - pp(d, s.strip) : pp(d, s.strip), r);
      const k0 = d / s.fade, e = [R(mp), G(mp), B(mp)];
      for (let k = 0; k < 3; k++) c[k] = e[k] * (1 - k0) + c[k] * k0; // число: 3 канала
    }
    return (Math.round(c[0]) << 11) | (Math.round(c[1]) << 5) | Math.round(c[2]); // число: каналы 565
  };
}

/** Заход 3: синтезированный камень боков. left/right(d, r): d — расстояние от шва (0 — первый столбец бока; −overlap…−1 —
 *  крайние столбцы картинки 800, перешитые швом), r — строка карты. */
export interface QuiltStone { overlap: number; maxSide: number; left: (d: number, r: number) => number; right: (d: number, r: number) => number }

/** Заход 3: камень боков синтезом по образцу (synth.ts): фактура — лоскутами из камня terkep.raw, свет — средний цвет
 *  выровненного края картинки в этой строке (продолжается по горизонтали без затемнения). Левый бок шьётся в отражённом мире
 *  (холст — от шва наружу, образец читается справа налево; в окне холст отражён обратно — лоскуты в своей ориентации, без
 *  зеркальных копий), зерно у боков разное. */
export function buildQuiltStone(res: Resources, s: RealmWideSpec): QuiltStone | null {
  if (!res.has(REALM_MAP)) return null;
  const map = res.image(REALM_MAP), q = s.quilt, W = map.width, H = map.height, O = q.params.overlap;
  const edge = flatEdge(map, s.stone.strip);
  const px = new Uint16Array(W * H);
  for (let i = 0; i < px.length; i++) px[i] = map.pal[map.pixels[i]];
  const P = fromRgb565(px, W, H);
  const mask = new Uint8Array(W * H);
  for (const r of q.sample) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) mask[y * W + x] = 1;
  const tex = texture(P, lowPass(P, mask, q.params.blur), q.floor);
  const sites = patchSites(mask, W, H, q.params.patch);
  const side = (right: boolean): ((d: number, r: number) => number) => {
    // свет: средний цвет выровненного края (strip столбцов) по строке, сглаженный по строкам
    const T = [0, 1, 2].map(() => new Float64Array(H)); // число: 3 канала
    for (let r = 0; r < H; r++) for (let i = 0; i < s.stone.strip; i++) {
      const v = edge(right ? W - 1 - i : i, r);
      T[0][r] += R(v) / s.stone.strip; T[1][r] += G(v) / s.stone.strip; T[2][r] += B(v) / s.stone.strip;
    }
    const L = T.map(a => smoothArr(a, s.stone.smooth));
    const cw = q.maxSide + O, canvas = planes(cw, H), known = new Uint8Array(cw * H);
    for (let r = 0; r < H; r++) for (let j = 0; j < O; j++) { // настоящий камень у шва — фактурой
      const v = edge(right ? W - O + j : O - 1 - j, r), i = r * cw + j;
      canvas.c[0][i] = R(v) / Math.max(q.floor, L[0][r]); canvas.c[1][i] = G(v) / Math.max(q.floor, L[1][r]); canvas.c[2][i] = B(v) / Math.max(q.floor, L[2][r]);
      known[i] = 1;
    }
    quilt(tex, sites, canvas, known, { ...q.params, seed: q.params.seed + (right ? 1 : 0) }, !right); // левый бок — отражённый мир
    const out = new Uint16Array(cw * H);
    for (let r = 0; r < H; r++) for (let j = 0; j < cw; j++) { const i = r * cw + j; out[i] = toRgb565(canvas.c[0][i] * L[0][r], canvas.c[1][i] * L[1][r], canvas.c[2][i] * L[2][r]); }
    return (d, r) => out[r * cw + d + O];
  };
  return { overlap: O, maxSide: q.maxSide, left: side(false), right: side(true) };
}

/** Собрать широкий фон для ширины w (чётная, > 800). null — картинок ещё нет. quilt — камень синтезом (заход 3); нет — зеркальный
 *  повтор куска (заход 2, ?realmstone=mirror). */
export function buildRealmWide(res: Resources, s: RealmWideSpec, w: number, h: number, quiltStone: QuiltStone | null = null): RealmWide | null {
  if (w <= 800 || !realmWideFiles(s).every(p => res.has(p))) return null; // число: картинка 800
  const cx = (w - 800) / 2, dx = w - 800; // число: то же; половина — по центру
  const bg = createFrame(w, h), top = res.image(REALM_TOPBAR), map = res.image(REALM_MAP), bottom = res.image(REALM_BOTTOM);
  // камень и карта: строки карты [top.height, top.height + map.height)
  const edge = flatEdge(map, s.stone.strip), tile = res.image(s.stone.tile);
  const sl = stoneSide(map, tile, s.stone, false, edge), sr = stoneSide(map, tile, s.stone, true, edge);
  for (let r = 0; r < map.height && top.height + r < h; r++) {
    const row = (top.height + r) * w;
    for (let x = 0; x < w; x++) {
      const qs = quiltStone, O = qs?.overlap ?? 0;
      bg.px[row + x] = qs && x < cx + O ? qs.left(cx - 1 - x, r) : qs && x >= cx + 800 - O ? qs.right(x - cx - 800, r) // число: картинка 800
        : x < cx ? sl(cx - 1 - x, r) : x >= cx + 800 ? sr(x - cx - 800, r) : edge(x - cx, r); // число: то же
    }
  }
  putStrip(bg, top, 0, stripCols(w, topPieces(s, w), s.top.fill), false);
  const [f1, line, d1, d2] = MAP_FRAME;
  for (const o of [f1, d1]) { const im = res.image(o.img); blit(bg, im, o.x, o.y, im.pal, 'key'); }
  const i2 = res.image(d2.img);
  blit(bg, i2, d2.x + dx, d2.y, i2.pal, 'key');
  const li = res.image(line.img);
  putStrip(bg, li, line.y, stripCols(w, [[0, s.line.cut, 0], [s.line.cut, li.width, s.line.cut + dx]], s.line.fill), true);
  putStrip(bg, bottom, h - bottom.height, stripCols(w, [[0, s.bottom.cut, 0], [s.bottom.cut, bottom.width, s.bottom.cut + dx]], s.bottom.fill), false);
  return { w, h, cx, split: s.split, cut: s.top.cut, topH: top.height, bg, base: base800(res, h) };
}

/** Широкий кадр: фон, поверх — пиксели кадра 800, отличные от фона Realm 800 (живые части), каждый — на своё место окна. */
export function composeRealmWide(wf: Frame, f: Frame, m: RealmWide): void {
  wf.px.set(m.bg.px);
  const w = wf.width, b = m.base.px;
  for (let y = 0; y < f.height; y++) {
    const row = y * f.width, out = y * w;
    if (m.split && y < m.topH) {
      for (let x = 0; x < f.width; x++) { const p = f.px[row + x]; if (p !== b[row + x]) wf.px[out + wideDst(m, x, y)] = p; }
    } else {
      const o = out + m.cx;
      for (let x = 0; x < f.width; x++) { const p = f.px[row + x]; if (p !== b[row + x]) wf.px[o + x] = p; }
    }
  }
}
