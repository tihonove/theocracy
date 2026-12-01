// Провинция глазами Realm: смена владельца (Province_ChangeOwner 0x81d6570), перевод людей племени (Province_TransferTribe
// 0x81d6340), мирная передача союзника (Province_Annex 0x81d69a0), склады провинции для каравана и еды в пути
// (FUN_081d45c0, FUN_081d4770, Province_AddStock 0x81d4a10 с флагом 1 — только готовые неснесённые склады) 📖.

import {
  BUILDING_TYPES, createManObject, IS_LEADER_CASTE, isStore, manIndexAllocator, recalcStats,
  type Building, type GameState, type Man, type ManList, type Province, type SimContext,
} from '../core/index.ts';
import { DIP_TRIBES, provincesOf } from './diplomacy.ts';
import { alive, DOING_GHOST } from './model.ts';
import { NEUTRAL } from './route.ts';

export const SPAIN = 6; // число: племя испанцев
/** Племён с людьми в провинции (cManList ×11) и перебор Province_ChangeOwner (`local_7 < 8`) 📖. */
export const CHANGE_OWNER_TRIBES = 8; // число: Province_ChangeOwner — цикл по племенам 0…7
const MSG_LOST_TO_NEUTRAL = 10; // число: сообщение 10 (FUN_0806a170) — провинция игрока ушла нейтралам

// ------------------------------------------------------------------ склады провинции

/** Готовый неснесённый склад (vslot 0xa8 «склад» && !+0xb8 && !+0xb9) 📖. */
export const liveStore = (b: Building): boolean => isStore(b) && !b.underConstruction && !b.unkB9;
const STORED = 6; // число: ресурсы 0…5 в складе (6 — драгоценности, казна племени)
const sum6 = (b: Building): number => { let s = 0; for (let r = 0; r < STORED; r++) s += b.stock[r]; return s; };

/** FUN_081d45c0(prov, r, 1): запас ресурса в готовых складах; r = 6 — казна владельца 📖. */
export function storeAmount(s: GameState, p: Province, r: number): number {
  if (r === STORED) return s.save.game.tribes[p.owner].jewel;
  let n = 0;
  for (const b of p.buildings) if (liveStore(b)) n += b.stock[r];
  return n;
}
/** FUN_081d4770(prov, r, n, 1): взять из готовых складов по порядку (Building_TakeStock); r = 6 — из казны. */
export function takeFromStores(s: GameState, p: Province, r: number, n: number): number {
  if (r === STORED) { const t = s.save.game.tribes[p.owner]; const k = Math.min(n, t.jewel); t.jewel -= k; return k; }
  if (n === 0) return 0;
  n = Math.min(n, storeAmount(s, p, r));
  let left = n;
  for (const b of p.buildings) if (liveStore(b) && left) { const k = Math.min(left, b.stock[r]); b.stock[r] -= k; left -= k; }
  return n;
}
/** FUN_081d4510(prov, 1): свободно в готовых складах — Σ(capacity − Σ6 ресурсов) 📖. */
export function storesFree(p: Province): number {
  let free = 0;
  for (const b of p.buildings) if (liveStore(b)) free += Math.max(0, b.capacity - sum6(b));
  return free;
}
/** Province_AddStock(prov, r, n, 1): не больше свободного в складах (FUN_081d4510(prov, 1)); по складам по порядку
 *  (Building_PutStock: до capacity − Σ6); r = 6 — в казну владельца 📖. */
export function addToStores(s: GameState, p: Province, r: number, n: number): number {
  if (r === STORED) { s.save.game.tribes[p.owner].jewel += n; return n; }
  if (n === 0) return 0;
  n = Math.min(n, storesFree(p));
  let left = n;
  for (const b of p.buildings) if (liveStore(b) && left) { const k = Math.min(left, Math.max(0, b.capacity - sum6(b))); b.stock[r] += k; left -= k; }
  return n;
}

// ------------------------------------------------------------------ люди племени, владелец

