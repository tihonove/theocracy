// Сверка экрана провинции порта с кадрами эталона (кусок В этапа 6): состояние каталога + камера → кадр порта,
// подбор позы людей (шаг анимации и направление — по настоящему времени, Д-39), маски анимированных областей.
//
// Что маскируется (не сравнивается) и почему — всё, что в оригинале движется по настоящему времени и чего нет
// в сохранении:
//   anim   — анимации построек (bldanims, FUN_081b20f0): кадр = счётчик кадров экрана; маска — объединение всех кадров
//            каждой анимации на её месте (место — из кода, buildings.animRects);
//   glyph  — знак верховного жреца над головой (cMan::Paint, кадр — счётчик 0x84c76e6): все кадры на месте;
//   bar    — бегущие подсказки нижней полосы (cVOProvMsgBar);
// Люди НЕ маскируются: место — из сохранения, поза (шаг idx и направление) подбирается перебором для каждого.
// Остаток (residual) — пиксели вне масок, которые не сошлись: в ближнем виде это «НЛО» (ящерицы и змеи, FUN_081da310 —
// бродят по настоящему времени, в сохранении их нет); тест требует, чтобы остаток был в пределах описанного бюджета.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, paramsFromSelap, SELAP_PATH, type GameState, type Man, type Params } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { createFrame, intersect, Resources, type Frame, type Rect } from '../../src/view/index.ts';
import {
  animRects, BAR_TEXT, FAR, manAnim, mapWindow, NEAR, paintBottomBar, paintBuildings, paintCorners, paintPeople,
  paintPeopleFar, paintSidePanel, PROVINCE_POINTER, paintTerrain, paintTopBar, peopleOnScreen, sceneMap, screenFiles, screenVisibility, SPHERE_GLYPHS,
  type ProvinceScreen,
} from '../../src/view/province/index.ts';
import { oracleFrame } from './shell-frames.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { workDir } from './data.ts';

export const PARK = { x: 700, y: 590 }; // число: frames.py PARK — курсор на нижней полосе

let resP: Promise<{ res: Resources; params: Params }> | undefined;
export function provRes() {
  resP ??= (async () => {
    const files = diskFiles();
    const res = new Resources(files);
    await res.load([PROVINCE_POINTER]);
    return { res, params: paramsFromSelap(await files.read(SELAP_PATH)) };
  })();
  return resP;
}

export function loadSave(rel: string): GameState {
  const b = readFileSync(join(workDir(), rel));
  return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}

const to565 = (ref: { rgba: Uint8Array }): Uint16Array => {
  const o = new Uint16Array(ref.rgba.length >> 2);
  for (let i = 0; i < o.length; i++) {
    const r = ref.rgba[i * 4], g = ref.rgba[i * 4 + 1], b = ref.rgba[i * 4 + 2];
    o[i] = (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255); // число: RGB888 эталона → 565
  }
  return o;
};

export interface Verdict {
  total: number; matched: number;
  masked: Record<string, number>;
  residual: number;
  /** Из остатка — пиксели интерфейса (полосы, украшения рамки, боковая панель, курсор): должно быть 0. */
  ui: number;
  /** Из остатка — пиксели, где эталон = та же картинка с «тёмной» палитрой (клетка/постройка вне видимости, туман). */
  fog: number;
  /** Прямоугольник, накрывающий остаток (для сообщения). */
  residualBox: Rect | null;
  poses: number; men: number;
}

/** Слой интерфейса поверх карты: где он есть и какой. */
function uiLayer(res: Resources, s: ProvinceScreen, params: Params): { px: Uint16Array; on: Uint8Array } {
  const a = createFrame(), b = createFrame();
  b.px.fill(0xffff); // число: заливка-метка для поиска пикселей интерфейса
  for (const f of [a, b]) {
    if (s.panel) paintSidePanel(f, res);
    paintCorners(f, res); paintTopBar(f, res, s.top, params); paintBottomBar(f, res);
    const ptr = res.sprite(PROVINCE_POINTER), fr = ptr.sprite.frames[0];
    for (let y = 0; y < fr.height; y++) for (let x = 0; x < fr.width; x++) {
      const k = fr.pixels[y * fr.width + x], X = PARK.x + fr.x + x, Y = PARK.y + fr.y + y;
      if (k && X < f.width && Y < f.height) f.px[Y * f.width + X] = ptr.pal[0][k];
    }
  }
  const on = new Uint8Array(a.px.length);
  for (let i = 0; i < on.length; i++) on[i] = a.px[i] !== 0 || b.px[i] !== 0xffff ? 1 : 0; // число: метка заливки
  return { px: a.px, on };
}

