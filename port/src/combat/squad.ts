// Отряд и строй — mechanics.md §5 (cMan.c 0x80a7470…0x80a7cf0, cFormationLeader.c, cProvince.c команды 0x29…0x33).
// Здесь — состав отряда (вступление Man_AddInferior, выход RemoveFromTeam), сетки строя и места, смерть. Пометки:
// ✅ эталон / 📖 код / ❓ предположение.

import { IS_LEADER_CASTE, type Man } from '../core/index.ts';
import { isAlive, recalc } from './fighter.ts';
import { liveOf, MODE } from './live.ts';
import { fighterFor, goToWork, type MoveCtx } from './move.ts';
import { dequeue, dropDest } from './requests.ts';

const CMD_STOP = 0xd; // число: userCmd 0xd — стоп (Man_CmdStop)
const ST_STEP = 0xe; // число: Follow, status 0xe — шаг в ногу с командиром

const SLAVE = 25; // число: каста раба (+0xb3 == 0x19 в cProvince::vslot61)
const NO_LOAD_SHAPE = 0; // число: картинка груза для ресурса 7 «нет» (FUN_082509d0)
/** vslot 0xfc (cProvince::vslot61 0x81d41f0): работник с местом работы снимается с работы (cBuilding::UnassignMan,
 *  workBuilding := 0); у раба ещё man vslot 0xfc — cMan_Slave::vslot61 0x8251e20: команда носильщика сброшена (цель 0, res1 =
 *  res2 = 7, этап 0), картинка груза FUN_082509d0(7) = 0 📖 ✅ b39-carrier (этап 39: Stop носильщику с камнем — shape 2 → 0,
 *  цель 468 → 0, стоит). Команда носильщика — живое поле экономики (economy/work.ts), её сбрасывает экономика по «раб без
 *  работы с командой» (тот же кадр, до её шага); здесь — картинка (поле сохранения unkB1). */
export function unassignWork(c: MoveCtx, m: Man): void {
  if (!m.workBuilding) return;
  const b = c.building(m.workBuilding);
  if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
  m.workBuilding = 0;
  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;
}

/** Man_Die 0x8098980: hp := 0, затем FUN_080974d0 (смерть — fight.ts manDie через env.die) 📖. */
export function kill(c: MoveCtx, m: Man): void {
  m.cur[0] = 0;
  c.env.die?.(fighterFor(c, m));
}

/** Отряд, где человек — командир (ManGroup) или null. */
export const groupOf = (c: MoveCtx, leader: Man) => c.p.men[leader.tribe]?.groups.find(g => g.leader === leader) ?? null;

/** Man_CmdStop 0x80a8dd0 📖: приказ «стоп» (userCmd 0xd) — без проверки «жив»: умерший подчинённый (RemoveFromTeam из
 *  смерти FUN_080974d0) тоже получает приказ, и логика кадра у него идёт сразу (гейт «стоит без приказа») ✅ трасса B2 этапа
 *  26 (№348: SetDoing(2) и звук кадра на кадр раньше). Ветка «командиру — и подчинённым» (параметр 1) — у вызывающих. */
export function cmdStop(m: Man): void { liveOf(m).mv.userCmd = { cmd: CMD_STOP, flag: true }; }

/** FUN_080a7870 RemoveFromTeam 📖: у строевого командира — свои клетки в 4 сетках := 0; leader := 0; в конец одиночек
 *  племени (FUN_08147b60); Man_CmdStop(1); Follow/0xe → Move/0; Man_RecalcStats (без процентов командира). */
