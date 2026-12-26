// Армия-число ↔ люди (ai.md §7) 📖: cEmpireAI::ArmyToMen 0x80519f0, SpawnArmy 0x8051e70, ArmyToUnit 0x8051fb0,
// MenToArmy 0x80520c0, StoreHeroes 0x8052200, PlaceWorkers 0x8051000.
//
// Порядок людей в списках (нужен автобою этапа 10, Е1/Е2): FUN_08147b60 добавляет в КОНЕЦ — лидерская каста
// (IS_LEADER_CASTE) в отряды, прочие в одиночки. ArmyToMen складывает созданных во временный список по порядку создания
// (жадный выбор касты), за ними — пришедших героев (в отряды); SpawnArmy переносит в провинцию сначала все отряды
// временного списка, потом всех одиночек (FUN_081d7c50 → FUN_08147b60, в конец списков племени); ArmyToUnit — так же в
// отряд Realm (+0x5c). Т. е. в провинции у племени ИИ: отряды += [созданные лидеры…, герои…], одиночки += [созданные
// не-лидеры в порядке создания].
//
// Новый человек — cMan::cMan + конструктор касты + Man_RecalcStats (FUN_081beb10 → FUN_08095690), те же правила, что
// createMan экономики (src/economy/men.ts; модуль ИИ её не импортирует — граница модулей; совпадение проверяет тест).

import {
  CASTE_PROPS, CASTES, IS_LEADER_CASTE, MAX_XP, SPHERES, STAT_CAP, BUILDING_TYPES, extAdd, extFromInt, extMul, extTrunc,
  extFromRational, extFromDouble, extSub, manExtraOf, menOf, rnd, rndScaled,
  type Building, type EmpireAI, type Ext, type GameState, type Man, type ManList, type ParamKey, type Params, type Province,
  type RealmUnit, type SimContext,
} from '../core/index.ts';
import { armyCap, isMissionLocked, ownIndices, ANY_TRIBE, type MissionAllows } from './provinces.ts';
import type { AiDescr } from './descr.ts';
import { addToSlots } from '../core/index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
export const SLAVE = caste('Slave');
const LAMA = caste('Lama'), JAGUAR = caste('Jaguar'), TRADER = caste('Trader'), COMM1 = caste('Comm1');
const SWORDSMAN = caste('Swordsman');
const NO_CASTE = CASTES.length; // 0x2a — «нет касты»
const NO_SPHERE = SPHERES; // число: сфера 5 — «нет» (+0x1b8)
const PCT = 100; // число: проценты
const HP = 0, ST = 1, ATT = 2, DEF = 3, STATS = 4; // число: индексы характеристик HP, ST, ATT, DEF
const NO_POS = 0xffff; // число: «нет места» x = y = 0xffff (Man_SetPos(−1, −1))
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan+0x11c — умирает, призрак

/** Жив (HP > 0, действие ≠ 2, ≠ 10). */
export const alive = (m: Man): boolean => m.cur[HP] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;
/** vslot2 «боец» (+0x10) по классам cMan_* (как FIGHTERS Realm и FIGHTER экономики) 📖. */
const FIGHTERS: ReadonlySet<number> = new Set([0, 1, 2, 3, 4, 6, 10, 13, 16, 17, 18, 21, 22, 23, 24, 26, 27, 29, 31, 33, 34, 35, 36, 37, 38, 39, 40]); // число: касты с vslot2 = 1
/** FUN_080aacb0: 1, если жив и боец. */
export const fighter = (m: Man): number => (alive(m) && FIGHTERS.has(m.casteField) ? 1 : 0);
/** vslot 0xb0 = 8 «герой»: Cortes, Swordsman_Hero, Spearman_Hero, Archer_Hero (cMan_*::vslot42) 📖. */
const HEROES: ReadonlySet<number> = new Set(['Cortes', 'Swordsman_Hero', 'Spearman_Hero', 'Archer_Hero'].map(caste));
export const isHero = (m: Man): boolean => HEROES.has(m.casteField);

