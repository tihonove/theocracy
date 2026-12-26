// Суточный расчёт провинции: еда, голод, лечение, рождение рабов, пустая провинция, сообщения —
// Province_EatHealBirth 0x81db7e0 (food.md, population.md) 📖. Вызывается из прохода провинций (pass.ts) с номером суток.

import { realmMapReset, SECONDS_PER_DAY, type GameState, type Man, type Params, type Province, type SimContext } from '../core/index.ts';
import { C, DOING, R } from './ids.ts';
import { T, isDemolished, isStoreType, produces, consumes, producedOf } from './buildings.ts';
import { addFood, birthPeriod, birthStep, chooseFood, foodValue, healAmount, isHungry, starvationDelta, wantsToEat, type Diet } from './formulas.ts';
import { addResource, applyCache, recount, storeFreeSpace, takeStock, type Ledger } from './stock.ts';
import { alive, createMan, forMenInOrder, isWorker, leaveBuildingClosed, recalcMan, unassign, workBuildingOf, VOID_REASON } from './men.ts';
import { msg, MSG } from './events.ts';
import { playerOnly, quietFor, type EconomyRuns } from './runs.ts';

/** Уровень лучшей больницы провинции: 0 нет, 1 Hosp1, 2 Hosp2, 3 Hosp3 — считаются и недостроенные (перебор всех зданий) 📖. */
export function hospitalLevel(p: Province): number {
  let h = 0;
  for (const b of p.buildings) {
    if (b.type === T.Hosp1 && h === 0) h = 1;
    if (b.type === T.Hosp2 && h < HOSP2) h = HOSP2;
    if (b.type === T.Hosp3 && h < HOSP3) h = HOSP3;
  }
  return h;
}
const HOSP2 = 2, HOSP3 = 3; // число: уровни больниц (local_7e в Province_EatHealBirth)

/** Что ест (cMan vslot 0x100 = vslot62): лама — только кукуруза, ягуар — только мясо, остальные — оба 📖 food.md; vslot62
 *  переопределяют только cMan_Lama (0) и cMan_Jaguar (1), у остальных классов (собака, MoJaguar, герои…) — cMan::vslot62 = 2 📖
 *  (таблицы vtable, этап 70). */
export const dietOf = (m: Man): Diet => (m.casteField === C.Lama ? 0 : m.casteField === C.Jaguar ? 1 : DIET_BOTH);
const DIET_BOTH = 2; // число: «оба» (vslot 0x100 cMan → 2)

/** Порог пустой провинции: переход нейтралам при emptyDays > 9 (Province_EatHealBirth → Province_ChangeOwner(prov, 7, 1)) 📖. */
const EMPTY_DAYS_LIMIT = 9; // число: «9 < emptyDays» (population.md)
const NEUTRAL_TRIBE = 7; // число: племя нейтралов (Province_ChangeOwner(prov, 7, 1))
const STORE_LOW = 10; // число: «FUN_081d4510(prov, 1) < 10» → сообщение 4
const UNEMPLOYED_PCT = 0x1f; // число: «занятых·100/рабов < 0x1f» (31 %) → сообщение 5
const PCT = 100; // число: проценты

/** Взрослые для рождаемости (без ягуаров, лам) и все живые (кроме «каст 5») по всем 11 племенам провинции 📖. */
export function countAdults(p: Province): { adults: number; people: number } {
  let adults = 0, people = 0;
  for (const l of p.men) forMenInOrder(l, man => {
    if (!alive(man) || man.casteField === C.MitemObj) return;
    if (man.casteField !== C.Lama && man.casteField !== C.Jaguar) adults++;
    people++;
  });
  return { adults, people };
}

/** `runs` — чьи провинции ведёт экономика (runs.ts); нет — оригинал (только игрок). */
export interface FoodCtx { st: GameState; p: Province; index: number; params: Params; ctx: SimContext; runs?: EconomyRuns }

