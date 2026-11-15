// cBattleAI::Process 0x8060960 — автомат из 13 состояний, одно за кадр с врагами (шаг 14 кадра провинции) —
// notes-battleai.md §4, §5, §8. Состояния 7 (защита) и 10 (патруль) ходят по пустым множествам (групп этих типов нет —
// мёртвый код оригинала, §9); 11 — жрецы (priests.ts, AI_PriestCastSpells).

import { IS_LEADER_CASTE, rndScaled, type BattleOps, type GameState, type Man, type ManCell, type Province, type SimContext } from '../../core/index.ts';
import { center, collectEnemies, commit, grow, newClusters, reseed, track } from './clusters.ts';
import { alive, byIndex, type AiGroup, type AiTeam, type BattleAi } from './state.ts';
import { groupRadius } from './init.ts';
import { refreshTeam, teamLeader } from './teams.ts';
import { priestsState } from './priests.ts';

export const STATES = 13; // число: состояний автомата (0x8060960)
const ATTACK = 1; // число: тип группы «атака»
const LAMADRIVER = 30, JAGUAR = 2, LAMA = 28, MITEM = 5; // число: касты (0x1e, 2, 0x1c, 5)
const TIMER_BASE = 5, TIMER_SPAN = 11; // число: moveTimer = ⌊5 + 11·Rnd⌋ (0x805c270, .rodata 0x82f6580/78)
const TRIES = 6; // число: «не дошли» подряд до сброса (0x805c270)
const NEAR_CUT = 11, NEAR_MIN = 2; // число: max(2, R − 11) — места «куда идти» (0x8057ce0)
const ROUTE_K = 2, SEG_DIV = 3; // число: шаг пути 2·R, seg = len / (len / (step/3) + 1) (0x805c330, 0x805cb70)
const BYTE = 0x100; // число: счётчик шагов — байт (0x805cb70)
const MAN_X = 3; // число: клетка карты = 3 клетки людей
/** Соседи клетки (DAT_085c1060, по чётности строки) — для пути по клеткам карты и соседей человека. */
const DIRS: readonly (readonly (readonly [number, number])[])[] = [ // число: таблица DAT_085c1060
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];
const step = (c: ManCell, d: number): ManCell => { const s = DIRS[c.y & 1][d & 7]; return { x: c.x + s[0], y: c.y + s[1] }; }; // число: направление mod 8
/** Клетка людей → клетка карты (DAT_0865a420). */
const MAN_TO_CELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a420
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0], // число: DAT_0865a420
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0], // число: DAT_0865a420
];
export const mapCell = (c: ManCell): ManCell => {
  const d = MAN_TO_CELL[(c.x % MAN_X) + (c.y % 6) * 4]; // число: (x mod 3, y mod 6), шаг строки таблицы 4
  return { x: Math.trunc(c.x / MAN_X) + d[0], y: Math.trunc(c.y / 6) * 2 + d[1] }; // число: 6 строк людей = 2 строки карты
};
const cellCenter = (X: number, Y: number): ManCell => ({ x: X * MAN_X + (~Y & 1), y: Y * MAN_X });
/** Направление на точку (FUN_0805a950 = FUN_0809cf50, таблица 0x82f6287). */
const DIR_TABLE = [4, 6, 2, 0, 4, 6, 2, 0, 3, 7, 3, 7, 5, 5, 1, 1]; // число: таблица 0x82f6287
export function dirTo(from: ManCell, to: ManCell): number {
  const dy = to.y - from.y, dx = to.x - from.x;
  let a = (dy >> 1) + dx, b = (dy >> 1) - dx;
  if (dy & 1) { if ((from.y & 1) === 0) b++; else a++; }
  let f = 0;
  if (a < 0) f |= 1;
  if (b < 0) f |= 2; // число: флаг 2
  const aa = Math.abs(a), ab = Math.abs(b);
  if (aa < ab) f |= 4; // число: флаг 4
  if (Math.max(aa, ab) > 2 * Math.min(aa, ab)) f |= 8; // число: флаг 8 (max > 2·min)
  return DIR_TABLE[f];
}

