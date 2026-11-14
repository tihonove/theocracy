// Приказы людям правой кнопкой на карте провинции (этап 8): щелчок → команды модуля боя (manAttack, manPickUp, manToBuilding,
// manMove).
// Чистый код (страница игры и лаборатория). Что под точкой — попадание вида этапа 6 (view/province/hit.ts).
//   по чужому живому человеку (не игрок, не племя 9 — предметы) — «атаковать» (FUN_080a8be0, userCmd 7) всем выделенным;
//     человек — тот, кто стоит в клетке людей под точкой (клетка ног): щелчок по спрайту выше клетки — «идти» ✅ досъёмка В2
//     (stages/8-combat/out/scenarios.md: атакой правый клик становится только по клетке ног врага);
//   по лежащему предмету (cMitemObj: племя 9, каста 5, с предметом) в клетке ног — «подобрать» (userCmd 3, Man_CmdToMan
//     0x80a8a80 → FUN_080a9ad0) 📖; кто из выделенных идёт — решает модуль боя (первый, FUN_081c0b20 не разобран ❓);
//   по постройке — «в здание» (Man_CmdToBuilding 0x80a89b0, userCmd 2): своя — войти, чужая — боец её захватит (6.4);
//   иначе — «идти» в клетку людей под точкой (FUN_080a85d0, userCmd 1). Один или отряд (командир ведёт подчинённых сам —
//     модуль боя) — одна команда; несколько без общего командира — групповой приказ FUN_081c0fb0 (mechanics.md §5.6 📖):
//     каждому своя клетка со смещением от центра рамки выделенных (n ≥ 11 — рамка 64k×40k, k = ⌊√n⌋); щелчок внутри
//     рамки выделенных — все в точку щелчка. Проверка «клетка карты цели непроходима — смещение 0» — по сетке карты только
//     «вне карты» ❓ (тип клетки DAT_084c9320 в виде не хранится).
// Как именно UI оригинала выбирает между «атаковать» и «идти» (курсор над человеком, FUN_081e0510 правая кнопка) — не
// разобрано ❓; правило выше — по указателям этапа 14 (attack над врагом, enter над постройкой).

import type { Command, Man, Province } from '../core/index.ts';
import type { Resources } from '../view/resources.ts';
import { buildingAt, inGrid, manCellToMapCell, manCellUnder, menOnMap, type Grid, type Pt, type Rect } from '../view/province/index.ts';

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
}

/** Выделенные свои живые на карте (как их видит приказ). */
export function selectedOwn(c: OrderCtx, sel: readonly number[]): Man[] {
  const want = new Set(sel);
  return menOnMap(c.province).filter(m => want.has(m.index) && m.tribe === c.playerTribe && alive(m));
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

/** FUN_081c0fb0: клетки назначения группе по клетке щелчка (x, y). */
export function groupTargets(men: readonly Man[], cell: Pt, grid?: Grid): Map<number, Pt> {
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
    if (grid) { const mc = manCellToMapCell(t.x, t.y); if (!inGrid(grid, mc.x, mc.y)) t = cell; }
    out.set(m.index, t);
  });
  return out;
}

/** Приказ правой кнопкой в точке экрана `pt` (окно карты `win`, камера `view`): команды (пусто — некому или некуда). */
export function ordersAt(c: OrderCtx, sel: readonly number[], pt: Pt, view: Pt, win: Rect): Command[] {
  const men = selectedOwn(c, sel);
  if (!men.length) return [];
  const base = { tribe: c.playerTribe, province: c.index };
  const idx = men.map(m => m.index);
  const cell = manCellUnder(pt, view, win);
  const foe = menOnMap(c.province).find(m => m.x === cell.x && m.y === cell.y) ?? null;
  if (foe && foe.tribe !== c.playerTribe && foe.tribe !== TRIBE_ITEMS && alive(foe)) return [{ type: 'manAttack', ...base, men: idx, target: foe.index }];
  const item = menOnMap(c.province).find(m => m.x === cell.x && m.y === cell.y && m.tribe === TRIBE_ITEMS && m.caste === CASTE_MITEM
    && m.doing !== DOING_GHOST && m.mitem?.item);
  if (item) return [{ type: 'manPickUp', ...base, men: idx, item: item.index }];
  const b = buildingAt(pt, c.res, c.province, view, win);
  if (b) return [{ type: 'manToBuilding', ...base, men: idx, building: b.index }];
  if (c.grid) { const mc = manCellToMapCell(cell.x, cell.y); if (!inGrid(c.grid, mc.x, mc.y)) return []; }
  const chosen = new Set(idx);
  const free = men.filter(m => { const l = leaderOf(c.province, m); return !l || !chosen.has(l.index); }); // член отряда с выделенным командиром — ведёт командир
  if (free.length === 1) return [{ type: 'manMove', ...base, men: [free[0].index], x: cell.x, y: cell.y }];
  const t = groupTargets(free, cell, c.grid);
  return free.map(m => ({ type: 'manMove', ...base, men: [m.index], x: t.get(m.index)!.x, y: t.get(m.index)!.y }));
}