export function removeFromTeam(c: MoveCtx, m: Man): void {
  if (IS_LEADER_CASTE[m.caste]) return;
  const leader = c.leaderOf(m);
  const l = c.p.men[m.tribe];
  const gr = leader ? groupOf(c, leader) : null;
  if (!leader || !l || !gr) return;
  clearPlaces(leader, m);
  gr.members.splice(gr.members.indexOf(m), 1);
  l.singles.push(m);
  c.relink?.();
  cmdStop(m);
  const rt = liveOf(m).rt;
  if (rt.mode === MODE.follow && rt.status === ST_STEP) { rt.mode = MODE.move; rt.status = 0; }
  if (isAlive(m)) recalc(fighterFor(c, m), c.env); // мёртвому пересчёт снова позвал бы смерть ❓ (у оригинала — Man_RecalcStats без смерти при hp 0)
}

const GRIDS = 4; // число: 4 сетки строя cFormationLeader
/** Обнулить клетки человека в сетках строя командира (FUN_0818fda0(сетка i, место +0x1be + 8i) := 0) 📖. */
export function clearPlaces(leader: Man, m: Man): void {
  const g = leader.grids;
  if (!g || !leader.formationLeading) return;
  for (let i = 0; i < GRIDS; i++) {
    const x = m.unk1be[2 * i], y = m.unk1be[2 * i + 1]; // число: место — пара (x, y) на сетку
    if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.cells[i][x + y * g.w] = 0;
  }
}

// ------------------------------------------------------------------ сетки строя (§5.3)

const SIZE = 11; // число: сетка строя 11×11 (cFormationLeader +0x1e0/+0x1e4)
const MID = 5; // число: новый командир — в (5, 5) всех сеток (cFormationLeader 0x80ae850)
const RING_MAX = 10; // число: FindEmptyPlace — кольца r = 1…10
const NO_PLACE = 0xffffffff; // число: место (−1, −1) в u32 сохранения
/** Шаблоны сеток нового командира: 0 → −1 (своя), 1 → 0, 2 → 1, 3 → 4 (cFormationLeader 0x80ae850) 📖. */
const NEW_TEMPLATES = [-1, 0, 1, 4]; // число: номера шаблонов сеток 0…3
const LIMIT_ALL = 0x78; // число: подчинённых не больше 120 (Man_AddInferior)
const CASTE_LAMADRIVER = 30, CASTE_MOJAGUAR = 29; // число: касты со своим лимитом (Man_AddInferior)

const s32 = (v: number): number => v | 0;
/** Место человека в сетке i (+0x1be + 8i), (−1, −1) — нет. */
export function placeOf(m: Man, i: number): { x: number; y: number } {
  return { x: s32(m.unk1be[2 * i] ?? 0), y: s32(m.unk1be[2 * i + 1] ?? 0) }; // число: место — пара (x, y) на сетку
}
function setPlaceField(m: Man, i: number, p: { x: number; y: number }): void {
  while (m.unk1be.length < 2 * GRIDS) m.unk1be.push(0); // число: пары (x, y)
  m.unk1be[2 * i] = p.x >>> 0; m.unk1be[2 * i + 1] = p.y >>> 0; // число: пара (x, y)
}
const cellIdx = (p: { x: number; y: number }) => p.x + p.y * SIZE;
const inGrid = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < SIZE && p.y < SIZE;

/** Сетки строевого командира (cFormationLeader 0x80ae850: если их нет — 4 пустые 11×11, сам в (5, 5) во всех, шаблоны
 *  −1, 0, 1, 4) 📖. В .tsg сетки пишутся (Man.grids, unk1bc, unk1bd, unk1be). У оригинала сетки делает конструктор, у порта —
 *  первое обращение; активную сетку +0x1bc и ориентацию +0x1bd конструктор не трогает (они 0 у нового человека — cMan::cMan,
 *  core/man.ts). Этап 77: прежде здесь +0x1bc/+0x1bd := 0 — и первый F10…F12 (SetActFormation: +0x1bc := строй, затем сетки)
 *  у командира без сеток (новый, повышенный, собранный) давал строй 0, а первый поворот терялся. */
