// Приказы людям правой кнопкой на карте провинции (этап 8): щелчок → команды модуля боя (manAttack, manPickUp, manToBuilding,
// manMove).
// Чистый код (страница игры и лаборатория). Что под точкой — попадание вида этапа 6 (view/province/hit.ts).
//   человек под курсором (cProvince +0x40e44: ближний вид — FUN_081dd510, дальний — FUN_081dd990; точка в рамке человека
//     FUN_080991d0 / FUN_080992d0 — спрайт, со сдвигом идущего; обход 7 строк × 3 клетки вокруг клетки под точкой) — manOrder:
//     предмет (каста 5) — «подобрать» (userCmd 3); чужой (не игрок, не союзник, не племя 9) и кто-то из выделенных бьёт
//     (FUN_081c20c0) — «атаковать» (FUN_080a8be0, userCmd 7) всем выделенным; иначе — «идти» в его клетку 📖 (FUN_081e0510,
//     событие 2). Этап 33 (замечание 11): до него ближний вид брал только человека в клетке ног — щелчок по телу давал «идти».
//     ✅ досъёмка В2 этапа 8 (probe-move-not-attack: щелчок мимо рамки по x — «идти») этому не противоречит;
//   по постройке (след в клетке карты под точкой — FUN_0813bde0, ближний и дальний вид; этап 36: было — пиксель картинки) — «в здание»
//     (Man_CmdToBuilding 0x80a89b0, userCmd 2): своя — войти, чужая — боец её захватит (6.4);
//   иначе — «идти» в клетку людей под точкой (FUN_080a85d0, userCmd 1). Один или отряд (командир ведёт подчинённых сам —
//     модуль боя) — одна команда; несколько без общего командира — групповой приказ FUN_081c0fb0 (mechanics.md §5.6 📖):
//     каждому своя клетка со смещением от центра рамки выделенных (n ≥ 11 — рамка 64k×40k, k = ⌊√n⌋); щелчок внутри
//     рамки выделенных — все в точку щелчка; клетка карты цели вне карты или непроходима (байт клетки с флагами построек и
//     края — DAT_084c9320) — смещение 0, в клетку щелчка (этап 36, замечание 16: ✅ b34-march-esc — 11 из 41 у эталона в
//     клетке щелчка).

import type { Building, Command, Man, Province, ProvinceTerrain, Tribe } from '../core/index.ts';
import type { Resources } from '../view/resources.ts';
import { CELL_H, CELL_W, cellIndex, FAR, inGrid, manAtFar, manAtNear, manCellToMapCell, manCellUnder, manToCell, menOnMap, sameSide, screenToWorld, type Grid, type Pt, type Rect } from '../view/province/index.ts';
import { FOOTPRINTS, footprintCells } from '../economy/index.ts';
import { passable } from '../combat/index.ts';
import { combatPose } from './combat-view.ts';
import { canAttack } from './panels/cursors.ts';

const TRIBE_ITEMS = 9, CASTE_MITEM = 5; // число: племя 9 — предметы на карте; каста 5 — cMitemObj
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing
const alive = (m: Man) => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

export interface OrderCtx {
  res: Resources;
  province: Province;
  /** Номер провинции (коллекция Realm). */
  index: number;
  playerTribe: number;
  /** Сетка карты (для проверки «цель на карте»); нет — без проверки. */
  grid?: Grid;
  /** Клетки карты с флагами (постройки 0x40, край 0x80 — app/terrain.ts): групповой приказ — «клетка цели непроходима»
   *  (FUN_081c0fb0, DAT_084c9320); нет — только «вне карты». */
  terrain?: ProvinceTerrain;
  /** Племена партии (союз — отношение 5); нет — чужой всякий не игрок. */
  tribes?: readonly Tribe[];
  /** Видимость человека игроку — Man_IsVisibleToPlayer (fog.ts manSight; 2 — не виден: не под курсором, FUN_081dd510 /
   *  FUN_081dd990); нет — видны все. */
  sight?: (m: Man) => number;
}

/** Выделенные свои живые на карте (как их видит приказ). */
export function selectedOwn(c: OrderCtx, sel: readonly number[]): Man[] {
  const on = new Map(menOnMap(c.province).map(m => [m.index, m]));
  return sel.map(i => on.get(i)).filter((m): m is Man => !!m && m.tribe === c.playerTribe && alive(m));
}

/** Командир человека (отряд в списке племени), если есть. */
function leaderOf(p: Province, m: Man): Man | null {
  for (const g of p.men[m.tribe]?.groups ?? []) if (g.members.includes(m)) return g.leader;
  return null;
}