interface Env { ai: BattleAi; p: Province; ops: BattleOps; man: (i: number) => Man | null; ctx: SimContext }

/** cBattleAI::Process 0x8060960 📖: одно состояние за вызов. */
export function battleProcess(s: GameState, province: number, ctx: SimContext): void {
  const ai = s.battleAi;
  if (!ai || ai.province !== province) return;
  const ops = ctx.battleOps?.(s, province);
  if (!ops) return;
  const p = s.save.game.realm.provinces.items[province];
  let idx = byIndex(p);
  const man = (i: number): Man | null => idx.get(i) ?? (idx = byIndex(p)).get(i) ?? null;
  const e: Env = { ai, p, ops, man, ctx };
  switch (ai.state) {
    case 1: collectEnemies(ai, p); break; // число: состояние 1
    case 2: reseed(ai, man, ctx.rng); break; // число: состояние 2
    case 3: track(ai, man, p, ctx.rng); break; // число: состояние 3
    case 4: commit(ai); break; // число: состояние 4
    case 5: for (const c of ai.clusters) if (c.id) grow(ai, c, man, p, ctx.rng); break; // число: состояние 5
    case 6: newClusters(ai, man, p, ctx.rng); break; // число: состояние 6
    case 7: refreshGroups(e); break; // число: защита — групп типа 0 нет (§9)
    case 8: refreshGroups(e); chooseTargets(e); break; // число: состояние 8
    case 9: refreshGroups(e); for (const g of ai.groups) if (g.type === ATTACK && g.target) { const c = ai.clusters.find(x => x.id === g.target); if (c) attackTo(e, g, center(c)); } break; // число: состояние 9
    case 10: refreshGroups(e); break; // число: патруль — групп типа 2 нет (§9)
    case 11: refreshGroups(e); priestsState({ s, ops, man, ctx }, ai.groups); break; // число: жрецы (AI_PriestCastSpells)
    case 12: refreshGroups(e); for (const g of ai.groups) itemsAndCapture(e, g); break; // число: состояние 12
    case 13: ai.state = 0; break; // число: 13 → 1 (ниже +1)
    default: throw new Error('cBattleAI::Process : Illegal state');
  }
  ai.state++;
}

/** 0x8060e20 📖: Refresh команд каждой группы (пустая команда удаляется), группа без команд удаляется. */
function refreshGroups(e: Env): void {
  for (const g of [...e.ai.groups]) {
    g.teams = g.teams.filter(t => refreshTeam(t, e.ai.aiTribe, e.ai.forms, e.man, e.ops));
    if (!g.teams.length) e.ai.groups.splice(e.ai.groups.indexOf(g), 1);
  }
}

/** Позиция человека для команды/группы: в здании — центр здания. */
function posOf(e: Env, m: Man): ManCell {
  if (m.building) {
    const b = e.p.buildings.find(q => q.index === m.building);
    if (b) { const yc = b.y + (b.h >> 1); return { x: b.x * MAN_X + (~yc & 1), y: yc * MAN_X }; }
  }
  return { x: m.x, y: m.y };
}