export function gridsOf(leader: Man): NonNullable<Man['grids']> {
  if (!leader.grids) {
    leader.grids = { w: SIZE, h: SIZE, cells: NEW_TEMPLATES.map(() => new Array<number>(SIZE * SIZE).fill(0)), tail: [...NEW_TEMPLATES].map(x => x >>> 0) };
    for (let i = 0; i < GRIDS; i++) { setPlaceField(leader, i, { x: MID, y: MID }); leader.grids.cells[i][cellIdx({ x: MID, y: MID })] = leader.index; }
  }
  return leader.grids;
}
const templateOf = (leader: Man, i: number): number => s32(gridsOf(leader).tail[i] ?? NO_PLACE);

/** FindEmptyPlace 0x818fe40 📖: (x, y) обрезать к [0, 10]; свободна — она; иначе кольца r = 1…10 от (x−r, y−r): вправо 2r
 *  (по y−r), вниз 2r (x+r), влево 2r (y+r), вверх 2r (x−r); первая свободная в 0…10. Нет — (−1, −1). «Свободна» —
 *  manByIndex[клетка] == 0 (номер без человека тоже свободен). */
export function findEmptyPlace(cells: readonly number[], at: { x: number; y: number }, alive: (i: number) => boolean): { x: number; y: number } {
  const cl = (v: number) => Math.min(Math.max(v, 0), SIZE - 1);
  const p = { x: cl(at.x), y: cl(at.y) };
  const free = (q: { x: number; y: number }) => inGrid(q) && (cells[cellIdx(q)] === 0 || !alive(cells[cellIdx(q)]));
  if (free(p)) return p;
  for (let r = 1; r <= RING_MAX; r++) {
    let q = { x: p.x - r, y: p.y - r };
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const)
      for (let k = 0; k < 2 * r; k++) { if (free(q)) return q; q = { x: q.x + dx, y: q.y + dy }; } // число: сторона кольца — 2r
  }
  return { x: -1, y: -1 };
}

/** FUN_080a7cf0: поставить человека в клетку `p` активной сетки (своя прежняя клетка := 0, если там он; занятая клетка —
 *  её хозяин переезжает на прежнее место этого человека) 📖. */
export function moveToPlace(c: MoveCtx, leader: Man, m: Man, p: { x: number; y: number }): void {
  const g = gridsOf(leader), i = leader.unk1bc;
  const cells = g.cells[i];
  const old = placeOf(m, i);
  if (inGrid(old) && cells[cellIdx(old)] === m.index) cells[cellIdx(old)] = 0;
  const other = inGrid(p) ? cells[cellIdx(p)] : 0;
  const o = other && other !== m.index ? c.g.byIndex.get(other) : undefined;
  if (o) moveToPlace(c, leader, o, old);
  setPlaceField(m, i, p);
  if (inGrid(p)) cells[cellIdx(p)] = m.index;
}

/** Ключ раскладки FUN_081a61e0: hp − xp + {Swordsman, Dog: 100000; Spearman: 80000; Archer: 50000}, сравнение без знака 📖. */
export function layoutKey(m: Man): number {
  const bonus = m.caste === 26 || m.caste === 41 ? 100000 : m.caste === 1 ? 80000 : m.caste === 6 ? 50000 : 0; // число: касты и прибавки FUN_081a61e0
  return (m.cur[0] - m.xp + bonus) >>> 0;
}
const keyOf = layoutKey;

/** Места шаблона: номер n → первая клетка (строка = x, столбец = y) построчно; −1 — командир (FUN_081a6730/FUN_081a5fb0) 📖. */
export function templatePlaces(t: readonly number[]): { leader: { x: number; y: number }; places: Map<number, { x: number; y: number }>; max: number } {
  const places = new Map<number, { x: number; y: number }>();
  let leader = { x: -1, y: -1 }, max = 0;
  for (let r = 0; r < SIZE; r++) for (let col = 0; col < SIZE; col++) {
    const v = t[r * SIZE + col];
    if (v === -1 && leader.x < 0) leader = { x: r, y: col };
    if (v > 0) { if (!places.has(v)) places.set(v, { x: r, y: col }); if (v > max) max = v; }
  }
  return { leader, places, max };
}

