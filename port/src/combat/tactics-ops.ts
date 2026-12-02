// Шов «действия и геометрия боя для тактического ИИ» (SimContext.battleOps, этап 17): то, что cBattleAI зовёт у людей и
// карты открытой провинции (stages/17-ai-tactics/out/notes-battleai.md §13). Правка модуля боя этапом 17 — только обёртки
// над уже сделанным (свободные места, отряд и строй, Man_CloneAsCaste) и две таблицы из бинарника.
// Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { BUILDING_TYPES, subcellBits, type BattleOps, type Building, type EnterCells, type GameState, type Man, type ManCell, type SimContext } from '../core/index.ts';
import { placeOnMapEnter } from './patrol.ts';
import { changeOwnerMen, cloneAsCaste, demoteOf } from './capture.ts';
import { isFighter } from './formulas.ts';
import { BUILDING_FLAG, footprintOf, gridFor, inMap, manAt, mapIndex, NO_POS, passable, removeFromGrid, step as stepCell } from './grid.ts';
import { CMD } from './orders.ts';
import { DOING, fightOf, liveOf, MODE, provLive, type UserCmd } from './live.ts';
import { bodyOf } from './cast.ts';
import { canRetaliate, isCaster } from './fight.ts';
import { lookCollectNow } from './look.ts';
import { takeItem } from './pickup.ts';
import { fighterFor } from './move.ts';
import { moveCtx } from './frame.ts';
import { freePositions, TARGET, tdGraph, waveMap, waveMapBuilding, waveWindow } from './route.ts';
import { addInferior, formPos, gridsOf, groupOf, kill, moveToPlace, removeFromTeam } from './squad.ts';

const order = (m: Man, u: UserCmd) => { if (m.cur[0] > 0 && m.doing !== 2 && m.doing !== DOING.ghost) liveOf(m).mv.userCmd = u; }; // число: doing 2 — умирает
const NONE = 42; // число: '*' (0x2a) — касты нет (vtable +0xe0/+0xe4)
const COMM1 = 10; // число: каста Comm1
const AIM_NONE = 1; // число: vslot32 «без цели» (SelectSpell → CastSelf)
const MARK_DIRS = [1, 3, 5, 7]; // число: стороны кольца метки (FUN_08152cf0)
const MARK_GOAL = 1, MARK_STOP = 2; // число: биты метки — цель (рядом — найдено), стена (не раскрывать)
const ODD_DIRS = [7, 5, 3, 1], EVEN_DIRS = [6, 4, 2, 0]; // число: порядок соседей волны (+1, +2)
const BACK_EVEN = [0, 2, 4, 6], BACK_ODD = [1, 3, 5, 7]; // число: порядок шага назад (FUN_0814ecc0)
/** Повышение — vtable +0xe4 (vslot55) классов cMan_*: Swordsman 0x8254310, Spearman 0x823f370, Archer 0x8243da0 → 10 (Comm1);
 *  Lovas 0x82494d0 → 36 (MainKnight); Musketas 0x824a6e0 → 37 (MainMusketeer); прочие — cMan::vslot55 0x80ac590 = 42 📖. */
const PROMOTE: ReadonlyMap<number, number> = new Map([[26, 10], [1, 10], [6, 10], [17, 36], [18, 37]]); // число: касты (vslot55)
/** Кого ведёт каста (FUN_08099190 CanLead: строка каст дескриптора PTR_DAT_084c9ee0[каста] + 0x14 до «*»; та же таблица — LEADS
 *  вида, view/panels/province/tables.gen.ts, из бинарника) 📖. */
const LEADS: ReadonlyMap<number, readonly number[]> = new Map([ // число: касты
  [10, [6, 1, 26, 0, 21, 22, 23, 24, 31]], [13, [17, 18, 27]], [29, [2]], [30, [28]], [33, [6, 1, 26, 0, 21, 22, 23, 24, 31]], // число: касты (CanLead)
  [34, [6, 1, 26, 0, 21, 22, 23, 24, 31]], [35, [6, 1, 26, 0, 21, 22, 23, 24, 31]], [36, [17, 27]], [37, [18, 27]], // число: касты (CanLead)
]);
/** CanLead FUN_08099190: ведёт ли командир `leader` касту `caste` (+0xb3). */
export const canLead = (leader: Man, caste: number): boolean => (LEADS.get(leader.caste) ?? []).includes(caste);
const SLAVE = 25, FARMER = 15, MINER = 20, WOODC = 19, KEZMUVES = 14, LAMA = 28, LAMADRIVER = 30, MOJAGUAR = 29, JAGUAR = 2; // число: касты
/** cBuilding::vslot11 0x81be720 (= 1) и переопределения (cBld_*::vslot11, notes-battleai.md §3.3) 📖: 0 — не пускает; иначе
 *  касты, которым нужно место работы = это здание («work»), или «любой» из списка. */
