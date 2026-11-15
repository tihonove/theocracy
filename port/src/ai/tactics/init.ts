// Создание и инициализация боевого ИИ при входе игрока в провинцию — notes-battleai.md §1.1, §3:
// SetupBattleAI 0x8060ec0 (+ cBattleAIInit 0x80610e0: точки входа ИИ 0x8061c30, разжалование 0x8061470) и
// cBattleAI::Init 0x805f200: CollectEnemies, NewClusters, CollectOwn 0x8061540, Asylums 0x80618b0, BuildTeamList 0x8061dc0,
// CalculateGroups 0x8062f10, Place 0x805a9e0 (+ TeamPlace 0x80560d0 → Refresh 0x8056ef0 → PromoteMan, SetupFormation).

import {
  menOf, rndScaled, specialCell, type BattleOps, type GameState, type Man, type Province, type SimContext,
} from '../../core/index.ts';
import { collectEnemies, insertRandom, newClusters } from './clusters.ts';
import { alive, byIndex, type AiGroup, type AiNode, type AiTeam, type BattleAi, type EnemyCluster } from './state.ts';
import { canJoin, NONE, NO_TYPE, refreshTeam, teamAdd, teamLeader } from './teams.ts';
import { MARK_OTHER, MARK_TARGET, markBuildings, markEnemy, waveCenter } from './marks.ts';

const AI_TRIBES = 8; // число: племена 0…7 (SetupBattleAI: uVar7 < 8)
const FORMS = 13; // число: формаций в tribe%d.dsc (id ≤ 12)
const FORM_CELLS = 121; // число: 11 × 11
const TEAMS_PER_GROUP = 4; // число: до 4 команд в группе (0x8062f10)
const STRONGER_PCT = 150, PCT = 100; // число: «сила группы > 150 % цели» (0x96 / 100, 0x8062f10)
const RADIUS_SQ = 484, RADIUS_MAX = 50; // число: радиус группы min(50, ⌊√(484·n)⌋ >> 1) (0x805a8e0)
const TIMER_SPAN = 201; // число: таймер команды ⌊201·Rnd⌋ (0x805a9e0, .rodata 0x82f63a8)
const LAMADRIVER = 30, LAMA = 28, MOJAGUAR = 29, JAGUAR = 2, CORTES = 13, SLAVE_DEMOTE = 25; // число: касты
const HEROES = new Set([13, 33, 34, 35]); // число: vslot 0xb0 = 8 — Cortes, Swordsman/Spearman/Archer_Hero (cMan_*::vslot42)
const ATTACK = 1; // число: тип группы «атака» (SetAttack 0x805b8f0)

const empty = (): string[] => Array.from({ length: FORMS }, () => 'O'.repeat(FORM_CELLS));

/** SetupBattleAI 0x8060ec0 📖: ровно одно чужое племя 0…7 с живыми людьми в списках или в непустой точке входа (не владелец).
 *  Создаёт состояние; при `fresh` — точки входа ИИ (0x8061c30) и разжалование строевых командиров (0x8061470). */
