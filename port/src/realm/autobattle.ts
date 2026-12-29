// Автобой Prophecy (вариант A, autobattle.md) 📖, построчно по readable/cProvince.c и objdump:
//   Province_BattleTurn 0x81ea290 — один ход; Province_EmulatedBattle 0x81eb450 — кнопка Emulate (ходы до исчезновения
//   бойцов одной стороны); Province_EmulatedEscape 0x81eb0f0 — кнопка Escape (один ход, бегство отрядом Realm);
//   Province_StrongestEnemyTribe 0x81eafa0; FUN_081eaf10 (одиночные ягуары гибнут); FUN_081e9f00 (люди племени → отряд).
// Константы автобоя — в .data (0x84c81fc…0x84c8218), не в selap.txt (autobattle.md «Параметры»): AB ниже.
// Удар: `пул < rnd(1…200) ? пул : rnd(1…200)` — ДВА вызова Rnd (макрос min с повторным вычислением): второй удар может быть
// больше пула — пул (без знака) переходит через 0, следующий удар «лечит» цель на остаток и обнуляет пул (32 бита, как в коде).

import { HP_ALIVE_FLAG, IS_LEADER_CASTE, clearPlaces, recalcStats, rndScaled, specialCell, type GameState, type Man, type ManList, type Province, type SimContext } from '../core/index.ts';
import { isFighter, isHighPriest, isPriestLike, C } from './castes.ts';
import { alive, CMD, newCmd, newUnit } from './model.ts';
import { NEUTRAL } from './route.ts';
import { changeOwner, leaveBuildingClosed, transferTribeFlag } from './province.ts';
import { emuOf, park, takeIntoUnit, type RealmCtx } from './units.ts';
import { TRIBE_ITEMS } from './diplomacy.ts';

/** Константы автобоя (.data, имена ❓ по месту чтения — names/globals.combat.tsv) 📖. */
export const AB = {
  ENEMY_PERCENT: 100, // число: .data 0x84c81fc AUTOBATTLE_ENEMY_PERCENT (не selap; autobattle.md)
  ESCAPE_PERCENT: 100, // число: .data 0x84c8200 AUTOBATTLE_ESCAPE_PERCENT
  EMULATE_PERCENT: 100, // число: .data 0x84c8204 AUTOBATTLE_EMULATE_PERCENT
  MAX_HIT: 200, // число: .data 0x84c8208 AUTOBATTLE_MAX_HIT
  PRIEST_MANA: 20, // число: .data 0x84c820c AUTOBATTLE_PRIEST_MANA
  PRIEST_POWER: 120, // число: .data 0x84c8210 AUTOBATTLE_PRIEST_POWER
  HIGHPRIEST_MANA: 40, // число: .data 0x84c8214 AUTOBATTLE_HIGHPRIEST_MANA
  HIGHPRIEST_POWER: 300, // число: .data 0x84c8218 AUTOBATTLE_HIGHPRIEST_POWER
} as const;

const TRIBES = 11; // число: списков людей в провинции (племена 0…10)
const NO_SPHERE = 5; // число: cMan+0x1b8 == 5 — не жрец
const PCT = 100; // число: проценты
const DEF_LIMIT = 0x65; // число: «средняя DEF < 0x65» (101) — иначе пул 0
const NONE = 11; // число: Province_StrongestEnemyTribe — «нет» (0xb)
const MAX_UNIT_MEN = 500; // число: FUN_081e9f00 0x81e9f00 «500 < живых» — лишние гибнут (не selap; этап 108)
const u32 = (x: number): number => x >>> 0;
const i32 = (x: number): number => x | 0;

/** Итог хода (для журнала: «Before…/After… Player : %d Enemy : %d»). */
export interface TurnLog { before: [number, number]; after: [number, number]; poolP: number; poolE: number; manaSpent: number[] }

/** Бойцы провинции по сторонам в порядке оригинала: племена 0…10 кроме 9; у каждого отряда члены, затем лидер; одиночки. */
export function sides(p: Province, player: number): { P: Man[]; E: Man[] } {
  const P: Man[] = [], E: Man[] = [];
  for (let t = 0; t < TRIBES; t++) {
    if (t === TRIBE_ITEMS) continue;
    const l = p.men[t];
    if (!l) continue;
    const put = (m: Man) => { if (alive(m) && isFighter(m)) (t === player ? P : E).push(m); };
    for (const g of l.groups) { for (const m of g.members) put(m); put(g.leader); }
    for (const m of l.singles) put(m);
  }
  return { P, E };
}