/** cAITeam::GetPosition 0x8057840 📖. */
export function teamPos(e: Env, t: AiTeam): ManCell {
  const l = teamLeader(t, e.man);
  if (l) return posOf(e, l);
  const ms = t.men.map(n => e.man(n.man)).filter((m): m is Man => !!m);
  if (!ms.length) throw new Error('cAITeam::GetPosition : Team is empty');
  let sx = 0, sy = 0;
  for (const m of ms) { const q = posOf(e, m); sx += q.x; sy += q.y; }
  const mx = Math.trunc(sx / ms.length), my = Math.trunc(sy / ms.length);
  let best = { x: 0, y: 0 }, bd = Infinity;
  for (const m of ms) { const d = ((m.x - mx) ** 2 + (m.y - my) ** 2) >>> 0; if (d < bd) { bd = d; best = { x: m.x, y: m.y }; } } // число: квадрат расстояния
  return best;
}
/** cAIGroup::GetPosition 0x805a780 📖. */
export function groupPos(e: Env, g: AiGroup): ManCell {
  const ps = g.teams.map(t => teamPos(e, t));
  const mx = Math.trunc(ps.reduce((a, q) => a + q.x, 0) / ps.length), my = Math.trunc(ps.reduce((a, q) => a + q.y, 0) / ps.length);
  let best = { x: 0, y: 0 }, bd = Infinity;
  for (const q of ps) { const d = ((q.x - mx) ** 2 + (q.y - my) ** 2) >>> 0; if (d < bd) { bd = d; best = q; } } // число: квадрат расстояния
  return best;
}

/** Состояние 8 (0x8060ae0) 📖: группе-атаке без цели — ближайший кластер (кластер с номером 0 вытесняется любым следующим). */
function chooseTargets(e: Env): void {
  for (const g of e.ai.groups) {
    if (g.type !== ATTACK || g.target) continue;
    const gp = groupPos(e, g);
    let best = 0, bd = 0;
    for (const c of e.ai.clusters) {
      const q = center(c), d = ((q.x - gp.x) ** 2 + (q.y - gp.y) ** 2) >>> 0; // число: квадрат расстояния
      if (best === 0 || d < bd) { best = c.id; bd = d; }
    }
    if (best) g.target = best; // иначе «I'm boring... there's no enemies»
  }
}

/** cAIGroup::AttackTo 0x805c330 📖 (§5.3). */
function attackTo(e: Env, g: AiGroup, at: ManCell): void {
  if (g.route.length && !moveTeams(e, g, { x: g.route[0][0], y: g.route[0][1] })) return;
  const q = e.ops.freePlaces(at, 1, 2, false); // число: 1 место, режим 2 (0x805c330)
  if (!q.length) return;
  const gp = e.ops.freePlaces(groupPos(e, g), 1, 2, false); // число: 1 место, режим 2 (0x805c330)
  if (!gp.length) return;
  buildRoute(e, g, gp[0], q[0], groupRadius(g) * ROUTE_K);
  if (!g.route.length) return;
  const dir = dirTo(gp[0], { x: g.route[0][0], y: g.route[0][1] });
  for (const t of g.teams) { const l = teamLeader(t, e.man); if (l) l.unk1bd = dir; } // FUN_08058240: шагами ±1 до dir — итог dir
}

/** cGroupRoute 0x805cb70 📖: точки через seg + 1 шагов пути TD, клетка (3X + (~Y & 1), 3Y). */
function buildRoute(e: Env, g: AiGroup, from: ManCell, to: ManCell, step2R: number): void {
  g.route = []; g.cur = -1;
  const a = mapCell(from), b = mapCell(to);
  const dirs = e.ops.tdRoute(a, b);
  if (!dirs) return; // «AI route not found»
  const len = dirs.length;
  const seg = Math.trunc(len / (Math.trunc(len / Math.trunc(step2R / SEG_DIV)) + 1));
  let c = a, i = 0;
  while (i < len) {
    for (let k = 0; k < seg + 1 && i < len; k = (k + 1) % BYTE) { c = step(c, dirs[i]); i++; }
    const p = cellCenter(c.x, c.y);
    g.route.push([p.x, p.y]);
  }
  g.cur = g.route.length ? 0 : -1;
}

/** cAIGroup::MoveTeams 0x805c270 📖. */
function moveTeams(e: Env, g: AiGroup, p: ManCell): boolean {
  if (g.moveTimer) { g.moveTimer--; return false; }
  g.moveTimer = rndScaled(e.ctx.rng, TIMER_SPAN, TIMER_BASE);
  let all = true;
  const R = groupRadius(g);
  for (const t of g.teams) all = teamMoveTo(e, t, p, R) && all;
  if (!all && ++g.moveTries < TRIES) return false;
  g.moveTries = 0;
  return true;
}

