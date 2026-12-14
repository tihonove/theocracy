// Этап 57: широкий экран Realm в веб-режиме (stages/57-realm-wide/out/differences.md). Модификация порта (корневой CLAUDE.md,
// «Модификации для веба»). Чистый код вида: числа — параметр spec (app/web-mode.ts, REALM_FILL.wide).
//
// Широкий фон W×600 (RealmWide.bg) собирается один раз на ширину из картинок игры, как у широкой провинции этапа 53:
//  • верхняя полоса ff.raw — левый конец (завиток) у левого края окна, правый конец — у правого; левая часть содержимого
//    [0, cut) (кнопки, шкала, дата) — на месте, правая [cut, 800) (казна, фигура, кувшины) — у правого края (x + dx,
//    dx = W − 800); щель — зеркальный повтор ровной выемки той же картинки;
//  • нижняя полоса fopanel3.raw и линия dd2.raw над ней — как в широкой провинции (разрез + повтор с периодом картинки);
//  • украшения рамки карты f1, d1 — у левого края окна, d2 — у правого;
//  • камень под картой: середина [cx, cx + 800) — terkep.raw (крайние столбцы — без виньетки), бока — синтез (QuiltStone).
// Кадр 800 (живой: пергамент, провинции, отряды, кнопки, окна Realm) рисуется как обычно, но без курсора, и переносится в
// широкий кадр (composeRealmWide); курсор рисуется последним, прямо в широкий кадр — в точке мыши.
import { blit, createFrame, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import type { Image } from '../resources.ts';
import { MAP_FRAME, REALM_BOTTOM, REALM_TOPBAR } from './realm.ts';
import { REALM_MAP } from './map.ts';
import { fromRgb565, lowPassSteps, patchSites, planes, quiltSteps, run, texture, toRgb565, type Planes, type QuiltParams } from './synth.ts';

/** Повтор щели полосы: столбцы [from, to) той же картинки; pingpong — зеркально (туда-обратно), иначе подряд. */
export interface StripFill { from: number; to: number; pingpong: boolean }

/** Числа широкого Realm (app/web-mode.ts). */
export interface RealmWideSpec {
  /** Верхняя полоса ff.raw: [0, left) — левый конец, [right, 800) — правый конец; cut — разрез; fill — щель. */
  top: { left: number; right: number; cut: number; fill: StripFill };
  /** Нижняя полоса fopanel3.raw и линия dd2.raw: [0, cut) на месте, [cut, …) со сдвигом dx, щель — fill (как WIDE_CHROME). */
  bottom: { cut: number; fill: StripFill };
  line: { cut: number; fill: StripFill };
  /** Свет камня: strip крайних столбцов terkep.raw (до пергамента) — их средний цвет по строке (сглаженный ±smooth строк)
   *  задаёт яркость и оттенок камня боков; эти же столбцы — без виньетки картинки. */
  stone: { strip: number; smooth: number };
  /** Синтез камня лоскутами (synth.ts) — образец (прямоугольники камня terkep.raw без пергамента и его тени), наибольший бок
   *  (W 1440), параметры сшивания. */
  quilt: { sample: readonly { x: number; y: number; w: number; h: number }[]; maxSide: number; params: QuiltParams; floor: number };
}

/** Собранный широкий фон и всё, что нужно для переноса кадра 800. */
export interface RealmWide {
  w: number; h: number; cx: number;
  /** Разрез строки y кадра 800 (верхняя полоса, линия dd2, нижняя полоса): столбцы [0, cut) — на месте, [cut, 800) — + dx;
   *  −1 — строка по центру (+ cx). */
  cuts: Int32Array;
  bg: Frame; base: Frame;
  /** Зона замены кадра 800: 1 — широкий фон на месте пикселя не равен фону 800 (края карты без виньетки и перешитые швом,
   *  украшения рамки у краёв окна, прозрачные точки линии dd2). */
  zone: Uint8Array;
  /** Место пикселя кадра 800 в широком кадре (wideDst). */
  dst: Int32Array;
  /** Перенос прошлого кадра (composeRealmWide): кадр 800, по которому собран out, и широкий кадр без курсора; null — не было. */
  last: { px: Uint16Array; out: Uint16Array } | null;
}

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

/** Куски верхней полосы: левый конец у левого края, правый — у правого; содержимое — разрезом (левая часть на месте, правая
 *  — со сдвигом dx). */
export function topPieces(s: RealmWideSpec, w: number): Piece[] {
  const dx = w - 800, { left, right, cut } = s.top; // число: картинка 800
  return [[0, left, 0], [right, 800, right + dx], [left, cut, left], [cut, right, cut + dx]]; // число: ширина ff.raw
}

/** Куда в окне идёт столбец x кадра 800 строки y (полосы — разрезом, остальное — по центру). */
export function wideDst(m: RealmWide, x: number, y: number): number {
  const c = m.cuts[y];
  return c < 0 ? x + m.cx : x < c ? x : x + m.w - 800; // число: картинка 800
}

/** Фон Realm 800×h без живых частей (как его рисует realm.ts). */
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
export const realmWideFiles = (): string[] => [REALM_TOPBAR, REALM_BOTTOM, REALM_MAP, ...MAP_FRAME.map(m => m.img)];

const R = (p: number): number => p >> 11, G = (p: number): number => (p >> 5) & 63, B = (p: number): number => p & 31; // число: каналы 565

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

/** Синтезированный камень боков. left/right(d, r): d — расстояние от шва (0 — первый столбец бока; −overlap…−1 —
 *  крайние столбцы картинки 800, перешитые швом), r — строка карты: [0, высота карты), а с этапа 60 ещё above строк над ней
 *  (r < 0) и below под ней — полосы того же синтеза для экранов без верхней и нижней полос Realm (sideFill). */
export interface QuiltStone { overlap: number; maxSide: number; above: number; below: number; left: (d: number, r: number) => number; right: (d: number, r: number) => number }

/** Этап 60: строки камня над картой и под ней, чтобы бока закрыли кадр высоты h: карта стоит под верхней полосой ff.raw (как
 *  в Realm), над ней — высота полосы, под ней — остаток кадра. Нет ff.raw — без полос. */
export function stoneRows(res: Resources, h: number): { above: number; below: number } {
  if (!res.has(REALM_TOPBAR) || !res.has(REALM_MAP)) return { above: 0, below: 0 };
  const above = res.image(REALM_TOPBAR).height;
  return { above, below: Math.max(0, h - above - res.image(REALM_MAP).height) };
}

/** Отражение по вертикали (полоса над камнем шьётся в перевёрнутом мире — известные строки сверху). */
function flipRows<T extends { length: number; subarray(a: number, b: number): T; set(a: T, o: number): void }>(a: T, w: number, h: number, make: (n: number) => T): T {
  const o = make(a.length);
  for (let y = 0; y < h; y++) o.set(a.subarray((h - 1 - y) * w, (h - y) * w), y * w);
  return o;
}

/** Камень боков синтезом по образцу (synth.ts): фактура — лоскутами из камня terkep.raw, свет — средний цвет выровненного
 *  края картинки в этой строке (продолжается по горизонтали без затемнения). Левый бок шьётся в отражённом мире (холст — от
 *  шва наружу, образец читается справа налево; в окне холст отражён обратно — лоскуты в своей ориентации, без зеркальных
 *  копий), зерно у боков разное. Генератор: шаги — куски по несколько мс (сборка между кадрами, session.ts); run — сразу.
 *  Результат от нарезки не зависит. */
export function* quiltStoneSteps(res: Resources, s: RealmWideSpec, rows: { above: number; below: number } = { above: 0, below: 0 }): Generator<void, QuiltStone> {
  const map = res.image(REALM_MAP), q = s.quilt, W = map.width, H = map.height, O = q.params.overlap, { above, below } = rows;
  const edge = flatEdge(map, s.stone.strip);
  yield;
  const px = new Uint16Array(W * H);
  for (let i = 0; i < px.length; i++) px[i] = map.pal[map.pixels[i]];
  yield;
  const P = fromRgb565(px, W, H);
  yield;
  const mask = new Uint8Array(W * H);
  for (const r of q.sample) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) mask[y * W + x] = 1;
  yield;
  const low = yield* lowPassSteps(P, mask, q.params.blur);
  const tex = yield* texture(P, low, q.floor);
  const sites = yield* patchSites(mask, W, H, q.params.patch);
  // этап 60: полоса над камнем — в перевёрнутом мире (образец и холст отражены по вертикали: известные строки — сверху, как
  // требует сшивание; в окне отражено обратно — лоскуты в своей ориентации)
  let flipped: { tex: Planes; sites: Int32Array } | null = null;
  if (above > 0) {
    const ft = planes(W, H);
    for (let c = 0; c < 3; c++) ft.c[c] = flipRows(tex.c[c], W, H, n => new Float32Array(n)); // число: 3 канала
    flipped = { tex: ft, sites: yield* patchSites(flipRows(mask, W, H, n => new Uint8Array(n)), W, H, q.params.patch) };
  }
  function* side(right: boolean): Generator<void, (d: number, r: number) => number> {
    // свет: средний цвет выровненного края (strip столбцов) по строке, сглаженный по строкам
    const T = [0, 1, 2].map(() => new Float64Array(H)); // число: 3 канала
    for (let r = 0; r < H; r++) {
      for (let i = 0; i < s.stone.strip; i++) {
        const v = edge(right ? W - 1 - i : i, r);
        T[0][r] += R(v) / s.stone.strip; T[1][r] += G(v) / s.stone.strip; T[2][r] += B(v) / s.stone.strip;
      }
      if (r % 128 === 127) yield; // число: строк на шаг
    }
    const L = T.map(a => smoothArr(a, s.stone.smooth));
    yield;
    const cw = q.maxSide + O, canvas = planes(cw, H), known = new Uint8Array(cw * H);
    for (let r = 0; r < H; r++) for (let j = 0; j < O; j++) { // настоящий камень у шва — фактурой
      const v = edge(right ? W - O + j : O - 1 - j, r), i = r * cw + j;
      canvas.c[0][i] = R(v) / Math.max(q.floor, L[0][r]); canvas.c[1][i] = G(v) / Math.max(q.floor, L[1][r]); canvas.c[2][i] = B(v) / Math.max(q.floor, L[2][r]);
      known[i] = 1;
    }
    yield;
    yield* quiltSteps(tex, sites, canvas, known, { ...q.params, seed: q.params.seed + (right ? 1 : 0) }, !right); // левый бок — отражённый мир
    // этап 60: полосы над и под камнем — продолжение того же холста: O строк его края известны, дальше — n новых строк
    function* band(n: number, up: boolean): Generator<void, Planes | null> {
      if (n <= 0) return null;
      const bh = O + n, bc = planes(cw, bh), bk = new Uint8Array(cw * bh).fill(1, 0, O * cw);
      for (let j = 0; j < O; j++) {
        const src = (up ? O - 1 - j : H - O + j) * cw;
        for (let c = 0; c < 3; c++) bc.c[c].set(canvas.c[c].subarray(src, src + cw), j * cw); // число: 3 канала
      }
      const t = up ? flipped! : { tex, sites };
      yield* quiltSteps(t.tex, t.sites, bc, bk, { ...q.params, seed: q.params.seed + (right ? 1 : 0) + (up ? 4 : 2) }, !right); // число: свои зёрна полос
      return bc;
    }
    const top = yield* band(above, true), bottom = yield* band(below, false);
    const rowsAll = above + H + below, out = new Uint16Array(cw * rowsAll);
    for (let rr = 0; rr < rowsAll; rr++) {
      const r = rr - above, lr = Math.min(H - 1, Math.max(0, r)); // свет полос — как у крайней строки карты
      const [src, i0] = r < 0 ? [top!, (O - 1 - r) * cw] : r >= H ? [bottom!, (O + r - H) * cw] : [canvas, r * cw];
      for (let j = 0; j < cw; j++) out[rr * cw + j] = toRgb565(src.c[0][i0 + j] * L[0][lr], src.c[1][i0 + j] * L[1][lr], src.c[2][i0 + j] * L[2][lr]);
      if (rr % 128 === 127) yield; // число: строк на шаг
    }
    return (d, r) => out[(r + above) * cw + d + O];
  }
  const left = yield* side(false), right = yield* side(true);
  return { overlap: O, maxSide: q.maxSide, above, below, left, right };
}