export function battleSetup(s: GameState, province: number, ctx: SimContext): boolean {
  s.battleAi = null;
  const ops = ctx.battleOps?.(s, province);
  if (!ops) return false; // нет карты — боевого ИИ нет (порт) ❓
  const g = s.save.game, p = g.realm.provinces.items[province], player = g.playerTribe;
  let tribe = -1;
  for (let t = 0; t < AI_TRIBES; t++) {
    if (t === player || !p.men[t]) continue;
    if (menOf(p.men[t]).some(alive)) { if (tribe >= 0) throw new Error('SetupBattleAI : More than one tribe on the province'); tribe = t; }
  }
  for (const e of p.enterPositions) {
    const first = menOf(e.men)[0];
    if (!first || first.tribe >= AI_TRIBES || first.tribe === player || first.tribe === p.owner) continue;
    if (tribe >= 0) throw new Error('SetupBattleAI : More than one tribe on the province');
    tribe = first.tribe;
  }
  if (tribe < 0) return false;
  const forms = ctx.tribeForms?.(tribe) ?? null;
  const ai: BattleAi = {
    province, aiTribe: tribe, player, fresh: true, defender: true, entry: [0, 0], state: 1, nextGroupId: 1,
    forms: forms ? [...forms] : empty(), groups: [], enemies: [], old: [], clusters: [],
  };
  s.battleAi = ai;
  // 0x8061c30: точка входа с людьми ИИ → ИИ нападает; её люди — в списки провинции (FUN_081c7090: лидеры, затем одиночки)
  for (const e of p.enterPositions) {
    const first = menOf(e.men)[0];
    if (!first || first.tribe !== tribe) continue;
    ai.defender = false; ai.entry = [e.x, e.y];
    const l = (p.men[tribe] ??= { groups: [], singles: [] });
    l.groups.push(...e.men.groups); l.singles.push(...e.men.singles);
    e.men = { groups: [], singles: [] };
  }
  // 0x8061470 (fresh): строевой командир, пока жив и понижаем не в раба — DemoteMan
  for (const gr of [...(p.men[tribe]?.groups ?? [])]) {
    let m: Man = gr.leader;
    for (let d = ops.demoteCaste(m); alive(m) && ops.isFormationLeader(m) && d !== NONE && d !== SLAVE_DEMOTE; d = ops.demoteCaste(m)) m = ops.cloneAsCaste(m, d);
  }
  return true;
}

/** cBattleAI::Init 0x805f200 📖 (порядок — notes-battleai.md §3). */
export function battleInit(s: GameState, province: number, ctx: SimContext): void {
  const ai = s.battleAi;
  const ops = ctx.battleOps?.(s, province);
  if (!ai || !ops) return;
  const p = s.save.game.realm.provinces.items[province];
  let idx = byIndex(p);
  const man = (i: number): Man | null => idx.get(i) ?? null;
  const refresh = () => { idx = byIndex(p); };
  collectEnemies(ai, p);
  newClusters(ai, man, p, ctx.rng);
  const own = collectOwn(ai, p, ops, ctx);
  refresh();
  if (ai.fresh) asylums(ai, p, own, ops, man);
  const teams = buildTeamList(ai, p, own, ops, man, () => { refresh(); }, ctx);
  calculateGroups(ai, teams, p, ops, man);
  if (!ai.fresh) return;
  const t = ctx.terrain?.(province) ?? null;
  const sp = t ? specialCell(t) : null;
  // метки: здания 4; для каждой группы — кластеры (цель группы 1, прочие 2), затем Place
  ops.clearMarks();
  markBuildings(p, ops);
  for (const g of ai.groups) {
    for (const e of ai.clusters) markEnemy(e, g.type === ATTACK && e.id === g.target ? MARK_TARGET : MARK_OTHER, man, ops);
    place(ai, g, p, sp, ops, man, refresh, ctx);
  }
  // Man_PlaceOnMap остальным (людей без места оригинал губит «on wrong position») — в порте они остаются без места ❓
}

/** CollectOwn 0x8061540 📖: отряды ИИ распускаются; боец в здании выходит; живой — случайная вставка (1 Rnd). */
function collectOwn(ai: BattleAi, p: Province, ops: BattleOps, ctx: SimContext): AiNode[] {
  const own: AiNode[] = [];
  const l = p.men[ai.aiTribe];
  if (!l) return own;
  const take = (m: Man) => {
    if (ops.isFighter(m) && m.building) ops.leaveBuilding(m);
    if (alive(m)) insertRandom(own, { man: m.index, flag: 2 }, ctx.rng); // число: cAIMan ctor +0x10 := 2
  };
  for (const g of [...l.groups]) {
    for (let m = ops.inferiors(g.leader)[0]; m; m = ops.inferiors(g.leader)[0]) ops.removeFromTeam(m);
    take(g.leader);
  }
  for (let i = 0; i < l.singles.length; i++) take(l.singles[i]); // одиночки, включая выведенных из отрядов (в конце списка)
  return own;
}

/** Asylums 0x80618b0 📖: не-бойцы ИИ — в первое «убежище» (здание своего племени, список в обратном порядке), которое
 *  пускает (FUN_081b4140 → vslot11), иначе — в первое, куда войдёт; узел удаляется. */
