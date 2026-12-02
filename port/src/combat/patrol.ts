// Патруль человека — mode 8 (этап 17, кусок Г; stages/17-ai-tactics/out/notes-battleai.md §14, scenarios.md «Патруль»).
// Источник — псевдокод theocracy.real (readable cMan.c, cProvince.c) 📖, поведение ✅ записи patrol/P1–P3:
//  • приказ: FUN_081c3910 (труба 0x18 при mouseState 1) — A = средняя клетка выделенных (и подчинённых выделенных командиров),
//    B = клетка щелчка; каждому выделенному, кроме подчинённого выделенного строевого командира, — userCmd 0x11 (A, B)
//    (FUN_080a8fe0);
//  • исполнение userCmd 0x11 — Man_StartPatrol 0x80aa710: точки (A, B), patrol 1, индекс 1, findRouteCounter 0,
//    Man_GoToWork → mode 8, status 0xd, findRouteCounter 30;
//  • кадр, mode 8 (cMan::Process 0x80a0c60, case 8);
//  • постановка на карту с патрулём (Man_PlaceOnMap 0x8095860): случайная точка пути A→B и ST := maxSt·K34/100.
// Поле Man.patrol — 18 байт cMan +0x189: [0] флаг, [1] индекс текущей цели, [2…17] точки 2 × (x, y) i32 (клетки людей).

import { rndScaled, type EnterCells, type Man } from '../core/index.ts';
import { isAlive } from './fighter.ts';
import { battleOf } from './battle.ts';
import { IS_LEADER_CASTE } from '../core/index.ts';
import { bloodThirst, defend, FST, isFormationLeader, lookAround } from './fight.ts';
import { formReset } from './formation-fight.ts';
import { manToMapCell, mapCellCenter, moveInGrid, step, type Cell } from './grid.ts';
import { liveOf, MODE, STATUS } from './live.ts';
import { goToWork, speedNow, walkToTarget, type MoveCtx } from './move.ts';
import { clearRoute, dequeue, dropDest, postRequest } from './requests.ts';
import { freePositions, waveMap } from './route.ts';
import { groupOf } from './squad.ts';

export const CMD_PATROL = 0x11; // число: userCmd 0x11 — патруль (FUN_080a8fe0)
const CMD_MOVE = 1, CMD_TEAM = 6; // число: userCmd 1 — идти (FUN_080a85d0), 6 — PrepareTeamMove (FUN_080a8b90)
const PATROL_RETRY = 0x1e; // число: findRouteCounter := 30 (mode 8, status 0xd)
const IDX = 1, PTS = 2, PT_BYTES = 8, I32 = 4; // число: Man.patrol: [1] индекс, [2…] точки по 8 байт (x, y — i32 LE)
const BT_FIRST = 0x11, BT_LAST = 0x18; // число: status 0x11…0x18 — BloodThirst
const PCT = 100; // число: проценты
const NO_DIR = 8; // число: «нет направления» пути

const readI32 = (b: readonly number[], o: number): number => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) | 0; // число: байты LE
function writeI32(b: number[], o: number, v: number): void { for (let k = 0; k < I32; k++) b[o + k] = (v >>> (8 * k)) & 0xff; } // число: байт

/** Точка патруля i (0 — A, 1 — B), клетка людей (+0x18b + 8i). */
export const patrolPoint = (m: Man, i: number): Cell => ({ x: readI32(m.patrol, PTS + PT_BYTES * i), y: readI32(m.patrol, PTS + PT_BYTES * i + I32) });
/** Текущая цель патруля (+0x18a). */
export const patrolTarget = (m: Man): Cell => patrolPoint(m, m.patrol[IDX]);
const flip = (m: Man): void => { m.patrol[IDX] = 1 - m.patrol[IDX]; };

/** Man_StartPatrol 0x80aa710 📖: снять цель-точку и запрос пути, точки (A, B), patrol 1, индекс 1, findRouteCounter 0;
 *  строевой — vtable+0x48 (сброс боя строем ❓ — в порте нет), Man_GoToWork(0) → mode 8 (status 0xd, findRouteCounter 30). */
export function startPatrol(c: MoveCtx, m: Man, a: Cell, b: Cell): void {
  const mv = liveOf(m).mv;
  dropDest(mv); dequeue(c.p, m, true); // FUN_0809c5e0, FUN_08153f70(…, 1)
  writeI32(m.patrol, PTS, a.x); writeI32(m.patrol, PTS + I32, a.y);
  writeI32(m.patrol, PTS + PT_BYTES, b.x); writeI32(m.patrol, PTS + PT_BYTES + I32, b.y);
  m.patrol[0] = 1; m.patrol[IDX] = 1;
  mv.findRouteCounter = 0;
  formReset(c, m); // Man_StartPatrol: строевому — vslot16
  goToWork(c, m);
}