/** Сразу (тесты, страница без простоя): null — нет terkep.raw. */
export function buildQuiltStone(res: Resources, s: RealmWideSpec, rows?: { above: number; below: number }): QuiltStone | null {
  return res.has(REALM_MAP) ? run(quiltStoneSteps(res, s, rows)) : null;
}

/** Этап 60: фон вне картинки 800 для всех экранов веб-режима, у которых картинка 800×600 по центру (меню, сохранение, брифинги,
 *  итоги, титры…): камень боков широкого Realm на всю высоту кадра — те же пиксели, что у Realm вне картинки (строка кадра y —
 *  строка карты y − above), так что при переходе между экранами фон вне картинки не меняется. Середина [cx, cx + 800) — 0
 *  (её закрывает кадр экрана). null — камень не на всю высоту (нет полос) или кадр не шире 800. */
export function buildSideFill(stone: QuiltStone, w: number, h: number): Frame | null {
  const cx = (w - 800) / 2; // число: картинка 800; половина — по центру
  if (w <= 800 || cx > stone.maxSide || stone.above + stone.below === 0) return null; // число: то же
  const f = createFrame(w, h);
  for (let y = 0; y < h; y++) {
    const r = y - stone.above, row = y * w;
    for (let x = 0; x < cx; x++) f.px[row + x] = stone.left(cx - 1 - x, r);
    for (let x = cx + 800; x < w; x++) f.px[row + x] = stone.right(x - cx - 800, r); // число: то же
  }
  return f;
}

