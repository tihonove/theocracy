// Люди провинции для экономики: живость, обход списков в порядке оригинала, назначение работников зданию
// (cBuilding::AssignMan 0x81b5ca0 / UnassignMan 0x81b5fc0, cProvince::vslot60/61), создание нового человека.
// Здание человек знает по хэндлу (Man.workBuilding = Building.index, cWorker +0x20c) 📖 structs.md.

import { menOf, type Building, type GameState, type Man, type ManList, type Province, type SaveData, type SimContext,
  rnd, extAdd, extFromInt, extMul, extTrunc, CASTE_PROPS, IS_LEADER_CASTE, isWorkerCaste, manExtraOf, SPHERES, recalcStats } from '../core/index.ts';
import { C, DOING, R } from './ids.ts';
import { isDemolished, masterCasteOf, specOf, roomOf } from './buildings.ts';
import { FOOD_MAX } from './formulas.ts';
import type { Params } from '../core/index.ts';
import { addToSlots, clearPlaces, removeFromSlots } from '../core/index.ts';

/** Жив: HP > 0 и не «умирает» (2) и не призрак (10) — проверка, повторённая всюду в коде (Man_AddHP 0x80988c0 и др.) 📖. */
export const alive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== DOING.dying && m.doing !== DOING.ghost;

/** Работник (cWorker и наследники, vslot59 +0xf4 = 1) — по классу касты, не по формату сохранения: у жрецов места работы в
 *  файле нет, а в памяти есть (isWorkerCaste ядра) 📖 этап 76, замечание 45. */
export const isWorker = (m: Man): boolean => isWorkerCaste(m.caste);

/** Обход списка племени как в оригинале: каждый отряд — члены, потом лидер; затем одиночки (Province_EatHealBirth,
 *  Province_RecountResources) 📖. Порядок членов — модели после загрузки (Д-1 этапа 5). */
export function* menInOrder(l: ManList): Generator<{ man: Man; single: boolean }> {
  for (const g of l.groups) {
    for (const m of g.members) yield { man: m, single: false };
    yield { man: g.leader, single: false };
  }
  for (const m of l.singles) yield { man: m, single: true };
}

/** То же, что menInOrder, без объекта на человека (этап 72: горячие обходы суток Realm): тот же порядок и та же «живость»
 *  обхода — массивы читаются по номеру с длиной на каждом шаге, как итератор массива в for-of. `leader` — командир члена отряда. */
export function forMenInOrder(l: ManList, fn: (man: Man, single: boolean, leader: Man | null) => void): void {
  const groups = l.groups;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], ms = g.members;
    for (let k = 0; k < ms.length; k++) fn(ms[k], false, g.leader);
    fn(g.leader, false, null);
  }
  const singles = l.singles;
  for (let i = 0; i < singles.length; i++) fn(singles[i], true, null);
}

export const buildingByIndex = (p: Province, index: number): Building | undefined => {
  if (index === 0) return undefined;
  bldStats.scans++; // этап 72: страж сложности (поиск по списку построек)
  return p.buildings.find(b => b.index === index);
};
const bldStats = { scans: 0 };
/** Счётчик поисков постройки по хэндлу перебором списка (страж сложности, этап 72). */
export const buildingScanCounters = (): { scans: number } => ({ ...bldStats });

/** Здание работы человека (vslot 0xf0) или undefined. */
export const workBuildingOf = (p: Province, m: Man): Building | undefined =>
  isWorker(m) ? buildingByIndex(p, m.workBuilding ?? 0) : undefined;

/** Одиночки племени здания, назначенные ему (так ищут оригинальные функции: tribeSingles[b.tribe]) 📖. */
export const assignedTo = (p: Province, b: Building, caste?: number): Man[] =>
  (p.men[b.tribe]?.singles ?? []).filter(m => m.workBuilding === b.index && (caste === undefined || m.caste === caste));

/** Сколько человек касты внутри здания (Building.workers — индексы людей; Man.building = хэндл) — «n» панели n(m) 📖. */
export function insideOf(p: Province, b: Building, caste: number): number {
  return menOf(p.men[b.tribe] ?? { groups: [], singles: [] }).filter(m => m.building === b.index && m.caste === caste).length;
}

/** Числа панели работников «n(m)»: m = AssignedMen[каста], n — внутри; скобки, пока n < m (production.md) 📖 ✅. */
export const workersPanel = (p: Province, b: Building, caste: number): { inside: number; assigned: number } =>
  ({ inside: insideOf(p, b, caste), assigned: b.assignedMen[caste] });