/** FUN_081a62e0(командир, сетка, шаблон) 📖: шаблон −1 — только пометить сетку «своя»; подчинённых больше мест — ничего
 *  («tulsok ember»); иначе живые подчинённые сортируются по ключу (выбором с обменом, по возрастанию), сетка очищается,
 *  командир — в клетку «−1», i-й — на место i + 1 (нет места — не ставится); активная сетка на время раскладки — эта. */
export function layoutGrid(c: MoveCtx, leader: Man, grid: number, template: number, templates: readonly (readonly number[])[]): void {
  const g = gridsOf(leader);
  if (template === -1) { g.tail[grid] = NO_PLACE; return; }
  const t = templates[template];
  const tp = templatePlaces(t);
  const members = groupOf(c, leader)?.members ?? [];
  if (members.length > tp.max) { c.emit?.({ type: 'warning', text: 'tulsok ember' }); return; }
  const keep = leader.unk1bc;
  leader.unk1bc = grid;
  const live = members.filter(isAlive);
  for (let i = 0; i < live.length; i++) for (let j = i; j < live.length; j++)
    if (keyOf(live[j]) < keyOf(live[i])) [live[i], live[j]] = [live[j], live[i]];
  g.cells[grid].fill(0);
  moveToPlace(c, leader, leader, tp.leader);
  live.forEach((m, i) => { const p = tp.places.get(i + 1); if (p) moveToPlace(c, leader, m, p); });
  g.tail[grid] = template >>> 0;
  leader.unk1bc = keep;
}

/** Man_AddInferior 0x80a7470 📖: командир — лидерская каста, подчинённый — нет; уже его — ничего; лимит (LamaDriver —
 *  LAMADRIVER_INFERIORS, MoJaguar — MOJAGUAR_INFERIORS, прочие 120; и всегда < 120); выйти из старого отряда; в начало
 *  списка; у строевого — место в каждой из 4 сеток (вне открытой провинции — у места командира, в открытой — у места
 *  командира со смещением (x − xк, (y − yк)/2), деление к нулю; ориентация не учитывается); открытая провинция — стоп,
 *  иначе Man_GoToWork; пересчёт характеристик (проценты командира). Возврат: вступил. */
export function addInferior(c: MoveCtx, leader: Man, m: Man, open = true): boolean {
  if (!IS_LEADER_CASTE[leader.caste] || IS_LEADER_CASTE[m.caste]) return false;
  if (c.leaderOf(m) === leader) return true;
  const gr = groupOf(c, leader);
  if (!gr) return false;
  const limit = leader.caste === CASTE_LAMADRIVER ? c.params.LAMADRIVER_INFERIORS : leader.caste === CASTE_MOJAGUAR ? c.params.MOJAGUAR_INFERIORS : LIMIT_ALL;
  if (gr.members.length >= limit || gr.members.length >= LIMIT_ALL) return false;
  removeFromTeam(c, m);
  const l = c.p.men[m.tribe];
  const k = l.singles.indexOf(m);
  if (k >= 0) l.singles.splice(k, 1);
  gr.members.unshift(m);
  c.relink?.();
  if (leader.formationLeading) {
    const g = gridsOf(leader);
    for (let i = 0; i < GRIDS; i++) {
      const lp = placeOf(leader, i);
      const at = open ? { x: lp.x + (m.x - leader.x), y: lp.y + Math.trunc((m.y - leader.y) / 2) } : lp; // число: y людей — шаг 2
      const p = findEmptyPlace(g.cells[i], at, idx => !!c.g.byIndex.get(idx));
      setPlaceField(m, i, p);
      if (inGrid(p)) g.cells[i][cellIdx(p)] = m.index;
    }
  }
  if (open) cmdStop(m); else goToWorkLater(m);
  recalc(fighterFor(c, m), c.env);
  return true;
}
/** Man_GoToWork вне открытой провинции — живое состояние создаётся заново при входе (Rest) ❓. */
function goToWorkLater(m: Man): void { const rt = liveOf(m).rt; rt.mode = MODE.rest; rt.status = 0xd; } // число: Rest, 0xd

