// Захват, переход племени, смена владельца провинции, выпадение предметов — mechanics.md §6.2–6.4, §4.6 и разбор кода
// оригинала (адреса у функций): Province_ChangeOwner 0x81d6570, Province_TransferTribe 0x81d6340, cProvince::vslot45
// 0x81d3be0 (перевод человека в племя), Man_CloneAsCaste 0x81bed40 + FUN_081bf000 (понижение «до упора»), FUN_081c94c0
// (пересчёт владельца в конце боя), FUN_081b0680 (здание — новому племени), FUN_0809c890 (захват здания бойцом),
// FUN_080a83b0 + cProvince::vslot52 0x81d0150 (предмет падает — cMitemObj). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { BUILDING_TYPES, IS_LEADER_CASTE, menOf, realmMapReset, ruinBuilding, type Building, type Man, type RuinMen } from '../core/index.ts';
import { construct, dropItems, recalcNew, unlink } from './drop.ts';
import { isAlive, type Fighter } from './fighter.ts';
import { isFighter, updateVision } from './formulas.ts';
import { menOfFrame, onMap } from './grid.ts';
import { DOING, liveOf, provLive, resetLive } from './live.ts';
import { appear, fighterFor, goToWork, type MoveCtx } from './move.ts';
import { leaveBuilding } from './orders.ts';
import { kill, removeFromTeam, unassignWork } from './squad.ts';
import { refCount, swapRefs } from './refs.ts';

const TRIBES_REAL = 8; // число: «настоящие» племена 0…7 (Province_ChangeOwner, FUN_081c94c0)
const TRIBES = 11; // число: племена 0…10
const NEUTRAL = 7; // число: нейтралы — владелец, если бойцы есть только у племён 8…10 (FUN_081c94c0)
const SPAIN = 6; // число: испанцы
const BIG_TRIBES = 6; // число: драгоценности при захвате — только между племенами < 6 (Province_ChangeOwner)
const NEUTRAL_BLD_TRIBE = 10; // число: здание с vslot34 = 1 (Tent, RoadStone) всегда племени 10 (FUN_081b0680)
const CASTE_MITEM = 5; // число: каста cMitemObj
const CASTE_LAMA = 28, CASTE_JAGUAR = 2; // число: касты, у которых предметы падают при клонировании (Man_CloneAsCaste)
const NO_CASTE = 42; // число: '*' (0x2a) — понижать некуда (vtable +0xe0)
const LOW16 = 0xffff0000; // число: старшие биты tribeMask сохраняются при смене племени (vslot45)
const CMD_LEAVE = 5; // число: userCmd 5 — выйти из постройки (FUN_080a8b60)
const CMD_STOP = 0xd; // число: userCmd 0xd — стоп (Man_CmdStop)

/** Понижение касты — cMan_<класс> vtable +0xe0 (FUN_081bf000 «DemoteMan»), из бинарника: число — каста, пара — [обычный,
 *  верховный жрец], null — Comm1 (troopCaste +0x27c, в модели heroId), 42 — нельзя 📖 (та же таблица — MAN_CLASSES этапа 14,
 *  поле demote; tables.gen.ts вида). */
export const DEMOTE: readonly (number | readonly [number, number] | null)[] = [[25, 0], 25, 42, 42, 42, 42, 25, 25, 25, 42, null, 42, 42, 42, 25, 25, 42, 42, 42, 25, 25, [25, 21], [25, 22], [25, 23], [25, 24], 42, 25, 42, 42, 25, 25, 25, 25, 42, 42, 42, 17, 18, 42, 42, 42, 25]; // число: касты (vtable +0xe0 классов cMan_*)
/** Куда понижается человек (vtable +0xe0) 📖. 42 — нельзя. */
export function demoteOf(m: Man): number {
  const d = DEMOTE[m.caste];
  if (d === undefined) return NO_CASTE;
  if (d === null) return m.heroId ?? NO_CASTE;
  return typeof d === 'number' ? d : d[m.isHighPriest ? 1 : 0];
}

