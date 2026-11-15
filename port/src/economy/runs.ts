// Параметр реализации экономики (этап 11, критерий 9): чьи провинции ведёт суточная экономика (Emulate и EatHealBirth).
// Оригинал ведёт только провинции игрока (cProvince::Emulate, Province_EatHealBirth: owner == playerTribe), остальные
// «заморожены» — это умолчание `playerOnly`. Вариант `withPeople` — выбор порта, не поведение оригинала: ещё и провинции,
// где у хозяина есть живые люди (так игрушечный ИИ строит и учит по правилам экономики игрока). Провинции без своих людей
// (ИИ оригинала держит их армией-числом) и при нём заморожены: иначе пустая провинция ушла бы нейтралам (emptyDays).
// Формул и чисел здесь нет; наместник (Governor_Run) и сообщения игроку остаются только у игрока.

import { menOf, type GameEvent, type GameState, type Province, type SimContext } from '../core/index.ts';

/** Ведёт ли экономика провинцию (Emulate, EatHealBirth). */
export type EconomyRuns = (st: GameState, p: Province) => boolean;

/** Оригинал: только провинции игрока 📖 (pass.ts, food.ts). */
export const playerOnly: EconomyRuns = (st, p) => p.owner === st.save.game.playerTribe;

/** Порт (не оригинал): провинции игрока и все, где у хозяина есть живые люди. */
export const withPeople: EconomyRuns = (st, p) =>
  playerOnly(st, p) || (p.men[p.owner] !== undefined && menOf(p.men[p.owner]).some(m => m.cur[0] > 0));

/** Контекст для провинции не игрока: без сообщений экономики (оригинал их о чужих провинциях не шлёт — он их не ведёт). */
export function quietFor(st: GameState, p: Province, ctx: SimContext): SimContext {
  if (playerOnly(st, p)) return ctx;
  return { ...ctx, emit: (e: GameEvent) => { if (e.type !== 'economyMessage') ctx.emit(e); } };
}
