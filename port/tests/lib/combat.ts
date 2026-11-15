// Общее для тестов боя: среда CombatEnv над новой партией Prophecy (качество и отношения племён из init.dat), бойцы
// касты по cMan::cMan + Man_RecalcStats (createMan экономики — тот же конструктор, что у игры), мир предметов.
import { CASTES, rngInit, type GameState, type Params, type RngState } from '../../src/core/index.ts';
import { createMan } from '../../src/economy/index.ts';
import { fighterOf, recalc, type CombatEnv, type Fighter, type ItemWorld } from '../../src/combat/index.ts';
import { ctxOf, hall, selap, start } from './economy.ts';

export interface TestEnv extends CombatEnv { dead: Fighter[]; s: GameState }

/** Среда боя над состоянием партии: качество — Tribe.unkRect, отношения — Tribe.relation; смерть записывается. */
export function envOf(s: GameState = start(), params: Params = selap(), rng: RngState = rngInit()): TestEnv {
  const dead: Fighter[] = [];
  return {
    s, params, rng, dead, playerTribe: s.save.game.playerTribe,
    quality: t => s.save.game.tribes[t]?.unkRect ?? [100, 100, 100, 100], // число: качество по умолчанию 100 %
    relation: (of, to) => s.save.game.tribes[of]?.relation[to] ?? 0,
    die: f => { dead.push(f); },
  };
}

export const caste = (name: string): number => {
  const i = CASTES.indexOf(name);
  if (i < 0) throw new Error(`нет касты ${name}`);
  return i;
};

/** Новый боец касты `name` племени `tribe` (cMan::cMan; провинция игрока), опыт `xp` и пересчёт. */
export function man(env: TestEnv, name: string, tribe = 0, xp = 0, leader: Fighter | null = null): Fighter {
  const m = createMan(env.s, hall(env.s), caste(name), tribe, 0, ctxOf(env.s, env.params));
  const f = fighterOf(m, leader);
  if (leader) leader.members.push(f);
  m.xp = xp;
  recalc(f, env);
  return f;
}

/** Мир предметов: соседи и «перед собой» — списками теста. */
export function world(opts: { front?: Fighter | null; around?: Fighter[]; dir?: (a: Fighter, b: Fighter) => number } = {}): ItemWorld & { stopped: Fighter[] } {
  const stopped: Fighter[] = [];
  return {
    stopped,
    inFront: () => opts.front ?? null,
    around: () => opts.around ?? [],
    dirTo: opts.dir ?? ((a: Fighter) => a.man.dir),
    stop: f => { stopped.push(f); },
  };
}