const NEVER = new Set(['Monsta', 'Oracle', 'Ring', 'Blacksmith', 'Hosp1', 'Hosp2', 'Hosp3', 'Scroll', 'Mhut1', 'Mhut2', 'Mhut3', 'Mhut4', 'Vampire']);
const WORK: ReadonlyMap<string, readonly number[]> = new Map([
  ['Farm1', [SLAVE, FARMER]], ['Farm2', [SLAVE, FARMER]], ['Farm3', [SLAVE, FARMER]], ['Boathouse', [SLAVE, FARMER]], ['Ranch', [SLAVE, FARMER]],
  ['Quarry', [SLAVE, MINER]], ['JadeMine', [SLAVE, MINER]], ['GoldMine', [SLAVE, MINER]], ['Hut', [SLAVE, WOODC]], ['Goldsmith1', [SLAVE, KEZMUVES]],
  ['Armourer', [SLAVE]], ['Bossbld', [SLAVE]], ['Barrack1', [SLAVE]], ['Barrackb1', [SLAVE]], ['Barrackb2', [SLAVE]], ['Barrackb3', [SLAVE]],
  ['Barracka1', [SLAVE]], ['Barracka2', [SLAVE]], ['School1', [SLAVE]], ['School2', [SLAVE]], ['School3', [SLAVE]], ['Schoolb1', [SLAVE]],
  ['Schoolb2', [SLAVE]], ['Schoolb3', [SLAVE]], ['Store1', [SLAVE]], ['Store2', [SLAVE]], ['Store3', [SLAVE]], ['Mstore', [SLAVE]],
]);
const ANY: ReadonlyMap<string, readonly number[]> = new Map([
  ['Jaguarlair', [SLAVE, MOJAGUAR, JAGUAR]], ['Lamal', [SLAVE, LAMADRIVER, LAMA]], ['Store1', [LAMA]], ['Store2', [LAMA]], ['Store3', [LAMA]], ['Mstore', [LAMA]],
]);