/** «Свободные» в команде: лидерская каста или без командира. */
const tops = (e: Env, t: AiTeam): Man[] => t.men.map(n => e.man(n.man)).filter((m): m is Man => !!m && (IS_LEADER_CASTE[m.caste] || !e.ops.leaderOf(m)));

/** cAITeam::MoveTo(точка, R) 0x8057ce0 📖: дошли — все «свободные» в точке или в местах радиуса R; иначе приказ в случайное
 *  место радиуса max(2, R − 11). */
function teamMoveTo(e: Env, t: AiTeam, p: ManCell, R: number): boolean {
  const l = teamLeader(t, e.man);
  if (alive(l) && l.caste === LAMADRIVER) return true;
  const A = e.ops.placesWithin(p, R, 2, false); // число: режим 2 (0x8057ce0)
  const inA = (m: Man) => (m.x === p.x && m.y === p.y) || A.some(c => c.x === m.x && c.y === m.y);
  if (tops(e, t).every(inA)) return true;
  const B = e.ops.placesWithin(p, Math.max(NEAR_MIN, R - NEAR_CUT), 1, false);
  if (B.length) teamMove(e, t, B[rndScaled(e.ctx.rng, B.length)]);
  return false;
}

/** cAITeam::MoveTo(клетка) 0x8056950 📖. */
function teamMove(e: Env, t: AiTeam, cell: ManCell): void {
  const l = teamLeader(t, e.man);
  if (l) {
    if (l.building) e.ops.leaveOrder(l);
    else {
      let ok = true;
      if (e.ops.isFormationLeader(l)) for (const x of e.ops.inferiors(l)) {
        const q = mapCell(e.ops.formPos(x)), b = e.ops.mapByte(q.x, q.y);
        if (b === null || !e.ops.passable(b)) ok = false;
      }
      e.ops.moveTo(l, cell, false, ok);
    }
  }
  const F = e.ops.freePlaces(cell, t.men.length, 1, false);
  for (const m of tops(e, t)) {
    if (m === l) continue;
    if (m.building) e.ops.leaveOrder(m);
    else if (F.length) e.ops.moveTo(m, F.shift()!, false, true);
  }
}

/** Состояние 12 (0x805c7d0 → 0x8054040, 0x80542d0) 📖: подбор соседних предметов; один приказ «войти» на группу за цикл. */
function itemsAndCapture(e: Env, g: AiGroup): void {
  let capture = true; // DAT_08598d58
  for (const t of g.teams) for (const n of t.men) {
    const m = e.man(n.man);
    if (!alive(m) || m.x === 0xffff || m.building || !e.ops.isFighter(m)) continue; // число: 0xffff — без места (не realMode)
    if (m.caste !== JAGUAR && m.caste !== LAMA) for (let d = 0; d < 8; d++) { // число: 8 соседей
      const c = step({ x: m.x, y: m.y }, d), o = e.ops.manAt(c.x, c.y);
      if (o && o.caste === MITEM) e.ops.takeItemFrom(m, o);
    }
    if (!capture) continue;
    const here = mapCell({ x: m.x, y: m.y });
    for (let d = 0; d < 8 && capture; d++) { // число: 8 соседей
      const q = mapCell(step({ x: m.x, y: m.y }, d));
      if (q.x === here.x && q.y === here.y) continue;
      const byte = e.ops.mapByte(q.x, q.y);
      if (byte === null || !(byte & 0x40)) continue; // число: флаг постройки 0x40
      capture = false;
      const b = e.ops.buildingAt(q.x, q.y);
      if (b && b.tribe !== m.tribe) e.ops.toBuilding(m, b);
    }
  }
}
