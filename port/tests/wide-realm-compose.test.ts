// Этап 57 (out/differences.md, «Перенос кадра»): широкий Realm переносит кадр 800 в широкий фон по разнице с фоном Realm 800
// (wide.ts composeRealmWide): пиксель кадра, равный фону Realm, заменяется широким фоном. Потеря возможна только там, где
// широкий фон на месте пикселя не равен фону 800 (зона Z: края карты без виньетки, украшения рамки, нижняя полоса и линия), и
// только если пиксель окна / отряда / подсказки совпал с фоном в этой точке. Проверка на всех окнах Realm из сценариев съёмки
// эталона (work/14-panels/frames; Province Info — картинка во весь экран, она с чёрными полями и здесь не участвует): кадр рисуется дважды — с фоном как есть и с фоном с изменённой палитрой; пиксель, одинаковый
// в обоих кадрах, нарисован поверх фона (окно, отряд, текст); он должен оказаться в широком кадре на своём месте. Потерь — ноль
// (без правила соседей в composeRealmWide Transportation Panel теряла 24 пикселя на кадр).
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AppSession } from '../src/app/session.ts';
import { REALM_FILL } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { Resources, type Image } from '../src/view/resources.ts';
import { buildQuiltStone, buildRealmWide, composeRealmWide, realmWideFiles, wideDst, type QuiltStone, type RealmWide } from '../src/view/realm/wide.ts';
import { createFrame } from '../src/view/frame.ts';
import { replay, setDir, type Shot } from './lib/realm-replay.ts';
import { hasTradeSet, tradeReplay } from './lib/trade-replay.ts';

/** Наборы съёмки с окнами Realm (этап 14): Settings, Diplomacy (и подтверждения, JewelBox, война/мир), Storage Limit, режимы
 *  карты, окно выхода, горячие клавиши, отряды (подсказка, выбор). Этап 16 (TRADE_SETS): список отрядов в точке, приказы каравана,
 *  Transportation Panel (самое широкое окно, x 72…727 — заходит на края карты без виньетки), Storage Limit поверх неё. */
const SETS: [string, string?][] = [['realm-s3-built'], ['realm-s6-year'], ['hotkeys-s2-days'], ['settings-s3-built', 'realm-s3-built'],
  ['dip-s3-built'], ['dipwar-s3-built'], ['trade-s4-console'], ['trade-s5-days']];
const TRADE_SETS = ['trade-c0', 'trade-r0'];
const WIDTHS = [1066, 1440]; // число: W окна 16:9 и наибольшая
const PERTURB = 0x0821; // число: младший бит каждого канала 565 — меняет любой цвет фона
let stone: QuiltStone;

beforeAll(async () => {
  const res = new Resources(diskFiles());
  await res.load(realmWideFiles());
  stone = buildQuiltStone(res, REALM_FILL.wide)!;
}, 60_000); // число: мс

/** Кадр 800 без курсора (курсор широкого Realm рисуется отдельно, поверх). */
function paint(app: AppSession): Uint16Array {
  const a = app as unknown as { skipPointer: boolean };
  a.skipPointer = true;
  try { return app.render().px.slice(); } finally { a.skipPointer = false; }
}

/** Тот же кадр с фоном Realm (полосы, карта, рамка) в изменённой палитре: копия ресурсов сессии (свой кэш картинок — и свой
 *  кэш собранной карты realm.ts, он по объекту ресурсов) на время одного кадра. */
function paintPerturbed(app: AppSession): Uint16Array {
  const a = app as unknown as { res: Resources }, res = a.res;
  const cache = new Map((res as unknown as { cache: Map<string, unknown> }).cache);
  for (const p of realmWideFiles()) { const im = cache.get(p) as Image; cache.set(p, { ...im, pal: im.pal.map(c => c ^ PERTURB) }); }
  const r2 = Object.create(res) as Resources;
  (r2 as unknown as { cache: Map<string, unknown> }).cache = cache;
  a.res = r2;
  try { return paint(app); } finally { a.res = res; }
}

const have = existsSync(join(setDir('realm-s3-built'), 'run.json'));

/** Проверить кадр сессии при каждой ширине: всё нарисованное поверх фона (одинаковое в обоих кадрах) — в широком кадре на
 *  своём месте (потерь нет); out.z — таких пикселей в зоне замены, out.halo — пикселей фона в зоне замены, взятых как окно (у
 *  вогнутых углов окон: там остаётся родной камень картинки вместо выровненного — на глаз не видно). */
