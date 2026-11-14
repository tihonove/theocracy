// Наборы кадров подпанелей классов постройки (этап 14, кусок А4; stages/14-panels/src/frames_buildings.py): сохранение
// (каталог этапа 5 или созданное консолью эталона — work/14-panels/a4/saves) + постройки, которые щёлкнуть. Камера — вид
// при входе из Realm (сохранения входят дальним видом; время в провинции стоит — состояние = файлу сохранения).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Building, GameState } from '../../src/core/index.ts';
import { buildingAt, buildingRect, FAR, manAt, mapWindow, NEAR, screenFiles, screenFromState, switchView, VIEW_FAR, VIEW_NEAR, WIN_PANEL, type ProvinceScreen, type Pt } from '../../src/view/province/index.ts';
import type { Resources } from '../../src/view/index.ts';
import { workDir } from './data.ts';
import { loadSave, provRes } from './province-frames.ts';
import { PROVINCE } from './panel-frames.ts';

/** constr — снимать только стройки (у сохранений этапа 5 с лесопилкой в работе). */
export interface BldSet { id: string; save: string; constrOnly?: boolean }
export const BLD_SETS: BldSet[] = [
  { id: 'bld-s1-orders', save: '5-core/saves/s1-orders/X.tsg', constrOnly: true },
  { id: 'bld-s2-days', save: '5-core/saves/s2-days/X.tsg', constrOnly: true },
  { id: 'bld-a4-s6', save: '14-panels/a4/saves/a4-s6/X.tsg' },
  { id: 'bld-a4-s3', save: '14-panels/a4/saves/a4-s3/X.tsg' },
];
export const bldSetReady = (s: BldSet): boolean => existsSync(join(workDir(), s.save));

/** Точка щелчка по постройке (work/14-panels/targets-bld.json): zoom — точка «ближний» в дальнем виде (экран), x, y —
 *  щелчок по постройке в ближнем виде. Съёмка по постройке: «дальний» (если ближний) → «ближний» → щелчок zoom → щелчок. */
export interface BldTarget { x: number; y: number; index: number; type: number; zoom: { x: number; y: number }; hops?: { x: number; y: number }[] }

export async function bldScreen(s: BldSet): Promise<{ res: Resources; sc: ProvinceScreen; state: GameState }> {
  const { res } = await provRes();
  const state = loadSave(s.save);
  const sc = screenFromState(state, PROVINCE);
  await res.load(screenFiles(sc.province));
  return { res, sc, state };
}

/** Точка «ближний» по постройке в дальнем виде: середина её прямоугольника в дальнем масштабе (окно карты). */
export function farZoom(sc: ProvinceScreen, b: Building): Pt {
  const r = buildingRect(b, FAR), win = mapWindow(sc.panel);
  return { x: Math.min(win.w - 1, Math.max(0, r.x + (r.w >> 1) - sc.view.x)), y: Math.min(win.h - 1, Math.max(0, r.y + (r.h >> 1) - sc.view.y)) };
}

const HOP_MARGIN = 96, HOPS_MAX = 4; // число: запас от края окна дальнего вида (пикс.), не больше 4 подходов

/** Середина постройки в дальнем виде (окно карты, без прижатия к краю). */
function farCenter(sc: ProvinceScreen, b: Building): Pt {
  const r = buildingRect(b, FAR);
  return { x: r.x + (r.w >> 1) - sc.view.x, y: r.y + (r.h >> 1) - sc.view.y };
}

/** Перейти к постройке: из ближнего — «дальний», затем «ближний» с щелчком по ней. Постройка у края окна дальнего вида
 *  (ближе HOP_MARGIN) или за ним — сначала подходы (hops): «ближний» по точке к ней (с запасом от края), снова «дальний»
 *  (FUN_081d8c30 — дальний вид вокруг ближнего), пока она не окажется в середине окна (у края щелчок эталона мимо: кадры
 *  a4-s6/a4-s3 bld-461, 463, 468 куска А4). */
export function zoomTo(res: Resources, sc: ProvinceScreen, b: Building): { sc: ProvinceScreen; zoom: Pt; hops: Pt[] } {
  let far = sc.viewId === VIEW_FAR ? sc : switchView(res, sc, VIEW_FAR);
  const win = mapWindow(far.panel), hops: Pt[] = [];
  const inside = (p: Pt) => p.x >= HOP_MARGIN && p.y >= HOP_MARGIN && p.x < win.w - HOP_MARGIN && p.y < win.h - HOP_MARGIN;
  for (let k = 0; k < HOPS_MAX && !inside(farCenter(far, b)); k++) {
    const c = farCenter(far, b);
    const hop = { x: Math.min(win.w - HOP_MARGIN, Math.max(HOP_MARGIN, c.x)), y: Math.min(win.h - HOP_MARGIN, Math.max(HOP_MARGIN, c.y)) };
    const next = switchView(res, switchView(res, far, VIEW_NEAR, hop), VIEW_FAR);
    if (next.view.x === far.view.x && next.view.y === far.view.y) break; // край карты — дальше не сдвинуть
    hops.push(hop);
    far = next;
  }
  const zoom = farZoom(far, b);
  return { sc: switchView(res, far, VIEW_NEAR, zoom), zoom, hops };
}

/** Точка в постройке (ближний вид): ближе к середине её непрозрачных пикселей, ±6 пикс. вокруг — та же постройка и нет человека. */
export function bldPoint(res: Resources, sc: ProvinceScreen, b: Building): Pt | null {
  const win = WIN_PANEL, prov = sc.province, view = sc.view;
  const r = buildingRect(b, NEAR);
  const x0 = Math.max(12, win.x + r.x - view.x - 64), x1 = Math.min(win.w - 12, win.x + r.x - view.x + r.w + 64); // число: запас 64 пикс. (картинка выше клеток), 12 — от края окна
  const y0 = Math.max(win.y + 12, win.y + r.y - view.y - 160), y1 = Math.min(win.y + win.h - 12, win.y + r.y - view.y + r.h + 32); // число: картинка выше клеток до 160 пикс.
  const at = (x: number, y: number) => buildingAt({ x, y }, res, prov, view, win) === b && !manAt({ x, y }, prov, view, win);
  const strict: Pt[] = [], loose: Pt[] = [];
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { // число: сетка 3 пикс.
    if (!at(x, y)) continue;
    loose.push({ x, y });
    if ([[-6, 0], [6, 0], [0, -6], [0, 6]].every(([dx, dy]) => at(x + dx!, y + dy!))) strict.push({ x, y }); // число: запас 6 пикс.
  }
  const pts = strict.length ? strict : loose; // стройка: вокруг работают люди — хватит точки без человека
  if (!pts.length) return null;
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  pts.sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy));
  return pts[0]!;
}