/** Этап 62 (замечание 30): фон Save/Load в веб-режиме с камнем по бокам. Родной bg.raw — тот же камень, что карта Realm, но
 *  со своим светом: светлое пятно в середине и тёмная виньетка к краям (у левого края картинки вдвое темнее камня боков), фактура
 *  мягче. Поэтому у стыка с боками была ступень яркости и смена фактуры (stages/62-feedback-12/out/research-30.md).
 *  Здесь: bg.raw сдвинут на y (этап 60: камень на месте камня Realm; нижние строки — отражение края), а у левого и правого края
 *  на полосе blend столбцов плавно (smoothstep) переходит в фон Realm на том же месте окна: у самого края — ровно пиксели широкого
 *  Realm (overlap столбцов, перешитых синтезом, затем карта без виньетки, flatEdge), к blend — родной bg.raw. Так стык с боками —
 *  тот же, что у Realm (не виден), бока те же (не сдвигаются при переходе Realm ↔ Save), середина экрана — родная.
 *  Строки вне карты (над и под ней: у Realm там его полосы): у края — камень полос синтеза, за ним (overlap столбцов) — его
 *  зеркальное отражение, плавно уходящее в отражение строк карты (без вертикального шва на overlap). */
export function buildSaveBg(bg: Image, map: Image, stone: QuiltStone, s: RealmWideSpec, save: { y: number; blend: number }): Frame {
  const f = createFrame(bg.width, bg.height), W = bg.width, H = bg.height, O = stone.overlap, mh = map.height;
  const edge = flatEdge(map, s.stone.strip);
  const ch = (p: number): [number, number, number] => [R(p), G(p), B(p)];
  for (let y = 0; y < H; y++) {
    let sy = y - save.y;
    if (sy >= H) sy = 2 * H - 1 - sy; // число: отражение у нижнего края (этап 60)
    if (sy < 0) sy = -1 - sy; // число: отражение у верхнего (сдвиг вниз)
    const r = y - stone.above, mr = r < 0 ? -1 - r : r >= mh ? 2 * mh - 1 - r : r; // число: отражение строки карты у её краёв (вне карты)
    for (let x = 0; x < W; x++) {
      const own = bg.pal[bg.pixels[sy * W + x]], d = Math.min(x, W - 1 - x);
      if (d >= save.blend) { f.px[y * W + x] = own; continue; }
      const side = x === d ? stone.left : stone.right, outMap = r !== mr;
      let a = ch(d < O ? side(-1 - d, r) : edge(x, mr));
      if (outMap && d >= O && d < 2 * O) { // число: отражение полосы у края — overlap столбцов
        const m = ch(side(d - 2 * O, r)), v = (d - O) / O, w = v * v * (3 - 2 * v); // число: отражение; smoothstep
        a = [m[0] + (a[0] - m[0]) * w, m[1] + (a[1] - m[1]) * w, m[2] + (a[2] - m[2]) * w];
      }
      const u = d / save.blend, t = u * u * (3 - 2 * u); // число: smoothstep
      const b = ch(own);
      f.px[y * W + x] = toRgb565(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    }
  }
  return f;
}

/** Этап 62: мера стыка — по строкам [y0, y1) кадра f: |средняя яркость k столбцов левее x − k столбцов правее| (каналы 565 к
 *  0…255, яркость BT.601), среднее по строкам; rgb — то же по каналам. Мера стыка картинки 800 с боками: x = cx и cx + 800. */
export function seamStep(f: Frame, x: number, y0: number, y1: number, k: number): { lum: number; rgb: [number, number, number] } {
  const c8 = (p: number): [number, number, number] => [R(p) * 255 / 31, G(p) * 255 / 63, B(p) * 255 / 31]; // число: каналы 565 → 0…255
  let lum = 0; const rgb: [number, number, number] = [0, 0, 0];
  for (let y = y0; y < y1; y++) {
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let i = 0; i < k; i++) {
      const p = c8(f.px[y * f.width + x - 1 - i]), q = c8(f.px[y * f.width + x + i]);
      for (let c = 0; c < 3; c++) { a[c] += p[c] / k; b[c] += q[c] / k; } // число: каналы
    }
    for (let c = 0; c < 3; c++) rgb[c] += Math.abs(a[c] - b[c]); // число: каналы
    lum += Math.abs(0.299 * (a[0] - b[0]) + 0.587 * (a[1] - b[1]) + 0.114 * (a[2] - b[2])); // число: яркость BT.601
  }
  const n = y1 - y0;
  return { lum: lum / n, rgb: [rgb[0] / n, rgb[1] / n, rgb[2] / n] };
}

