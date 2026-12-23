// Сутки обработчика — cMissionHandler::DailyTick 0x8216480 (vptr+0x10), аргумент — номер суток Realm 📖 formulas.md §1.6.
// Порядок шагов строго как в коде (0x82164xx…0x82174ee). Все сравнения сроков — точное равенство (cTomyTime::Equals).
// Таймеры дракона (§2.T) — здесь же.

import { addDays, ruinBuilding, sameDay, spanDays, type GameState, type MissionTimer, type SimContext } from '../core/index.ts';
import {
  ACTIVE, COMPLETE, M, NEUTRAL, NO_MISSION, RESULT, T, TIME_ACTIVE, TRIBES, T_ARMED, T_FIRED, T_MISSION,
  handlerOf, liveOf, mission, owns, playerProvinces, setFlag, timer,
} from './handler.ts';
import { initialize, mctx } from './machine.ts';
import { isOpen, killMan, menIn } from './body.ts';
import { TARGET_FLAG } from './descr/targets.ts';
import { descrOf } from './descr/index.ts';
import { fireSpain, spainEnterDay } from './spain.ts';
import { showInfo, infoKey } from './windows.ts';

/** Литералы кода (не параметры selap) 📖 §1.6: М9 и М11 — 15 суток (0x8217163, 0x821740f); Dragon0 — 10 лет (0x8216c0e)
 *  после успеха М3, 1 год (0x8216ca8) при P(42); М6 — срок на 1 месяц 10 суток позже Dragon1. */
const JOSDA_PRE_DAYS = 15; // число: литерал 15 суток, DailyTick 0x8217163
const THE_WALL_DAYS = 15; // число: литерал 15 суток, DailyTick 0x821740f
const DRAGON0_AFTER_SCROLL_YEARS = 10; // число: литерал 10 лет, DailyTick 0x8216c0e
const DRAGON0_P42_YEARS = 1; // число: литерал 1 год, DailyTick 0x8216ca8
const DOING_GHOST = 10; // число: cMan +0x11c — призрак
const DRAGON_EXTRA_MONTHS = 1, DRAGON_EXTRA_DAYS = 10; // число: cTomyTime(MISSION_006_YEARLEFT, 1, 10) в DailyTick
const JOSDA_PRE_MIN_PROVINCES = 5; // число: «5 < iVar12» — провинций игрока больше 5 (М9)
const THE_WALL_MIN_PROVINCES = 4; // число: «4 < iVar12» — провинций игрока больше 4 (М11)
/** Провинции условий запуска 📖 §1.6 (номера в realm.provinces). */
const PROV = { m2: [32, 33, 18], scroll: 28, dragon0: 42, dragon: 43, m7: [15, 16, 3, 8] } as const; // число: номера провинций из DailyTick

function armTimer(t: MissionTimer, day: number, missionNo: number): void {
  t.day = day >>> 0;
  t.flags[T_MISSION] = missionNo;
  t.flags[T_ARMED] = 1;
  t.flags[T_FIRED] = 0;
}

/** «Срок»: timeIsActive, не active, complete = 0 и дата миссии = сегодня. */
function due(s: GameState, n: number, today: number): boolean {
  const m = mission(s, n);
  return m.flags[TIME_ACTIVE] !== 0 && m.flags[ACTIVE] === 0 && m.flags[COMPLETE] === RESULT.none && sameDay(m.day, today);
}

/** Назначить дату начала: time := сегодня + span, timeIsActive 1 («Activating time condition»). */
function setTime(s: GameState, n: number, today: number, span: number): void {
  const m = mission(s, n);
  m.day = addDays(today, span);
  setFlag(m, TIME_ACTIVE, 1);
}

const notTimed = (s: GameState, n: number): boolean => mission(s, n).flags[TIME_ACTIVE] === 0;
const idle = (s: GameState, n: number): boolean => mission(s, n).flags[ACTIVE] === 0 && mission(s, n).flags[COMPLETE] === RESULT.none;

/** DailyTick 0x8216480. `today` — номер суток Realm (ToDays даты Realm). `from` — первый шаг (продолжение после входа по
 *  требованию миссии, см. resumeDay). Шаги — по порядку кода; если шаг ввёл игрока в провинцию (FUN_081fa470 из Initialize
 *  М3/М4/М10), остаток ждёт выхода: у оригинала цикл провинции идёт внутри шага, и М4/Dragon0 получают дату «сегодня» =
 *  день брифинга ✅ (С2: М4 = день провала + 10 лет; С15: Dragon0 = день брифинга + 10 лет). */
export function dailyTick(s: GameState, ctx: SimContext, today: number, from = 0): void {
  const steps = dailySteps(s, ctx, today);
  const onRealm = s.screen.kind === 'realm';
  for (let i = from; i < steps.length; i++) {
    steps[i]();
    if (onRealm && s.screen.kind === 'province') { liveOf(s, ctx.params).resume = { day: today, step: i + 1 }; return; }
  }
}