/** cMan::Process, case 8 (mode Patrol) 📖 ✅ P1: стоит (0xd) — ждёт findRouteCounter, на нуле := 30 и смена цели; пути нет —
 *  запрос к цели (FUN_0809c660), есть — идти (status 0); командиру — подчинённым «идти к цели» (нестроевой) или «в строй»
 *  (строевой); идёт (0) — WalkToTarget, дошёл до точки — смена цели, затем осмотр (vtable+0x3c); 9…0xb — защита,
 *  0x11…0x18 — BloodThirst; кончилось — 0xd и findRouteCounter 30. `formBusy` — бой строем (vslot17) уже занял кадр. */
export function patrolMode(c: MoveCtx, m: Man, formBusy: () => boolean): void {
  if (!m.patrol[0]) return; // patrol 0 — как «нет режима»
  const lv = liveOf(m), mv = lv.mv, rt = lv.rt;
  const st = rt.status;
  if (st === STATUS.stand) {
    if (speedNow(c, m) === 0) return; // Man_UpdateSpeed
    if (mv.findRouteCounter === 0) { mv.findRouteCounter = PATROL_RETRY; flip(m); }
    if (!mv.route || mv.routePos + 1 === 0) { postRequest(c.g, c.p, m, patrolTarget(m)); return; } // FUN_0809c660
    rt.status = STATUS.walk;
    if (IS_LEADER_CASTE[m.caste]) {
      const subs = groupOf(c, m)?.members ?? [];
      const t = patrolTarget(m);
      for (const x of subs) liveOf(x).mv.userCmd = isFormationLeader(m) ? { cmd: CMD_TEAM, flag: true } // FUN_080a8b90
        : { cmd: CMD_MOVE, x: t.x, y: t.y, flag: false }; // FUN_080a85d0(sub, цель, 0, 1)
    }
    return;
  }
  if (st === STATUS.walk) {
    const arrived = () => { rt.status = STATUS.stand; const t = patrolTarget(m); if (m.x === t.x && m.y === t.y) flip(m); };
    if (isFormationLeader(m) && (groupOf(c, m)?.members.length ?? 0) > 0) {
      if (formBusy()) return; // vtable+0x4c вернул 1 (вызов — только здесь, 0x80a60e6)
      if (walkToTarget(c, m)) arrived();
      return;
    }
    if (walkToTarget(c, m)) arrived();
    lookAround(c, m); // vtable+0x3c (бой включён, не flag50)
    return;
  }
  if (st === FST.defend || st === FST.defFace || st === FST.defHit) { if (!defend(c, m)) { rt.status = STATUS.stand; mv.findRouteCounter = PATROL_RETRY; } return; }
  if (st >= BT_FIRST && st <= BT_LAST) { if (!bloodThirst(c, m)) { rt.status = STATUS.stand; mv.findRouteCounter = PATROL_RETRY; } } // vtable+0x40
}

/** K34 (stages/4-balance/out/balance/combat.md §4, formulas.md этапа 8): ST при постановке патрульного на карту —
 *  maxSt · MIN_WALK_STAMINA_PERCENT / 100 (целое) 📖 ✅ P1: 12000 → 9600. */
export const patrolStamina = (maxSt: number, percent: number): number => Math.trunc((maxSt * percent) / PCT);

/** Man_PlaceOnMap 0x8095860, ветка patrol ≠ 0 📖 ✅ P1 (2 Rnd, ST 9600): ⌊2·Rnd⌋ ≠ 0 — смена индекса; A = клетка карты
 *  точки[индекс], индекс := 1 − индекс, B = клетка карты точки[индекс]; обе проходимы и есть путь A→B (FUN_081520e0) длины
 *  > 1 — k = ⌊Rnd·(len − 1)⌋ шагов от A, клетка людей (3X + (~Y & 1), 3Y), первое свободное место у неё (FUN_08151160, need 1,
 *  mode 1, через постройки) — встать туда; затем ST := K34. Только ветка, по сетке боя — сверка с записью P1
 *  (`ai-tactics-patrol`); при входе в игре — `placeOnMapEnter` (расстановка и Man_GoToWork, этап 42). */