/** Шов SimContext.battleOps над открытой провинцией (нет карты — null). */
export function battleOps(s: GameState, province: number, ctx: SimContext): BattleOps | null {
  const g = gridFor(s, province, ctx.terrain);
  if (!g) return null;
  const c = moveCtx(s, province, g, ctx);
  const occupy = (m: Man) => { if (m.x !== NO_POS && m.building === 0) { const i = m.y * g.w + m.x + (m.y >> 1); g.occ[i] = m.index; g.used.push(i); } };
  const vacate = (m: Man) => { if (m.x !== NO_POS) { const i = m.y * g.w + m.x + (m.y >> 1); if (g.occ[i] === m.index) g.occ[i] = 0; } };
  let marks: Uint8Array | null = null; // метки TD (байт [10] клетки cRouteSearchTD) — на время этих ops (Init)
  const markArr = () => (marks ??= new Uint8Array(g.H * g.W + (g.H >> 1) + 1)); // число: +1 — индекс (Y>>1) последней строки
  return {
    clearMarks() { marks = null; },
    mark(c: ManCell, r: number, v: number) { // FUN_08152cf0 📖: центр без проверки; кольца k = 1…r−1 — по 2k шагов направлениями 1, 3, 5, 7
      const m = markArr();
      const set = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < g.W && y < g.H) m[mapIndex(g, x, y)] = v; };
      const i0 = mapIndex(g, c.x, c.y);
      if (i0 >= 0 && i0 < m.length) m[i0] = v;
      for (let k = 1; k < (r & 0xff); k++) { // число: радиус — байт
        let x = c.x - k, y = c.y;
        for (const d of MARK_DIRS) for (let i = 0; i < 2 * k; i++) { set(x, y); const n = stepCell(x, y, d); x = n.x; y = n.y; } // число: 2k шагов
      }
    },
    waveToMark(start: ManCell): ManCell | null { // FUN_08153050 📖
      if (!inMap(g, start.x, start.y)) return null;
      const m = markArr();
      const { graph, dist, xy } = tdGraph(g);
      const s0 = mapIndex(g, start.x, start.y);
      if (dist[s0] !== TARGET) { if (dist[s0] < 1) return null; dist[s0] = 0; } // старт — барьер: неудача
      let cur = [s0], p1: number[] = [], p2: number[] = [], level = 0, found = -1;
      const relax = (c: number, d: number, nd: number, into: number[]) => {
        const n = graph.next(c, d);
        if (n < 0) return;
        if (!(m[n] & MARK_STOP)) {
          if (dist[n] === TARGET) into.push(n);
          else if (dist[n] > nd) { dist[n] = nd; into.push(n); }
        }
        if (m[n] & MARK_GOAL) found = c;
      };
      while (cur.length && found < 0) {
        while (cur.length && found < 0) {
          const c = cur.pop()!;
          for (const d of ODD_DIRS) relax(c, d, level + 1, p1);
          for (const d of EVEN_DIRS) relax(c, d, level + 2, p2); // число: чётные — +2
        }
        for (let k = 0; k < 2; k++) { cur = p1; p1 = p2; p2 = []; level++; if (cur.length) break; } // число: FUN_082d2290 — не больше двух сдвигов
      }
      if (found < 0) return null;
      const u = (i: number) => dist[i] & 0xffff; // число: ushort
      while (dist[found] !== 0 && m[found] !== 0) { // назад по пути (FUN_0814ecc0), пока не вышли из меток
        const D = u(found);
        let n = -1;
        for (const d of BACK_EVEN) { const k = graph.next(found, d); if (k >= 0 && u(k) + 2 === D) { n = k; break; } } // число: чётные — шаг 2
        if (n < 0) for (const d of BACK_ODD) { const k = graph.next(found, d); if (k >= 0 && u(k) + 1 === D) { n = k; break; } }
        if (n < 0) break;
        found = n;
      }
      return xy(found);
    },
    freePlaces: (at: ManCell, need: number, mode: number, viaBld: boolean) => freePositions(g, at, need, mode, viaBld),
    placesWithin: (at: ManCell, radius: number, mode: number, viaBld: boolean) => freePositions(g, at, Infinity, mode, viaBld, radius),
    placeAt(m: Man, at: ManCell | null) {
      vacate(m);
      if (!at) { m.x = NO_POS; m.y = NO_POS; m.unkF8 &= 0xf0; return; } // число: младшие 4 бита — подклетка
      m.x = at.x; m.y = at.y;
      m.unkF8 = (m.unkF8 & 0xf0) | subcellBits(at.x, at.y); // число: младшие 4 бита — подклетка
      m.voidPosReason = 3; m.unk100 = 0; // число: причина 3 — «стоит»
      g.byIndex.set(m.index, m);
      occupy(m);
    },
    isFighter: (m: Man) => isFighter(fighterFor(c, m)),
    promoteCaste: (m: Man) => PROMOTE.get(m.caste) ?? NONE,
    demoteCaste: (m: Man) => demoteOf(m),
    canLead: (leader: Man, caste: number) => (LEADS.get(leader.caste) ?? []).includes(caste),
    cloneAsCaste(m: Man, caste: number) {
      const old = m.caste;
      const n = cloneAsCaste(c, m, caste);
      if (caste === COMM1 && n.caste === COMM1) n.heroId = old; // cMan_Comm1::vslot56 0x8246150: troopCaste := каста прежнего 📖
      return n;
    },
    changeOwnerMen: (to: number, chain: boolean) => changeOwnerMen(c, to, chain),
    placeOnMap: (m: Man, cells: EnterCells, hostiles: boolean) => placeOnMapEnter(c, m, cells, hostiles),
    addInferior: (leader: Man, m: Man) => addInferior(c, leader, m, true),
    removeFromTeam: (m: Man) => removeFromTeam(c, m),
    leaderOf: (m: Man) => c.leaderOf(m),
    inferiors: (leader: Man) => groupOf(c, leader)?.members.slice() ?? [],
    isFormationLeader: (m: Man) => !!m.formationLeading,
    setPlace: (leader: Man, m: Man, x: number, y: number) => moveToPlace(c, leader, m, { x, y }),
    placeMan: (leader: Man, x: number, y: number) => gridsOf(leader).cells[leader.unk1bc][x + y * gridsOf(leader).w],
    kill(m: Man) { kill(c, m); m.doing = DOING.ghost; vacate(m); }, // Man_Die + Man_Vaporize (doing 10)
    leaveBuilding(m: Man) {
      const b = c.building(m.building);
      if (b) { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }
      m.building = 0; // место у выхода (FUN_081b4360) не ставится ❓ — человека без места ставит Init
    },
    enterBuilding(m: Man, b: Building) {
      vacate(m);
      m.building = b.index;
      if (!b.workers.includes(m.index)) { b.workers.push(m.index); b.menInside++; }
      return true; // проверка вместимости prov.vslot35 не сделана ❓
    },
    hostiles: () => !!provLive(c.p).battle?.hostiles,
    moveTo(m: Man, at: ManCell, cmdFlag: boolean, recursion: boolean) { // FUN_080a85d0 (этап 8 §5.4)
      const u: UserCmd = { cmd: CMD.move, x: at.x, y: at.y, flag: cmdFlag };
      for (const x of groupOf(c, m)?.members ?? []) {
        if (m.formationLeading && (!recursion || liveOf(x).rt.mode === MODE.attack)) { const p = formPos(c, x, at); order(x, { ...u, x: p.x, y: p.y }); }
        else if (m.formationLeading) order(x, { cmd: CMD.team, flag: true });
        else order(x, { ...u });
      }
      order(m, u);
    },
    leaveOrder: (m: Man) => order(m, { cmd: CMD.leave, flag: true }),
    toBuilding(m: Man, b: Building) {
      for (const x of groupOf(c, m)?.members ?? []) order(x, m.formationLeading && liveOf(x).rt.mode !== MODE.attack ? { cmd: CMD.team, flag: true } : { cmd: CMD.toBuilding, building: b.index, flag: true });
      order(m, { cmd: CMD.toBuilding, building: b.index, flag: true });
    },
    formPos: (m: Man) => formPos(c, m),
    mapByte: (X: number, Y: number) => (inMap(g, X, Y) ? g.map[mapIndex(g, X, Y)] : null),
    passable: (b: number) => passable(b),
    buildingAt(X: number, Y: number) {
      if (!inMap(g, X, Y) || !(g.map[mapIndex(g, X, Y)] & BUILDING_FLAG)) return null;
      return c.p.buildings.find(b => inFootprint(g, b, X, Y)) ?? null;
    },
    tdRoute(from: ManCell, to: ManCell) {
      const p = waveMap(g, from, to);
      return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null; // число: путь хранится от цели (dir ^ 4), читать с конца
    },
    bldRoute(from: ManCell, b: Building) { // FUN_081522b0 (этап 39: носильщик на пути, FUN_081b7c40)
      const p = waveMapBuilding(g, from, b);
      return p ? p.slice().reverse().map(d => (d ^ 4) & 7) : null; // число: путь хранится от цели (dir ^ 4), читать с конца
    },
    menReach: (from: ManCell, to: ManCell, free: (x: number, y: number) => boolean) => waveWindow(g, from, to, free) !== null, // FUN_0814fd20
    manAt: (x: number, y: number) => manAt(g, x, y),
    takeItemFrom(m: Man, o: Man) {
      const it = o.mitem?.item;
      if (!it || !takeItem(c, m, it)) return false;
      o.mitem!.item = null; o.doing = DOING.ghost; removeFromGrid(g, o); // prov.vslot 0xdc: объект без предмета — Man_Vaporize
      return true;
    },
    isCaster: (m: Man) => isCaster(m),
    vision: (m: Man) => liveOf(m).rt.vision,
    lookAll: (at: ManCell, r: number) => lookCollectNow(g, provLive(c.p), at.x, at.y, r), // FUN_08065890 (тип 4) с задержкой −1
    canRetaliate: (v: Man, a: Man) => canRetaliate(c, v, a),
    ownSpellOn: (m: Man) => !!c.spells?.ownSpellOn(s, province, m, bodyOf(c)),
    selectSpell(m: Man, button: number) { // FUN_080a9060: spellNo := кнопка; vslot32 == 1 → CastSelf FUN_080a90a0
      fightOf(m).spellNo = button;
      if (c.spells?.aim(m, button) === AIM_NONE) bodyOf(c).order(m, button, 'self', { man: 0, x: m.x, y: m.y });
    },
    castAt: (m: Man, t: Man) => bodyOf(c).order(m, fightOf(m).spellNo ?? 0, 'man', { man: t.index, x: t.x, y: t.y }),
    castAtPoint: (m: Man, at: ManCell) => bodyOf(c).order(m, fightOf(m).spellNo ?? 0, 'point', { man: 0, x: at.x, y: at.y }),
    buildingAccepts(b: Building, m: Man) {
      const name = BUILDING_TYPES[b.type] ?? '';
      if (NEVER.has(name)) return false;
      if (ANY.get(name)?.includes(m.caste)) return true;
      const w = WORK.get(name);
      if (w) return w.includes(m.caste) && (m.workBuilding ?? 0) === b.index && b.index !== 0; // место работы (vslot 0xf0) ❓ = workBuilding
      return !ANY.has(name);
    },
  };
}

/** Клетка карты (X, Y) — в следе постройки (footprintOf). */
function inFootprint(g: Parameters<typeof footprintOf>[0], b: Building, X: number, Y: number): boolean {
  return footprintOf(g, b).some(f => f.cell.x === X && f.cell.y === Y);
}