/** Повышение — vtable +0xe4 (vslot55) классов cMan_*: Swordsman 0x8254310, Spearman 0x823f370, Archer 0x8243da0 → 10 (Comm1);
 *  Lovas 0x82494d0 → 36 (MainKnight); Musketas 0x824a6e0 → 37 (MainMusketeer); прочие — cMan::vslot55 0x80ac590 = 42 📖
 *  (та же таблица — MAN_CLASSES вида, поле promote). Этап 17 (ИИ), с этапа 76 (замечание 46) — и приказ игрока. */
const PROMOTE: ReadonlyMap<number, number> = new Map([[26, 10], [1, 10], [6, 10], [17, 36], [18, 37]]); // число: касты (vslot55)
const COMM1 = 10; // число: каста Comm1
/** Куда повышается человек (vtable +0xe4) 📖. 42 — нельзя. */
export const promoteOf = (m: Man): number => PROMOTE.get(m.caste) ?? NO_CASTE;

/** Man_CloneAsCaste 0x81bed40 с записью vslot56 нового (+0xe8, зовётся внутри клонирования со старым человеком):
 *  cMan_Comm1::vslot56 0x8246150 — troopCaste +0x27c := каста прежнего (в модели — heroId; по нему Comm1 понижается) 📖. */
export function cloneAsCasteTroop(c: MoveCtx, m: Man, caste: number): Man {
  const old = m.caste;
  const n = cloneAsCaste(c, m, caste);
  if (caste === COMM1 && n.caste === COMM1) n.heroId = old;
  return n;
}

/** PromoteMan FUN_081bf050 📖: vslot55 = '*' — Fatal «PromoteMan : Can't promote» (порт — без изменений), иначе
 *  Man_CloneAsCaste в касту повышения. */
export function promoteMan(c: MoveCtx, m: Man): Man {
  const to = promoteOf(m);
  return to === NO_CASTE ? m : cloneAsCasteTroop(c, m, to);
}

/** «Сильный» человек для капитуляции — cMan vslot 0x5c (cHero::vslot21 = 1: Swordsman/Spearman/Archer_Hero) или vslot 0x8c
 *  (cMan_JudasPriest*::vslot33 = isHighPriest) 📖. */
export const isStrong = (m: Man): boolean => m.caste === 33 || m.caste === 34 || m.caste === 35 || !!m.isHighPriest; // число: касты героев

/** Здание в племя (FUN_081b0680) 📖: Tent и RoadStone (vslot34 = 1) — всегда 10; туман/обзор и цвет клеток карты — вид. */
export function setBuildingTribe(c: MoveCtx, b: Building, tribe: number): void {
  const name = BUILDING_TYPES[b.type] ?? '';
  const t = name === 'Tent' || name.startsWith('RoadStone') ? NEUTRAL_BLD_TRIBE : tribe;
  if (b.tribe === t) return;
  const from = b.tribe;
  b.tribe = t;
  c.emit?.({ type: 'buildingOwner', province: c.province, building: b.index, from, to: t });
}

/** Man_CloneAsCaste 0x81bed40 (вызов FUN_081bf000 «DemoteMan») 📖: новый человек касты `caste` в той же клетке (2 Rnd
 *  конструктора), переносятся cur/max (затем Man_RecalcStats — та же доля, с отсечением), сытость, опыт (только бойцу),
 *  направление, яд, предметы; старый умирает и становится призраком, номера меняются местами — новый получает номер
 *  старого и встаёт в конец одиночек; Man_GoToWork(0); у ламы/ягуара/не-бойца предметы падают. Порт меняет касту
 *  на месте (тот же объект с тем же номером — как после обмена номеров), а на месте старого в списке оставляет призрака
 *  с новым номером (уходит, когда на него нет ссылок). Из смерти старого (Man_Die → FUN_080974d0) здесь — выход из отряда
 *  (FUN_080a7870, уже после создания нового): подчинённый освобождает клетки сеток командира и уходит в конец одиночек, у
 *  командира выходят все подчинённые 📖 ✅ e105-71 (этап 105, замечание 71: прежде клетки не освобождались, а номер в них —
 *  уже нового командира, и окно строя показывало его в прежнем отряде). Предметы перенесены раньше — не падают.
 *  ✅ B5 р2: мечник 39/126 → раб 15/50 (ST 14356/15037 → 7637/8000); B4 р1: лучник → раб 50/50. */