/** Man_AddHP 0x80988c0 в 32 битах: HP += d, в [0, max]; 0 — Man_RecalcStats → смерть FUN_080974d0 (Man_Die: предметы падают
 *  cMitemObj, ГСЧ) — в открытой провинции через модуль боя (`die`, SpellBody.die) ✅ lose-spain этапа 28 (после бегства из 25
 *  два предмета героя на земле — этап 41); без него — сразу призрак ❓ (dieIn). */
type Die = (m: Man) => void;
function addHp32(m: Man, d: number, die: Die): void {
  if (!alive(m)) return;
  let hp = i32(m.cur[0] + d);
  if (m.max[0] < hp) hp = m.max[0];
  if (hp < 0) hp = 0;
  m.cur[0] = hp;
  if (hp !== 0) return;
  aliveBit(m); // Man_RecalcStats 0x8093c30 — до смерти ✅ этап 108
  die(m);
}
/** Конец Man_RecalcStats 0x80937f0: бит «жив» +0x1a0 — по HP 📖 ✅ этап 108. Man_Die сам бит не трогает: у убитого без пересчёта
 *  (одиночка и командир выбраковки, одиночный ягуар) он остаётся. */
const aliveBit = (m: Man): void => { m.unk1a0 = (m.cur[0] > 0 ? m.unk1a0 | HP_ALIVE_FLAG : m.unk1a0 & ~HP_ALIVE_FLAG) >>> 0; };
const DOING_GHOST = 10; // число: cMan+0x11c призрак
/** Смерть в открытой провинции (игрок внутри: кнопки Emulate/Escape) — Man_Die модуля боя; закрытая/без боя — призрак, а бывший в
 *  постройке выходит из неё (Man_Vaporize 0x80989c0 → cProvince::vslot36) 📖 (этап 95). */
function dieIn(s: GameState, p: Province, ctx: SimContext): Die {
  const closed = (m: Man): void => { m.doing = DOING_GHOST; if (m.building) leaveBuildingClosed(p, m); };
  const i = s.save.game.realm.provinces.items.indexOf(p);
  if (s.screen.kind !== 'province' || s.screen.province !== i) return closed;
  const body = ctx.spellBody?.(s, i);
  return body ? m => body.die(m) : closed;
}

/** Удары пулом по стороне `t` (цикл Province_BattleTurn): случайная цель, удар = min-макрос (два Rnd), не больше HP. */
function strike(ctx: SimContext, pool: number, t: Man[], die: Die): void {
  while (pool !== 0 && t.length !== 0) {
    const target = t[rndScaled(ctx.rng, t.length)];
    let hit: number;
    if (i32(pool) < rndScaled(ctx.rng, AB.MAX_HIT, 1)) hit = pool;
    else hit = rndScaled(ctx.rng, AB.MAX_HIT, 1);
    const hp = target.cur[0];
    if (i32(hp) < i32(hit)) hit = hp < 0 ? 0 : hp;
    addHp32(target, -i32(hit), die);
    if (!alive(target)) t.splice(t.indexOf(target), 1);
    pool = u32(pool - hit);
  }
}

/** Province_BattleTurn(prov, p%) — один ход 📖. */
export function battleTurn(s: GameState, p: Province, pct: number, ctx: SimContext): TurnLog {
  const player = s.save.game.playerTribe, tribe = s.save.game.tribes[player];
  const { P, E } = sides(p, player);
  const manaSpent = [0, 0, 0, 0, 0];
  let attP = 0, defP = 0, attE = 0, defE = 0;
  for (const m of P) {
    defP = u32(defP + Math.max(0, m.cur[3]));
    if (m.sphere === NO_SPHERE) { attP = u32(attP + Math.max(0, m.cur[2])); continue; }
    const mana = tribe.mana[m.sphere] >>> 0;
    if (mana === 0) continue;
    const high = isHighPriest(m);
    const cost = Math.min(mana, high ? AB.HIGHPRIEST_MANA : AB.PRIEST_MANA);
    tribe.mana[m.sphere] = mana - cost; // Tribe_SpendMana: хватает всегда (cost ≤ mana)
    manaSpent[m.sphere] += cost;
    attP = u32(attP + (high ? AB.HIGHPRIEST_POWER : AB.PRIEST_POWER));
  }
  for (const m of E) {
    defE = u32(defE + Math.max(0, m.cur[3]));
    if (!isPriestLike(m)) attE = u32(attE + Math.max(0, m.cur[2]));
    else attE = u32(attE + (isHighPriest(m) ? AB.HIGHPRIEST_POWER : AB.PRIEST_POWER));
  }
  let poolP = attP;
  if (defE !== 0) { const avg = Math.trunc(defE / E.length); poolP = avg < DEF_LIMIT ? Math.trunc(u32((PCT - avg) * attP) / PCT) : 0; }
  poolP = Math.trunc(u32(pct * poolP) / PCT);
  let poolE = attE;
  if (defP !== 0) { const avg = Math.trunc(defP / P.length); poolE = avg < DEF_LIMIT ? Math.trunc(u32((PCT - avg) * attE) / PCT) : 0; }
  poolE = Math.trunc(u32(Math.trunc(u32(poolE * AB.ENEMY_PERCENT) / PCT) * pct) / PCT);
  const before: [number, number] = [P.length, E.length];
  ctx.emit({ type: 'battleTurn', phase: 'before', player: P.length, enemy: E.length });
  const die = dieIn(s, p, ctx);
  strike(ctx, poolP, E, die);
  strike(ctx, poolE, P, die);
  ctx.emit({ type: 'battleTurn', phase: 'after', player: P.length, enemy: E.length });
  return { before, after: [P.length, E.length], poolP, poolE, manaSpent };
}