const GROUP_N = 11, GROUP_W = 64, GROUP_H = 40; // число: FUN_081c0fb0 — n ≥ 11: рамка 64k × 40k
const UV_X = 16, UV_Y = 10, CELL_DIV = 160, A_X = 5, A_Y = 8; // число: FUN_081c0fb0 — точка (u − v)·16, (u + v)·10; клетка ⌊(8Y ± 5X)/160⌋
/** Точка человека в координатах приказа: u = x + ⌊y/2⌋, v = ⌊(y+1)/2⌋ − x − 1; ((u − v)·16, (u + v)·10). */
const uvPx = (x: number, y: number): Pt => { const u = x + (y >> 1), v = ((y + 1) >> 1) - x - 1; return { x: (u - v) * UV_X, y: (u + v) * UV_Y }; };
/** Обратно в клетку людей: a = ⌊(8Y+5X)/160⌋, b = ⌊(8Y−5X)/160⌋, x = ⌊(a−b)/2⌋, y = a+b+1. */
export function uvCell(X: number, Y: number): Pt {
  const a = Math.floor((A_Y * Y + A_X * X) / CELL_DIV), b = Math.floor((A_Y * Y - A_X * X) / CELL_DIV);
  return { x: Math.floor((a - b) / 2), y: a + b + 1 }; // число: FUN_081c0fb0 — x = ⌊(a−b)/2⌋
}

/** FUN_081c0fb0: клетки назначения группе по клетке щелчка (x, y). `terrain` — байты клеток карты: цель в непроходимой
 *  клетке (DAT_084c9320 по байту с флагами) — смещение 0 (клетка щелчка) 📖 ✅ b34-march-esc. */
export function groupTargets(men: readonly Man[], cell: Pt, grid?: Grid, terrain?: ProvinceTerrain): Map<number, Pt> {
  const out = new Map<number, Pt>();
  const pts = men.map(m => uvPx(m.x, m.y));
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const W = maxX - minX, H = maxY - minY;
  const k = Math.trunc(Math.sqrt(men.length));
  const W2 = men.length < GROUP_N ? W : GROUP_W * k, H2 = men.length < GROUP_N ? H : GROUP_H * k;
  const click = uvPx(cell.x, cell.y);
  const inside = click.x >= minX && click.x < maxX && click.y >= minY && click.y < maxY;
  men.forEach((m, i) => {
    let dx = pts[i].x - Math.trunc((minX + maxX) / 2), dy = pts[i].y - Math.trunc((minY + maxY) / 2); // число: центр рамки (FUN_081c0fb0)
    if (W) dx = Math.trunc((dx * W2) / W);
    if (H) dy = Math.trunc((dy * H2) / H);
    let t = inside ? cell : uvCell(click.x + dx, click.y + dy);
    if (grid) {
      const mc = manCellToMapCell(t.x, t.y);
      if (!inGrid(grid, mc.x, mc.y)) t = cell;
      else if (terrain && !passable(terrain.flags[cellIndex(grid, mc.x, mc.y)])) t = cell; // этап 36: непроходимая — смещение 0
    }
    out.set(m.index, t);
  });
  return out;
}

/** Что под точкой правого щелчка (FUN_081e0510, событие 2): человек под курсором (+0x40e44 — ближний FUN_081dd510, дальний
 *  FUN_081dd990; видимый игроку) и клетка людей приказа (ближний — клетка под точкой, дальний — ⌊(8Y ± 5X)/160⌋ от мира
 *  ближнего). Одно и то же для приказа «идти»/«атаковать» и для приказа заклинания 0x21/0x22 (этап 40, кусок Г). */
export function rightClickTarget(c: OrderCtx, pt: Pt, view: Pt, win: Rect, far: boolean): { man: Man | null; cell: Pt } {
  const w = screenToWorld(pt, view, win), o = { pose: combatPose, sight: c.sight };
  if (!far) return { man: manAtNear(w, c.province, o), cell: manCellUnder(pt, view, win) };
  const n = { x: Math.trunc((w.x * CELL_W) / FAR.cw), y: Math.trunc((w.y * CELL_H) / FAR.ch) }; // FUN_081e0510: x·cellW1/cellW2
  return { man: manAtFar(w, c.province, o), cell: uvCell(n.x, n.y) };
}

/** Приказ правой кнопкой в точке экрана `pt` (окно карты `win`, камера `view`): команды (пусто — некому или некуда).
 *  `far` — дальний вид (ordersAtFar). Порядок выделенных — порядок ячеек набора (`sel`, app/selection.ts): по нему отклики. */
export function ordersAt(c: OrderCtx, sel: readonly number[], pt: Pt, view: Pt, win: Rect, far = false): Command[] {
  const men = selectedOwn(c, sel);
  if (!men.length) return [];
  if (far) return ordersAtFar(c, men, pt, view, win);
  const base = { tribe: c.playerTribe, province: c.index };
  const idx = men.map(m => m.index);
  const w = screenToWorld(pt, view, win);
  const { man: t, cell } = rightClickTarget(c, pt, view, win, false); // +0x40e44 — FUN_081dd510
  if (t) return manOrder(c, men, t);
  const uv = uvCell(w.x, w.y);
  // постройка — по клетке карты под точкой (FUN_0813bde0 → FUN_081b4770, как в дальнем виде и у левой кнопки), не по пикселю
  // картинки стадии 📖 (этап 36: картинка новой стройки грузится асинхронно — щелчок давал «идти»)
  const b = uv.x >= 0 && uv.y >= 0 ? buildingAtMapCell(c.province, manToCell(uv.x, uv.y)) : null; // за картой построек нет
  if (b) return [{ type: 'manToBuilding', ...base, men: idx, building: b.index }];
  if (c.grid) { const mc = manCellToMapCell(cell.x, cell.y); if (!inGrid(c.grid, mc.x, mc.y)) return []; }
  return moveOrders(c, men, cell);
}

