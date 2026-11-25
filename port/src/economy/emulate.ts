// Эмуляция зданий за прошедшие игровые секунды (Building_Emulate 0x81b6590): стройка (Building_ConstructStep 0x81b65f0),
// выработка (ProdBuilding_Produce 0x81ba390, MineBuilding_Produce 0x81ba700, JewelryBuilding_Produce 0x81bb0a0),
// обучение (School_EducationEmulation 0x81b8c60), логова (cAnimalBuilding::vslot15 0x81b9470) — school.ts,
// оружейная Hall of Wonders (cBld_Armourer::vslot12 0x827ec70) — armoury.ts.
// Ресурсы берутся из «кэша» прохода (Cache: have/added — local_3c/aiStack_20 Province_Emulate), а не со склада напрямую.
// Пометки: 📖 код, ✅ эталон, ❓ предположение. construction.md, production.md.

import { SECONDS_PER_HOUR, type Building, type GameState, type Params, type Province, type SimContext } from '../core/index.ts';
import { costOf, isDemolished, masterCasteOf, produces, consumes, specOf } from './buildings.ts';
import { C, R, STORED_RESOURCES } from './ids.ts';
import { buildHours, buildPercent, finishInDays, hoursToTicks, jewelRecipe, jewelryMonthlyProduction, jewelryMonthlyRate, mineMonthlyProduction, mineMonthlyRate, monthlyProduction, monthlyRate, ticksOf, unitTicks, TICKS_PER_HOUR } from './formulas.ts';
import { limitOf, putStock, takeStock, type Cache, type Ledger } from './stock.ts';
import { assignedTo, unassign, alive } from './men.ts';
import { educationEmulation, animalEmulation } from './school.ts';
import { msg, MSG } from './events.ts';
import { armouryEmulate } from './armoury.ts';

export interface EmuCtx {
  st: GameState;
  p: Province;
  index: number;
  L: Ledger;
  c: Cache;
  params: Params;
  ctx: SimContext;
}

const sum6 = (b: Building): number => { let s = 0; for (let r = 0; r < STORED_RESOURCES; r++) s += b.stock[r]; return s; };

/** Building_Emulate 0x81b6590: строится — шаг стройки; готово и не снесено — vslot12 (выработка), vslot13 (обучение),
 *  vslot14 (мана пирамиды — модуль магии, этап 9: здесь не считается ❓), vslot15 (логово) 📖. */
export function emulateBuilding(e: EmuCtx, b: Building, sec: number): void {
  if (b.underConstruction) { constructStep(e, b, sec); return; }
  if (isDemolished(b)) return;
  const kind = specOf(b.type).kind;
  if (kind === 'prod') produce(e, b, sec);
  else if (kind === 'mine') mineProduce(e, b, sec);
  else if (kind === 'jewelry') jewelryProduce(e, b, sec);
  else if (kind === 'armoury') armouryEmulate(e, b, sec); // cBld_Armourer::vslot12 0x827ec70 — цикл Wonderbow (armoury.ts)
  if (kind === 'school' || kind === 'animal' || kind === 'pyramid') educationEmulation(e, b, sec);
  if (kind === 'animal') animalEmulation(e, b, sec);
}

// ------------------------------------------------------------------ стройка

/** Выработка ресурса провинцией за месяц — дробная (Province_RatePerPeriod 0x81d6a10: сумма double виртуальных RatePerPeriod
 *  готовых неснесённых зданий ресурса — buildingRate) 📖. L — запасы провинции для рецепта ювелирки (без него — свой склад). */
export function provinceRateExact(p: Province, r: number, params: Params, L?: Ledger): number {
  let s = 0;
  for (const b of p.buildings) {
    if (b.underConstruction || isDemolished(b) || !produces(b, r)) continue;
    s += buildingRate(b, params, L);
  }
  return s;
}

/** Выработка за месяц на панелях — целая часть дробной суммы: Province Info «Monthly» (FUN_08085480) и панель склада
 *  cVOBldStore (FUN_080e7e20). В декомпиляции обе — ROUND (fistp), но округляют **к нулю** ✅: склад a4-s3 — сумма 3,56 → «3»
 *  (кадр bld-a4-s3/bld-466 этапа 14), Info — e7-build t3 «7» (3,56 + 3,56), e7-jewel «11» (кадры этапа 7). */