/** Сетки 1, 2, 3, 0 по их шаблонам (FUN_081a6280) и сбор строя (AssembleFormation 0x80a77d0 → FUN_080a91f0: подчинённым
 *  в mode 10/6 — Follow, status 0xd, FUN_080a9c80) 📖. */
export function arrange(c: MoveCtx, leader: Man, templates: readonly (readonly number[])[]): void {
  for (const i of [1, 2, 3, 0]) layoutGrid(c, leader, i, templateOf(leader, i), templates); // число: порядок сеток FUN_081c4f40
  assemble(c, leader);
}
export function assemble(c: MoveCtx, leader: Man): void {
  for (const m of groupOf(c, leader)?.members ?? []) {
    const rt = liveOf(m).rt;
    if (rt.mode !== MODE.follow && rt.mode !== MODE.rest) continue;
    if (rt.mode === MODE.follow && rt.status === ST_STEP) continue;
    // FUN_080a9c80: Follow/0xd, FUN_0809c5e0 (цель и путь стёрты), FUN_08153f70 (из очереди пути) — этап 32 ✅ team/form-*
    rt.mode = MODE.follow; rt.status = 0xd; dropDest(liveOf(m).mv); dequeue(c.p, m, true); liveOf(m).mv.findRouteCounter = 0; // число: status 0xd
  }
}

/** Повороты строя (ориентация +0x1bd, 0…7): (dx, dy) → (rx, ry), диагонали не нормированы (GetFormPosOnMap) 📖. */
export function rotate(o: number, dx: number, dy: number): { x: number; y: number } {
  switch (o & 7) { // число: & 7 — по модулю 8
    case 0: return { x: dx, y: dy };
    case 1: return { x: dx - dy, y: dx + dy };
    case 2: return { x: -dy, y: dx }; // число: ориентация 2
    case 3: return { x: -dx - dy, y: dx - dy }; // число: ориентация 3
    case 4: return { x: -dx, y: -dy }; // число: ориентация 4
    case 5: return { x: dy - dx, y: -dx - dy }; // число: ориентация 5
    case 6: return { x: dy, y: -dx }; // число: ориентация 6
    default: return { x: dx + dy, y: dy - dx };
  }
}

/** GetFormPosOnMap FUN_080a79b0 📖: у строевого командира — его клетка; у подчинённого — клетка командира + повёрнутое
 *  (место − место командира) в активной сетке, y·2 (шаг «прямо» в сетке людей — 2 строки), обрезка к карте людей.
 *  `at` — подставить клетку командира (FUN_080a85d0: командир «временно в клетке цели»). Нет места — клетка командира. */
export function formPos(c: MoveCtx, m: Man, at?: { x: number; y: number }): { x: number; y: number } {
  const leader = c.leaderOf(m);
  const lx = at?.x ?? (leader ?? m).x, ly = at?.y ?? (leader ?? m).y;
  if (!leader || !leader.formationLeading) return { x: lx, y: ly };
  const g = leader.unk1bc, mp = placeOf(m, g), lp = placeOf(leader, g);
  if (!inGrid(mp)) return { x: lx, y: ly };
  const r = rotate(leader.unk1bd, mp.x - lp.x, mp.y - lp.y);
  const cl = (v: number, n: number) => Math.min(Math.max(v, 0), n - 1);
  return { x: cl(lx + r.x, c.g.w), y: cl(ly + 2 * r.y, c.g.h) }; // число: y людей — шаг 2
}
/** «На месте строя» (FUN_0809ea80: |x − xк| < 11 и |y − yк| < 22, или ровно в своей клетке строя) 📖. */
export function inPlace(c: MoveCtx, m: Man): boolean {
  const p = formPos(c, m);
  return m.x === p.x && m.y === p.y;
}