const NEUTRAL_BLD_TRIBE = 10; // число: здание с bld vslot 0x90 = 1 (cBld_Tent/cBld_RoadStone::vslot34) — всегда племени 10
/** Здания с bld vslot 0x90 = 1: Tent и RoadStone_N/S/W/E (cBld_Tent::vslot34 0x827b940, cBld_RoadStone::vslot34 0x827cbc0;
 *  у прочих — cBuilding::vslot34 = 0) 📖. */
const ALWAYS_NEUTRAL: ReadonlySet<number> = new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map(n => BUILDING_TYPES.indexOf(n)));
/** FUN_081b0680(bld, tribe) — здание в племя 📖: у Tent и RoadStone (vslot 0x90 = 1) племя всегда 10; остальное (обзор,
 *  клетки карты открытой провинции) — вид. Конструктор (cBuilding::cBuilding) пишет племя напрямую, мимо этой функции:
 *  новая палатка — племени отряда (✅ b35-tent-own2 before.tsg: палатка 714 племени 0). */
export function setBuildingTribe(b: Building, tribe: number): void {
  b.tribe = ALWAYS_NEUTRAL.has(b.type) ? NEUTRAL_BLD_TRIBE : tribe;
}

/** Перевести человека (и его членов) в список племени `to` (cProvince::vslot47 0x81d1520 — смена племени; из постройки
 *  выводится vslot 0x98) 📖/❓ подробности vslot47 (переход каст, FUN_081bf000) не разобраны. */
function retribe(m: Man, to: number): void {
  m.tribe = to;
  m.building = 0;
}

/** Province_TransferTribe(prov, from, to): люди племени `from` (лидеры с членами, одиночки) → племени `to`; постройки
 *  племени `from` → `to` (FUN_081b0680) 📖. */
export function transferTribe(p: Province, from: number, to: number): void {
  if (from === to) return;
  const src = p.men[from], dst = p.men[to];
  if (!src || !dst) return;
  for (const g of src.groups) { retribe(g.leader, to); for (const m of g.members) retribe(m, to); dst.groups.push(g); }
  for (const m of src.singles) { retribe(m, to); dst.singles.push(m); }
  src.groups = []; src.singles = [];
  for (const b of p.buildings) if (b.tribe === from) setBuildingTribe(b, to);
}

// ------------------------------------------------------------------ понижение «до упора» в закрытой провинции (флаг ChangeOwner)

/** Понижение касты — cMan_<класс> vtable +0xe0 (FUN_081bf000 «DemoteMan»), из бинарника: число — каста, пара — [обычный,
 *  верховный жрец], null — Comm1 (troopCaste, в модели heroId), 42 ('*') — нельзя 📖. Та же таблица, что DEMOTE модуля боя
 *  (combat/capture.ts) — модули друг друга не видят; совпадение проверяет tests/late-fixes.test.ts. */
export const DEMOTE_CASTE: readonly (number | readonly [number, number] | null)[] = [[25, 0], 25, 42, 42, 42, 42, 25, 25, 25, 42, null, 42, 42, 42, 25, 25, 42, 42, 42, 25, 25, [25, 21], [25, 22], [25, 23], [25, 24], 42, 25, 42, 42, 25, 25, 25, 25, 42, 42, 42, 17, 18, 42, 42, 42, 25]; // число: касты (vtable +0xe0 классов cMan_*)
const NO_DEMOTE = 42; // число: '*' (0x2a) — понижать некуда
const PCT = 100; // число: проценты качества племени по умолчанию
/** Касты-«бойцы» (cMan vslot2 = 1) 📖 — копия FIGHTER экономики (economy/men.ts), сверяет tests/late-fixes.test.ts. */
export const FIGHTER_CASTES: ReadonlySet<number> = new Set([
  0, 1, 2, 3, 4, 6, 10, 13, 16, 17, 18, 21, 22, 23, 24, 26, 27, 29, 31, 33, 34, 35, 36, 37, 38, 39, 40, // число: касты (vslot2 cMan_*)
]);