// ------------------------------------------------------------------ новый человек (как createMan экономики)

const POISON_IMMUNE: ReadonlySet<number> = new Set([3, 4, 13, 16, 31, 33, 34, 35, 38, 39, 40]); // число: касты (конструкторы: poisonImmune = 1)
const FIXED_DIR: ReadonlySet<number> = new Set([3, 4]); // число: касты Shadow, Stonewarrior — dir := 4
const FIXED_DIR_VALUE = 4; // число: dir := 4 (cMan_Shadow/cMan_Stonewarrior)
const DIRS = 8; // число: направлений, «8.0·Rnd» в cMan::cMan
const FOOD_MAX = 250; // число: FOOD_MAX — глобальная .data 0x84c862d (не selap; food.md)
const HP_ALIVE_FLAG = 0x10000; // число: +0x1a0 бит «hp > 0» (0x8093c30)
const PATROL_BYTES = 18, UNK1FE_BYTES = 8, UNK1BE = 8, BYTE_FF = 0xff; // число: размеры полей сейва cMan
const RESOURCES_CARGO = 7; // число: 7 × u16 cargo (+0xb4)

/** Man_RecalcStats 0x80937f0 (как recalcStats экономики) 📖. */
export function recalcStats(m: Man, quality: readonly number[], params: Params, leadPct: readonly number[] = [PCT, PCT, PCT, PCT]): void {
  const props = CASTE_PROPS[m.casteField];
  if (!props) return;
  const old = { cur: m.cur.slice(), max: m.max.slice() };
  for (let i = 0; i < STATS; i++) {
    const a = Math.trunc((props.novice[i] * quality[i]) / PCT) + Math.trunc(((props.veteran[i] - props.novice[i]) * m.xp) / MAX_XP);
    m.max[i] = Math.min(Math.trunc((a * leadPct[i]) / PCT) + (m.bonus[i] | 0), STAT_CAP[i]);
  }
  for (const i of [HP, ST]) {
    const v = old.max[i] ? Math.trunc((m.max[i] * old.cur[i]) / old.max[i]) : m.max[i];
    m.cur[i] = Math.max(0, Math.min(v, m.max[i]));
  }
  const byStamina = (mx: number, k: number) => (m.max[ST] === 0 ? mx
    : Math.trunc((mx * k) / PCT) + Math.trunc(Math.trunc(((PCT - k) * mx * m.cur[ST]) / m.max[ST]) / PCT));
  m.cur[ATT] = byStamina(m.max[ATT], params.ST_ATTACK_PERCENT);
  m.cur[DEF] = byStamina(m.max[DEF], params.ST_DEFENSE_PERCENT);
}

/** Номера людей (manByIndex): первый свободный с 1 (cMan::cMan 0x8093df0). Занятые — провинции, точки входа, отряды, ИИ. */
export function indexAllocator(s: GameState): () => number {
  const used = new Set<number>();
  const add = (l: ManList) => { for (const m of menOf(l)) used.add(m.index); };
  for (const p of s.save.game.realm.provinces.items) { p.men.forEach(add); for (const e of p.enterPositions) add(e.men); }
  for (const u of s.save.game.realm.realmUnits.items) add(u.men);
  for (const a of s.save.game.empireAI) if (a) add(a.men);
  let i = 1;
  return () => { while (used.has(i)) i++; used.add(i); return i; };
}

/** FUN_081beb10(каста, племя): cMan::cMan (два Rnd: направление ⌊8·Rnd⌋, сытость ⌊Rnd·(FOOD_MAX − S + 1) + S⌋) +
 *  конструктор класса + Man_RecalcStats; без места (x = y = 0xffff), ни в какой список не входит 📖. */