/** Широкий кадр слоя center: бока — из fill (buildSideFill; null — чёрные, как этап 53), середина — кадр 800 f. */
export function composeCenter(wf: Frame, f: Frame, fill: Frame | null): void {
  const cx = (wf.width - f.width) / 2; // число: половина — по центру
  for (let y = 0; y < f.height; y++) {
    const row = y * wf.width;
    if (fill) wf.px.set(fill.px.subarray(row, row + wf.width), row);
    else wf.px.fill(0, row, row + wf.width);
    wf.px.set(f.px.subarray(y * f.width, (y + 1) * f.width), row + cx);
  }
}

/** Собрать широкий фон для ширины w (чётная, > 800) с камнем боков stone. null — картинок ещё нет. */
export function buildRealmWide(res: Resources, s: RealmWideSpec, w: number, h: number, stone: QuiltStone): RealmWide | null {
  return run(buildRealmWideSteps(res, s, w, h, stone));
}

/** То же кусками (сборка заранее между кадрами, session.ts): шаг — до 64 строк. */
export function* buildRealmWideSteps(res: Resources, s: RealmWideSpec, w: number, h: number, stone: QuiltStone): Generator<void, RealmWide | null> {
  if (w <= 800 || !realmWideFiles().every(p => res.has(p))) return null; // число: картинка 800
  const cx = (w - 800) / 2, dx = w - 800, O = stone.overlap; // число: то же; половина — по центру
  const bg = createFrame(w, h), top = res.image(REALM_TOPBAR), map = res.image(REALM_MAP), bottom = res.image(REALM_BOTTOM);
  // камень и карта: строки карты [top.height, top.height + map.height); у шва overlap столбцов картинки — перешитые синтезом
  const edge = flatEdge(map, s.stone.strip);
  for (let r = 0; r < map.height && top.height + r < h; r++) {
    const row = (top.height + r) * w;
    for (let x = 0; x < w; x++) {
      bg.px[row + x] = x < cx + O ? stone.left(cx - 1 - x, r) : x >= cx + 800 - O ? stone.right(x - cx - 800, r) : edge(x - cx, r); // число: картинка 800
    }
    if (r % 64 === 63) yield; // число: строк на шаг
  }
  putStrip(bg, top, 0, stripCols(w, topPieces(s, w), s.top.fill), false);
  const [f1, line, d1, d2] = MAP_FRAME;
  for (const o of [f1, d1]) { const im = res.image(o.img); blit(bg, im, o.x, o.y, im.pal, 'key'); }
  const i2 = res.image(d2.img);
  blit(bg, i2, d2.x + dx, d2.y, i2.pal, 'key');
  const li = res.image(line.img);
  putStrip(bg, li, line.y, stripCols(w, [[0, s.line.cut, 0], [s.line.cut, li.width, s.line.cut + dx]], s.line.fill), true);
  putStrip(bg, bottom, h - bottom.height, stripCols(w, [[0, s.bottom.cut, 0], [s.bottom.cut, bottom.width, s.bottom.cut + dx]], s.bottom.fill), false);
  const cuts = new Int32Array(h).fill(-1);
  cuts.fill(s.top.cut, 0, top.height);
  cuts.fill(s.line.cut, line.y, h - bottom.height);
  cuts.fill(s.bottom.cut, h - bottom.height, h);
  yield;
  const base = base800(res, h), zone = new Uint8Array(800 * h); // число: картинка 800
  const m: RealmWide = { w, h, cx, cuts, bg, base, zone, dst: new Int32Array(800 * h), last: null }; // число: то же
  for (let y = 0; y < h; y++) for (let x = 0; x < 800; x++) { // число: то же
    const i = y * 800 + x, d = y * w + wideDst(m, x, y); // число: то же
    m.dst[i] = d; zone[i] = bg.px[d] !== base.px[i] ? 1 : 0;
    if (x === 799 && y % 64 === 63) yield; // число: конец строки картинки; строк на шаг
  }
  return m;
}