// ------------------------------------------------------------------ строй в движении (§5.4)

const TEAM_READY = 100; // число: +0x1a6 ≥ 100 — отряд «готов» всегда (FUN_0809ec90)
const TEAM_WALK = 1, TEAM_STAND = 3; // число: +0x1a6 += 1, если кто-то идёт, иначе += 3
const NEAR_X = 11, NEAR_Y = 22; // число: «на месте» — |x − xк| < 11 и |y − yк| < 22 (FUN_0809ea80)
const ST_REST = 0xd, ST_GATHER = 0x10, ST_GO = 0xf; // число: статусы Rest/Follow: стоит, собраться, идёт к месту
const TURN_BACK = 6; // число: (dir − dirк) mod 8 < 6 → dir − 1, иначе dir + 1 (Follow 0xd)
const CMD_SIT = 0x12, CMD_MOVE = 1; // число: userCmd 0x12 (FUN_080a9030 → FUN_080aa810), 1 (MoveTo)

/** FUN_0809ea80 «на месте»: рядом с командиром (|dx| < 11, |dy| < 22) или ровно в своей клетке строя 📖. */
export function nearPlace(c: MoveCtx, m: Man): boolean {
  const l = c.leaderOf(m);
  if (l && m.x > l.x - NEAR_X && m.x < l.x + NEAR_X && m.y > l.y - NEAR_Y && m.y < l.y + NEAR_Y) return true;
  return inPlace(c, m);
}
const ready2 = (c: MoveCtx, m: Man, l: Man): boolean => { // IsReady2TeamMove FUN_0809ebf0 (свой счётчик — без подчинённых: всегда «готов»)
  const lv = liveOf(m);
  if (lv.rt.mode !== MODE.follow || lv.rt.status < ST_REST || lv.rt.status > ST_GATHER || m.dir !== l.dir) return false;
  if ((lv.mv.teamWait ?? 0) < TEAM_READY) lv.mv.teamWait = (lv.mv.teamWait ?? 0) + TEAM_STAND;
  return nearPlace(c, m);
};
/** IsTeamReady FUN_0809ec90 + FUN_0809ee20 📖: пока счётчик < 100 — по подчинённым в Follow со status ∉ 4…7: кто-то идёт —
 *  флаг; «на месте» и смотрит не туда, куда командир, — не готов; счётчик += 1 (кто-то идёт) или 3. Готов — подчинённым,
 *  готовым к шагу (Follow, status 0xd…0x10, то же направление, на месте), status 0xe. */
export function teamReady(c: MoveCtx, leader: Man): boolean {
  const mv = liveOf(leader).mv;
  const members = groupOf(c, leader)?.members ?? [];
  let ok = true;
  if ((mv.teamWait ?? 0) < TEAM_READY) {
    let walks = false;
    for (const m of members) {
      const rt = liveOf(m).rt;
      if (rt.mode !== MODE.follow || (rt.status >= 4 && rt.status <= 7)) continue; // число: статусы атаки 4…7
      if (m.doing === 1) walks = true; // число: doing 1 — идёт
      if (nearPlace(c, m) && m.dir !== leader.dir) ok = false;
    }
    mv.teamWait = (mv.teamWait ?? 0) + (walks ? TEAM_WALK : TEAM_STAND);
  }
  if (!ok) return false;
  for (const m of members) if (ready2(c, m, leader)) liveOf(m).rt.status = ST_STEP;
  return true;
}
/** FUN_0809ee90 📖: подчинённым в Follow — Man_GoToWork(1) (случайный кадр стояния — Rnd), прочим — стоп. */
export function teamArrived(c: MoveCtx, leader: Man, goToWork: (m: Man) => void): void {
  for (const m of groupOf(c, leader)?.members ?? []) {
    if (liveOf(m).rt.mode === MODE.follow) goToWork(m); else cmdStop(m);
  }
}

