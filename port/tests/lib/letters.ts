// Этап 90: такт ядра в прогонах без окон. Письмо державы (diplomacyLetter из хода ИИ) прерывает сутки и запирает время Realm
// (core/step.ts dayRest, FUN_08162390); прогоны суток против записей эталона письма «закрывают» сразу: остаток суток — нулевыми
// тактами, замки писем снимаются (игрок нажал Pause) — так же, как скрипты съёмки эталона.
import { stepInPlace, type GameEvent, type GameState, type ModuleSet, type Params, type StepInput, type World } from '../../src/core/index.ts';

export function stepPastLetters(s: GameState, input: StepInput, mods: ModuleSet, params: Params, world?: World): GameEvent[] {
  const ev = stepInPlace(s, input, mods, params, world);
  while (s.dayRest?.letter && s.screen.kind === 'realm') ev.push(...stepInPlace(s, { dtUs: 0 }, mods, params, world));
  s.timer.locks = Math.max(0, s.timer.locks - ev.filter(e => e.type === 'diplomacyLetter').length);
  return ev;
}
