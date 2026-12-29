// Провинция глазами Realm: смена владельца (Province_ChangeOwner 0x81d6570), перевод людей племени (Province_TransferTribe
// 0x81d6340), мирная передача союзника (Province_Annex 0x81d69a0), склады провинции для каравана и еды в пути
// (FUN_081d45c0, FUN_081d4770, Province_AddStock 0x81d4a10 с флагом 1 — только готовые неснесённые склады) 📖.

import {
  BUILDING_TYPES, createManObject, dieOffMap, IS_LEADER_CASTE, isStore, manIndexAllocator, recalcStats, ruinBuilding,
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

const VOID_POS = 0xffff, LEFT_BUILDING = 2, POS_HIGH = 0xf0; // число: место (−1, −1) как u16; voidPosReason 2 «вышел из постройки»; +0xf8 без подклетки
const SLAVE = 25, NO_LOAD_SHAPE = 0; // число: каста раба; +0xb1 — картинка груза ресурса 7 «нет»: cMan_Slave::vslot61 0x8251e20 → FUN_082509d0(this, 7) → 0 ✅ этап 108

/** cProvince::vslot36 0x81d2ca0 (LeaveBuilding) вне реального режима (закрытая провинция) 📖: +0xfc := 2, +0x100 := хэндл
 *  постройки, место (−1, −1) (Man_SetPos), постройка выпускает человека (FUN_081b4220: слот, menInside − 1), +0xe9 := 0.
 *  ✅ a-annex этапа 41: работники и рабы присоединённой провинции — вне построек, причина 2, +0x100 = бывшая постройка. */
export function leaveBuildingClosed(p: Province, m: Man): void {
  const b = p.buildings.find(x => x.index === m.building);
  if (b) { const i = b.workers.indexOf(m.index); if (i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; } }
  m.voidPosReason = LEFT_BUILDING; m.unk100 = m.building; m.x = VOID_POS; m.y = VOID_POS; m.unkF8 &= POS_HIGH;
  m.building = 0;
}

/** Man_Die человеку внутри разрушаемой постройки закрытой провинции (cBuilding::vslot59, этап 93) 📖: призрак остаётся в списке и держит
 *  номер (как у Dragon1 ✅ human, этап 104); подчинённые погибшего командира — в одиночки. */
function dieClosed(p: Province, m: Man): void {
  dieOffMap(p, m);
  const l = p.men[m.tribe], g = l.groups.find(x => x.leader === m);
  if (g) { l.singles.push(...g.members); g.members = []; }
}

/** cProvince::vslot61 (снять с работы): место работы — 0, у постройки работы −1 назначенный этой касты 📖 (как
 *  combat/squad.ts unassignWork — модули друг друга не видят). */
export function unassignWorkClosed(p: Province, m: Man): void {
  if (!m.workBuilding) return;
  const b = p.buildings.find(x => x.index === m.workBuilding);
  if (b && b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
  m.workBuilding = 0;
  if (m.caste === SLAVE) m.unkB1 = NO_LOAD_SHAPE;
}

const TRIBE_HIGH = 0xffff0000; // число: «tribeMask & 0xffff0000 | 1 << to» (cProvince::vslot45)
/** cProvince::vslot45 0x81d3be0 (человек в племя `to`, отряд сохраняется — флаг TransferTribe 0) в закрытой провинции 📖:
 *  снять с работы, сменить племя — ему и подчинённым. Из постройки: одиночку — TransferTribe до перевода (prov vslot 0x98),
 *  командира — он же после; подчинённых — FUN_081d7c50 в конце vslot45 (обход +0x10: +0xe9 ≠ 0 → vslot 0x98; этап 104) 📖. */
function retribe(p: Province, m: Man, to: number): void {
  unassignWorkClosed(p, m);
  m.tribe = to;
  m.unk1a0 = ((m.unk1a0 & TRIBE_HIGH) | (1 << to)) >>> 0; // маска племён +0x1a0: старшая половина прежняя ✅ save09 (этап 104)
}

/** Province_TransferTribe(prov, from, to, 0) 0x81d6340 в закрытой провинции: люди племени `from` (командиры с подчинёнными,
 *  одиночки) → племени `to` как есть, сидящие в постройке выходят (vslot 0x98); постройки племени `from` → `to`
 *  (FUN_081b0680) 📖. ✅ a-annex этапа 41 (Province_Annex: воины, работники, рабы — касты те же, все вне построек). */
export function transferTribe(p: Province, from: number, to: number): void {
  if (from === to) return;
  const src = p.men[from], dst = p.men[to];
  if (!src || !dst) return;
  for (const g of src.groups) {
    retribe(p, g.leader, to); for (const m of g.members) retribe(p, m, to);
    for (const m of g.members) if (m.building) leaveBuildingClosed(p, m);
    if (g.leader.building) leaveBuildingClosed(p, g.leader);
    dst.groups.push(g);
  }
  for (const m of src.singles) { if (m.building) leaveBuildingClosed(p, m); retribe(p, m, to); dst.singles.push(m); }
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
 *  старый — призрак (Man_Die → Vaporize), номера меняются местами; новый — в конец своего списка (FUN_081d7c50). Призрак остаётся
 *  в списке нового владельца и держит номер (тот же Man_CloneAsCaste, что у школ ✅ human, этап 104). Падение предметов у не-бойца (лама/ягуар/раб) — не делается ❓. */
function cloneClosed(s: GameState, p: Province, old: Man, caste: number, ctx: SimContext): Man {
  const m = createManObject(caste, old.tribe, manIndexAllocator(s.save)(), qualityOf(s, old.tribe), ctx.params, ctx.rng);
  m.cur = old.cur.slice(); m.max = old.max.slice(); m.food = old.food;
  if (FIGHTER_CASTES.has(caste)) m.xp = old.xp;
  m.items = old.items; old.items = [];
  m.dir = old.dir; m.poisoned = old.poisoned; m.x = old.x; m.y = old.y; m.voidPosReason = old.voidPosReason;
  recalcStats(m, qualityOf(s, old.tribe), ctx.params);
  old.cur[0] = 0; old.doing = DOING_GHOST; // Man_Die: hp 0
  const idx = m.index; m.index = old.index; old.index = idx;
  const l = p.men[old.tribe];
  if (IS_LEADER_CASTE[m.caste]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
  return m;
}

/** Province_TransferTribe(prov, from, to, 1) 0x81d6340 в закрытой провинции 📖: командиры (каждый раз голова списка) — отряд
 *  распадается (vslot 0xbc с keepSquad = 0: подчинённые — в конец одиночек `from`, пересчёт без процентов командира), командир
 *  → `to`, затем понижается «до упора» (пока жив и vtable +0xe0 ≠ '*' — Man_CloneAsCaste); затем одиночки так же; постройки
 *  `from` → `to` — у вызывающего (changeOwner). Мёртвые (призраки) переходят без понижения. */
/** Province_TransferTribe(prov, from, to, flag) 0x81d6340 для Realm (автобой 0x81eb450 / 0x81eb0f0 — флаг 1 📖, этап 41): закрытая
 *  провинция с флагом — понижение «до упора» (transferTribeChain); открытая (игрок внутри: Emulate/Escape из окна выхода) — модулем
 *  боя (шов BattleOps.transferTribeMen: vslot 0xbc, выход из здания, Man_CloneAsCaste) — ✅ этап 51 e-win / e-lose: не-бойцы
 *  побеждённого — рабы, лама — лама; закрытая без флага и открытая без шва (бой — заглушка) — перенос в список без понижения ❓. */
export function transferTribeFlag(s: GameState, prov: number, from: number, to: number, ctx: SimContext, chain: boolean): void {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return;
  const closed = !(s.screen.kind === 'province' && s.screen.province === prov);
  const ops = closed ? null : ctx.battleOps?.(s, prov);
  if (ops?.transferTribeMen) ops.transferTribeMen(from, to, chain);
  else if (chain && closed) transferTribeChain(s, p, from, to, ctx); else transferTribe(p, from, to);
}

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
    retribe(p, g.leader, to);
    if (g.leader.building) leaveBuildingClosed(p, g.leader);
    dst.groups.push({ leader: g.leader, members: [] });
    demoteAll(g.leader);
  }
  for (let m = src.singles[0]; m; m = src.singles[0]) {
    src.singles.shift();
    if (m.building) leaveBuildingClosed(p, m);
    retribe(p, m, to);
    dst.singles.push(m);
    demoteAll(m);
  }
  // постройки from → to (FUN_081b0680) здесь не переводятся: единственный вызывающий — changeOwner, который уже перевёл все
  // постройки провинции в `to` (палатки и дорожные камни — в 10); у Province_TransferTribe это та же строка (этап 39: мёртвая — убрана)
}

// К испанцам — каждое здание bld vslot +0xf4 (ruinBuilding ядра: core/ruin.ts — база cBuilding::vslot59 0x81b8600 📖; у 13 классов
// с пустым vslot59 — ничего ✅ сцена lose-spain этапа 28: Quarry 25 — стадия 0). ✅ та же сцена: запасы 25 — 0, needLeft — не
// больше 70 % цены (этап 93).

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
  // флаг (третий аргумент) — TransferTribe с понижением «до упора». Открытую провинцию (игрок внутри: Finish миссии в кадре
  // провинции) ведёт модуль боя — люди переходят его кодом (шов BattleOps.changeOwnerMen: vslot45, выход из здания,
  // Man_CloneAsCaste); нет шва (бой — заглушка или нет карты) — только перенос в список без понижения ❓ (как до этапа 35).
  // Этап 35: М1 «9 холмов» — воины и погонщики Pueblo (племя 7) → рабы ✅ e35-capture.
  const closed = !(s.screen.kind === 'province' && s.screen.province === prov);
  const ops = closed ? null : ctx.battleOps?.(s, prov);
  for (const b of p.buildings) { setBuildingTribe(b, to); if (to === SPAIN) ruinBuilding(p, b, ctx.params, ops?.ruinMen ?? { die: m => dieClosed(p, m) }); }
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