export function newMan(s: GameState, c: number, tribe: number, index: number, ctx: SimContext): Man {
  const props = CASTE_PROPS[c];
  if (!props) throw new Error(`ИИ: касты ${c} нет (CreateMan : Unknown caste)`);
  const P = ctx.params;
  const dir = Number(extTrunc(extMul(rnd(ctx.rng), extFromInt(DIRS))));
  const low = FOOD_MAX - Math.max(P.CORNSTRENGTH, P.MEATSTRENGTH);
  const food = Number(extTrunc(extAdd(extMul(rnd(ctx.rng), extFromInt(FOOD_MAX - low + 1)), extFromInt(low))));
  const extra = manExtraOf(c);
  const leader = extra === 'leader' || extra === 'hero';
  const m: Man = {
    caste: c, voidPosReason: 0, unk100: 0, patrol: new Array<number>(PATROL_BYTES).fill(0), index,
    sphere: props.sphere, bonus: [0, 0, 0, 0], leadPct: leader ? [PCT, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION,
      P.DEFENSE_MUL_IN_FORMATION] : [PCT, PCT, PCT, PCT],
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, food, visionBase: props.vision, unk87: 0,
    magicRes: new Array<number>(SPHERES).fill(props.resist), meleeRes: 0, missileRes: 0, tribe, unk1a0: 1 << tribe,
    casteField: c, unkB1: 0, dir: FIXED_DIR.has(c) ? FIXED_DIR_VALUE : dir, doing: 0,
    cargo: new Array<number>(RESOURCES_CARGO).fill(0), items: [], unkDa: 1, unkDc: 1, poisoned: 0,
    poisonImmune: POISON_IMMUNE.has(c) ? 1 : 0, building: 0, x: NO_POS, y: NO_POS, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: new Array<number>(UNK1BE).fill(0), unk28: 0, unk1fe: new Array<number>(UNK1FE_BYTES).fill(BYTE_FF), grids: null,
  };
  if (extra === 'worker' || extra === 'priest') m.workBuilding = 0; // жрецы — тоже cWorker (isWorkerCaste, этап 76) 📖
  if (extra === 'priest') m.isHighPriest = 0;
  if (leader) m.formationLeading = 1;
  if (extra === 'hero') m.heroId = c === COMM1 ? SWORDSMAN : 0;
  if (extra === 'mitem') m.mitem = { unk: 0, item: null };
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], P);
  if (m.cur[HP] > 0) m.unk1a0 |= HP_ALIVE_FLAG;
  return m;
}

/** FUN_08147b60: в конец списка — лидерская каста в отряды, прочие в одиночки. */
export function addToList(l: ManList, m: Man, members: Man[] = []): void {
  if (IS_LEADER_CASTE[m.casteField]) l.groups.push({ leader: m, members }); else l.singles.push(m);
}

/** Man_Die 0x8098980 в закрытой провинции: HP = 0; члены отряда выходят из него (FUN_080a7870: в конец одиночек, пересчёт
 *  без командира); человек — призрак (Man_Vaporize, т. к. провинция не в реальном режиме) 📖. Призрак в порте сразу
 *  удаляется из списка: после шага 0 в провинциях ИИ людей нет ✅ (save00, t03.tsg); после визита игрока эталон ещё держит
 *  мёртвых в списке (after.tsg Е1: 205 с HP 0) и убирает их, когда нет ссылок — когда именно, не снято ❓. */
function manDie(s: GameState, l: ManList, m: Man, params: Params): void {
  const g = l.groups.find(x => x.leader === m);
  if (g) {
    for (const x of g.members) { l.singles.push(x); recalcStats(x, s.save.game.tribes[x.tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], params); }
    g.members = [];
  }
  m.cur[HP] = 0;
  m.doing = DOING_GHOST;
}
const dropGhosts = (l: ManList): void => {
  l.groups = l.groups.filter(g => g.leader.doing !== DOING_GHOST);
  l.singles = l.singles.filter(m => m.doing !== DOING_GHOST);
};

// ------------------------------------------------------------------ армия → люди

/** Пирамиды 2-го уровня (vslot45 = 1) и их сфера (vslot49): Pyramc2 Sun 0, Pyramd2 Moon 1, Pyrame2 Star 2, Pyramb2
 *  Nature 3, Pyrama2 Soul 4 📖 (cBld_Pyram*2::vslot45/49). */