/** Живые бойцы племени — только лидеры и одиночки (проверки EmulatedBattle и StrongestEnemyTribe) 📖. */
function fightersTop(p: Province, t: number): number {
  const l = p.men[t];
  if (!l) return 0;
  let n = 0;
  for (const g of l.groups) if (isFighter(g.leader) && alive(g.leader)) n++;
  for (const m of l.singles) if (isFighter(m) && alive(m)) n++;
  return n;
}

/** Province_StrongestEnemyTribe 0x81eafa0: племя (не игрок, не 9) с наибольшим числом живых бойцов; нет — 11 📖. */
export function strongestEnemy(p: Province, player: number): number {
  let best = NONE, n = 0;
  for (let t = 0; t < TRIBES; t++) {
    if (t === player || t === TRIBE_ITEMS) continue;
    const k = fightersTop(p, t);
    if (n < k) { best = t; n = k; }
  }
  return best;
}

/** FUN_081eaf10: одиночные ягуары (каста 2) всех племён гибнут — Man_Die 📖. */
function killLoneJaguars(s: GameState, p: Province, ctx: SimContext): void {
  const die = dieIn(s, p, ctx);
  for (const l of p.men) for (const m of [...l.singles]) if (alive(m) && m.casteField === C.jaguar) { m.cur[0] = 0; die(m); }
}

/** FUN_08147e70 — живых в списке: живой лидер и его живые члены, живые одиночки (члены мёртвого лидера не считаются) 📖. */
export function liveMen(l: ManList): number {
  let n = 0;
  for (const g of l.groups) if (alive(g.leader)) { n++; for (const m of g.members) if (alive(m)) n++; }
  for (const m of l.singles) if (alive(m)) n++;
  return n;
}

/** Кто гибнет при k-м броске FUN_081e9f00 📖: командиры отряда по порядку — сначала живые подчинённые, потом сам командир
 *  (мёртвый командир пропускается вместе с подчинёнными), затем живые одиночки; не дошли (k = n) — первый живой одиночка, нет —
 *  первый живой командир. */
export function pickExtra(l: ManList, k: number): Man | null {
  for (const g of l.groups) {
    if (!alive(g.leader)) continue;
    for (const m of [...g.members, g.leader]) if (alive(m) && k-- === 0) return m;
  }
  for (const m of l.singles) if (alive(m) && k-- === 0) return m;
  return l.singles.find(alive) ?? l.groups.find(g => alive(g.leader))?.leader ?? null;
}

/** Man_Die 0x8098980 → FUN_080974d0 человеку отряда Realm (провинции нет, +0xc4 = 0) 📖 ✅ этап 108: предметы пропадают
 *  (FUN_080a8530, на землю не падают); подчинённый — в конец одиночек отряда (FUN_080a7870); у командира — все подчинённые, с
 *  головы, с пересчётом без процентов командира; призрак (Man_Vaporize), у верховного жреца — флаг племени := 0. Из учёта отряда
 *  (едоки) не выходит, тело остаётся в списке. */