function demoteOf(m: Man): number {
  const d = DEMOTE_CASTE[m.caste];
  if (d === undefined) return NO_DEMOTE;
  if (d === null) return m.heroId ?? NO_DEMOTE;
  return typeof d === 'number' ? d : d[m.isHighPriest ? 1 : 0];
}
const qualityOf = (s: GameState, tribe: number): readonly number[] => s.save.game.tribes[tribe]?.unkRect ?? [PCT, PCT, PCT, PCT];

/** Man_CloneAsCaste 0x81bed40 в закрытой провинции 📖 (как cloneAsCaste экономики): новый человек касты `caste` (конструктор —
 *  2 Rnd), переносятся cur/max (Man_RecalcStats — та же доля), сытость, опыт (только бойцу), предметы, направление, яд, место;
 *  старый — призрак (Man_Die → Vaporize), номера меняются местами; новый — в конец своего списка (FUN_081d7c50). Призрак порт
 *  из списка убирает сразу (как экономика ❓). Падение предметов у не-бойца (лама/ягуар/раб) — не делается ❓. */
function cloneClosed(s: GameState, p: Province, old: Man, caste: number, ctx: SimContext): Man {
  const m = createManObject(caste, old.tribe, manIndexAllocator(s.save)(), qualityOf(s, old.tribe), ctx.params, ctx.rng);
  m.cur = old.cur.slice(); m.max = old.max.slice(); m.food = old.food;
  if (FIGHTER_CASTES.has(caste)) m.xp = old.xp;
  m.items = old.items; old.items = [];
  m.dir = old.dir; m.poisoned = old.poisoned; m.x = old.x; m.y = old.y; m.voidPosReason = old.voidPosReason;
  recalcStats(m, qualityOf(s, old.tribe), ctx.params);
  old.doing = DOING_GHOST;
  const idx = m.index; m.index = old.index; old.index = idx;
  const l = p.men[old.tribe];
  l.singles = l.singles.filter(x => x !== old);
  l.groups = l.groups.filter(g => g.leader !== old);
  if (IS_LEADER_CASTE[m.caste]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
  return m;
}

/** Province_TransferTribe(prov, from, to, 1) 0x81d6340 в закрытой провинции 📖: командиры (каждый раз голова списка) — отряд
 *  распадается (vslot 0xbc с keepSquad = 0: подчинённые — в конец одиночек `from`, пересчёт без процентов командира), командир
 *  → `to`, затем понижается «до упора» (пока жив и vtable +0xe0 ≠ '*' — Man_CloneAsCaste); затем одиночки так же; постройки
 *  `from` → `to` — у вызывающего (changeOwner). Мёртвые (призраки) переходят без понижения. */
function transferTribeChain(s: GameState, p: Province, from: number, to: number, ctx: SimContext): void {
  if (from === to) return;
  const src = p.men[from], dst = p.men[to];
  if (!src || !dst) return;
  const demoteAll = (m: Man): void => {
    for (let d = demoteOf(m); alive(m) && d !== NO_DEMOTE; d = demoteOf(m)) {
      const before = m.caste;
      m = cloneClosed(s, p, m, d, ctx);
      if (m.caste === before) break; // защита от зацикливания (Comm1 без troopCaste) ❓
    }
  };
  for (let g = src.groups[0]; g; g = src.groups[0]) {
    src.groups.shift();
    for (const x of g.members) { src.singles.push(x); if (alive(x)) recalcStats(x, qualityOf(s, from), ctx.params); }
    retribe(g.leader, to);
    dst.groups.push({ leader: g.leader, members: [] });
    demoteAll(g.leader);
  }
  for (let m = src.singles[0]; m; m = src.singles[0]) {
    src.singles.shift();
    retribe(m, to);
    dst.singles.push(m);
    demoteAll(m);
  }
  // постройки from → to (FUN_081b0680) здесь не переводятся: единственный вызывающий — changeOwner, который уже перевёл все
  // постройки провинции в `to` (палатки и дорожные камни — в 10); у Province_TransferTribe это та же строка (этап 39: мёртвая — убрана)
}

const RUIN_STAGE = 3; // число: стадия картинки «развалины» (cBuilding::vslot59)
/** К испанцам — каждое здание bld vslot +0xf4 (cBuilding::vslot59 0x81b8600) 📖: стройка заново (underConstruction 1, снос 0,
 *  стадия 3), запасы 0, needLeft := min(needLeft, 70 % полной цены +0x15c) — полной цены в .tsg нет, needLeft не трогается ❓
 *  (как Dragon1 модуля миссий); люди внутри выходят. Подклассы (шахты, хижины миссий…) со своим vslot59 — как база ❓.
 *  ✅ сцена lose-spain этапа 28: после бегства из 25 запасы 25 — 0. */
function ruinBuilding(p: Province, b: Building): void {
  b.underConstruction = 1;
  b.unkB9 = 0;
  b.stage = RUIN_STAGE;
  b.stock = b.stock.map(() => 0);
  for (const l of p.men) for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) if (m.building === b.index) m.building = 0;
  b.workers = []; b.menInside = 0;
}