const PYRAMID_SPHERE: ReadonlyMap<number, number> = new Map([
  ['Pyramc2', 0], ['Pyramd2', 1], ['Pyrame2', 2], ['Pyramb2', 3], ['Pyrama2', 4], // число: сфера (vslot49)
].map(([n, sp]) => [BUILDING_TYPES.indexOf(n as string), sp as number]));
const ODDS = 101; // число: «101.0·Rnd» — процент 0…100 (ArmyToMen)
const POS_HIGH = 0xf0; // число: «posFlags & 0xf0» (Man_SetPos)
const XP_DIV = 3; // число: «MAX_XP / 3» — опыт новых солдат ИИ (ArmyToMen)

/** Значение x87 extended → double (fstpl: к ближайшему чётному). */
function toDouble(x: Ext): number {
  const DROP = 11n, HALF = 1n << 10n; // число: 64 − 53 бита мантиссы, половина младшего разряда double
  if (!x.m) return 0;
  let m = x.m >> DROP;
  const r = x.m & ((1n << DROP) - 1n);
  if (r > HALF || (r === HALF && (m & 1n))) m++;
  return (x.neg ? -1 : 1) * Number(m) * Math.pow(2, x.e + Number(DROP)); // число: основание 2
}

/** Жадный выбор касты (цикл в ArmyToMen): для каждой касты с весом ≠ 0 — Σвес·(создано+1)/вес (fildll, fmulp, fdivrp
 *  в 80 битах), сравнение fcoml с прошлым минимумом, сохранённым как double; строго меньше — новый минимум (первая при
 *  равенстве). Нет касты — 42 📖 (objdump 0x8051bef…0x8051c2f). */
export function pickCaste(weights: readonly number[], created: readonly number[]): number {
  let total = 0;
  for (const w of weights) total = (total + w) >>> 0;
  let best = NO_CASTE, bestD = 0;
  for (let k = 0; k < NO_CASTE; k++) {
    const w = weights[k] >>> 0;
    if (!w) continue;
    const v = extFromRational(false, BigInt(total) * BigInt(created[k] + 1), BigInt(w));
    if (best === NO_CASTE || extSub(v, extFromDouble(bestD)).neg) { best = k; bestD = toDouble(v); }
  }
  return best;
}

/** cEmpireAI::ArmyToMen(список, n): доля p = min(100, n·100/Σармий своих провинций) (Σ = 0 → 100); сферы, где у ИИ есть
 *  пирамида 2-го уровня, — каждая остаётся с шансом p % (p < ⌊Rnd·101⌋ — снять; 5 Rnd всегда); пока n ≠ 0: каста —
 *  pickCaste, человек FUN_081beb10 в конец списка, место (−1, −1), n −= «боец», создано[каста]++, опыт ⌊Rnd·(MAX_XP/3 + 1)⌋
 *  (без пересчёта характеристик), первый жрец отмеченной сферы — верховный (vslot34: poisonImmune = 1, isHighPriest = 1);
 *  затем герои из запаса (+0x50): каждый с шансом p % (⌊101·Rnd⌋ ≤ p) — в конец отрядов списка, место (−1, −1) 📖. */
