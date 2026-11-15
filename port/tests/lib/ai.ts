// Общее для тестов ИИ (этап 11): новая партия, контекст с описаниями племён, управление ГСЧ, прогон суток с ИИ.
import type { Command, EmpireAI, GameEvent, GameState, Params, RngState, SimContext } from '../../src/core/index.ts';
import { RNG_A, RNG_C, RND_DIVISOR } from '../../src/core/index.ts';
import { aiCommand } from '../../src/ai/index.ts';
import { selap, start, tribeDescr, runDays } from './realm.ts';

export { selap, start, tribeDescr, runDays };

/** Обратный к A по модулю 2^32 (A нечётно). */
const INV_A = (() => {
  const M = 1n << 32n, a = BigInt(RNG_A);
  let x = 1n;
  for (let i = 0; i < 6; i++) x = (x * (2n - a * x)) % M; // метод Ньютона для обратного по 2^k
  return ((x % M) + M) % M;
})();

/** Подставить состояние ГСЧ так, чтобы следующий Rnd() был ≈ u (0 ≤ u < 1). */
export function forceRnd(r: RngState, u: number): void {
  const target = BigInt(Math.floor(u * RND_DIVISOR));
  const M = 1n << 32n;
  r.x = Number((((target - BigInt(RNG_C)) % M + M) * INV_A) % M);
}

export interface AiCtx extends SimContext { events: GameEvent[]; dispatched: Command[] }

/** Контекст модуля ИИ: ГСЧ состояния, описания tribe%d.dsc; dispatch — в журнал и (по желанию) исполнителю ИИ. */
export function aiCtx(s: GameState, params: Params = selap(), run = true): AiCtx {
  const events: GameEvent[] = [], dispatched: Command[] = [];
  const ctx: AiCtx = {
    params, rng: s.rng.main, tribeDescr, events, dispatched,
    emit: e => { events.push(e); },
    dispatch: c => { dispatched.push(c); if (run) aiCommand(s, c, ctx); },
  };
  return ctx;
}

/** Память ИИ племени (есть всегда у 1…7 в Prophecy). */
export const mem = (s: GameState, t: number): EmpireAI => s.save.game.empireAI[t]!;

/** Партия после начальной расстановки ИИ (4 суток: шаги 0…3, как save00.tsg эталона). */
export function afterInit(): GameState {
  const s = start();
  runDays(s, 4, [], 'realm=original,ai=original');
  return s;
}