/** Снять человека с работы: AssignedMen[каста]−− , workBuilding = 0 (cProvince::vslot61 → cBuilding::UnassignMan) 📖. */
export function unassign(p: Province, m: Man): void {
  const b = workBuildingOf(p, m);
  if (!b) { if (isWorker(m)) m.workBuilding = 0; return; }
  if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
  m.workBuilding = 0;
}

/** cBuilding::AssignMan 0x81b5ca0: место есть — AssignedMen[каста]++; мастер (или строитель на стройке) при нехватке мест
 *  вытесняет назначенного раба 📖 ✅ L9, L10. `skipFirst` — первый найденный раб остаётся (носильщик: у здания есть
 *  источник/склад для переноски, +0x114/+0x130 — runtime, в порте ❓ «есть склад провинции» для добывающих). */
function buildingAssign(p: Province, b: Building, m: Man, params: Params): boolean {
  // cMineBuilding::vslot9 0x81bd920: запас шахты (+0x188) исчерпан — никого не назначает 📖 (этап 76, таблица всех построек)
  if (specOf(b.type).kind === 'mine' && (b.deposit ?? 0) === 0) return false;
  const room = roomOf(b.type, params);
  const master = masterCasteOf(b);
  let others = b.underConstruction ? b.assignedMen[C.Builder] : 0;
  if (master !== C.none) others += b.assignedMen[master];
  const isMasterLike = (b.underConstruction && m.caste === C.Builder) || m.caste === master;
  if (!isMasterLike) {
    if (m.caste === C.Slave && b.assignedMen[C.Slave] + others < room) { b.assignedMen[m.caste]++; return true; }
    return false;
  }
  if (others >= room) return false;
  if (b.assignedMen[C.Slave] + others < room || master === C.Slave) { b.assignedMen[m.caste]++; return true; }
  let skip = carriesSomething(p, b);
  for (const s of [...p.men[b.tribe].singles]) {
    if (s.caste !== C.Slave || s.workBuilding !== b.index) continue;
    if (skip) { skip = false; continue; }
    unassign(p, s);
    if (b.assignedMen[C.Slave] + others < room) { b.assignedMen[m.caste]++; return true; }
  }
  return false;
}

/** bVar8 AssignMan: на стройке — чего-то в здании меньше, чем нужно; у готового — есть откуда носить сырьё или куда
 *  относить продукцию. Источник/склад (+0x114/+0x130) считаются при входе (Building_FindNearestSources) — в порте
 *  «есть готовый склад провинции» ❓ (на число вытесненных не влияет — только на то, какой раб уйдёт). */
function carriesSomething(p: Province, b: Building): boolean {
  if (b.underConstruction) return b.stock.some((x, r) => x < b.needLeft[r]);
  const hasStore = p.buildings.some(x => specOf(x.type).kind === 'store' && !x.underConstruction && !isDemolished(x));
  return hasStore && specOf(b.type).prod !== undefined;
}

/** cProvince::LeaveBuilding (vslot36 0x81d2ca0) в закрытой провинции (realMode = 0): +0xfc = 2 «вышел из здания»,
 *  +0x100 = здание, места нет; убрать из людей здания (FUN_081b4220), +0xe9 = 0 📖. */
export function leaveBuildingClosed(p: Province, m: Man): void {
  const b = buildingByIndex(p, m.building);
  if (!b) return;
  m.voidPosReason = VOID_REASON.fromBuilding; m.unk100 = b.index; m.x = NO_POS; m.y = NO_POS;
  if (removeFromSlots(b, m.index) && b.menInside > 0) b.menInside--; // FUN_081b4220: слот — дыра (этап 50, п. 16)
  m.building = 0;
}

/** Назначить человека зданию (cProvince::vslot60 0x81d4140): своё племя, работник, ещё не здесь → снять с прежней работы,
 *  AssignMan; удалось — workBuilding = здание 📖. */
export function assign(p: Province, m: Man, b: Building, params: Params): boolean {
  if (m.tribe !== b.tribe || !isWorker(m) || m.workBuilding === b.index) return false;
  unassign(p, m);
  if (!buildingAssign(p, b, m, params)) return false;
  m.workBuilding = b.index;
  return true;
}

// ------------------------------------------------------------------ новый человек

