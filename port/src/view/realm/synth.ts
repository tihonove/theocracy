// Этап 57 (спайк, заход 3): синтез продолжения камня Realm по образцу — сшивание лоскутов (image quilting: Efros, Freeman,
// «Image Quilting for Texture Synthesis and Transfer», SIGGRAPH 2001). Модификация порта (вид), не оригинал. Чистый код, без
// зависимостей; числа — параметр (app/web-mode.ts).
//
// Свет и фактура раздельно: картинка = низкая частота (размытие по маске камня) × фактура (отношение пикселя к размытию).
// Фактура синтезируется лоскутами из образца, свет задаёт вызывающий (продолжение света края картинки по строке) — поэтому
// лоскуты берутся из любых мест образца, а крупная картина света (темнее сверху и снизу) не перемешивается.
//
// Холст: слева — known столбцов настоящего камня (край картинки), дальше — синтез. Лоскуты кладутся построчно слева направо
// с перекрытием overlap; кандидат — случайные позиции образца (свой ГСЧ, зерно — параметр), выбор — случайный из pick лучших по
// сумме квадратов разности в перекрытии со штрафом за повтор места образца (иначе одно ровное место повторяется); граница — шов минимальной ошибки (динамическое программирование) по вертикальному и
// горизонтальному перекрытию. Перекрытие с настоящим камнем шьётся тем же швом — плавного перехода нет.

/** Параметры сшивания. */
export interface QuiltParams {
  /** Сторона лоскута, пикс. */ patch: number;
  /** Перекрытие соседних лоскутов, пикс. */ overlap: number;
  /** Сколько случайных кандидатов на лоскут. */ candidates: number;
  /** Выбор: случайный из pick лучших кандидатов (у Efros–Freeman — допуск к лучшему; лучший по сумме квадратов тянется к
   *  ровным, бедным фактурой местам образца — одно место повторяется). */ pick: number;
  /** Штраф за повтор места образца: ошибка × (1 + reuse · сколько раз лоскуты уже брались около этого места: клетки по
   *  четверти лоскута в пределах его половины). */ reuse: number;
  /** Шаг подвыборки при подсчёте ошибки (1 — каждый пиксель). */ step: number;
  /** Радиус размытия для низкой частоты (света), пикс. */ blur: number;
  /** Зерно ГСЧ. */ seed: number;
}

/** Три канала (r, g, b — в единицах 565, дробные) размером w × h. */
export interface Planes { w: number; h: number; c: [Float32Array, Float32Array, Float32Array] }

export const planes = (w: number, h: number): Planes => ({ w, h, c: [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)] });

/** RGB565 → каналы. */
export function fromRgb565(px: ArrayLike<number>, w: number, h: number): Planes {
  const p = planes(w, h);
  for (let i = 0; i < w * h; i++) { const v = px[i]; p.c[0][i] = v >> 11; p.c[1][i] = (v >> 5) & 63; p.c[2][i] = v & 31; } // число: каналы 565
  return p;
}

/** Каналы → RGB565 (с округлением и пределами). */
export function toRgb565(r: number, g: number, b: number): number {
  const q = (v: number, m: number) => Math.max(0, Math.min(m, Math.round(v)));
  return (q(r, 31) << 11) | (q(g, 63) << 5) | q(b, 31); // число: каналы 565
}

/** ГСЧ mulberry32 (детерминированный, 32 бита). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0; // число: константа mulberry32
    let t = Math.imul(a ^ (a >>> 15), a | 1); // число: сдвиг mulberry32
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); // число: сдвиги и множитель mulberry32
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; // число: сдвиг mulberry32; 2^32
  };
}

/** Строк (столбцов) между шагами генераторов — кусок около миллисекунды (сборка кусками между кадрами, wide.ts). */
const ROWS = 64; // число: строк на шаг

/** Сумма по квадрату со стороной 2r+1 вокруг каждой точки (у краёв — по тому, что есть): бегущая сумма по строкам, затем по
 *  столбцам. Генератор: шаг — ROWS строк или столбцов. */
function* boxSum(a: Float32Array, w: number, h: number, r: number): Generator<void, Float32Array> {
  const t = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    if (y % ROWS === ROWS - 1) yield;
    const o = y * w;
    let acc = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) acc += a[o + x];
    for (let x = 0; x < w; x++) {
      t[o + x] = acc;
      if (x + r + 1 < w) acc += a[o + x + r + 1];
      if (x - r >= 0) acc -= a[o + x - r];
    }
  }
  for (let x = 0; x < w; x++) {
    if (x % ROWS === ROWS - 1) yield;
    let acc = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) acc += t[y * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc;
      if (y + r + 1 < h) acc += t[(y + r + 1) * w + x];
      if (y - r >= 0) acc -= t[(y - r) * w + x];
    }
  }
  return out;
}