/** Выход из провинции, куда ввела миссия: остаток суточного шага (в тот же день обработчика). */
export function resumeDay(s: GameState, ctx: SimContext): void {
  const live = liveOf(s, ctx.params), r = live.resume;
  if (!r || s.screen.kind !== 'realm') return;
  live.resume = null;
  dailyTick(s, ctx, r.day, r.step);
}

function dailySteps(s: GameState, ctx: SimContext, today: number): (() => void)[] {
  const P = ctx.params;
  const d0 = timer(s, T.dragon0);
  return [
    // 1. текущие сутки обработчика
    () => { handlerOf(s).day = today >>> 0; },
    // 2. WallChecker: исход → перезарядка
    () => { if (mission(s, M.wallChecker).flags[COMPLETE] !== RESULT.none) initialize(s, ctx, M.wallChecker); },
    // 3. испанцы, однократно
    () => {
      const sp0 = timer(s, T.spain0), sp1 = timer(s, T.spain1);
      if (!sp0.flags[T_ARMED]) armTimer(sp0, spainEnterDay(P), NO_MISSION);
      if (!sp1.flags[T_ARMED]) armTimer(sp1, addDays(spainEnterDay(P), P.SPAIN_TIME_OFFSET_DAY >> 1), NO_MISSION); // та же дата; sar — сдвиг со знаком
    },
    // 4. таймеры 0…3 по порядку: не сработал, взведён, дата = сегодня → fired := 1, Fire()
    () => {
      for (let k = 0; k < handlerOf(s).timers.length; k++) {
        const t = timer(s, k);
        if (t.flags[T_FIRED] === 0 && t.flags[T_ARMED] !== 0 && sameDay(t.day, today)) {
          t.flags[T_FIRED] = 1;
          fire(s, ctx, k, today);
        }
      }
    },
    // 5. М1: дата сразу
    () => {
      if (notTimed(s, M.mountainVillage)) setTime(s, M.mountainVillage, today, spanDays(P.MISSION_001_YEARLEFT, 0, 0));
      if (due(s, M.mountainVillage, today)) initialize(s, ctx, M.mountainVillage);
    },
    // 6. М2: P(32) ∨ P(33) ∨ P(18)
    () => {
      if (PROV.m2.some(p => owns(s, p)) && notTimed(s, M.villageOfJaguar)) setTime(s, M.villageOfJaguar, today, spanDays(P.MISSION_002_YEARLEFT, 0, 0));
      if (due(s, M.villageOfJaguar, today)) initialize(s, ctx, M.villageOfJaguar);
    },
    // 7. М3: P(28) → дата и сразу окно mission03_info; срок → (ролик scroll.mpg) Initialize (автовход в 28)
    () => {
      if (notTimed(s, M.scroll) && idle(s, M.scroll) && owns(s, PROV.scroll)) {
        setTime(s, M.scroll, today, spanDays(0, P.MISSION_003_MONTHLEFT, 0));
        showInfo(ctx, M.scroll, infoKey(M.scroll));
      }
      if (due(s, M.scroll, today)) initialize(s, ctx, M.scroll);
    },
    // 8. М4: провал М3
    () => {
      if (mission(s, M.scroll).flags[COMPLETE] === RESULT.fail && notTimed(s, M.scrollLost))
        setTime(s, M.scrollLost, today, spanDays(P.MISSION_004_YEARLEFT, 0, 0));
      if (due(s, M.scrollLost, today)) initialize(s, ctx, M.scrollLost);
    },
    // 9. М5: каждые сутки, пока не active и без исхода
    () => { if (idle(s, M.vampire)) initialize(s, ctx, M.vampire); },
    // 10. Dragon0: успех М3 → +10 лет; иначе (всё ещё не взведён) P(42) → +1 год; missionNo 6
    () => {
      if (!d0.flags[T_ARMED] && mission(s, M.scroll).flags[COMPLETE] === RESULT.success)
        armTimer(d0, addDays(today, spanDays(DRAGON0_AFTER_SCROLL_YEARS, 0, 0)), M.dragon);
      if (!d0.flags[T_ARMED] && owns(s, PROV.dragon0)) armTimer(d0, addDays(today, spanDays(DRAGON0_P42_YEARS, 0, 0)), M.dragon);
    },
    // 11. М6: P(43) → Dragon1 (если не взведён), дата М6 на 1 мес. 10 сут. позже; Dragon0 гасится навсегда
    () => {
      if (notTimed(s, M.dragon) && owns(s, PROV.dragon)) {
        const d1 = timer(s, T.dragon1);
        if (!d1.flags[T_ARMED]) armTimer(d1, addDays(today, spanDays(P.MISSION_006_YEARLEFT, 0, 0)), M.dragon);
        setTime(s, M.dragon, today, spanDays(P.MISSION_006_YEARLEFT, DRAGON_EXTRA_MONTHS, DRAGON_EXTRA_DAYS));
        d0.flags[T_FIRED] = 1;
        d0.flags[T_ARMED] = 1;
      }
      if (due(s, M.dragon, today)) initialize(s, ctx, M.dragon); // (ролик dragon.mpg)
    },
    // 12. М7: P(15) ∨ P(16) ∨ P(3) ∨ P(8)
    () => {
      if (PROV.m7.some(p => owns(s, p)) && notTimed(s, M.heavyArmory)) setTime(s, M.heavyArmory, today, spanDays(P.MISSION_007_YEARLEFT, 0, 0));
      if (due(s, M.heavyArmory, today)) initialize(s, ctx, M.heavyArmory);
    },
    // 13. М8: каждые сутки, как М5
    () => { if (idle(s, M.twoRings)) initialize(s, ctx, M.twoRings); },
    // 14. М9: провинций игрока > 5 → +15 суток; срок → Initialize, затем дата М10 (если не назначена)
    () => {
      if (notTimed(s, M.josdaPre) && idle(s, M.josdaPre) && playerProvinces(s) > JOSDA_PRE_MIN_PROVINCES)
        setTime(s, M.josdaPre, today, JOSDA_PRE_DAYS);
      if (due(s, M.josdaPre, today)) {
        initialize(s, ctx, M.josdaPre);
        if (notTimed(s, M.josda)) setTime(s, M.josda, today, spanDays(P.MISSION_010_YEARLEFT, 0, 0));
      }
    },
    // 15. М10: срок → М9 без исхода — слот 12 (молчаливый провал); затем Initialize (автовход в 38)
    () => {
      if (due(s, M.josda, today)) {
        if (mission(s, M.josdaPre).flags[COMPLETE] === RESULT.none) descrOf(M.josdaPre).forceFail?.(mctx(s, ctx, M.josdaPre));
        initialize(s, ctx, M.josda);
      }
    },
    // 16. М11: провинций игрока > 4 → +15 суток ✅
    () => {
      if (notTimed(s, M.theWall) && idle(s, M.theWall) && playerProvinces(s) > THE_WALL_MIN_PROVINCES)
        setTime(s, M.theWall, today, THE_WALL_DAYS);
      if (due(s, M.theWall, today)) initialize(s, ctx, M.theWall);
    },
  ];
}