/** Province_ChangeOwner(prov, new, flag) 0x81d6570 📖: сообщение «потеряна нейтралам»; захват между державами < 6 — победитель берёт
 *  казна_побеждённого / число_его_провинций (побеждённый теряет столько же); владелец, постройки — новому; люди нового
 *  племени — Man_CmdStop (тактика, этап 8 — не делается); люди прочих племён 0…7 — новому (TransferTribe); к испанцам —
 *  миссии провинции сбрасываются (этап 12: событие); emptyDays = 0; карта Realm перерисовывается (знакомство, обзор). */
export function changeOwner(s: GameState, prov: number, to: number, ctx: SimContext, dirty: () => void, chain = false): void {
  const g = s.save.game, p = g.realm.provinces.items[prov];
  if (!p) return;
  const from = p.owner;
  if (from === g.playerTribe && to === NEUTRAL) ctx.emit({ type: 'realmMessage', code: MSG_LOST_TO_NEUTRAL, province: prov });
  if (from < DIP_TRIBES && to < DIP_TRIBES) {
    // GetJewels(старого) читается дважды: до прибавки новому и после — при old = new доля считается от увеличенной казны
    // (✅ эталон А3: победа на своей провинции 450 → 450 + 225 − ⌊675/2⌋ = 338; Е1/Е2: Axocopan 2833 → 2775)
    const n = provincesOf(g.realm, from), loser = g.tribes[from];
    if (n) {
      g.tribes[to].jewel += Math.trunc(loser.jewel / n);
      loser.jewel -= Math.trunc(loser.jewel / n);
    }
  }
  p.owner = to;
  for (const b of p.buildings) { setBuildingTribe(b, to); if (to === SPAIN) ruinBuilding(p, b); }
  // флаг (третий аргумент) — TransferTribe с понижением «до упора». Открытую провинцию (игрок внутри: Finish миссии в кадре
  // провинции) ведёт модуль боя — люди переходят его кодом (шов BattleOps.changeOwnerMen: vslot45, выход из здания,
  // Man_CloneAsCaste); нет шва (бой — заглушка или нет карты) — только перенос в список без понижения ❓ (как до этапа 35).
  // Этап 35: М1 «9 холмов» — воины и погонщики Pueblo (племя 7) → рабы ✅ e35-capture.
  const closed = !(s.screen.kind === 'province' && s.screen.province === prov);
  const ops = closed ? null : ctx.battleOps?.(s, prov);
  if (ops?.changeOwnerMen) ops.changeOwnerMen(to, chain);
  else for (let t = 0; t < CHANGE_OWNER_TRIBES; t++) if (t !== to) { if (chain && closed) transferTribeChain(s, p, t, to, ctx); else transferTribe(p, t, to); }
  if (to === SPAIN) ctx.emit({ type: 'provinceToSpain', province: prov });
  dirty();
  p.emptyDays = 0;
  ctx.emit({ type: 'provinceOwner', province: prov, from, to });
}

/** Живые люди списка (все уровни). */
export function aliveMen(l: ManList): Man[] {
  const a: Man[] = [];
  for (const g of l.groups) { if (alive(g.leader)) a.push(g.leader); for (const m of g.members) if (alive(m)) a.push(m); }
  for (const m of l.singles) if (alive(m)) a.push(m);
  return a;
}