/** Province_EatHealBirth 0x81db7e0 📖. */
export function eatHealBirth(e: FoodCtx, day: number): void {
  const { st, p, params } = e;
  if (!(e.runs ?? playerOnly)(st, p)) { p.lastEatDay = day; return; }
  if (!playerOnly(st, p)) e = { ...e, ctx: quietFor(st, p, e.ctx) };
  const g = st.save.game;
  const last = p.lastEatDay;
  const sec = (day - last) * SECONDS_PER_DAY;
  p.lastEatDay = day;
  if (last === 0 || last === day) return; // +0x400fa — только сценарии S3–S7, в Prophecy 0; не «своя» (runs) — выше 📖
  if (storeFreeSpace(p, params) < STORE_LOW) msg(e, MSG.storeFull);

  // запас в зданиях, которые его не держат, — в склады (снесённые; не склады, не производят и не потребляют; стройки — всё,
  // кроме дерева и камня)
  const hosp = hospitalLevel(p);
  const moved = new Array<number>(R.count).fill(0);
  for (const b of p.buildings)
    for (let r = 0; r < R.count; r++) {
      const n = b.stock[r];
      if (n === 0) continue;
      const out = b.underConstruction
        ? r !== R.wood && r !== R.stone
        : isDemolished(b) || (!isStoreType(b) && !produces(b, r) && !consumes(b, r));
      if (out) { moved[r] += n; takeStock(b, r, n); }
    }
  // этап 72: пересчёт для переноса — только если переносить есть что (recount ничего не меняет, кроме своего результата)
  if (moved.some(n => n !== 0)) {
    const scratch: Ledger = recount(g, p, params); // поля resTotal… до пересчёта не важны: Recount их перепишет
    for (let r = 0; r < R.count; r++) if (moved[r] !== 0) addResource(g, p, scratch, r, moved[r], params);
  }

  const heal = healAmount(hosp, params);
  const L = recount(g, p, params);
  const have = L.total.slice();
  let adults = 0, people = 0, processed = 0, hungry = 0, slaves = 0, slavesInside = 0;
  const gone = new Set<Man>();
  for (const l of p.men)
    forMenInOrder(l, (man, single, leader) => { // этап 72: без объекта на человека — тот же порядок (menInOrder)
      if (!alive(man) || man.casteField === C.MitemObj) {
        // призрак без ссылок (manRefs[номер] == 0) — vslot 8 (удалить) 📖 ✅ e7/s6-year W: умершие исчезают на следующие
        // сутки. Ссылки — шов ядра manReferenced (живое состояние боя в памяти; после Load его нет) ✅ c2 won → won2:
        // эталон держит призраков со ссылками (этап 20, Р-4); держатели ссылок, которых порт не ведёт (ИИ боя), — ❓
        if (man.doing === DOING.ghost && !e.ctx.manReferenced?.(st, e.index, man.index)) gone.add(man);
        return;
      }
      if (single && man.casteField === C.Slave) { slaves++; if (man.building !== 0) slavesInside++; }
      if (man.casteField !== C.Lama && man.casteField !== C.Jaguar) adults++;
      people++;
      let delta = 0;
      if (man.food === 0) delta = starvationDelta(sec, params);
      else man.food = addFood(man.food, -Math.trunc(sec / SECONDS_PER_DAY));
      processed++;
      if (wantsToEat(man.food, params)) {
        const r = chooseFood(dietOf(man), have[R.corn], have[R.meat], params);
        if (r !== null) { have[r]--; man.food = addFood(man.food, foodValue(r, params)); }
        if (isHungry(man.food, params)) hungry++;
      }
      if (delta === 0) delta = heal;
      if (single && delta + man.cur[0] < 1 && isWorker(man)) {
        const wb = workBuildingOf(p, man);
        const res = wb ? producedOf(wb) : R.none;
        if (res === R.corn || res === R.meat) delta = 0; // работник фермы/ранчо/рыбацкой хижины от голода не умирает 📖
      }
      addHp(e, man, delta, leader);
    });

  if (gone.size) removeMen(p, gone);

  if (people === 0) {
    p.emptyDays += Math.trunc(sec / SECONDS_PER_DAY);
    if (p.emptyDays > EMPTY_DAYS_LIMIT) {
      // Province_ChangeOwner(prov, 7, 1) — модуль Realm: сообщение «You have lost …», постройки, миссии, сброс карты (этап 94) 📖 ✅
      e.ctx.dispatch({ type: 'provinceChangeOwner', province: e.index, tribe: NEUTRAL_TRIBE, chain: true });
      if (p.owner !== NEUTRAL_TRIBE) { p.owner = NEUTRAL_TRIBE; realmMapReset(st); } // Realm — заглушка (лаборатория экономики)
      e.ctx.emit({ type: 'provinceLost', province: e.index, to: NEUTRAL_TRIBE });
    }
  } else p.emptyDays = 0;

  const b = birthStep(p.birthAccumulator, adults, sec, hosp, params);
  p.birthAccumulator = b.acc;
  let born = 0;
  for (let i = 0; i < b.births; i++) { createMan(st, p, C.Slave, p.owner, VOID_REASON.born, e.ctx); born++; }
  if (born) e.ctx.emit({ type: 'born', province: e.index, count: born });

  applyCache(g, p, L, { have, added: new Array<number>(R.count).fill(0) }, params,
    r => e.ctx.emit({ type: 'warning', text: `cProvince::EatHealBirth : Negative resource amount (${r})` }));
  if (processed !== 0 && hungry !== 0 && p.owner === g.playerTribe) msg(e, MSG.starving);
  if (slaves !== 0 && p.owner === g.playerTribe && Math.trunc(slavesInside * PCT / slaves) < UNEMPLOYED_PCT) msg(e, MSG.unemployed);
}