/** Приказ по человеку под курсором (FUN_081e0510, событие 2, mouseState 0, ближний и дальний вид) 📖: каста 5 (cMitemObj) —
 *  «подобрать» (0x19; пустой cMitemObj — у порта «идти» в его клетку ❓: что делает 0x19 без предмета, не разобрано); чужой — не игрок, не союзник (отношение 5), не племя 9 — и кто-то из выделенных
 *  бьёт (FUN_081c20c0: cMan vslot18 / vslot19 — canAttack) — «атаковать» (0x1e); иначе — «идти» в его клетку (0x12). */
function manOrder(c: OrderCtx, men: readonly Man[], t: Man): Command[] {
  const base = { tribe: c.playerTribe, province: c.index }, idx = men.map(m => m.index);
  if (t.caste === CASTE_MITEM && t.mitem?.item) return [{ type: 'manPickUp', ...base, men: idx, item: t.index }];
  const enemy = t.tribe !== TRIBE_ITEMS && !(c.tribes ? sameSide(c.tribes, c.playerTribe, t.tribe) : t.tribe === c.playerTribe);
  if (enemy && men.some(canAttack)) return [{ type: 'manAttack', ...base, men: idx, target: t.index }];
  return moveOrders(c, men, { x: t.x, y: t.y });
}

/** «Идти» в клетку людей: один/отряд — одна команда, иначе групповой приказ FUN_081c0fb0 (каждому своя клетка). */
function moveOrders(c: OrderCtx, men: readonly Man[], cell: Pt): Command[] {
  const base = { tribe: c.playerTribe, province: c.index };
  const chosen = new Set(men.map(m => m.index));
  const free = men.filter(m => { const l = leaderOf(c.province, m); return !l || !chosen.has(l.index); }); // член отряда с выделенным командиром — ведёт командир
  if (free.length === 1) return [{ type: 'manMove', ...base, men: [free[0].index], x: cell.x, y: cell.y }];
  const t = groupTargets(free, cell, c.grid, c.terrain);
  return free.map(m => ({ type: 'manMove', ...base, men: [m.index], x: t.get(m.index)!.x, y: t.get(m.index)!.y }));
}

/**
 * Приказ правой кнопкой в дальнем виде (FUN_081e0510, событие 2, mouseState 0, вид < 2) 📖: точка мира дальнего вида → мир
 * ближнего (× cellW1/cellW2, как toNear ввода), клетка людей ⌊(8Y ± 5X)/160⌋ (uvCell), клетка карты — DAT_0865a420.
 *   человек под курсором (+0x40e44 — FUN_081dd990, рамка FUN_080992d0): предмет (каста 5) — «подобрать» (0x19); чужой — не
 *     игрок, не союзник (отношение 5), не племя 9 — «атаковать» (0x1e) ❓ условие FUN_081c20c0 (набор выделенных) не разобрано;
 *     иначе — «идти» в его клетку (0x12);
 *   нет человека: постройка в клетке карты (FUN_0813bde0) — «в здание» (0x1a), иначе «идти» в клетку (0x12).
 * Команды — те же, что в ближнем виде (manPickUp, manAttack, manToBuilding, manMove).
 */
export function ordersAtFar(c: OrderCtx, men: readonly Man[], pt: Pt, view: Pt, win: Rect): Command[] {
  const base = { tribe: c.playerTribe, province: c.index }, idx = men.map(m => m.index);
  const { man: t, cell } = rightClickTarget(c, pt, view, win, true); // +0x40e44 — FUN_081dd990
  if (t) return manOrder(c, men, t);
  const b = buildingAtMapCell(c.province, manToCell(cell.x, cell.y));
  if (b) return [{ type: 'manToBuilding', ...base, men: idx, building: b.index }];
  if (c.grid) { const mc = manToCell(cell.x, cell.y); if (!inGrid(c.grid, mc.x, mc.y)) return []; }
  return moveOrders(c, men, cell);
}

/** Постройка, чей след занимает клетку карты (FUN_0813bde0 по списку построек провинции) 📖; из нескольких — первая ❓. */
export function buildingAtMapCell(prov: Province, cell: Pt): Building | null {
  return prov.buildings.find(b => FOOTPRINTS[b.type] && footprintCells(b.type, b.x, b.y).some(q => q.x === cell.x && q.y === cell.y)) ?? null;
}