/** Сверить экран провинции с кадром эталона `set/frame` (work/6-shell/frames); `png` — свой путь к кадру (этап 69). */
export async function verdict(s: ProvinceScreen, set: string, frameName: string, png?: string): Promise<{ v: Verdict; frame: Frame }> {
  const { res, params } = await provRes();
  await res.load(screenFiles(s.province));
  const ref = to565(png ? decodePng(new Uint8Array(readFileSync(png))) : oracleFrame(set, frameName));
  const win = mapWindow(s.panel), far = s.viewId === 1;
  const scale = far ? FAR : NEAR;
  const base = createFrame(), vis = screenVisibility(res, s);
  paintTerrain(base, res, sceneMap(res, s.province), s.view, win, scale, false, vis);
  paintBuildings(base, res, s.province.buildings, s.view, win, scale, false, vis?.litBuilding);
  const dark = createFrame();
  paintTerrain(dark, res, sceneMap(res, s.province), s.view, win, scale, true);
  paintBuildings(dark, res, s.province.buildings, s.view, win, scale, true);
  const ui = uiLayer(res, s, params);
  const f = createFrame();
  const poses = new Map<number, { step: number; dir: number }>();
  const people = { ...s.people, pose: (m: Man) => poses.get(m.index) };
  const compose = (r: Rect) => {
    for (let y = r.y; y < r.y + r.h; y++) { const o = y * f.width; f.px.set(base.px.subarray(o + r.x, o + r.x + r.w), o + r.x); }
    if (far) paintPeopleFar(f, s.province, s.view, win, people);
    else paintPeople(f, res, s.province, s.view, win, { ...people, clip: r });
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = y * f.width + x; if (ui.on[i]) f.px[i] = ui.px[i]; }
  };
  const full: Rect = { x: 0, y: 0, w: f.width, h: f.height };
  // маски
  const mask = new Uint8Array(f.px.length), kinds: Record<string, number> = { anim: 0, glyph: 0, bar: 0 };
  const addMask = (r: Rect, kind: string) => { const q = intersect(r, full); for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) { const i = y * f.width + x; if (!mask[i] && !ui.on[i] || kind === 'bar') { if (!mask[i]) kinds[kind]++; mask[i] = 1; } } };
  if (!far) for (const b of s.province.buildings) for (const r of animRects(res, b, s.view, win)) addMask(intersect(r, win), 'anim');
  addMask(BAR_TEXT, 'bar');
  const onScreen = far ? [] : peopleOnScreen(s.province, s.view, win);
  for (const { man, c } of onScreen) if (man.isHighPriest && SPHERE_GLYPHS[man.sphere]) {
    for (const fr of res.sprite(SPHERE_GLYPHS[man.sphere]).sprite.frames) addMask(intersect({ x: c.x + fr.x, y: c.y - 20 + fr.y, w: fr.width, h: fr.height }, win), 'glyph'); // число: знак жреца — центр − (0, 20)
  }
  // подбор поз
  if (!far) {
    const boxOf = (m: Man, c: { x: number; y: number }): Rect | null => {
      const a = manAnim(m); if (!a || !res.has(a.spn)) return null;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const fr of res.sprite(a.spn).sprite.frames) if (fr.width) { x0 = Math.min(x0, c.x + fr.x); y0 = Math.min(y0, c.y + fr.y); x1 = Math.max(x1, c.x + fr.x + fr.width); y1 = Math.max(y1, c.y + fr.y + fr.height); }
      const r = intersect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, win);
      return r.w > 0 && r.h > 0 ? r : null;
    };
    const score = (r: Rect) => { let n = 0; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = y * f.width + x; if (!mask[i] && f.px[i] === ref[i]) n++; } return n; };
    for (let pass = 0; pass < 2; pass++) for (const { man, c } of onScreen) { // число: два прохода — соседи перекрывают друг друга
      const r = boxOf(man, c); const a = manAnim(man); if (!r || !a) continue;
      const steps = res.idx(a.idx).frames.length;
      let best = -1, bp = { step: 0, dir: man.dir };
      for (let dir = 0; dir < 8; dir++) for (let step = 0; step < steps; step++) { // число: 8 направлений
        poses.set(man.index, { step, dir }); compose(r);
        const sc = score(r); if (sc > best) { best = sc; bp = { step, dir }; }
      }
      poses.set(man.index, bp);
    }
  }
  compose(full);
  let total = 0, matched = 0, residual = 0, fog = 0, uiRes = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let i = 0; i < f.px.length; i++) {
    if (mask[i]) continue;
    total++;
    if (f.px[i] === ref[i]) { matched++; continue; }
    residual++;
    if (ui.on[i]) uiRes++;
    if (!ui.on[i] && dark.px[i] === ref[i]) { fog++; continue; }
    const x = i % f.width, y = (i / f.width) | 0;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return {
    v: { total, matched, masked: kinds, residual, ui: uiRes, fog, residualBox: residual ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null, poses: poses.size, men: onScreen.length },
    frame: f,
  };
}