export function armyToMen(s: GameState, ai: EmpireAI, d: AiDescr, list: ManList, n: number, ctx: SimContext): Man[] {
  const realm = s.save.game.realm;
  const own = ownIndices(ai, realm);
  let sum = 0;
  for (const i of own) sum = (sum + ai.provinces[i].army) >>> 0;
  const share = sum === 0 ? PCT : Math.min(PCT, Math.floor((Math.imul(n, PCT) >>> 0) / sum));
  const sphere = new Array<boolean>(SPHERES).fill(false);
  for (const i of own) for (const b of realm.provinces.items[i].buildings) {
    const sp = PYRAMID_SPHERE.get(b.type);
    if (sp !== undefined) sphere[sp] = true;
  }
  for (let k = 0; k < SPHERES; k++) if (share < rndScaled(ctx.rng, ODDS)) sphere[k] = false;
  const created = new Array<number>(NO_CASTE).fill(0);
  const next = indexAllocator(s);
  const out: Man[] = [];
  let left = n | 0;
  while (left !== 0) {
    const c = pickCaste(d.weights, created);
    if (c === NO_CASTE) break;
    const m = newMan(s, c, ai.tribe, next(), ctx);
    addToList(list, m);
    out.push(m);
    left -= fighter(m);
    created[m.casteField]++;
    m.xp = rndScaled(ctx.rng, Math.trunc(MAX_XP / XP_DIV) + 1);
    if (m.sphere !== NO_SPHERE && sphere[m.sphere]) { m.poisonImmune = 1; m.isHighPriest = 1; sphere[m.sphere] = false; }
  }
  for (const g of [...ai.men.groups]) {
    const go = rndScaled(ctx.rng, ODDS) <= share;
    if (go) {
      ai.men.groups.splice(ai.men.groups.indexOf(g), 1);
      list.groups.push(g);
      g.leader.voidPosReason = 0; g.leader.unk100 = 0; g.leader.x = NO_POS; g.leader.y = NO_POS;
      g.leader.unkF8 &= POS_HIGH; // Man_SetPos(−1, −1) 0x80ad410: подклетка сброшена ✅ save09 (этап 104)
      out.push(g.leader);
    }
    ctx.emit({ type: 'aiHero', tribe: ai.tribe, man: g.leader.index, arrived: go });
  }
  return out;
}

/** cEmpireAI::SpawnArmy 0x8051e70 (игрок входит в провинцию ИИ, Province_Annex): провинция заперта миссией — армия = 0;
 *  иначе n = min(армия, 1500), армия −= n, ArmyToMen во временный список, его отряды, затем одиночки — в конец списков
 *  племени провинции (FUN_081d7c50) 📖. */
export function spawnArmy(s: GameState, ai: EmpireAI, d: AiDescr, prov: number, ctx: SimContext, allows?: MissionAllows): number {
  const ap = ai.provinces[prov];
  if (!ap) return 0;
  if (isMissionLocked(s, prov, ANY_TRIBE, allows)) { ap.army = 0; return 0; }
  const n = Math.min(ap.army >>> 0, MAX_SPAWN);
  ap.army = (ap.army - n) >>> 0;
  const tmp: ManList = { groups: [], singles: [] };
  const men = armyToMen(s, ai, d, tmp, n, ctx);
  const p = s.save.game.realm.provinces.items[prov];
  const dst = (p.men[ai.tribe] ??= { groups: [], singles: [] });
  dst.groups.push(...tmp.groups);
  dst.singles.push(...tmp.singles);
  ctx.emit({ type: 'aiSpawn', tribe: ai.tribe, province: prov, men: men.length });
  return men.length;
}
const MAX_SPAWN = 1500; // число: «local_38 = 0x5dc» в cEmpireAI::SpawnArmy (в selap нет)

/** FUN_0812d900 — человек входит в отряд Realm: едок по диете (лама — кукуруза, ягуар — мясо, прочие — оба), вместимость
 *  += LAMA_LOAD у ламы, торговец +1, пересчёт вместимости по живым (FUN_0812bfd0) — как countIn Realm. Груз человека в
 *  склад отряда не перекладывается: у новых людей и героев ИИ груза нет ❓. */
function countIn(u: RealmUnit, m: Man, p: Params): void {
  const c = m.casteField;
  if (c === JAGUAR) u.fields[U.meat]++; else if (c === LAMA) u.fields[U.corn]++; else u.fields[U.both]++;
  if (c === TRADER) u.fields[U.traders]++;
  let cap = 0;
  for (const x of menOf(u.men)) if (alive(x) && x.casteField === LAMA) cap += p.LAMA_LOAD;
  if (alive(m) && c === LAMA) cap += p.LAMA_LOAD;
  u.fields[U.capacity] = cap;
  u.unkC4 = cap;
}
const U = { corn: 1, meat: 2, both: 3, capacity: 9, traders: 13 } as const; // число: номера полей RealmUnit.fields (F Realm)