function asylums(ai: BattleAi, p: Province, own: AiNode[], ops: BattleOps, man: (i: number) => Man | null): void {
  const harmless = own.filter(n => { const m = man(n.man); return m && !ops.isFighter(m); });
  if (!harmless.length) return;
  const list = p.buildings.filter(b => b.tribe === ai.aiTribe).reverse();
  for (const n of harmless) {
    const m = man(n.man)!;
    if (m.building) ops.leaveBuilding(m);
    for (const b of list) if (!b.unkB9 && ops.buildingAccepts(b, m) && ops.enterBuilding(m, b)) break;
    if (!m.building) for (const b of list) if (ops.enterBuilding(m, b)) break;
    own.splice(own.indexOf(n), 1);
  }
}

/** BuildTeamList 0x8061dc0 (fresh) 📖: новая команда — в **голову** списка (node.next = голова; 0x8061e60…0x8062ae0), поиск —
 *  с головы; погонщики/ламы, хозяева/ягуары, Кортес, герои, повышаемые (CanJoin), прочие — в
 *  случайную команду (⌊Rnd·команд⌋). */
function buildTeamList(ai: BattleAi, p: Province, own: AiNode[], ops: BattleOps, man: (i: number) => Man | null,
  refresh: () => void, ctx: SimContext): AiTeam[] {
  const teams: AiTeam[] = [];
  const newTeam = (n?: AiNode): AiTeam => { const t: AiTeam = { type: NO_TYPE, timer: 0, men: [] }; teams.unshift(t); if (n) teamAdd(t, n, man, ops); return t; };
  const take = (n: AiNode) => own.splice(own.indexOf(n), 1);
  const caste = (n: AiNode) => man(n.man)?.caste ?? -1;
  const masters = (lead: number, pet: number) => { // 0x8062100 / 0x8062400
    let made = 0;
    for (const n of [...own]) if (caste(n) === lead) { take(n); newTeam(n); made++; }
    let k = 0;
    for (const n of [...own]) {
      if (caste(n) !== pet) continue;
      take(n);
      if (!made) { ops.kill(man(n.man)!); refresh(); continue; } // нет хозяина — гибнут (Man_Die + Man_Vaporize)
      for (let tries = 0; tries <= teams.length; tries++, k++) { // круговой перебор с прошлого места ❓ (у оригинала — без обхода конца)
        const t = teams[k % teams.length], l = teamLeader(t, man);
        if (l && l.caste === lead) { teamAdd(t, n, man, ops); ops.addInferior(l, man(n.man)!); k++; break; }
      }
    }
  };
  masters(LAMADRIVER, LAMA);
  masters(MOJAGUAR, JAGUAR);
  for (const n of [...own]) if (caste(n) === CORTES) { take(n); newTeam(n); } // 0x8062700
  for (const n of [...own]) if (HEROES.has(caste(n))) { take(n); newTeam(n); } // 0x8062830
  for (const n of [...own]) { // 0x8062960
    const m = man(n.man);
    if (!m || ops.promoteCaste(m) === NONE) continue;
    take(n);
    const t = teams.find(x => canJoin(x, m, ai.forms, man, ops));
    if (t) teamAdd(t, n, man, ops); else newTeam(n);
  }
  for (const n of [...own]) { // 0x8062ae0 SortPriests
    take(n);
    if (!teams.length) newTeam();
    teamAdd(teams[rndScaled(ctx.rng, teams.length)], n, man, ops);
  }
  void p;
  return teams;
}

/** cTeam «сила» (0x8057720 / 0x805de70): Σ hp + st + att + def (текущие). */
const strength = (nodes: AiNode[], man: (i: number) => Man | null): number =>
  nodes.reduce((a, n) => { const m = man(n.man); return m ? a + m.cur[0] + m.cur[1] + m.cur[2] + m.cur[3] : a; }, 0) >>> 0;

