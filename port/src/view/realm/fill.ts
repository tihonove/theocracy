// Этап 57 (спайк): заполнитель боков широкого кадра у экрана Realm (веб-режим, слой center — картинка 800×600 по центру).
// Это модификация порта (корневой CLAUDE.md, «Модификации для веба»), не оригинал. Чистый код вида: числа — параметр spec
// (их задаёт app/web-mode.ts, REALM_FILL), текстуры — только картинки игры, которые и так грузит Realm (realmResources).
//
// Бока не зависят от живого кадра (курсор, окна Realm, кувшины не отражаются и не мигают в боках): собираются один раз на
// ширину и вариант (RealmSides) и копируются в каждый кадр. Источник «из кадра» — фон Realm, собранный из тех же слоёв, что
// и сам кадр на его краях (realmBase): ff.raw, terkep.raw, рамка MAP_FRAME, fopanel3.raw — у крайних столбцов кадр Realm
// ровно такой (кнопки, дата, кувшины, отряды, провинции — дальше от края).
//
// Левый бок: столбец x ∈ [0, cx), расстояние от шва d = cx − 1 − x. Правый: x ∈ [cx + 800, W), d = x − cx − 800.
import { blit, createFrame, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { MAP_FRAME, REALM_BOTTOM, REALM_TOPBAR } from './realm.ts';
import { REALM_MAP } from './map.ts';
import { realmWideFiles, type RealmWideSpec } from './wide.ts';

/** Затемнение по расстоянию от шва: множитель из 256 — near у шва, far с fadePx и дальше (линейно между). */
export interface Shade { near: number; far: number; fadePx: number }

/** Кусок полосы, продолженный наружу: [0, cut) картинки — у внешнего края кадра, дальше до шва — повтор [from, to)
 *  (pingpong — зеркальный повтор: туда-обратно, шва нет; иначе — подряд). */
export interface StripExt { cut: number; from: number; to: number; pingpong: boolean }

/** Кусок картинки игры (img) для зеркального повтора по обеим осям. */
export interface Patch { img: string; rect: Rect }

export type RealmFillSpec =
  | { kind: 'black' }
  /** Плитка: кусок картинки (камень), зеркальный повтор по обеим осям от шва. */
  | { kind: 'tile'; patch: Patch; shade: Shade }
  /** Зеркало краёв фона Realm: полоса strip столбцов у края, зеркальный повтор наружу; строки — как в кадре. */
  | { kind: 'mirror'; strip: number; shade: Shade }
  /** Растянутая кромка: столбец фона у края (edge — какой по счёту от края) тянется наружу. */
  | { kind: 'smear'; edge: number; shade: Shade }
  /** Рамка: полосы Realm (верх ff.raw, низ fopanel3.raw, линия dd2.raw) продолжены до внешнего края кадра, на внешнем краю —
   *  их края и украшения рамки карты (f1, d1); между полосами — плитка patch. Правый бок — зеркало левого. */
  | { kind: 'frame'; patch: Patch; shade: Shade; top: StripExt; bottom: StripExt; line: StripExt }
  /** Колонна: у шва — резная вертикальная полоса column (зеркальный повтор по высоте), дальше — плитка patch. */
  | { kind: 'border'; patch: Patch; shade: Shade; column: Patch }
  /** Заход 2: широкий экран Realm (wide.ts) — не бока, а весь кадр; buildRealmSides его не собирает. */
  | ({ kind: 'wide' } & RealmWideSpec);

/** Картинки, без которых бока варианта не собрать. */
export function realmFillFiles(spec: RealmFillSpec): string[] {
  if (spec.kind === 'black') return [];
  if (spec.kind === 'wide') return realmWideFiles(spec);
  const own = spec.kind === 'border' ? [spec.patch.img, spec.column.img] : 'patch' in spec ? [spec.patch.img] : [];
  return [...new Set([REALM_TOPBAR, REALM_BOTTOM, REALM_MAP, ...MAP_FRAME.map(m => m.img), ...own])];
}

const LINE_IMG = MAP_FRAME[1]; // dd2.raw — линия над нижней полосой
const ORNAMENTS = [MAP_FRAME[0], MAP_FRAME[2]]; // f1 (верх слева), d1 (низ слева) — у внешнего края левого бока

/** Зеркальный повтор: 0,1,…,n−1,n−1,…,0,0,1,… */
export const pingpong = (d: number, n: number): number => { const m = d % (2 * n); return m < n ? m : 2 * n - 1 - m; }; // число: период — туда и обратно

/** Множитель затемнения на расстоянии d от шва. */
export function shadeAt(s: Shade, d: number): number {
  if (d >= s.fadePx) return s.far;
  return Math.round(s.near + (s.far - s.near) * d / s.fadePx);
}

/** Пиксель RGB565 × k/256 по каналам. */
export function dim(p: number, k: number): number {
  if (k >= 256) return p; // число: 256 — множитель 1
  const r = ((p >> 11) * k) >> 8, g = (((p >> 5) & 63) * k) >> 8, b = ((p & 31) * k) >> 8; // число: каналы 565
  return (r << 11) | (g << 5) | b; // число: каналы 565
}

/** Фон экрана Realm 800×600 без живых частей: ff.raw, terkep.raw, рамка карты, fopanel3.raw (порядок — paintRealm). */
export function realmBase(res: Resources, h: number): Frame {
  const f = createFrame(undefined, h);
  const top = res.image(REALM_TOPBAR), map = res.image(REALM_MAP), bottom = res.image(REALM_BOTTOM);
  blit(f, top, 0, 0, top.pal, 'copy');
  blit(f, map, 0, top.height, map.pal, 'copy');
  for (const d of MAP_FRAME) { const im = res.image(d.img); blit(f, im, d.x, d.y, im.pal, 'key'); }
  blit(f, bottom, 0, h - bottom.height, bottom.pal, 'copy');
  return f;
}

/** Собранные бока: ширина бока cx, высота h; строки подряд. */
export interface RealmSides { cx: number; h: number; left: Uint16Array; right: Uint16Array }

const img565 = (res: Resources, p: string): Frame => {
  const im = res.image(p), f = createFrame(im.width, im.height);
  blit(f, im, 0, 0, im.pal, 'copy');
  return f;
};

/** Столбец картинки для точки x внешнего продолжения полосы (x — от внешнего края кадра). */
const stripCol = (e: StripExt, x: number): number => x < e.cut ? x
  : e.pingpong ? e.from + pingpong(x - e.cut, e.to - e.from) : e.from + (x - e.cut) % (e.to - e.from);

/** Собрать бока для сдвига cx (W = 800 + 2·cx) и высоты h. null — картинок ещё нет или вариант «чёрный». */
export function buildRealmSides(res: Resources, spec: RealmFillSpec, cx: number, h: number): RealmSides | null {
  if (spec.kind === 'black' || spec.kind === 'wide' || cx <= 0 || !realmFillFiles(spec).every(p => res.has(p))) return null;
  const left = new Uint16Array(cx * h), right = new Uint16Array(cx * h);
  const base = realmBase(res, h), bw = base.width;
  /** Пиксель куска на расстоянии d от шва, строка y кадра (строки — от верха карты; вне куска — зеркально). */
  const top = res.image(REALM_TOPBAR).height;
  const patchAt = (p: Patch): ((d: number, y: number) => number) => {
    const im = img565(res, p.img), r = p.rect, n = 2 * r.h; // число: период зеркального повтора — 2·h
    return (d, y) => im.px[(r.y + pingpong(((y - top) % n + n) % n, r.h)) * im.width + r.x + pingpong(d, r.w)];
  };
  const tile = 'patch' in spec ? patchAt(spec.patch) : null;
  const put = (d: number, y: number, l: number, r: number): void => {
    left[y * cx + (cx - 1 - d)] = l;
    right[y * cx + d] = r;
  };
  if (spec.kind === 'tile') {
    for (let y = 0; y < h; y++) for (let d = 0; d < cx; d++) { const p = dim(tile!(d, y), shadeAt(spec.shade, d)); put(d, y, p, p); }
  } else if (spec.kind === 'border') {
    const col = res.image(spec.column.img), c = spec.column.rect, w = Math.min(c.w, cx);
    for (let y = 0; y < h; y++) {
      for (let d = 0; d < cx; d++) { const p = dim(tile!(d, y), shadeAt(spec.shade, d)); put(d, y, p, p); }
      const row = (c.y + pingpong(y, c.h)) * col.width;
      for (let d = 0; d < w; d++) { // колонна прижата к шву: её левый край — у шва справа, правый — у шва слева (зеркало)
        const i = col.pixels[row + c.x + c.w - 1 - d];
        if (i) { left[y * cx + (cx - 1 - d)] = col.pal[i]; right[y * cx + d] = col.pal[i]; }
      }
    }
  } else if (spec.kind === 'mirror' || spec.kind === 'smear') {
    for (let y = 0; y < h; y++) for (let d = 0; d < cx; d++) {
      const c = spec.kind === 'mirror' ? pingpong(d, spec.strip) : spec.edge, k = shadeAt(spec.shade, d);
      put(d, y, dim(base.px[y * bw + c], k), dim(base.px[y * bw + bw - 1 - c], k));
    }
  } else {
    // рамка: левый бок собирается в кадр шириной cx от внешнего края (x = 0 — край окна), правый — его зеркало
    const side = createFrame(cx, h);
    const bar = img565(res, REALM_TOPBAR), bottom = img565(res, REALM_BOTTOM), line = res.image(LINE_IMG.img);
    const y1 = h - bottom.height;
    for (let y = 0; y < h; y++) for (let x = 0; x < cx; x++) {
      const d = cx - 1 - x;
      side.px[y * cx + x] = y < bar.height ? bar.px[y * bar.width + stripCol(spec.top, x)]
        : y >= y1 ? bottom.px[(y - y1) * bottom.width + stripCol(spec.bottom, x)]
        : dim(tile!(d, y), shadeAt(spec.shade, d));
    }
    for (let y = 0; y < line.height; y++) for (let x = 0; x < cx; x++) {
      const i = line.pixels[y * line.width + stripCol(spec.line, x)];
      if (i) side.px[(LINE_IMG.y + y) * cx + x] = line.pal[i]; // ключ — как PutBitmapAMask_I (индекс 0 — пусто)
    }
    for (const o of ORNAMENTS) { const im = res.image(o.img); blit(side, im, o.x, o.y, im.pal, 'key'); }
    for (let y = 0; y < h; y++) for (let x = 0; x < cx; x++) put(cx - 1 - x, y, side.px[y * cx + x], side.px[y * cx + x]);
  }
  return { cx, h, left, right };
}

/** Бока в широкий кадр wf (картинка 800 — уже на месте в [cx, cx + 800)). */
export function paintRealmSides(wf: Frame, s: RealmSides): void {
  const { cx } = s, w = wf.width;
  for (let y = 0; y < s.h; y++) {
    wf.px.set(s.left.subarray(y * cx, (y + 1) * cx), y * w);
    wf.px.set(s.right.subarray(y * cx, (y + 1) * cx), y * w + w - cx);
  }
}