export function dieInUnit(rc: RealmCtx, l: ManList, m: Man): void {
  const tribes = rc.s.save.game.tribes;
  m.cur[0] = 0;
  m.items = [];
  const leave = (leader: Man, members: Man[], x: Man): void => {
    clearPlaces(leader, x);
    members.splice(members.indexOf(x), 1);
    l.singles.push(x);
    recalcStats(x, tribes[x.tribe].unkRect, rc.params);
    aliveBit(x);
    if (x !== m && !alive(x) && x.doing !== DOING_GHOST) dieInUnit(rc, l, x); // пересчёт обнулил HP — FUN_080974d0
  };
  const g = l.groups.find(x => x.leader === m || x.members.includes(m));
  if (g) { if (IS_LEADER_CASTE[m.caste]) while (g.members.length) leave(m, g.members, g.members[0]); else leave(g.leader, g.members, m); }
  m.doing = DOING_GHOST;
  if (isHighPriest(m)) tribes[m.tribe].hasHighPriest[m.sphere] = 0;
}

/** Ветка «500 < живых» FUN_081e9f00 📖 ✅ этап 108: n — живые, посчитанные один раз; пока n > 500 — один Rnd·n на человека,
 *  выбранный гибнет, n − 1 (без пересчёта живых). */
export function cullUnit(rc: RealmCtx, l: ManList): void {
  for (let n = liveMen(l); n > MAX_UNIT_MEN; n--) {
    const m = pickExtra(l, rndScaled(rc.ctx.rng, n));
    if (m) dieInUnit(rc, l, m);
  }
}

/** FUN_081e9f00: все люди племени провинции (и мёртвые) → новый отряд (cUCMDWait), отряд — в коллекцию мира; живых нет — null;
 *  живых больше 500 — лишние гибнут (cullUnit). */
function menToUnit(rc: RealmCtx, p: Province, tribe: number) {
  const l = p.men[tribe];
  if (liveMen(l) === 0) return null; // FUN_08147e70 — живых нет: отряда нет (✅ эталон Е2); есть — уходят все, и мёртвые (А4)
  const u = newUnit(tribe, newCmd(CMD.wait, -1));
  rc.s.save.game.realm.realmUnits.items.push(u);
  const emu = emuOf(rc, rc.s.save.game.realm.provinces.items.indexOf(p));
  while (l.groups.length) takeIntoUnit(u, p, l, l.groups[0].leader, rc.params, emu);
  while (l.singles.length) takeIntoUnit(u, p, l, l.singles[0], rc.params, emu);
  cullUnit(rc, u.men);
  return u;
}

/** Province_EmulatedBattle 0x81eb450 — кнопка Emulate 📖. Возвращает число ходов. */
export function emulatedBattle(rc: RealmCtx, prov: number): number {
  const s = rc.s, g = s.save.game, p = g.realm.provinces.items[prov], player = g.playerTribe;
  let turns = 0, mine = false, theirs = false;
  do {
    battleTurn(s, p, AB.EMULATE_PERCENT, rc.ctx);
    turns++;
    mine = false; theirs = false;
    for (let t = 0; t < TRIBES; t++) {
      if (t === TRIBE_ITEMS || !fightersTop(p, t)) continue;
      if (t === player) mine = true; else theirs = true;
    }
  } while (mine && theirs);
  killLoneJaguars(s, p, rc.ctx);
  if (mine && !theirs) {
    // Province_TransferTribe(…, 1) и Province_ChangeOwner(…, 1) — с понижением «до упора» (0x81eb329/0x81eb348) 📖 этап 41;
    // ✅ этап 51 e-win / e-lose (Emulate из окна выхода — провинция открыта: не-бойцы побеждённого — рабы, лама — лама)
    for (let t = 0; t < TRIBE_ITEMS; t++) if (t !== player) transferTribeFlag(s, prov, t, player, rc.ctx, CHAIN);
    changeOwner(s, prov, player, rc.ctx, rc.dirty, CHAIN);
  } else if (!mine && theirs) {
    let w = strongestEnemy(p, player);
    if (w === NONE) w = NEUTRAL;
    transferTribeFlag(s, prov, player, w, rc.ctx, CHAIN);
    changeOwner(s, prov, w, rc.ctx, rc.dirty, CHAIN);
  }
  // особая клетка карты есть (тайл 0x2aa/0x299) — люди игрока остаются «без места»; нет — уходят отрядом в город провинции.
  const t = rc.ctx.terrain?.(prov);
  if (t === undefined || t === null || specialCell(t)) {
    for (const m of menOfTribe(p, player)) { m.building = 0; m.voidPosReason = 0; m.unk100 = 0; m.x = VOID; m.y = VOID; }
  } else {
    const u = menToUnit(rc, p, player);
    if (u) park(rc, p.town, u);
  }
  endFlag(s, prov, rc.ctx); // +0x40aad := 1 (конец Province_EmulatedBattle)
  rc.ctx.emit({ type: 'autobattle', province: prov, kind: 'emulate', turns, won: mine && !theirs });
  return turns;
}
const CHAIN = true; // TransferTribe / ChangeOwner автобоя — с флагом 1 (Province_EmulatedBattle / Province_EmulatedEscape) 📖
const VOID = 0xffff; // число: клетка «без места» (Man_SetPos(−1, −1) → u16)
function menOfTribe(p: Province, t: number): Man[] {
  const a: Man[] = [];
  for (const g of p.men[t].groups) a.push(g.leader, ...g.members);
  return [...a, ...p.men[t].singles];
}