/** Все занятые номера людей (manByIndex) в сохранении: провинции, точки входа, отряды Realm, ИИ 📖 structs.md. */
export function usedManIndices(s: SaveData): Set<number> {
  const used = new Set<number>();
  const add = (l: ManList) => { for (const m of menOf(l)) used.add(m.index); };
  for (const p of s.game.realm.provinces.items) { p.men.forEach(add); for (const e of p.enterPositions) add(e.men); }
  for (const u of s.game.realm.realmUnits.items) add(u.men);
  for (const a of s.game.empireAI) if (a) add(a.men);
  return used;
}

/** Первый свободный номер с 1 (cMan::cMan 0x8093df0: поиск manByIndex[i] == 0, i < 0xfffa) 📖. */
export function freeManIndex(s: SaveData): number {
  // этап 72: номера — в битовую карту вместо Set (зовётся на каждое рождение, а людей в мире ~10 тыс.); ответ тот же —
  // первый i ≥ 1, которого нет среди номеров; номер за картой — как раньше, через Set
  const seen = new Uint8Array(FREE_SCAN);
  const add = (l: ManList) => { for (const m of menOf(l)) if (m.index >= 0 && m.index < FREE_SCAN) seen[m.index] = 1; };
  for (const p of s.game.realm.provinces.items) { p.men.forEach(add); for (const e of p.enterPositions) add(e.men); }
  for (const u of s.game.realm.realmUnits.items) add(u.men);
  for (const a of s.game.empireAI) if (a) add(a.men);
  freeIndexStats.calls++;
  for (let i = 1; i < FREE_SCAN; i++) if (!seen[i]) return i;
  const used = usedManIndices(s);
  let i = FREE_SCAN;
  while (used.has(i)) i++;
  return i;
}
const FREE_SCAN = 0x10000; // число: битовая карта номеров 0…0xffff (cMan::cMan ищет до 0xfffa)
const freeIndexStats = { calls: 0 };
/** Счётчик поисков свободного номера (страж/профиль, этап 72). */
export const freeIndexCounters = (): { calls: number } => ({ ...freeIndexStats });

/** Касты-«бойцы» (cMan vslot2 = 1): 0–4, 6, 10, 13, 16–18, 21–24, 26, 27, 29, 31, 33–40 📖 (по классам cMan_*). Боец при
 *  обучении берёт опыт старого (FUN_0809c410). */
export const FIGHTER: ReadonlySet<number> = new Set([
  0, 1, 2, 3, 4, 6, 10, 13, 16, 17, 18, 21, 22, 23, 24, 26, 27, 29, 31, 33, 34, 35, 36, 37, 38, 39, 40, // число: касты (vslot2 cMan_*)
]);
/** Неуязвимы к яду (конструкторы классов: poisonImmune = 1) 📖. */
const POISON_IMMUNE: ReadonlySet<number> = new Set([3, 4, 13, 16, 31, 33, 34, 35, 38, 39, 40]); // число: касты
/** Shadow, Stonewarrior: направление 4 после конструктора (Rnd направления всё равно съеден) 📖. */
const FIXED_DIR: ReadonlySet<number> = new Set([3, 4]); // число: касты
const FIXED_DIR_VALUE = 4; // число: dir := 4 (конструкторы cMan_Shadow/cMan_Stonewarrior)
const HP = 0; // число: индекс HP
const PCT = 100; // число: проценты
const HP_ALIVE_FLAG = 0x10000; // число: +0x1a0 бит «hp > 0 после пересчёта» (0x8093c30)
const PATROL_BYTES = 18; // число: поле patrol в сейве (u8, u8, 16 байт)
const TROOP_CASTE_COMM1 = 0x1a; // число: cMan_Comm1 troopCaste по умолчанию — мечник (0x1a)

/** Man_RecalcStats — в ядре (core/man.ts, перенос этапа 8); реэкспорт для прежних импортов экономики. */
export { recalcStats };

/** Направление и сытость нового человека: dir = ⌊8·Rnd⌋, сытость = ⌊Rnd·(FOOD_MAX − S + 1) + S⌋, S = FOOD_MAX − max(C, M)
 *  (cMan::cMan 0x8093df0: fldcw с усечением; два Rnd по порядку; в Prophecy — одиночная игра) 📖 ✅ диапазоны в
 *  сохранениях эталона (s0: 131…250). */