/** Слот 3 таймера — Fire. */
function fire(s: GameState, ctx: SimContext, k: number, today: number): void {
  ctx.emit({ type: 'missionTimer', timer: k, day: today });
  if (k === T.dragon0) showInfo(ctx, M.dragon, infoKey(M.dragon)); // 0x8213440: только текст о Змее (mission06_info)
  else if (k === T.dragon1) dragon1(s, ctx);
  else fireSpain(s, ctx, k);
}

/** cMissionTimer_Dragon1::Fire 0x82134e0 📖 §2.T: провинция 43 — каждое здание без флага 2 → bld vslot +0xf4 (ruinBuilding ядра,
 *  core/ruin.ts: база cBuilding::vslot59 0x81b8600 — стройка заново, стадия 3, запасы 0, needLeft ≤ 70 % цены, люди внутри
 *  погибают ✅ сцены m6 (этап 28), dragon (этап 93); у 13 классов с пустым vslot59 — шахты, хижины миссий, палатка, дорожные камни… — ничего, этап 92); пещера (флаг 2)
 *  остаётся; Man_Die всем живым племён 0…10 (и игрока, и 9); владелец — нейтралы 7 («Province Destructed.»), без текста. */
function dragon1(s: GameState, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[PROV.dragon];
  if (!p) return;
  const bc = { s, ctx, n: M.dragon };
  // core/ruin.ts: у 13 классов с пустым vslot59 — ничего; люди внутри — Man_Die по порядку построек
  for (const b of p.buildings) if (!(b.unkC & TARGET_FLAG)) ruinBuilding(p, b, ctx.params, { die: m => killMan(bc, PROV.dragon, m, true) });
  for (let t = 0; t < Math.min(TRIBES, p.men.length); t++) {
    for (const m of menIn(p.men[t])) {
      const b = m.building ? p.buildings.find(x => x.index === m.building) : undefined; // Man_Vaporize: и из постройки, что не разрушена (шахта ✅)
      if (b?.workers.includes(m.index)) { b.workers = b.workers.filter(i => i !== m.index); b.menInside = b.workers.length; }
      m.building = 0;
      killMan(bc, PROV.dragon, m, true);
    }
    if (!isOpen(s, PROV.dragon)) { // закрытая провинция: призраки без ссылок исчезают (Man_Vaporize) ❓ когда
      p.men[t].groups = p.men[t].groups.filter(g => g.leader.doing !== DOING_GHOST);
      p.men[t].singles = p.men[t].singles.filter(m => m.doing !== DOING_GHOST);
    }
  }
  ctx.dispatch({ type: 'provinceChangeOwner', province: PROV.dragon, tribe: NEUTRAL, chain: true }); // Province_ChangeOwner(43, 7, 1) 📖
}
