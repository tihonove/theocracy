// Модуль миссий Prophecy (этап 12): заменяет заглушку шва `missions` ядра (MissionsModule, src/core/seams.ts).
// Реализация «original» — обработчик миссий оригинала (cMissionHandler: 12 миссий, 4 таймера, испанцы, конец игры).
// Спецификация — stages/12-missions/out/formulas.md; источник — stages/4-balance/out/balance/missions.md и псевдокод.
//
// Кусок В1: шов, обработчик суток, автомат миссий, таймеры, испанцы, конец игры, запрос «держит провинцию» (ИИ).
// Миссии внутри провинции (расстановка людей, цели, награды) — заготовки TODO(В2) в descr/.

import type { MissionsModule, SimContext, GameState, Command } from '../core/index.ts';
import { SPAIN, sync } from './handler.ts';
import { dailyTick } from './daily.ts';
import { earlyArrival } from './spain.ts';
import { enterProvince, failAll, leaveProvince, ownerToSpain, tickResults } from './machine.ts';
import { checkGameEnd } from './gameend.ts';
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
    day: (s, ctx) => run(s, () => dailyTick(s, ctx, s.save.game.realm.day)),
    afterDays: (s, ctx) => run(s, () => earlyArrival(s, ctx)),
    check: (s, ctx) => prophecy(s) ? checkGameEnd(s, ctx) : null,
    provinceEnter: (s, p, ctx) => run(s, () => enterProvince(s, p, ctx)),
    provinceFrame: (s, p, ctx) => run(s, () => tickResults(s, p, ctx)),
    provinceLeave: (s, p, ctx) => run(s, () => leaveProvince(s, p, ctx)),
    ownerChanged: (s, p, _from, to, ctx) => { if (to === SPAIN) run(s, () => ownerToSpain(s, p, ctx)); },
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
export * from './gameend.ts';
export * from './windows.ts';
export * from './people.ts';
export { DESCR, descrOf, type MissionDescr, type MCtx } from './descr/index.ts';