function check(where: string, s: Shot, out: { z: number; halo: number; seen: string[]; keep: Map<number, RealmWide> }): void {
  if (!(s.app as unknown as { isRealmScreen(): boolean }).isRealmScreen()) return; // Province Info во весь экран — с чёрными полями
  const f1 = paint(s.app), f2 = paintPerturbed(s.app);
  for (const W of WIDTHS) {
    const m = buildRealmWide(s.app.res, REALM_FILL.wide, W, 600, stone)!; // число: высота кадра
    const wf = createFrame(W, 600); // число: то же
    composeRealmWide(wf, { width: 800, height: 600, px: f1 }, m); // число: кадр 800×600
    // тот же фон через все кадры набора (перенос — по сменившимся пикселям прошлого кадра): тот же широкий кадр
    const k = out.keep.get(W) ?? out.keep.set(W, buildRealmWide(s.app.res, REALM_FILL.wide, W, 600, stone)!).get(W)!; // число: то же
    const wk = createFrame(W, 600); // число: то же
    composeRealmWide(wk, { width: 800, height: 600, px: f1 }, k); // число: кадр 800×600
    expect(wk.px.join() === wf.px.join(), `${where}/${s.name} W ${W}: перенос по сменившимся = полный`).toBe(true);
    let lost = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: кадр 800×600
      const i = y * 800 + x, d = y * W + wideDst(m, x, y); // число: ширина кадра 800
      if (f1[i] === f2[i]) { // нарисовано поверх фона
        if (m.zone[i]) out.z++;
        if (wf.px[d] !== f1[i]) lost++;
      } else if (m.zone[i] && f1[i] === m.base.px[i] && wf.px[d] !== m.bg.px[d]) out.halo++;
    }
    expect(lost, `${where}/${s.name} W ${W}: пиксели поверх фона не на месте`).toBe(0);
  }
  out.seen.push(s.name);
}

describe.skipIf(!have)('перенос кадра 800 в широкий Realm: потерь нет на всех окнах Realm', () => {
  for (const [set, from] of SETS) {
    it(set, async () => {
      const out = { z: 0, halo: 0, seen: [] as string[], keep: new Map<number, RealmWide>() };
      await replay(set, s => check(set, s, out), from);
      expect(out.seen.length, set).toBeGreaterThanOrEqual(3); // число: кадров Realm в наборе
      if (process.env.THEO_LIST_SHOTS) console.log(set, out.seen.join(' '), 'поверх фона в зоне замены:', out.z, 'фон, взятый как окно:', out.halo);
    }, 180_000); // число: мс
  }
  for (const set of TRADE_SETS) {
    it.skipIf(!hasTradeSet(set))(set, async () => {
      const out = { z: 0, halo: 0, seen: [] as string[], keep: new Map<number, RealmWide>() };
      await tradeReplay(set, s => check(set, s, out));
      expect(out.seen.length, set).toBeGreaterThanOrEqual(3); // число: кадров Realm в наборе
      if (process.env.THEO_LIST_SHOTS) console.log(set, out.seen.join(' '), 'поверх фона в зоне замены:', out.z, 'фон, взятый как окно:', out.halo);
    }, 180_000); // число: мс
  }
});

describe('перенос по сменившимся пикселям — тот же кадр, что полный', () => {
  it('мелкие смены (точки, полосы, прямоугольники — в зоне замены и вне её) и крупные (больше восьмой части)', async () => {
    const res = new Resources(diskFiles());
    await res.load(realmWideFiles());
    const W = 1066, m = buildRealmWide(res, REALM_FILL.wide, W, 600, stone)!, px = m.base.px.slice(); // число: W окна 1920×1080; высота кадра
    let seed = 57; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32); // число: ЛКГ
    const wa = createFrame(W, 600), wb = createFrame(W, 600); // число: то же
    for (let step = 0; step < 60; step++) { // число: кадров
      const big = step % 15 === 14, n = big ? 1 : 1 + Math.floor(rnd() * 6); // число: каждый 15-й — крупная смена; до 6 кусков
      for (let k = 0; k < n; k++) {
        const w = big ? 700 : 1 + Math.floor(rnd() * 40), h = big ? 400 : 1 + Math.floor(rnd() * 30); // число: размеры кусков
        const x0 = Math.floor(rnd() * (800 - w)), y0 = Math.floor(rnd() * (600 - h)), back = rnd() < 0.4; // число: кадр 800×600; доля «вернуть фон»
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
          const i = y * 800 + x; // число: ширина кадра 800
          px[i] = back ? m.base.px[i] : (rnd() < 0.7 ? 0x1234 : m.base.px[i]); // число: «окно» с вкраплениями фона
        }
      }
      composeRealmWide(wa, { width: 800, height: 600, px }, m); // число: кадр 800×600
      const fresh = { ...m, last: null };
      composeRealmWide(wb, { width: 800, height: 600, px }, fresh); // число: то же
      expect(wa.px.join() === wb.px.join(), `шаг ${step}`).toBe(true);
    }
  }, 60_000); // число: мс
});