export function patrolPlace(c: MoveCtx, m: Man): void {
  if (!m.patrol[0]) return;
  const at = patrolPathCell(c, m);
  if (at) {
    const f = freePositions(c.g, at, 1, 1, true);
    if (f.length) { liveOf(m).mv.rsFromX = f[0].x; liveOf(m).mv.rsFromY = f[0].y; moveInGrid(c.g, m, f[0]); }
  }
  m.cur[1] = patrolStamina(m.max[1], c.params.MIN_WALK_STAMINA_PERCENT);
}

/** Man_PlaceOnMap, ветка патруля до FUN_08151160 📖: ⌊2·Rnd⌋ ≠ 0 — смена индекса; A, B — клетки карты точек; обе проходимы и
 *  путь A→B (FUN_081520e0) длины > 1 — k = ⌊Rnd·(len − 1)⌋ шагов от A; клетка людей (3X + (~Y & 1), 3Y). Иначе null. */
function patrolPathCell(c: MoveCtx, m: Man): Cell | null {
  if (rndScaled(c.rng, 2)) flip(m); // число: ⌊2·Rnd⌋ (Rnd + Rnd)
  const A = manToMapCell(patrolTarget(m).x, patrolTarget(m).y);
  flip(m);
  const B = manToMapCell(patrolTarget(m).x, patrolTarget(m).y);
  const path = waveMap(c.g, A, B);
  if (!path || path.length <= 1) return null;
  const dirs = path.slice().reverse().map(d => (d ^ 4) & 7); // число: путь хранится от цели (dir ^ 4), читать с конца
  const k = rndScaled(c.rng, path.length - 1);
  let p: Cell = A;
  for (let i = 0; i < k; i++) { const d = dirs[i] ?? NO_DIR; if (d < NO_DIR) p = step(p.x, p.y, d); }
  return mapCellCenter(p.x, p.y);
}

/** Man_PlaceOnMap 0x8095860 при входе (FUN_081ca040; шов BattleOps.placeOnMap) 📖, этап 42: живому — ветка патруля (место —
 *  FUN_08151160 расстановки `cells.search`; ST := K34), затем Man_GoToWork (патруль — mode 8; охрана при hostilesPresent входа —
 *  FUN_080a0400; иначе отдых). Возврат — новое место патрульного (место, подклетку и причину ставит расстановка). ✅ m11 (запись
 *  rndshim этапа 42): 51 Rnd `Man_PlaceOnMap+0x2f7/+0x603 < FUN_081cd500 < FUN_081ca040` — до людей ManCfg и радара.
 *  Не перенесено (без следствий, cMan.c 1090–1151): rsFrom := место и Man_SetPos до Man_GoToWork — Man_GoToWork патрульного
 *  тут же сбрасывает rsFrom (FUN_08153f70(…, 1) — `dequeue(…, true)`), а место ветка патруля Man_GoToWork не читает. */
export function placeOnMapEnter(c: MoveCtx, m: Man, cells: EnterCells, hostiles: boolean): Cell | null {
  if (!isAlive(m)) return null;
  let f: Cell | null = null;
  if (m.patrol[0]) {
    const at = patrolPathCell(c, m);
    if (at) f = cells.search(at.x, at.y);
    m.cur[1] = patrolStamina(m.max[1], c.params.MIN_WALK_STAMINA_PERCENT);
  }
  battleOf(c).hostiles = hostiles; // FUN_080a0400 → prov vslot43 (флаг входа FUN_081d7e40(this, 1))
  goToWork(c, m);
  return f;
}

/** Приказ patrol выделенным (FUN_081c3910) 📖: A = средняя клетка (выделенные + подчинённые выделенных командиров, деление
 *  к нулю), каждому выделенному, кроме подчинённого выделенного строевого командира, — userCmd 0x11 (A, B). */
export function patrolOrder(c: MoveCtx, sel: readonly Man[], b: Cell): void {
  let sx = 0, sy = 0, n = 0;
  for (const m of sel) {
    sx += m.x; sy += m.y; n++;
    if (IS_LEADER_CASTE[m.caste]) for (const x of groupOf(c, m)?.members ?? []) { sx += x.x; sy += x.y; n++; } // флаг +0xf8 & 0x80 ❓ — не проверяется
  }
  if (!n) return;
  const a = { x: Math.trunc(sx / n), y: Math.trunc(sy / n) };
  const chosen = new Set(sel);
  for (const m of sel) {
    const l = c.leaderOf(m);
    if (!IS_LEADER_CASTE[m.caste] && l && isFormationLeader(l) && chosen.has(l)) continue;
    liveOf(m).mv.userCmd = { cmd: CMD_PATROL, x: a.x, y: a.y, x2: b.x, y2: b.y, flag: true };
  }
}
