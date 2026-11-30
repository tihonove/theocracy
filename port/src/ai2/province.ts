// Слой «хозяйство провинции» своего ИИ (этап 44): еда, стройка цепочек, работы, обучение — командами игрока в своих
// провинциях. На этапе 43 пуст: ничего не решает.

import type { AiObservation, Command, SimContext } from '../core/index.ts';
import type { Ai2Params } from './params.ts';

/** Решения хозяйства племени `obs.tribe` за сутки. */
export function provinceLayer(_obs: AiObservation, _p: Readonly<Ai2Params>, _ctx: SimContext): Command[] {
  return [];
}
