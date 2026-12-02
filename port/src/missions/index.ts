// Модуль миссий Prophecy (этап 12): заменяет заглушку шва `missions` ядра (MissionsModule, src/core/seams.ts).
// Реализация «original» — обработчик миссий оригинала (cMissionHandler: 12 миссий, 4 таймера, испанцы, конец игры).
// Спецификация — stages/12-missions/out/formulas.md; источник — stages/4-balance/out/balance/missions.md и псевдокод.
//
// Кусок В1: шов, обработчик суток, автомат миссий, таймеры, испанцы, конец игры, запрос «держит провинцию» (ИИ).
// Кусок В2: миссии внутри провинции — расстановка людей misiNNN.man, здания-цели, герои, предметы, вход/выход по требованию
// миссии (descr/, body.ts, mancfg.ts).

import type { MissionsModule, SimContext, GameState, Command } from '../core/index.ts';
import { SPAIN, liveOf, sync } from './handler.ts';
import { dailyTick, resumeDay } from './daily.ts';
import { earlyArrival } from './spain.ts';
import { allDone, enterProvince, failAll, keepsBattle, leaveProvince, ownerToSpain, tickResults } from './machine.ts';
import { checkGameEnd } from './gameend.ts';
import { puntEnter, puntFrame, puntLeave } from './punt.ts';
import { wallUfoFrame } from './descr/m11.ts';
import './events.ts';

const PROPHECY = 0; // число: scenarioId кампании Prophecy (cScenarioCampaign — только она)
const prophecy = (s: GameState): boolean => s.save.game.scenarioId === PROPHECY;

/** Вход модуля: только Prophecy; после — вторая копия обработчика = первой (formulas §3.1). */
function run(s: GameState, f: () => void): void {
  if (!prophecy(s)) return;
  f();
  sync(s);
}

/** Обработчик миссий оригинала. */
export function originalMissions(): MissionsModule {
  return {
    impl: 'original',
    day: (s, ctx) => run(s, () => { resumeDay(s, ctx); dailyTick(s, ctx, s.save.game.realm.day); }),
    afterDays: (s, ctx) => run(s, () => earlyArrival(s, ctx)),
    check(s, ctx) { // кадр Realm и конец выхода из провинции: сначала остаток суток, отложенный входом по требованию миссии
      if (!prophecy(s)) return null;
      run(s, () => resumeDay(s, ctx));
      return checkGameEnd(s, ctx);
    },
    provinceEnter: (s, p, ctx) => { // лодка cPunt — после MissionList_Start, не только в Prophecy (cProvince::vslot1; этап 23)
      run(s, () => enterProvince(s, p, ctx));
      puntEnter(s, p, ctx.emit);
    },
    provinceFrame: (s, p, ctx) => {
      puntFrame(s, p); // шаг ufoList cProvince::Do (cPunt::vslot2) — этап 23
      run(s, () => {
        wallUfoFrame({ s, P: ctx.params, ctx }, p); // тот же шаг ufoList: cWallDestruct::vslot2 (М11) — этап 41
        tickResults(s, p, ctx);
        const live = liveOf(s, ctx.params);
        if (live.exit) { live.exit = false; ctx.dispatch({ type: 'leaveProvince' }); } // prov+0x40aad (провал М6)
      });
    },
    provinceLeave: (s, p, ctx) => { run(s, () => leaveProvince(s, p, ctx)); puntLeave(s, p); if (s.missionsLive) s.missionsLive.wallUfo = null; }, // ufoList освобождается (cProvince::vslot2) // лодки — с ufoList (cProvince::vslot2)
    ownerChanged: (s, p, _from, to, ctx) => { if (to === SPAIN) run(s, () => ownerToSpain(s, p, ctx)); },
    // вопросы FUN_081d7e40 к списку миссий провинции (prov+0x40aa4 — только у обработчика кампании): этап 51
    keepsBattle: (s, p) => prophecy(s) && keepsBattle(s, p),
    allDone: (s, p) => !prophecy(s) || allDone(s, p),
    command(s: GameState, c: Command, ctx: SimContext): boolean {
      if (c.type !== 'missionsFailAll') return false;
      run(s, () => failAll(s, ctx));
      return true;
    },
  };
}

export * from './handler.ts';
export * from './machine.ts';
export * from './daily.ts';
export * from './spain.ts';
export * from './punt.ts';
export * from './gameend.ts';
export * from './windows.ts';
export * from './people.ts';
export * from './body.ts';
export * from './mancfg.ts';
export { THIEF_PATH } from './descr/m03.ts';
export { buildTargets, captureTargets, targetsLeft, TARGET_FLAG } from './descr/targets.ts';
export { DESCR, descrOf, type MissionDescr, type MCtx } from './descr/index.ts';