/** Подчинённый в Follow (mode 10; cMan::Process 0x80a4b..; mechanics §5.4) 📖. Не работает, если командира нет, он
 *  нестроевой, в Rest/0xd или в здании. 0xd — на месте строя: поворот к направлению командира (по 1 за кадр, несимметрично);
 *  не на месте — «сесть» (userCmd 0x12 → Rest/0x10). 0xe — в ногу: SetDoing, направление, накопитель шага и скорость
 *  командира. 0x10 — догнать: командир идёт (Move) — MoveTo к месту строя у его цели; иначе цель := место строя сейчас и
 *  путь. 0xf — идти; дошёл — 0xd. 0x11…0x18 — 0xd. */
export function follow(c: MoveCtx, m: Man, step: { setDoing(d: number): void; walk(): number; route(): boolean; speed(): number; defend(): boolean }): void {
  // выход LAB_080a69b1 (лидер-каста, нет командира, командир нестроевой, в Rest/0xd или в здании) — Man_GoToWork(0) 📖
  // (cMan::Process 0x80a2850…); этап 32 ✅ team/form-*-settled: подчинённый уходит в Rest и встаёт на место строя сам
  const l = c.leaderOf(m);
  if (IS_LEADER_CASTE[m.caste] || !l || !l.formationLeading || l.building) { goToWork(c, m); return; }
  const lr = liveOf(l).rt, lv = liveOf(m), rt = lv.rt, mv = lv.mv;
  if (lr.mode === MODE.rest && lr.status === ST_REST) { goToWork(c, m); return; }
  switch (rt.status) {
    case ST_REST:
      if (step.speed() === 0) return;
      if (!inPlace(c, m)) { mv.userCmd = { cmd: CMD_SIT, flag: true }; return; }
      if (m.dir !== l.dir && !rt.stunTimer) m.dir = (((m.dir - l.dir) & 7) < TURN_BACK ? m.dir - 1 : m.dir + 1) & 7; // число: & 7 — по модулю 8
      return;
    case ST_STEP: {
      const lm = liveOf(l).mv;
      step.setDoing(l.doing); // FUN_0809bf60(doing командира) — каждый такт логики
      m.dir = l.dir; mv.stepAcc = lm.stepAcc; rt.speed = lr.speed;
      return;
    }
    case ST_GATHER: {
      if (inPlace(c, m)) { rt.status = ST_REST; return; }
      const lmv = liveOf(l).mv;
      if (lr.mode === MODE.move) { const p = formPos(c, m, { x: lmv.destX, y: lmv.destY }); mv.userCmd = { cmd: CMD_MOVE, x: p.x, y: p.y, flag: true }; return; }
      if (lr.mode === MODE.toBuilding) { mv.userCmd = { cmd: 2, building: lmv.destBuilding, flag: true }; return; } // число: userCmd 2 — в здание
      const p = formPos(c, m);
      if (mv.destX !== p.x || mv.destY !== p.y) { mv.destX = p.x; mv.destY = p.y; mv.route = null; mv.routeLen = 0; mv.findRouteCounter = 0; }
      if (step.route()) rt.status = ST_GO;
      return;
    }
    case ST_GO:
      if (step.walk()) rt.status = ST_REST;
      return;
    default:
      if (rt.status >= 9 && rt.status <= 0xb) { if (!step.defend()) rt.status = ST_REST; return; } // число: Man_Defend 9…0xb
      if (rt.status >= 0x11 && rt.status <= 0x18) rt.status = ST_REST; // число: 0x11…0x18
  }
}