/** Низкая частота по маске: размытие (пиксели маски) / размытие (маска); вне маски — тоже по ближайшим пикселям маски.
 *  Генератор: шаги — куски проходов (сборка кусками между кадрами, wide.ts); run — до конца. */
export function* lowPassSteps(p: Planes, mask: Uint8Array, r: number): Generator<void, Planes> {
  const m = Float32Array.from(mask), n = yield* boxSum(m, p.w, p.h, r), out = planes(p.w, p.h);
  for (let k = 0; k < 3; k++) { // число: 3 канала
    const v = new Float32Array(p.w * p.h);
    for (let i = 0; i < v.length; i++) v[i] = p.c[k][i] * m[i];
    yield;
    const s = yield* boxSum(v, p.w, p.h, r);
    for (let i = 0; i < v.length; i++) out.c[k][i] = n[i] > 0 ? s[i] / n[i] : 0;
    yield;
  }
  return out;
}

/** Фактура: пиксель / низкая частота (по каналам; тёмный свет не делит на ноль). Генератор: шаг — канал. */
export function* texture(p: Planes, low: Planes, floor: number): Generator<void, Planes> {
  const out = planes(p.w, p.h);
  for (let k = 0; k < 3; k++) { // число: 3 канала
    for (let i = 0; i < p.w * p.h; i++) out.c[k][i] = p.c[k][i] / Math.max(floor, low.c[k][i]);
    yield;
  }
  return out;
}

/** Прогнать шаги генератора до конца — его результат. */
export function run<T>(g: Generator<void, T>): T {
  for (let s = g.next(); ; s = g.next()) if (s.done) return s.value;
}

/** Позиции лоскутов patch × patch, целиком лежащих в маске образца. Генератор: шаг — ROWS строк. */
export function* patchSites(mask: Uint8Array, w: number, h: number, patch: number): Generator<void, Int32Array> {
  const sat = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    if (y % ROWS === ROWS - 1) yield; let row = 0; for (let x = 0; x < w; x++) { row += mask[y * w + x]; sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row; } }
  const out: number[] = [];
  for (let y = 0; y + patch <= h; y++) for (let x = 0; x + patch <= w; x++) {
    if (x === 0 && y % ROWS === ROWS - 1) yield;
    const v = sat[(y + patch) * (w + 1) + x + patch] - sat[y * (w + 1) + x + patch] - sat[(y + patch) * (w + 1) + x] + sat[y * (w + 1) + x];
    if (v === patch * patch) out.push(y * w + x);
  }
  return Int32Array.from(out);
}

/** Яркость фактуры для ошибки (среднее каналов). */
const lumOf = (p: Planes): Float32Array => { const l = new Float32Array(p.w * p.h); for (let i = 0; i < l.length; i++) l[i] = (p.c[0][i] + p.c[1][i] + p.c[2][i]) / 3; return l; }; // число: 3 канала

/**
 * Сшить холст canvas (фактура) по образцу sample: known[i] = 1 — пиксель уже есть (настоящий камень). Лоскуты — с x = 0
 * (перекрывают настоящий камень слева) шагом patch − overlap; холст дописывается на месте. Позиции образца — sites.
 * Генератор: шаг — один лоскут (сборка кусками между кадрами; порядок и ГСЧ те же при любой нарезке — те же пиксели).
 */