function dirAndFood(ctx: SimContext): { dir: number; food: number } {
  const dir = Number(extTrunc(extMul(rnd(ctx.rng), extFromInt(DIRS))));
  const low = FOOD_MAX - Math.max(ctx.params.CORNSTRENGTH, ctx.params.MEATSTRENGTH);
  const food = Number(extTrunc(extAdd(extMul(rnd(ctx.rng), extFromInt(FOOD_MAX - low + 1)), extFromInt(low))));
  return { dir, food };
}

/** Новый человек касты `caste` племени `tribe` (cMan::cMan 0x8093df0 + конструктор класса + Man_RecalcStats 0x80937f0) 📖:
 *  свойства касты (castes.gen.ts — таблица 0x84c9ee0 из бинарника), качество племени (Tribe.unkRect), cur = max; без места
 *  (x = y = 0xffff, причина `reason`); первый свободный номер с 1 (поиск manByIndex[i] == 0); в конец одиночек племени
 *  (FUN_081d7c50 → FUN_08147b60: не лидер — в одиночки; лидерская каста — в отряды, IS_LEADER_CASTE) 📖 ✅ рабы s3–s7.
 *  Поля, которых конструктор не пишет (patrolIdx +0x18a; x, y у созданного в здании), — 0 / 0xffff ❓. У наследников
 *  cFormationLeader: leadPct = (100, STAMINA/ATTACK/DEFENSE_MUL_IN_FORMATION), сетки (+0x1e0, unk1be = 5) — не строятся ❓. */