/** cEmpireAI::ArmyToUnit 0x8051fb0: ArmyToMen(n) во временный список; отряды, затем одиночки — учёт в отряде (FUN_0812d900)
 *  и в конец людей отряда (+0x5c) 📖. */
export function armyToUnit(s: GameState, ai: EmpireAI, d: AiDescr, unit: number, n: number, ctx: SimContext): number {
  const u = s.save.game.realm.realmUnits.items[unit];
  if (!u) return 0;
  const tmp: ManList = { groups: [], singles: [] };
  const men = armyToMen(s, ai, d, tmp, n, ctx);
  for (const g of tmp.groups) { countIn(u, g.leader, ctx.params); u.men.groups.push(g); }
  for (const m of tmp.singles) { countIn(u, m, ctx.params); u.men.singles.push(m); }
  ctx.emit({ type: 'aiSpawn', tribe: ai.tribe, province: u.province - 1, men: men.length, unit });
  return men.length;
}

// ------------------------------------------------------------------ люди → армия

/** cEmpireAI::StoreHeroes 0x8052200: живые лидеры-герои (vslot 0xb0 = 8) племени в провинции — члены выходят из отряда
 *  (FUN_080a7870: в конец одиночек), сам герой — в конец запаса героев ИИ (+0x50), провинция героя = 0 📖. */
export function storeHeroes(s: GameState, ai: EmpireAI, prov: number, params: Params): number {
  const l = s.save.game.realm.provinces.items[prov].men[ai.tribe];
  if (!l) return 0;
  let n = 0;
  for (const g of [...l.groups]) {
    if (!alive(g.leader) || !isHero(g.leader)) continue;
    for (const x of g.members) { l.singles.push(x); recalcStats(x, s.save.game.tribes[x.tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], params); }
    g.members = [];
    l.groups.splice(l.groups.indexOf(g), 1);
    ai.men.groups.push(g);
    n++;
  }
  return n;
}

/** cEmpireAI::MenToArmy 0x80520c0 (игрок выходит; шаг 0 автомата): провинция не заперта миссией — StoreHeroes; каждый живой
 *  лидер, затем каждый живой одиночка племени: армия += «боец», Man_Die (члены умершего лидера — в конец одиночек и тоже
 *  обходятся) 📖. */
export function menToArmy(s: GameState, ai: EmpireAI, prov: number, params: Params, allows?: MissionAllows): number {
  const ap = ai.provinces[prov];
  if (!ap || isMissionLocked(s, prov, ANY_TRIBE, allows)) return 0;
  storeHeroes(s, ai, prov, params);
  const l = s.save.game.realm.provinces.items[prov].men[ai.tribe];
  if (!l) return 0;
  let n = 0;
  for (const g of [...l.groups]) if (alive(g.leader)) { n += fighter(g.leader); manDie(s, l, g.leader, params); }
  for (let i = 0; i < l.singles.length; i++) { const m = l.singles[i]; if (alive(m)) { n += fighter(m); manDie(s, l, m, params); } }
  ap.army = (ap.army + n) >>> 0;
  dropGhosts(l);
  return n;
}

// ------------------------------------------------------------------ рабочие и рабы

/** Добывающие постройки (vslot6 — производимый ресурс ≠ 7) и их мест (+0xaa = *_ROOM_FOR_PEOPLE), ресурс → каста мастера по
 *  таблице 0x84c8f62 [Farmer, Farmer, Woodc, Miner, Miner, Miner, Kezmuves] 📖 (как buildings.ts экономики). */