export function cloneAsCaste(c: MoveCtx, m: Man, caste: number): Man {
  if (!isAlive(m)) return m;
  const fresh = construct(c, caste, m.tribe, m.x, m.y);
  const refs: [number, number] = [refCount(c, m.index), refCount(c, fresh.index)]; // manRefs до обмена (refs.ts) 📖
  const shooter = m.combat?.rt.shooter ?? 0; // Man_Die/Vaporize не отпускают +0x187 — призрак держит стрелка до выхода 📖 ✅ c2
  const l = (c.p.men[m.tribe] ??= { groups: [], singles: [] });
  // старый объект — призрак с номером нового (Man_Die + Man_Vaporize, обмен номеров) на месте старого в списке ✅ B5 р2: №285
  const ghost: Man = { ...m, cur: [0, ...m.cur.slice(1)], items: [], index: fresh.index, doing: DOING.ghost, combat: m.combat };
  // Живые поля — у старого объекта (призрака): его запросы осмотра и пути остаются в очередях серверов под его новым номером,
  // а запрос «следить за человеком» (тип 6, +0x24 — указатель на объект, не номер) у других — тоже за ним ✅ B1 @631
  // этапа 26 (призрак №367 — запрос в хвосте очереди, №787 «нашёл» 367) 📖 Man_CloneAsCaste 0x81bed40.
  rekeyQueues(c, m.index, fresh.index);
  const old = { cur: m.cur.slice(), max: m.max.slice(), food: m.food, xp: m.xp, dir: m.dir, poisoned: m.poisoned, items: m.items };
  const keep = { index: m.index, x: m.x, y: m.y, building: m.building, tribe: m.tribe };
  if (m.workBuilding) unassignWork(c, m);
  const at = l.singles.indexOf(m), led = at < 0 ? l.groups.find(x => x.leader === m) : undefined;
  // командир: старый объект (призрак) остаётся в списке командиров на своём месте — Man_CloneAsCaste его из списка не выводит,
  // новый (не командир) — в конец одиночек ✅ enter-19-win этапа 41 (4 погонщика лам → рабы: призраки 275, 276, 280, 281 — отряды)
  const squad = at < 0 && !led ? l.groups.find(x => x.members.includes(m)) : undefined;
  if (at >= 0) l.singles[at] = ghost; else if (led) led.leader = ghost;
  else if (squad) squad.members[squad.members.indexOf(m)] = ghost; // из отряда выйдет ниже
  else l.singles.push(ghost);
  c.g.byIndex.set(ghost.index, ghost);
  if (shooter && !ghost.combat) resetLive(ghost).rt.shooter = shooter;
  for (const k of Object.keys(m) as (keyof Man)[]) delete (m as Partial<Man>)[k]; // и живое — новый объект без запросов
  const fighter = isFighter({ man: fresh } as Fighter);
  Object.assign(m, fresh, keep, { cur: old.cur, max: old.max, food: old.food, dir: old.dir, poisoned: old.poisoned, items: old.items,
    xp: fighter ? old.xp : 0 });
  resetLive(m);
  // FUN_0809c410 (cMan.c 5182…5183): новому — hideTime +0xe0 и revealTime +0xe4 прежнего (до Appear ниже) 📖 (этап 87, Б)
  const ort = ghost.combat?.rt;
  if (ort) { liveOf(m).rt.hideTime = ort.hideTime; liveOf(m).rt.revealTime = ort.revealTime; }
  recalcNew(c, m);
  if (IS_LEADER_CASTE[m.caste]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
  c.relink?.();
  if (squad) removeFromTeam(c, ghost); // FUN_080974d0: не командир с командиром — FUN_080a7870
  else if (led) for (const x of [...led.members]) removeFromTeam(c, x); // командир — все подчинённые с головы списка
  swapRefs(c, m.index, ghost.index, refs); // обмен manRefs[новый] ⇄ manRefs[старый] (refs.ts) 📖 ✅ c2
  // CreateManAt vslot55 → Man_PlaceOnMap → cProvince::Appear нового (+0xe8 по клетке, в лесу hideTime 1), затем Man_UpdateVision —
  // уже с «в лесу», и снова Appear (0x81bed40, 0x81bee8e…) 📖; порт сбрасывал живое (resetLive) — клон в лесу смотрел полным
  // обзором до первого шага (этап 87, Б)
  appear(c, m);
  updateVision(fighterFor(c, m), true, onMap(m), c.params);
  goToWork(c, m);
  if (m.items.length && (m.caste === CASTE_LAMA || m.caste === CASTE_JAGUAR || !fighter)) dropItems(c, m);
  c.emit?.({ type: 'manCaste', province: c.province, man: m.index, caste });
  return m;
}

/** cProvince::vslot45 0x81d3be0 — человек в племя `to` 📖: без `keepSquad` отряд распадается (подчинённый выходит, у
 *  командира — все подчинённые); снять с работы (vslot61); tribe и биты племени tribeMask; с отрядом — то же подчинённым;
 *  в конец списка нового племени (FUN_081d7c50); в Prophecy к испанцам (6) — все погибают (Man_Die). */
export function transferMan(c: MoveCtx, m: Man, to: number, keepSquad: boolean): void {
  if (!keepSquad) {
    if (!IS_LEADER_CASTE[m.caste]) removeFromTeam(c, m);
    else for (const x of c.p.men[m.tribe]?.groups.find(g => g.leader === m)?.members.slice() ?? []) removeFromTeam(c, x);
  }
  const { members } = unlink(c, m);
  const all = [m, ...members];
  for (const x of all) {
    if (x.workBuilding) unassignWork(c, x);
    x.tribe = to;
    x.unk1a0 = ((x.unk1a0 & LOW16) | (1 << to)) >>> 0;
  }
  const l = (c.p.men[to] ??= { groups: [], singles: [] });
  if (IS_LEADER_CASTE[m.caste]) l.groups.push({ leader: m, members }); else l.singles.push(m);
  c.relink?.();
  // vslot45 (cProvince.c 25170…25190): Disappear до смены племени, после FUN_081d7c50 — cProvince::Appear ему и подчинённым вне
  // постройки, не призракам 📖: +0xe8 по клетке, в лесу hideTime 0 → 1 (этап 87, Б)
  for (const x of all) appear(c, x);
  if (c.s.save.game.scenarioId === 0 && to === SPAIN) for (const x of [...members, m]) if (isAlive(x)) kill(c, x); // Prophecy: испанцы пленных не берут
}

/** Понизить «до упора» (TransferTribe с цепочкой: пока жив и vtable +0xe0 ≠ '*' — Man_CloneAsCaste) 📖. */
function demoteAll(c: MoveCtx, m: Man): Man {
  for (let d = demoteOf(m); isAlive(m) && d !== NO_CASTE; d = demoteOf(m)) {
    const before = m.caste, high = m.isHighPriest;
    m = cloneAsCaste(c, m, d);
    if (m.caste === before && m.isHighPriest === high) break; // защита от зацикливания (Comm1 без troopCaste) ❓
  }
  return m;
}

/** Province_TransferTribe 0x81d6340 📖: люди племени `from` (сначала командиры, затем одиночки — каждый раз голова списка)
 *  → `to` (vslot45; сидящий в здании выходит — vslot36 LeaveBuilding); с `chain` (капитуляция, смена владельца) отряды
 *  распадаются и каждый живой понижается «до упора» (мечник, лучник, копейщик → раб; ягуар, рыцарь — нет); затем здания
 *  племени `from` → `to`. Призраки (мёртвые в списке) тоже переходят — у оригинала они в списке до снятия ссылок ✅ B2 р1. */
export function transferTribe(c: MoveCtx, from: number, to: number, chain: boolean): void {
  const l = c.p.men[from];
  if (l && from !== to) {
    for (let g = l.groups[0]; g; g = l.groups[0]) {
      const m = g.leader;
      transferMan(c, m, to, !chain);
      if (m.building) leaveBuilding(c, m);
      if (chain) demoteAll(c, m);
    }
    for (let m = l.singles[0]; m; m = l.singles[0]) {
      if (m.building) leaveBuilding(c, m);
      transferMan(c, m, to, !chain);
      if (chain) demoteAll(c, m);
    }
  }
  for (const b of c.p.buildings) if (b.tribe === from) setBuildingTribe(c, b, to);
}

/** Province_ChangeOwner 0x81d6570 📖: (1) игрок → нейтралы — сообщение 10 ❓ текст (событие provinceOwner); (2) оба < 6
 *  (одиночная игра) — новому jewel_старого / число_провинций_старого, у старого столько же списать; (3) owner := новый, все
 *  здания → новому (FUN_081b0680); к испанцам — каждому следом vslot59 «разрушить»
 *  (core/ruin.ts ✅ сцены capture, capture-pop этапа 93; миссии провинции — ядро по событию provinceOwner, этап 12); (4) люди нового племени —
 *  стоп (Man_CmdStop(1)), люди остальных племён 0…7 переходят новому (TransferTribe с цепочкой `chain`); (5) не текущая
 *  провинция — Realm_CheckGameEnd (ядро: при выходе в Realm), emptyDays := 0. Запасы лежат в зданиях — уходят с ними. */
export function changeOwner(c: MoveCtx, to: number, chain: boolean): void {
  const g = c.s.save.game, p = c.p, from = p.owner;
  if (from < BIG_TRIBES && to < BIG_TRIBES) {
    const n = g.realm.provinces.items.filter(x => x.owner === from).length;
    const old = g.tribes[from], nw = g.tribes[to];
    if (old && nw && n) { const share = Math.trunc(old.jewel / n); nw.jewel += share; old.jewel -= share; }
  }
  p.owner = to;
  const men = ruinMenOf(c);
  for (const b of p.buildings) { setBuildingTribe(c, b, to); if (to === SPAIN) ruinBuilding(p, b, c.params, men); }
  if (to === SPAIN) for (const b of p.buildings) delete b.work; // vslot59 → FUN_081b7390 каждой: ближайшие источники — заново (экономика считает при обращении)
  changeOwnerMen(c, to, chain);
  realmMapReset(c.s); // FUN_081f9b80: обзор и знакомства — первым кадром Realm после выхода (этап 94)
  p.emptyDays = 0;
  c.emit?.({ type: 'provinceOwner', province: c.province, from, to });
}

/** Люди разрушаемой постройки (cBuilding::vslot59 0x81b8600) в открытой провинции 📖: внутри — Man_Die 0x8098980; снятый с работы —
 *  FUN_080a02b0(m, 0) (Man_GoToWork), а если он в другой постройке — FUN_080a8b60(m, 1) (userCmd 5 с флагом). */
export const ruinMenOf = (c: MoveCtx): RuinMen => ({
  die: m => kill(c, m),
  offWork: m => {
    goToWork(c, m);
    c.workerToWork?.(m);
    if (m.building) liveOf(m).mv.userCmd = { cmd: CMD_LEAVE, flag: true };
  },
});

/** Province_ChangeOwner 0x81d6570, шаг (4) 📖: люди племени `to` — Man_CmdStop(1); люди прочих племён 0…7 → `to`
 *  (Province_TransferTribe с флагом `chain`: отряды распадаются, каждый живой понижается «до упора»). Шов BattleOps.changeOwnerMen:
 *  Realm зовёт его, когда владельца меняет команда (Finish миссии 1 — флаг 1, 0x8218383), а игрок внутри (этап 35). */
export function changeOwnerMen(c: MoveCtx, to: number, chain: boolean): void {
  for (let t = 0; t < TRIBES_REAL; t++) {
    if (t === to) {
      for (const m of menOf(c.p.men[t] ?? { groups: [], singles: [] })) if (isAlive(m)) liveOf(m).mv.userCmd = { cmd: CMD_STOP, flag: true };
    } else transferTribe(c, t, to, chain);
  }
}

/** FUN_081c94c0 (конец боя, одиночная игра) 📖: бойцы по племенам 0…10 (FUN_080aaa00: каста ≠ 5, жив, vslot2); среди
 *  0…7 с бойцами ни одного, а у 8…10 есть — провинция нейтралам (7); ровно одно и ≠ владельца — ему; два и больше —
 *  предупреждение. */
export function recountOwner(c: MoveCtx): void {
  const n = new Array<number>(TRIBES).fill(0);
  for (let t = 0; t < TRIBES; t++)
    for (const m of menOf(c.p.men[t] ?? { groups: [], singles: [] })) if (m.caste !== CASTE_MITEM && isAlive(m) && isFighter(fighterFor(c, m))) n[t]++;
  let any = 0, great = 0, last = TRIBES;
  for (let t = 0; t < TRIBES; t++) if (n[t]) { any++; if (t < TRIBES_REAL) { great++; last = t; } }
  if (great === 0) { if (any) changeOwner(c, NEUTRAL, true); }
  else if (great === 1) { if (last !== c.p.owner) changeOwner(c, last, true); }
  else c.emit?.({ type: 'warning', text: 'WARNING!!!!!!!!!!  More than one great tribe on this province... ILLEGAL QUIT!!!' });
}

/** Захват здания (FUN_0809c890, ветка «шаг в след целевого здания», status 2) 📖: боец чужого здания (племя здания ≠
 *  своё — отношения не смотрятся) — здание его племени (FUN_081b0680), внутрь не входит; unk_122 := 0, Man_GoToWork(0).
 *  Провинцию не меняет. ✅ запись capture/surrender (В2): мечник у дворца (Palace 477) — здание племени 1 → 0, человек в
 *  Guard (враги рядом). */
export function captureBuilding(c: MoveCtx, m: Man, b: Building): void {
  setBuildingTribe(c, b, m.tribe);
  liveOf(m).mv.unk122 = 0;
  goToWork(c, m);
}

declare module '../core/command.ts' {
  interface EventMap {
    /** Здание сменило племя (FUN_081b0680): захват бойцом, смена владельца провинции, капитуляция. */
    buildingOwner: { province: number; building: number; from: number; to: number };
    /** Провинция сменила владельца (Province_ChangeOwner). */
    provinceOwner: { province: number; from: number; to: number };
    /** Человек сменил касту (Man_CloneAsCaste — понижение при переходе в другое племя). */
    manCaste: { province: number; man: number; caste: number };
    /** Предмет выпал: cMitemObj `obj` (каста 5, племя 9) в клетке (x, y) с предметом типа `item`. */
    itemDropped: { province: number; man: number; item: number; obj: number; x: number; y: number };
  }
}

/** Очереди серверов осмотра и пути — по номеру: запросы старого объекта переходят к его новому номеру `to` (на месте в
 *  очереди); у осмотров «следить за человеком» других людей (тип 6) цель-объект — тоже `to`. */
function rekeyQueues(c: MoveCtx, from: number, to: number): void {
  const pc = provLive(c.p), FORM = 0x10000; // число: ключ запроса строя — −(0x10000 + номер) (look.ts)
  pc.looks = (pc.looks ?? []).map(k => (k === from ? to : k === -from ? -to : k === -(FORM + from) ? -(FORM + to) : k));
  pc.queue = pc.queue.map(k => (k === from ? to : k));
  for (const { man } of menOfFrame(c.p)) {
    const ft = man.combat?.ft;
    if (!ft) continue;
    if (ft.look.type === LOOK_ONE && ft.look.man === from) ft.look.man = to;
    if (ft.look2?.type === LOOK_ONE && ft.look2.man === from) ft.look2.man = to;
  }
}
const LOOK_ONE = 6; // число: тип осмотра «проверить одного» (+0x24 — объект)
