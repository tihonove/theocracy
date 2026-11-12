// Люди провинции для экономики: живость, обход списков в порядке оригинала, назначение работников зданию
// (cBuilding::AssignMan 0x81b5ca0 / UnassignMan 0x81b5fc0, cProvince::vslot60/61), создание нового человека.
// Здание человек знает по хэндлу (Man.workBuilding = Building.index, cWorker +0x20c) 📖 structs.md.

import { menOf, type Building, type GameState, type Man, type ManList, type Province, type SaveData, type SimContext,
  rnd, extAdd, extFromInt, extMul, extSub, extTrunc, type Ext } from '../core/index.ts';
import { C, DOING, R } from './ids.ts';
import { isDemolished, masterCasteOf, specOf, roomOf } from './buildings.ts';
import { FOOD_MAX } from './formulas.ts';
import type { Params } from '../core/index.ts';

/** Жив: HP > 0 и не «умирает» (2) и не призрак (10) — проверка, повторённая всюду в коде (Man_AddHP 0x80988c0 и др.) 📖. */
export const alive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== DOING.dying && m.doing !== DOING.ghost;

/** Работник (cWorker: есть workBuilding; vslot 0xf4) 📖. */
export const isWorker = (m: Man): boolean => m.workBuilding !== undefined;

/** Обход списка племени как в оригинале: каждый отряд — члены, потом лидер; затем одиночки (Province_EatHealBirth,
 *  Province_RecountResources) 📖. Порядок членов — модели после загрузки (Д-1 этапа 5). */
export function* menInOrder(l: ManList): Generator<{ man: Man; single: boolean }> {
  for (const g of l.groups) {
    for (const m of g.members) yield { man: m, single: false };
    yield { man: g.leader, single: false };
  }
  for (const m of l.singles) yield { man: m, single: true };
}

export const buildingByIndex = (p: Province, index: number): Building | undefined =>
  index === 0 ? undefined : p.buildings.find(b => b.index === index);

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
  const i = b.workers.indexOf(m.index);
  if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; }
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
  const used = usedManIndices(s);
  let i = 1;
  while (used.has(i)) i++;
  return i;
}

/** Образец касты: характеристики новичка касты (свойства касты 0x84c9ee0 и «качество» племени, Man_RecalcStats) в порте
 *  не извлечены ❓ — берётся живой человек той же касты и племени из сохранения (первый по порядку провинций), нет такого —
 *  той же касты любого племени ❓ (характеристики племён различаются: «качество» племени). */
export function casteTemplate(s: SaveData, caste: number, tribe: number): Man | null {
  let any: Man | null = null;
  for (const p of s.game.realm.provinces.items)
    for (const l of p.men)
      for (const m of menOf(l)) {
        if (m.caste !== caste || m.doing === DOING.ghost) continue;
        if (m.tribe === tribe) return m;
        any ??= m;
      }
  return any;
}

/** Округление x87 к ближайшему чётному (ROUND/fistp в режиме по умолчанию) ❓ — режим FPU при вызове не проверен. */
function roundEven(x: Ext): number {
  const t = extTrunc(x), n = Number(t);
  const d = extSub(extMul(extSub(x, extFromInt(t)), extFromInt(2)), extFromInt(1)); // число: 2·дробь − 1 — сравнение с 1/2
  if (d.neg && d.m !== 0n) return n;
  if (d.m !== 0n) return n + 1;
  return n % 2 === 0 ? n : n + 1; // число: чётность (ровно 1/2 — к чётному)
}

/** Новый человек (cMan::cMan 0x8093df0 + cProvince::CreateMan vslot55): каста, племя, без места (x = y = 0xffff,
 *  причина +0xfc), направление round(8·Rnd), сытость round(Rnd·(FOOD_MAX−S+1) + S), S = FOOD_MAX − max(C, M) 📖
 *  (порядок вызовов Rnd — как в конструкторе: сначала направление). Характеристики — по образцу касты ❓ (casteTemplate).
 *  Кладётся в конец одиночек племени ❓ (FUN_081d7c50 не разобран). Нет образца — null и предупреждение. */
export function createMan(st: GameState, p: Province, caste: number, tribe: number, reason: number, ctx: SimContext): Man | null {
  const t = casteTemplate(st.save, caste, tribe);
  if (!t) { ctx.emit({ type: 'warning', text: `экономика: нет образца касты ${caste} племени ${tribe} — человек не создан` }); return null; }
  const dir = roundEven(extMul(rnd(ctx.rng), extFromInt(DIRS)));
  const low = FOOD_MAX - Math.max(ctx.params.CORNSTRENGTH, ctx.params.MEATSTRENGTH);
  const food = roundEven(extAdd(extMul(rnd(ctx.rng), extFromInt(FOOD_MAX - low + 1)), extFromInt(low)));
  const m: Man = {
    ...structuredClone(t),
    voidPosReason: reason, unk100: 0, index: freeManIndex(st.save),
    bonus: [0, 0, 0, 0], leadPct: t.leadPct.slice(), cur: t.max.slice(), max: t.max.slice(), xp: 0, food,
    tribe, casteField: caste, dir, doing: 0, cargo: new Array<number>(R.count).fill(0), items: [], unkDa: 1, unkDc: 1,
    poisoned: 0, poisonImmune: 0, building: 0, x: NO_POS, y: NO_POS, unkF8: 0, unkFa: 0, unk28: 0,
    unk1fe: new Array<number>(UNK1FE_BYTES).fill(BYTE_FF), grids: null,
  };
  if (isWorker(t)) m.workBuilding = 0;
  (p.men[tribe] ??= { groups: [], singles: [] }).singles.push(m);
  return m;
}
const DIRS = 8; // число: направлений (cMan+0xf7), «8.0·Rnd» в cMan::cMan
const NO_POS = 0xffff; // число: «нет места» x = y = 0xffff (Man_SetPos(-1,-1), stage 6 «Входящие»)
const UNK1FE_BYTES = 8; // число: размер поля +0x1fe в сейве (8 байт)
const BYTE_FF = 0xff; // число: cMan::cMan пишет +0x1fe/+0x202 = 0xffffffff

/** Причины «нет места» (+0xfc): 0 родился, 1 из Realm, 2 вышел из здания (Fatal «cVoidPosReason») 📖. */
export const VOID_REASON = { born: 0, fromBuilding: 2 } as const; // число: коды cVoidPosReason (structs.md)

export { FOOD_MAX };

/** Man_CloneAsCaste 0x81bed40 (обучение): новый человек другой касты на месте старого — тот же номер (индексы меняются
 *  местами), племя; старый умирает и исчезает 📖. Старый снимается с работы ❓ (в оригинале — через смерть cWorker);
 *  что копирует vslot 0xe8 нового со старого (опыт? HP?) — не разобрано ❓: новый — по образцу касты. */
export function cloneAsCaste(st: GameState, p: Province, old: Man, caste: number, reason: number, from: number, ctx: SimContext): Man | null {
  if (!alive(old)) return null;
  const m = createMan(st, p, caste, old.tribe, reason, ctx);
  if (!m) return null;
  unassign(p, old);
  const l = p.men[old.tribe];
  l.singles = l.singles.filter(x => x !== m);
  m.index = old.index; m.unk100 = from; m.x = NO_POS; m.y = NO_POS;
  const i = l.singles.indexOf(old);
  if (i >= 0) l.singles[i] = m;
  else {
    for (const g of l.groups) {
      const j = g.members.indexOf(old);
      if (j >= 0) g.members[j] = m;
      if (g.leader === old) g.leader = m;
    }
  }
  return m;
}