const PRODUCERS: ReadonlyMap<number, { room: ParamKey; worker: number }> = new Map(([
  ['Farm1', 'FARM1_ROOM_FOR_PEOPLE', 'Farmer'], ['Farm2', 'FARM2_ROOM_FOR_PEOPLE', 'Farmer'], ['Farm3', 'FARM3_ROOM_FOR_PEOPLE', 'Farmer'],
  ['Ranch', 'RANCH_ROOM_FOR_PEOPLE', 'Farmer'], ['Boathouse', 'BOATHOUSE_ROOM_FOR_PEOPLE', 'Farmer'], ['Hut', 'HUT_ROOM_FOR_PEOPLE', 'Woodc'],
  ['Goldsmith1', 'GOLDSMITH_ROOM_FOR_PEOPLE', 'Kezmuves'], ['Quarry', 'QUARRY_ROOM_FOR_PEOPLE', 'Miner'],
  ['GoldMine', 'GOLDMINE_ROOM_FOR_PEOPLE', 'Miner'], ['JadeMine', 'JADEMINE_ROOM_FOR_PEOPLE', 'Miner'],
] as const).map(([t, room, w]) => [BUILDING_TYPES.indexOf(t), { room, worker: caste(w) }]));

const insideCount = (b: Building): number => b.workers.filter(x => x !== 0).length;

/** Создать человека в постройке (cProvince::vslot56 → Man_InitInBuilding: в людей постройки, +0xe9 = хэндл) или, если
 *  места нет, «в точке» (−1, −1) (vslot55; в реальном режиме оригинал ищет свободную клетку у постройки — в порте человек
 *  остаётся без места, его ставит расстановка людей без места при входе ❓). В конец одиночек племени. */
function createIn(s: GameState, p: Province, b: Building, c: number, inside: boolean, next: () => number, ctx: SimContext): Man {
  const m = newMan(s, c, p.owner, next(), ctx);
  addToList((p.men[p.owner] ??= { groups: [], singles: [] }), m);
  if (inside) { m.building = b.index; addToSlots(b, m.index); b.menInside++; }
  return m;
}

/** cEmpireAI::PlaceWorkers 0x8051000 (не испанцы; провинция не заперта миссией): заполненность f = min(100, бойцы·100/(cap+1))
 *  — бойцы племени ИИ в провинции (FUN_080aacb0, лидеры с членами и одиночки); в каждую готовую неснесённую добывающую
 *  постройку: k = мест·f/100; рабочих (каста мастера по ресурсу) — workerPercent·k/100, но не больше мест (стоп, когда
 *  полно); рабов — slavePercent·k/100 (сверх мест — «в точке») 📖. */
export function placeWorkers(s: GameState, ai: EmpireAI, d: AiDescr, prov: number, ctx: SimContext, allows?: MissionAllows): number {
  if (ai.tribe === SPAIN) return 0;
  const ap = ai.provinces[prov];
  if (!ap || isMissionLocked(s, prov, ANY_TRIBE, allows)) return 0;
  const p = s.save.game.realm.provinces.items[prov];
  const l = p.men[ai.tribe] ?? { groups: [], singles: [] };
  let men = 0;
  for (const g of l.groups) { for (const m of g.members) men += fighter(m); men += fighter(g.leader); }
  for (const m of l.singles) men += fighter(m);
  const fill = Math.min(PCT, Math.floor((Math.imul(men, PCT) >>> 0) / (armyCap(ap) + 1)));
  const next = indexAllocator(s);
  let made = 0;
  for (const b of [...p.buildings]) {
    if (b.underConstruction || b.unkB9) continue;
    const spec = PRODUCERS.get(b.type);
    if (!spec) continue;
    const room = ctx.params[spec.room];
    const k = Math.floor((room * fill) / PCT);
    const workers = Math.floor((d.workerPercent * k) / PCT);
    for (let i = 0; i < workers; i++) {
      if (room <= insideCount(b)) break;
      createIn(s, p, b, spec.worker, true, next, ctx); made++;
    }
    const slaves = Math.floor((d.slavePercent * k) / PCT);
    for (let i = 0; i < slaves; i++) { createIn(s, p, b, SLAVE, insideCount(b) < room, next, ctx); made++; }
  }
  return made;
}
const SPAIN = 6; // число: племя испанцев («this->tribe != '\x06'» в PlaceWorkers)