export function createMan(st: GameState, p: Province, caste: number, tribe: number, reason: number, ctx: SimContext): Man {
  const props = CASTE_PROPS[caste];
  if (!props) throw new Error(`экономика: касты ${caste} нет (CreateMan : Unknown caste)`);
  const { dir, food } = dirAndFood(ctx);
  const extra = manExtraOf(caste);
  const leader = extra === 'leader' || extra === 'hero';
  const P = ctx.params;
  const m: Man = {
    caste, voidPosReason: reason, unk100: 0, patrol: new Array<number>(PATROL_BYTES).fill(0), index: freeManIndex(st.save),
    sphere: props.sphere, bonus: [0, 0, 0, 0], leadPct: leader ? [PCT, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION,
      P.DEFENSE_MUL_IN_FORMATION] : [PCT, PCT, PCT, PCT],
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, food, visionBase: props.vision, unk87: 0,
    magicRes: new Array<number>(SPHERES).fill(props.resist), meleeRes: 0, missileRes: 0, tribe, unk1a0: 1 << tribe,
    casteField: caste, unkB1: 0, dir: FIXED_DIR.has(caste) ? FIXED_DIR_VALUE : dir, doing: 0,
    cargo: new Array<number>(R.count).fill(0), items: [], unkDa: 1, unkDc: 1, poisoned: 0,
    poisonImmune: POISON_IMMUNE.has(caste) ? 1 : 0, building: 0, x: NO_POS, y: NO_POS, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: new Array<number>(UNK1BE).fill(0), unk28: 0, unk1fe: new Array<number>(UNK1FE_BYTES).fill(BYTE_FF), grids: null,
  };
  if (extra === 'worker' || extra === 'priest') m.workBuilding = 0; // жрецы — тоже cWorker (isWorkerCaste, этап 76) 📖
  if (extra === 'priest') m.isHighPriest = 0;
  if (leader) m.formationLeading = 1;
  if (extra === 'hero') m.heroId = caste === C.Comm1 ? TROOP_CASTE_COMM1 : 0;
  if (extra === 'mitem') m.mitem = { unk: 0, item: null };
  recalcStats(m, st.save.game.tribes[tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], P);
  if (m.cur[HP] > 0) m.unk1a0 |= HP_ALIVE_FLAG;
  const l = (p.men[tribe] ??= { groups: [], singles: [] });
  if (IS_LEADER_CASTE[caste]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
  return m;
}

/** Man_RecalcStats 0x80937f0 целиком вне боя (этап 104): максимумы по качеству НЫНЕШНЕГО племени и процентам командира (Man_GetLeaderPct:
 *  каста не лидер и командир есть), доли HP и ST прежние; бит «жив» +0x1a0 (0x8093c30) 📖. Смерть при HP 0 — у вызывающего. */
export function recalcMan(st: GameState, m: Man, leader: Man | null, params: Params): void {
  recalcStats(m, st.save.game.tribes[m.tribe]?.unkRect ?? FULL_PCT, params, leader && !IS_LEADER_CASTE[m.caste] ? leader.leadPct : FULL_PCT);
  m.unk1a0 = (m.cur[HP] > 0 ? m.unk1a0 | HP_ALIVE_FLAG : m.unk1a0 & ~HP_ALIVE_FLAG) >>> 0;
}
const FULL_PCT: readonly number[] = [PCT, PCT, PCT, PCT];
const DIRS = 8; // число: направлений (cMan+0xf7), «8.0·Rnd» в cMan::cMan
const NO_POS = 0xffff; // число: «нет места» x = y = 0xffff (Man_SetPos(-1,-1), stage 6 «Входящие»)
const UNK1FE_BYTES = 8; // число: размер поля +0x1fe в сейве (8 байт)
const UNK1BE = 8; // число: 8 × u32 +0x1be (конструктор обнуляет)
const BYTE_FF = 0xff; // число: cMan::cMan пишет +0x1fe/+0x202 = 0xffffffff

/** Man_InitInBuilding 0x80957e0 (создание «в здании», cProvince::CreateMan vslot56): войти в здание (vslot7 — в людей
 *  здания), +0xe9 = хэндл 📖. */
export function putInBuilding(b: Building, m: Man): void {
  m.building = b.index;
  if (!b.workers.includes(m.index)) { addToSlots(b, m.index); b.menInside++; }
}

/** Причины «нет места» (+0xfc): 0 родился, 1 из Realm, 2 вышел из здания (Fatal «cVoidPosReason») 📖. */
export const VOID_REASON = { born: 0, fromBuilding: 2, none: 3 } as const; // число: коды cVoidPosReason (structs.md); 3 — ✅ e7-build t3

export { FOOD_MAX };

/** Man_CloneAsCaste 0x81bed40 (обучение) 📖: новый человек касты `caste` создаётся там, где старый (школа сначала выводит
 *  ученика: +0xfc = 2, +0x100 = школа, места нет — значит новый «в точке» (−1, −1): причина 0, +0x100 = 0); FUN_0809c410
 *  переносит cur/max, сытость, опыт (только если новая каста — боец), предметы (у старого — нет), направление, яд; затем
 *  Man_RecalcStats (HP и ST — та же доля). Не переносятся: bonus, leadPct, обзор, сопротивления, командир. Старый умирает
 *  (Man_Die, Man_Vaporize: призрак doing = 10) и снят с работы; номера меняются местами — новый получает номер старого.
 *  Новый — в конце одиночек (FUN_081d7c50). Призрак остаётся на своём месте в списке и держит номер до Province_EatHealBirth
 *  своей провинции (food.ts: нет ссылок — удалён): следующие новые люди этого прохода берут номера дальше ✅ human (этап 104). Rnd звука кадра в Man_GoToWork (FUN_0809fec0) — не берётся ❓. */
export function cloneAsCaste(st: GameState, p: Province, old: Man, caste: number, ctx: SimContext): Man | null {
  if (!alive(old)) return null;
  const m = createMan(st, p, caste, old.tribe, VOID_REASON.born, ctx);
  m.voidPosReason = VOID_REASON.none; // ✅ эталон e7-build t3: мечник из казармы — +0xfc = 3, x = y = 0xffff (сценарий Р-Э3)
  m.cur = old.cur.slice(); m.max = old.max.slice(); m.food = old.food;
  if (FIGHTER.has(caste)) m.xp = old.xp;
  m.items = old.items; old.items = [];
  m.dir = old.dir; m.poisoned = old.poisoned;
  recalcStats(m, st.save.game.tribes[old.tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], ctx.params);
  unassign(p, old);
  // Man_Die → FUN_080974d0: член отряда выходит из него, люди умершего командира — тоже: в конец одиночек с пересчётом (0x80a7870)
  const l = p.men[old.tribe], g = l.groups.find(x => x.leader === old || x.members.includes(old));
  const freed = g ? (g.leader === old ? g.members : [old]) : [];
  if (g) g.members = g.members.filter(x => !freed.includes(x));
  for (const x of freed) { clearPlaces(g!.leader, x); l.singles.push(x); recalcMan(st, x, null, ctx.params); }
  old.cur[HP] = 0;
  old.doing = DOING.ghost;
  const newIndex = m.index;
  m.index = old.index; old.index = newIndex;
  return m;
}