/** Удалить людей из списков провинции (деструктор cMan: из cManList; номер освобождается) 📖. Лидер-призрак — только
 *  если отряд пуст ❓ (смерть лидера с живыми членами — модуль людей, этап 8). */
function removeMen(p: Province, gone: Set<Man>): void {
  for (const l of p.men) {
    l.singles = l.singles.filter(m => !gone.has(m));
    for (const g of l.groups) g.members = g.members.filter(m => !gone.has(m));
    l.groups = l.groups.filter(g => !(gone.has(g.leader) && g.members.length === 0));
  }
}

/** Man_AddHP 0x80988c0: HP += d в [0, max], затем всегда Man_RecalcStats — и при d = 0: каждые сутки характеристики каждого
 *  живого пересчитаны по качеству его нынешнего племени и командиру; так люди присоединённой или захваченной провинции за одни
 *  сутки становятся «нашими» ✅ save09 (этап 104: 196 человек провинции 30, HP 132 → 142). HP 0 — смерть: в порте сразу призрак (doing = 10) и снятие с работы ❓
 *  (Man_RecalcStats/смерть — модуль боя, этап 8). Умерший в постройке выходит из неё: FUN_080974d0 → Man_Vaporize 0x80989c0 →
 *  cProvince::vslot36 LeaveBuilding 0x81d2ca0 → FUN_081b4220 (слот, menInside − 1) 📖 ✅ c6/j1422-20 этапов 13, 30, 49: после
 *  голода хижина 714 и склад 468 пусты (этап 95; до него умершие навсегда занимали места постройки). */
function addHp(e: FoodCtx, m: Man, d: number, leader: Man | null): void {
  if (!alive(m)) return;
  m.cur[0] = Math.max(0, Math.min(m.max[0], m.cur[0] + d));
  recalcMan(e.st, m, leader, e.params);
  if (m.cur[0] === 0) {
    dropItemsClosed(e, m);
    if (m.building) leaveBuildingClosed(e.p, m);
    m.doing = DOING.ghost;
    unassign(e.p, m);
    e.ctx.emit({ type: 'starved', province: e.index, man: m.index });
  }
}

const ITEMS_TRIBE = 9; // число: племя предметов на земле (cMitemObj)
/** Man_Die → FUN_080974d0 / FUN_080a83b0 + cProvince::vslot52 0x81d0150 📖: предметы умершего падают — сначала 2-й, потом
 *  1-й; каждый — новый cMitemObj (каста 5, племя 9; конструктор cMan — 2 Rnd) с предметом ✅ эталон этапа 28 (famine:
 *  1420/19/04 умер человек с 2 предметами — в 25 два объекта племени 9, ГСЧ +4). Место в закрытой провинции — без места
 *  ❓ (поиск клетки vslot52 без карты не делается; трасса суток мест не сверяет). Этап 28, решено без человека. */
function dropItemsClosed(e: FoodCtx, m: Man): void {
  for (let k = m.items.length - 1; k >= 0; k--) {
    const it = m.items[k];
    const o = createMan(e.st, e.p, C.MitemObj, ITEMS_TRIBE, VOID_REASON.born, e.ctx);
    o.mitem = { unk: 0, item: { ...it, flag: 0 } };
  }
  m.items = [];
}

/** «Births per year» провинции для панели (Province_UpdateBirthRate 0x81db530) — см. formulas.birthsPerYear 📖. */
export { birthPeriod };
