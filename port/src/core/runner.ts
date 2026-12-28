// Прогон партии для приложения (лаборатория, страница игры): состояние + набор модулей + часы → такты.
// Сам ничего не решает: dt берёт из шва Clock, такт — stepInPlace, события отдаёт звуку и подписчику.
// Пауза, шаг и скорость лаборатории — здесь (это не пауза игры: игра ставится на паузу командой `pause`).

import type { Command, GameEvent } from './command.ts';
import type { Params } from './params/index.ts';
import type { GameState } from './state.ts';
import { clockDeltas } from './clock.ts';
import { stepInPlace } from './step.ts';
import { mapEditsOf, withMapEdits } from './mapedit.ts';
import type { ModuleSet, SimRules, SoundListener, World } from './seams.ts';
import { PROVINCE_FRAME_US } from './time.ts';

export interface Runner {
  readonly state: GameState;
  readonly modules: ModuleSet;
  /** Множитель настенного времени (лаборатория: 0.5, 1, 4 …). */
  speed: number;
  /** Пауза прогона (такты не идут, команды копятся). */
  halted: boolean;
  /** Отдать команду: исполнится в ближайшем такте. */
  send(c: Command): void;
  /** Такт по часам: dt = прошло по Clock × speed. Остановлен — 0 событий. */
  tick(): GameEvent[];
  /** Шаг вручную на dt мкс (по умолчанию — кадр провинции), даже если прогон остановлен. */
  stepBy(dtUs?: number): GameEvent[];
  /** Камера вида для звука (SoundModule.frame); null — звук берёт её из сохранения провинции. Ставит приложение (этап 21). */
  listener: (() => SoundListener | null) | null;
}

export function createRunner(state: GameState, modules: ModuleSet, params: Params, onEvents?: (e: GameEvent[]) => void, world?: World, rules?: SimRules): Runner {
  modules.economy.loaded?.(state, params); // поля «из selap при загрузке» (seams.ts EconomyModule.loaded)
  const delta = clockDeltas(modules.clock);
  let queue: Command[] = [];
  const run = (dtUs: number): GameEvent[] => {
    const commands = queue;
    queue = [];
    const ev = stepInPlace(state, { dtUs, commands }, modules, params, world, rules);
    if (ev.length) { modules.sound.play(ev, state); onEvents?.(ev); }
    modules.sound.frame?.(state, dtUs, { listener: r.listener?.() ?? null, terrain: p => withMapEdits(world?.terrain(p, state.edgeFramed ?? true) ?? null, mapEditsOf(state, p)) }); // этап 21; этап 30: край мира — как у такта (step.ts: бой без рамки)
    return ev;
  };
  const r: Runner = {
    state, modules, speed: 1, halted: false, listener: null,
    send(c) { queue.push(c); },
    tick() {
      const d = delta();
      return r.halted ? [] : run(Math.round(d * r.speed));
    },
    stepBy(dtUs = PROVINCE_FRAME_US) { return run(dtUs); },
  };
  return r;
}