export function* quiltSteps(sample: Planes, sites: Int32Array, canvas: Planes, known: Uint8Array, p: QuiltParams, mirror = false): Generator<void, void> {
  const { patch: B, overlap: O } = p, S = B - O, W = canvas.w, H = canvas.h, sw = sample.w;
  // mirror: образец читается справа налево (холст отражённого мира — см. вызов); лоскут [x, x + B) — от столбца x + B − 1 влево
  const at = (site: number, i: number, j: number): number => site + (mirror ? B - 1 - i : i) + j * sw;
  if (!sites.length) throw new Error('quilt: no room for the patch in the sample');
  const rnd = rng(p.seed), sl = lumOf(sample);
  yield;
  const cl = lumOf(canvas);
  yield;
  const cost = new Float64Array(p.candidates), cand = new Int32Array(p.candidates);
  const offs = new Int32Array(B * B), vals = new Float32Array(B * B);
  const cell = Math.max(1, B >> 2), gw = Math.ceil(sw / cell), gh = Math.ceil(sample.h / cell), usage = new Uint16Array(gw * gh); // число: клетка учёта — четверть лоскута
  const err = new Float64Array(B * B), acc = new Float64Array(B * B), take = new Uint8Array(B * B);
  for (let y0 = 0; y0 < H; y0 += S) {
    for (let x0 = 0; x0 < W; x0 += S) {
      const bw = Math.min(B, W - x0), bh = Math.min(B, H - y0);
      if (x0 > 0 && bw <= O) continue; // хвост, целиком лежащий в перекрытии
      // кандидаты: ошибка по известным пикселям лоскута (подвыборка step)
      // известное у лоскута — Г-образное перекрытие (левые O столбцов, верхние O строк), с подвыборкой step: смещения в образце
      // и значения холста — один раз на лоскут
      let n = 0;
      for (let j = 0; j < bh; j += p.step) for (let i = 0; i < (j < O ? bw : Math.min(O, bw)); i += p.step) {
        const ci = (y0 + j) * W + x0 + i;
        if (known[ci]) { offs[n] = at(0, i, j); vals[n] = cl[ci]; n++; }
      }
      for (let k = 0; k < p.candidates; k++) {
        const site = sites[Math.floor(rnd() * sites.length)];
        let e = 0;
        for (let t = 0; t < n; t++) { const d = sl[site + offs[t]] - vals[t]; e += d * d; }
        cand[k] = site; cost[k] = e * (1 + p.reuse * usage[Math.floor(site / sw / cell) * gw + Math.floor(site % sw / cell)]);
      }
      const order = Array.from(cost.keys()).sort((a, b) => cost[a] - cost[b]);
      const site = cand[order[Math.floor(rnd() * Math.min(p.pick, order.length))]];
      { // отметить место образца: клетки в пределах половины лоскута
        const sx = site % sw, sy = Math.floor(site / sw);
        for (let cy = Math.max(0, Math.floor((sy - B / 2) / cell)); cy <= Math.min(gh - 1, Math.floor((sy + B / 2) / cell)); cy++) // число: половина лоскута
          for (let cx = Math.max(0, Math.floor((sx - B / 2) / cell)); cx <= Math.min(gw - 1, Math.floor((sx + B / 2) / cell)); cx++) usage[cy * gw + cx]++; // число: то же
      }
      // ошибка каждого пикселя перекрытия
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const ci = (y0 + j) * W + x0 + i, si = at(site, i, j);
        let e = 0;
        if (known[ci]) for (let c = 0; c < 3; c++) { const d = sample.c[c][si] - canvas.c[c][ci]; e += d * d; } // число: 3 канала
        err[j * B + i] = e;
      }
      take.fill(1);
      // вертикальный шов в левом перекрытии [0, O): сверху вниз, путь минимальной ошибки; левее пути — холст
      if (bw > O && known[y0 * W + x0]) {
        for (let j = 0; j < bh; j++) for (let i = 0; i < O; i++) {
          let m = 0;
          if (j > 0) { m = acc[(j - 1) * B + i]; if (i > 0) m = Math.min(m, acc[(j - 1) * B + i - 1]); if (i < O - 1) m = Math.min(m, acc[(j - 1) * B + i + 1]); }
          acc[j * B + i] = err[j * B + i] + m;
        }
        let i = 0;
        for (let q = 1; q < O; q++) if (acc[(bh - 1) * B + q] < acc[(bh - 1) * B + i]) i = q;
        for (let j = bh - 1; j >= 0; j--) {
          for (let q = 0; q < i; q++) take[j * B + q] = 0;
          if (j > 0) { let b = i; for (const q of [i - 1, i + 1]) if (q >= 0 && q < O && acc[(j - 1) * B + q] < acc[(j - 1) * B + b]) b = q; i = b; }
        }
      }
      // горизонтальный шов в верхнем перекрытии [0, O): слева направо; выше пути — холст
      if (bh > O && (y0 > 0 || known[y0 * W + x0 + bw - 1])) { // этап 60: и над первой строкой лоскутов, если она известна (полосы над и под камнем, wide.ts)
        for (let i = 0; i < bw; i++) for (let j = 0; j < O; j++) {
          let m = 0;
          if (i > 0) { m = acc[j * B + i - 1]; if (j > 0) m = Math.min(m, acc[(j - 1) * B + i - 1]); if (j < O - 1) m = Math.min(m, acc[(j + 1) * B + i - 1]); }
          acc[j * B + i] = err[j * B + i] + m;
        }
        let j = 0;
        for (let q = 1; q < O; q++) if (acc[q * B + bw - 1] < acc[j * B + bw - 1]) j = q;
        for (let i = bw - 1; i >= 0; i--) {
          for (let q = 0; q < j; q++) take[q * B + i] = 0;
          if (i > 0) { let b = j; for (const q of [j - 1, j + 1]) if (q >= 0 && q < O && acc[q * B + i - 1] < acc[b * B + i - 1]) b = q; j = b; }
        }
      }
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const ci = (y0 + j) * W + x0 + i;
        if (known[ci] && !take[j * B + i]) continue;
        const si = at(site, i, j);
        for (let c = 0; c < 3; c++) canvas.c[c][ci] = sample.c[c][si]; // число: 3 канала
        cl[ci] = sl[si]; known[ci] = 1;
      }
      yield;
    }
  }
}