export function provinceRate(p: Province, r: number, params: Params, L?: Ledger): number {
  return Math.trunc(provinceRateExact(p, r, params, L));
}

/** Дробная выработка здания за месяц — виртуальный RatePerPeriod (vslot23): добывающее (cProdBuilding 0x81ba5a0), шахта
 *  (cMineBuilding 0x81baf00, не больше запаса), ювелирка (cJewelryBuilding 0x81bb3b0, рецепт по запасам провинции L.total,
 *  как monthlyOf) 📖; не добывающее — 0. */
export function buildingRate(b: Building, params: Params, L?: Ledger): number {
  const t = prodTimes(b, params);
  if (!t) return 0;
  const nS = b.assignedMen[C.Slave], nM = mastersOf(b), kind = specOf(b.type).kind;
  if (kind === 'mine') return mineMonthlyRate(t.tS, t.tM, nS, nM, b.deposit ?? 0);
  if (kind === 'jewelry') {
    const jade = L ? L.total[R.jade] : b.stock[R.jade], gold = L ? L.total[R.gold] : b.stock[R.gold];
    return jewelryMonthlyRate(t.tS, t.tM, nS, nM, jewelRecipe(jade, gold, params).jewels);
  }
  return monthlyRate(t.tS, t.tM, nS, nM);
}

/** Building_ConstructStep 0x81b65f0 📖 construction.md: по одной единице ресурса; единица — T_r тиков (BUILDINTIME_*·6,
 *  скорости рабов и строителей складываются); следующая — ресурс с наибольшей долей недостроенного, который есть в здании
 *  или (при рабах) в провинции; без строителя при цене в драгоценностях — сообщение 9; 100 % — готово (сообщение 2). */
export function constructStep(e: EmuCtx, b: Building, sec: number): void {
  const { params, c } = e;
  const cost = costOf(b.type, params);
  for (let r = 0; r < R.count; r++) b.needLeft[r] = Math.min(cost[r], b.needLeft[r]);
  const nB = b.assignedMen[C.Builder], nS = b.assignedMen[C.Slave];
  if (cost[R.jewel] !== 0 && nB === 0) { msg(e, MSG.noBuilder, b); return; }
  let ticks = Math.trunc(TICKS_PER_HOUR * sec / SECONDS_PER_HOUR);
  if (ticks !== 0 || b.constructResource === R.none) {
    for (;;) {
      if (b.constructResource !== R.none) {
        const k = Math.min(ticks, b.constructTicksLeft);
        ticks -= k; b.constructTicksLeft -= k;
        if (b.constructTicksLeft === 0) { b.needLeft[b.constructResource]--; b.constructResource = R.none; }
        if (b.constructResource !== R.none) break; // тики кончились посреди единицы
      }
      // выбрать следующий ресурс
      let pick: number = R.none, best = 0;
      for (let r = 0; r < R.count; r++) {
        if (b.needLeft[r] === 0 || !(b.stock[r] > 0 || (nS !== 0 && c.have[r] !== 0))) continue;
        const share = Math.trunc(b.needLeft[r] * PCT / cost[r]) & BYTE;
        if (pick === R.none || best < share) { best = share; pick = r; }
      }
      if (pick === R.none) {
        if (buildPercent(b.needLeft, cost) < PCT) {
          if (nS === 0) msg(e, MSG.noSlaves, b);
          else {
            let none = true;
            // cBuilding.c: FUN_081d6a10(…) > 0 — сравнивается дробная сумма (выработка < 1 в месяц — тоже «есть») 📖
            for (let r = 0; r < R.count; r++) if (b.needLeft[r] !== 0 && provinceRateExact(e.p, r, params, e.L) > 0) none = false;
            msg(e, none ? MSG.noResource : MSG.noProduction, b);
          }
        }
        break;
      }
      if (nS === 0 && nB === 0) break; // в оригинале деление на 0 (нет работников, но материал в здании) — не бывает ❓
      c.have[pick]--;
      if (b.stock[pick] >= 1) { c.added[pick]--; b.stock[pick]--; }
      b.constructResource = pick;
      const h = buildHours(pick, params);
      if (!h) throw new Error('экономика: строят только из дерева, камня и драгоценностей («Csak fat, kovet es jewelt epitunk be»)');
      b.constructTicksLeft = unitTicks(h.slave * TICKS_PER_HOUR, h.builder * TICKS_PER_HOUR, nS, nB);
      if (ticks === 0) break;
    }
  }
  const pct = buildPercent(b.needLeft, cost);
  if (pct > HALF) b.stage = 1;
  if (pct < PCT) return;
  b.stage = STAGE_DONE;
  let res = 0;
  while (res < R.none && !consumes(b, res) && !produces(b, res)) res++;
  for (const m of [...(e.p.men[b.tribe]?.singles ?? [])])
    if (m.workBuilding === b.index && (m.caste === C.Builder || (res === R.none && m.caste === C.Slave))) unassign(e.p, m);
  b.underConstruction = 0;
  msg(e, MSG.built, b);
}
const PCT = 100; // число: проценты готовности
const HALF = 50; // число: «0x32 < готовность» — вторая картинка стройки (Building_ConstructStep)
const BYTE = 0xff; // число: доля — byte (local_20 в Building_ConstructStep)
const STAGE_DONE = 2; // число: стадия картинки «готово» (+0xa8)

