// Общее для тестов миссий (этап 12): новая партия, контекст модуля с журналом событий и команд, прогон суток обработчика.
import type { Command, GameEvent, GameState, Mission, Params, SimContext } from '../../src/core/index.ts';
import { addDays, dayToDate, formatDay } from '../../src/core/index.ts';
import { dailyTick, mission, timer, landingsLeft } from '../../src/missions/index.ts';
import { selap, start } from './economy.ts';
import { forceRnd } from './ai.ts';

export { selap, start, forceRnd };

export interface MCtx extends SimContext { events: GameEvent[]; dispatched: Command[] }

/** Контекст модуля: события и команды — в журнал; `run` — исполнить команду (по умолчанию provinceChangeOwner — владелец). */
export function mctx(s: GameState, params: Params = selap(), run?: (c: Command) => void): MCtx {
  const events: GameEvent[] = [], dispatched: Command[] = [];
  return {
    params, rng: s.rng.main, events, dispatched,
    emit: e => { events.push(e); },
    dispatch: c => {
      dispatched.push(c);
      if (run) run(c);
      else if (c.type === 'provinceChangeOwner') s.save.game.realm.provinces.items[c.province].owner = c.tribe;
    },
  };
}

/** N суток обработчика, как цикл ядра: DailyTick(сегодня), затем дата Realm + 1. */
export function days(s: GameState, ctx: SimContext, n: number): void {
  for (let i = 0; i < n; i++) {
    dailyTick(s, ctx, s.save.game.realm.day);
    s.save.game.realm.day = addDays(s.save.game.realm.day, 1);
  }
}

export const own = (s: GameState, prov: number, tribe = s.save.game.playerTribe): void => {
  s.save.game.realm.provinces.items[prov].owner = tribe;
};
/** Флаги миссии [complete, active, initialized, timeIsActive, firstTime] строкой «00011». */
export const flags = (s: GameState, n: number): string => mission(s, n).flags.join('');
export const fl = (m: Mission): string => m.flags.join('');
export const date = formatDay;
export { dayToDate };

/** Обработчик строкой (как печать formulas §3.4) — для сверки с сохранением эталона. */
export function handlerText(s: GameState): string {
  const h = s.save.game.missions;
  const t = h.timers.map((x, k) => `T${k} ${x.day ? date(x.day) : '0'} ${x.flags.join('.')}${x.extra.length ? ` L${landingsLeft(timer(s, k))}` : ''}`);
  const m = h.missions.map((x, i) => `M${i + 1} ${x.day ? date(x.day) : '0'} ${fl(x)}${x.extra.length ? `+${x.extra.join('')}` : ''}`);
  return [`day ${date(h.day)}`, ...t, ...m].join('\n');
}