/** Широкий кадр: фон, поверх — пиксели кадра 800, отличные от фона Realm 800 (живые части), каждый — на своё место окна.
 *  Пиксель, равный фону 800, берётся из широкого фона: вне зоны замены (zone) фон тот же — ничего не теряется. В зоне замены
 *  так заменяются родные края картинки; пиксель окна, по совпадению равный там фону, узнаётся по соседям: окно — сплошное,
 *  его пиксель окружён пикселями, отличными от фона (не меньше nearOverlay из 8), а фон у края окна — нет. Проверка на всех
 *  окнах Realm — tests/wide-realm-compose.test.ts.
 *  Скорость: широкий кадр без курсора (m.last) хранится; следующий кадр пересчитывает только окрестности 3×3 пикселей кадра
 *  800, которые сменились (решение пикселя зависит от него и его соседей) — курсор и подсветки стоят доли мс, а не весь
 *  кадр. Результат тот же, что у полного пересчёта (тест). */
export function composeRealmWide(wf: Frame, f: Frame, m: RealmWide): void {
  const b = m.base.px, fw = f.width, fh = f.height, px = f.px, z = m.zone, bg = m.bg.px, dst = m.dst;
  const live = (i: number, x: number, y: number): boolean => { // пиксель окна в зоне замены, совпавший с фоном
    let n = 0, miss = 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(fh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(fw - 1, x + 1); xx++) {
      const j = yy * fw + xx;
      if (j === i) continue;
      if (px[j] !== b[j]) { if (++n >= NEAR_OVERLAY) return true; } else if (++miss > 8 - NEAR_OVERLAY) return false; // число: соседей всего
    }
    return false;
  };
  const full = (): void => {
    const out = bg.slice();
    for (let i = 0, y = 0; y < fh; y++) for (let x = 0; x < fw; x++, i++) {
      const p = px[i];
      if (p !== b[i] || (z[i] && live(i, x, y))) out[dst[i]] = p;
    }
    m.last = { px: px.slice(), out };
  };
  const last = m.last;
  if (!last || last.px.length !== px.length || !changedOnly(px, last.px, last.out, (i, out) => {
    const x = i % fw, y = (i - x) / fw;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(fh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(fw - 1, x + 1); xx++) {
      const j = yy * fw + xx, p = px[j];
      if (j !== i && !z[j]) continue; // вне зоны решение соседа — только по нему самому
      out[dst[j]] = p !== b[j] || (z[j] && live(j, xx, yy)) ? p : bg[dst[j]];
    }
  })) full();
  wf.px.set(m.last!.out);
}