// ------------------------------------------------------------------ выработка

/** Тики единицы раба и мастера (slaveTime/masterTime ·3600 → /60/10) по типу здания 📖 ProdBuilding_SetProduction. */
export function prodTimes(b: Building, params: Params): { tS: number; tM: number } | null {
  const pr = specOf(b.type).prod;
  return pr ? { tS: hoursToTicks(params[pr.slaveHours]), tM: hoursToTicks(params[pr.masterHours]) } : null;
}

/** Назначено мастеров (AssignedMen[vslot20], '*' — 0) 📖. */
export function mastersOf(b: Building): number {
  const m = masterCasteOf(b);
  return m === C.none ? 0 : b.assignedMen[m];
}

/** ProdBuilding_Produce 0x81ba390 📖 production.md §1–2: progress += тики; пока progress ≥ T — единица: при рабах — в кэш
 *  (потом AddResource: склады, затем здания ресурса), без рабов — на склад самого здания, если не полон. */
function produce(e: EmuCtx, b: Building, sec: number): void {
  const nS = b.assignedMen[C.Slave], nM = mastersOf(b);
  if (nS === 0 && nM === 0) return;
  const t = prodTimes(b, e.params)!;
  const res = specOf(b.type).prod!.resource;
  b.progress = (b.progress ?? 0) + ticksOf(sec);
  const T = unitTicks(t.tS, t.tM, nS, nM);
  if (T === 0) return;
  while (b.progress >= T) {
    b.progress -= T;
    if (nS === 0) {
      if (limitOf(b, e.params) !== sum6(b)) { e.c.have[res]++; e.c.added[res]++; putStock(b, res, 1, e.params); }
    } else e.c.have[res]++;
  }
}

/** Запас месторождения: максимум (+0x184) = *_STARTRESOURCE 📖 MineBuilding_SetProduction. */
export const depositMaxOf = (b: Building, params: Params): number => {
  const k = specOf(b.type).deposit;
  return k ? params[k] : 0;
};

/** MineBuilding_Produce 0x81ba700 📖: как ProdBuilding, но −1 запаса за единицу; при рабах и свободном месте в складах
 *  (FreeStoreSpace ≠ 0) — в кэш, иначе — на склад шахты; запас 0 — сообщение 0x11, стадия 2, работники снимаются. */