/** Province_EmulatedEscape 0x81eb0f0 — кнопка Escape 📖: один ход (кроме случая «отрядов нет, одиночки — только разведчики»);
 *  ягуары-одиночки гибнут; все люди игрока — отряд Realm в городе провинции; случайный соседний город игрока по дорогам —
 *  туда (GoTown + Wait); провинция — сильнейшему врагу (если есть). */
export function emulatedEscape(rc: RealmCtx, prov: number): void {
  const s = rc.s, g = s.save.game, realm = g.realm, p = realm.provinces.items[prov], player = g.playerTribe;
  const l = p.men[player];
  const onlySpies = l.groups.length === 0 && l.singles.every(m => !alive(m) || m.casteField === C.spy);
  if (!onlySpies) battleTurn(s, p, AB.ESCAPE_PERCENT, rc.ctx);
  killLoneJaguars(s, p, rc.ctx);
  const u = menToUnit(rc, p, player);
  if (u) {
    park(rc, p.town, u);
    let k = 0, dest = -1;
    for (let pass = 0; pass < PASSES; pass++) { // число: два прохода (local_1a < 2)
      for (const r of realm.roads.items) {
        const a = realm.crosses.items[r.fields[0]].province, b = realm.crosses.items[r.fields[2]].province;
        if (a !== prov && b !== prov) continue;
        const other = b !== prov ? b : a !== prov ? a : -1;
        if (other >= 0 && realm.provinces.items[other].owner === player) {
          if (pass === 0) k++;
          else if (k === 0) dest = other;
          else k--;
        }
        if (dest >= 0) break;
      }
      if (pass === 0 && k !== 0) k = rndScaled(rc.ctx.rng, k) & BYTE;
    }
    if (dest >= 0) {
      u.cmds.items = [newCmd(CMD.goTown, realm.provinces.items[dest].town), newCmd(CMD.wait, -1)];
      u.currentCmd = 0;
    }
  }
  const w = strongestEnemy(p, player);
  if (w !== NONE) { transferTribeFlag(s, prov, player, w, rc.ctx, CHAIN); changeOwner(s, prov, w, rc.ctx, rc.dirty, CHAIN); } // флаг 1 (0x81eb1f0…) 📖
  endFlag(s, prov, rc.ctx); // +0x40aad := 1 (конец Province_EmulatedEscape)
  rc.ctx.emit({ type: 'autobattle', province: prov, kind: 'escape', turns: onlySpies ? 0 : 1, won: false, unit: u ? realm.realmUnits.items.indexOf(u) : -1 });
}

/** Конец Province_EmulatedBattle / Province_EmulatedEscape: +0x40aad := 1 📖 — открытая провинция (игрок внутри: кнопки окна выхода)
 *  выходит в Realm после следующего кадра (модуль боя, шов BattleOps.endFlag); бой ещё идёт — окно итогов сразу («Show battlestat,
 *  becouse you not waited for visualization.» ✅ журнал эталона e-lose / e-win). До этапа 51 провинция жила до конца боя (50 кадров
 *  без врагов), и бойцы победителя добивали бывших не-бойцов побеждённого (e2e e-lose: 6 рабов вместо 7). Закрытая — флаг не нужен. */
function endFlag(s: GameState, prov: number, ctx: SimContext): void {
  if (s.screen.kind !== 'province' || s.screen.province !== prov) return;
  ctx.battleOps?.(s, prov)?.endFlag?.();
}
const BYTE = 0xff; // число: local_19 — байт
const PASSES = 2; // число: проходов по дорогам в Province_EmulatedEscape (подсчёт, выбор)