/** CalculateGroups 0x8062f10 📖: защитник — по 4 команды, цель 0; нападающий (CalculateAttacks) — для каждого кластера i метки
 *  (здания 4, прочие кластеры 2, i — 1) и волна от точки входа; цель — первый кластер, до которого волна дошла («расстояния»
 *  в коде — нули, поэтому первый); команды до 4 или пока сила группы не превысит 150 % цели. */
function calculateGroups(ai: BattleAi, teams: AiTeam[], p: Province, ops: BattleOps, man: (i: number) => Man | null): void {
  let target: EnemyCluster | null = null;
  if (!ai.defender) {
    const entry = { x: ai.entry[0], y: ai.entry[1] };
    ops.clearMarks();
    markBuildings(p, ops);
    const pts = ai.clusters.map(e => {
      for (const o of ai.clusters) if (o !== e) markEnemy(o, MARK_OTHER, man, ops);
      markEnemy(e, MARK_TARGET, man, ops);
      return waveCenter(entry, ops);
    });
    const k = pts.findIndex(x => x !== null);
    target = k >= 0 ? ai.clusters[k] : null; // нет — «Couldn't find target for group», цель 0
  }
  while (teams.length) {
    const g: AiGroup = { type: ATTACK, target: 0, route: [], cur: -1, moveTimer: 0, moveTries: 0, teams: [] };
    ai.groups.push(g);
    for (let k = 0; k < TEAMS_PER_GROUP && teams.length; k++) {
      g.teams.push(teams.shift()!);
      if (target && Math.trunc((strength(target.men, man) * STRONGER_PCT) / PCT) < strength(g.teams.flatMap(t => t.men), man)) break;
    }
    g.target = target?.id ?? 0;
  }
}

/** Радиус группы (0x805a8e0): min(50, ⌊√(484·команд)⌋ >> 1) 📖 ✅ (3 команды → 19). */
export const groupRadius = (g: AiGroup): number => Math.min(RADIUS_MAX, Math.trunc(Math.sqrt(RADIUS_SQ * g.teams.length)) >> 1);

/** cAIGroup::Place 0x805a9e0 (тип 1) 📖: центр (защитник — особая клетка; нападающий без цели — точка входа, с целью —
 *  WaveToMark от точки входа), место команды — случайное из свободных в радиусе (1 Rnd), TeamPlace, таймер ⌊201·Rnd⌋. */
function place(ai: BattleAi, g: AiGroup, p: Province, sp: { x: number; y: number } | null, ops: BattleOps,
  man: (i: number) => Man | null, refresh: () => void, ctx: SimContext): void {
  const R = groupRadius(g);
  const entry = { x: ai.entry[0], y: ai.entry[1] };
  for (const t of [...g.teams]) {
    // волна — на каждую команду (метки те же — тот же ответ); не дошла — (−1, −1) → клетка (−3 + 1, −3) у оригинала ❓ (порт: точка входа)
    const c = ai.defender ? (sp ?? { x: 0, y: 0 }) : g.target ? waveCenter(entry, ops) ?? entry : entry;
    const P = ops.placesWithin(c, R, 1, true);
    const cell = P.length ? P[rndScaled(ctx.rng, P.length)] : c;
    teamPlace(ai, t, cell, ops, man, refresh);
    t.timer = rndScaled(ctx.rng, TIMER_SPAN);
  }
  void p;
}

/** TeamPlace 0x80560d0 📖: командир — в клетку, остальные — по свободным клеткам (FUN_08151160, need = |T|, mode 1) по
 *  порядку; затем Refresh (повышение и строй). */
function teamPlace(ai: BattleAi, t: AiTeam, cell: { x: number; y: number }, ops: BattleOps, man: (i: number) => Man | null, refresh: () => void): void {
  const l = teamLeader(t, man);
  if (l) ops.placeAt(l, cell);
  const F = ops.freePlaces(cell, t.men.length, 1, false);
  for (const n of t.men) {
    const m = man(n.man);
    if (!m || m === l) continue;
    ops.placeAt(m, F.length ? F.shift()! : null);
  }
  refreshTeam(t, ai.aiTribe, ai.forms, i => { const m = man(i); if (m) return m; refresh(); return man(i); }, ops);
  refresh();
}