/** Пройти пиксели px, отличные от prev (сравнение по два пикселя), — redo(i, out) на каждый; затем prev = px. false — сменилось
 *  больше восьмой части кадра (полный пересчёт дешевле; prev не тронут). */
function changedOnly(px: Uint16Array, prev: Uint16Array, out: Uint16Array, redo: (i: number, out: Uint16Array) => void): boolean {
  const most = px.length >> 3; // число: восьмая часть кадра
  const even = (px.byteOffset & 3) === 0 && (prev.byteOffset & 3) === 0 && (px.length & 1) === 0; // число: выравнивание Uint32
  const a = even ? new Uint32Array(px.buffer, px.byteOffset, px.length >> 1) : null, p = even ? new Uint32Array(prev.buffer, prev.byteOffset, prev.length >> 1) : null;
  const list: number[] = [];
  if (a && p) {
    for (let k = 0; k < a.length; k++) if (a[k] !== p[k]) {
      const i = k << 1;
      if (px[i] !== prev[i]) list.push(i);
      if (px[i + 1] !== prev[i + 1]) list.push(i + 1);
      if (list.length > most) return false;
    }
  } else for (let i = 0; i < px.length; i++) if (px[i] !== prev[i]) { list.push(i); if (list.length > most) return false; }
  for (const i of list) redo(i, out);
  prev.set(px);
  return true;
}

/** Пиксель в зоне замены, равный фону, — пиксель окна, если отличных от фона соседей (из 8) не меньше этого: у прямого края
 *  окна у пикселя фона их 3, внутри окна — 8. */
const NEAR_OVERLAY = 5; // число: соседей из 8 — больше края (3), меньше середины окна (8)
