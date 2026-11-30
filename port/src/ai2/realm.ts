// Слой «держава» своего ИИ (этап 45): походы настоящими людьми, оборона, дипломатия, столица — командами игрока на карте
// Realm. На этапе 43 пуст: ничего не решает. Бой внутри провинции — оригинальный боевой ИИ (этап 17), не здесь.

import type { AiObservation, Command, SimContext } from '../core/index.ts';
import type { Ai2Params } from './params.ts';

/** Решения державы племени `obs.tribe` за сутки. */
export function realmLayer(_obs: AiObservation, _p: Readonly<Ai2Params>, _ctx: SimContext): Command[] {
  return [];
}