function mineProduce(e: EmuCtx, b: Building, sec: number): void {
  const max = depositMaxOf(b, e.params);
  b.deposit = Math.min(b.deposit ?? 0, max);
  const nS = b.assignedMen[C.Slave], nM = mastersOf(b);
  if ((nS === 0 && nM === 0) || b.deposit === 0) return;
  if (b.stage === 0 && insideWorkerOrMaster(e.p, b)) b.stage = 1;
  const t = prodTimes(b, e.params)!;
  const res = specOf(b.type).prod!.resource;
  b.progress = (b.progress ?? 0) + ticksOf(sec);
  const T = unitTicks(t.tS, t.tM, nS, nM);
  while (T !== 0 && T <= b.progress && b.deposit !== 0) {
    b.progress -= T;
    if (e.L.freeStoreSpace === 0 || nS === 0) {
      if (limitOf(b, e.params) !== sum6(b)) { e.c.have[res]++; e.c.added[res]++; putStock(b, res, 1, e.params); b.deposit--; }
    } else { e.c.have[res]++; b.deposit--; }
  }
  if (b.deposit === 0) {
    msg(e, MSG.mineExhausted, b);
    b.stage = STAGE_DONE;
    const master = masterCasteOf(b);
    for (const m of assignedTo(e.p, b)) if (m.caste === C.Slave || m.caste === master) unassign(e.p, m);
  }
}

function insideWorkerOrMaster(p: Province, b: Building): boolean {
  const master = masterCasteOf(b);
  for (const m of p.men[b.tribe]?.singles ?? [])
    if (m.building === b.index && alive(m) && (m.caste === C.Slave || m.caste === master)) return true;
  return false;
}

/** JewelryBuilding_Produce 0x81bb0a0 📖: только при ювелире и хотя бы одном рабе (без раба — сообщение 8); за цикл T —
 *  рецепт по запасам провинции (кэш), сырьё сперва со склада самой ювелирки; драгоценности — в казну (кэш [6]). */
function jewelryProduce(e: EmuCtx, b: Building, sec: number): void {
  const nM = mastersOf(b), nS = b.assignedMen[C.Slave];
  if (nM === 0) return;
  if (nS === 0) { msg(e, MSG.jewelryNoSlave, b); return; }
  const t = prodTimes(b, e.params)!;
  const c = e.c;
  b.progress = (b.progress ?? 0) + ticksOf(sec);
  const T = unitTicks(t.tS, t.tM, nS, nM);
  while (T !== 0 && T <= b.progress) {
    b.progress -= T;
    const rec = jewelRecipe(c.have[R.jade], c.have[R.gold], e.params);
    let jade = rec.jade, gold = rec.gold;
    if (b.stock[R.jade] !== 0 && jade !== 0) {
      const k = Math.min(jade, b.stock[R.jade]);
      jade -= k; c.have[R.jade] -= k; c.added[R.jade] -= k; takeStock(b, R.jade, k);
    }
    if (b.stock[R.gold] !== 0 && gold !== 0) {
      const k = Math.min(gold, b.stock[R.gold]);
      gold -= k; c.have[R.gold] -= k; c.added[R.gold] -= k; takeStock(b, R.gold, k);
    }
    c.have[R.jade] -= jade; c.have[R.gold] -= gold;
    c.have[R.jewel] += rec.jewels;
  }
}

// ------------------------------------------------------------------ числа панелей

/** «Monthly Production» здания (панель cVOBldProducer): добывающие, шахты (не больше запаса), ювелирка (по запасам
 *  провинции L.total) 📖 production.md; не добывающее — 0. */
export function monthlyOf(b: Building, params: Params, L?: Ledger): number {
  const t = prodTimes(b, params);
  if (!t) return 0;
  const nS = b.assignedMen[C.Slave], nM = mastersOf(b), kind = specOf(b.type).kind;
  if (kind === 'mine') return mineMonthlyProduction(t.tS, t.tM, nS, nM, b.deposit ?? 0);
  if (kind === 'jewelry') {
    const jade = L ? L.total[R.jade] : b.stock[R.jade], gold = L ? L.total[R.gold] : b.stock[R.gold];
    return jewelryMonthlyProduction(t.tS, t.tM, nS, nM, jewelRecipe(jade, gold, params).jewels);
  }
  return monthlyProduction(t.tS, t.tM, nS, nM);
}

/** «Finish in N days» стройки (Building_FinishInDays) 📖 ✅ C1–C5, B8; не стройка — −1. */
export function finishInOf(b: Building, params: Params): number {
  if (!b.underConstruction) return -1;
  return finishInDays(b.needLeft, costOf(b.type, params), b.assignedMen[C.Slave], b.assignedMen[C.Builder], params);
}
