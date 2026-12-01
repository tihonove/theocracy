// Слой «хозяйство провинции» своего ИИ (этап 44; stages/44-ai2-economy/out/design.md, правило Х-0 — ритм и отсев):
// провинции племени решают по очереди — раз в ECON_PERIOD суток, со сдвигом по номеру провинции (design §2.4 проекта
// этапа 43); решение провинции — расстановка людей (labour.ts: Х-1…Х-4), стройка и сброс лишнего (build.ts: Х-5, Х-6).
// Отсев: снимающие людей команды — раньше ставящих (иначе ставить некого), внутри — еда > стройка > прочее; за вызов
// не больше MAX_COMMANDS (остальное решится в следующий срок провинции). Провинцию, где сейчас игрок, не трогает.

import type { AiObservation, Command, SimContext } from '../core/index.ts';
import { planBuild, planTrash } from './build.ts';
import { planLabour, PRIO, type Planned } from './labour.ts';
import type { Locked } from './materialize.ts';
import { observeProvince } from './observe.ts';
import type { Ai2Params } from './params.ts';
import { noRules, type Rules } from './rules.ts';

/** Что слою нужно от сборки: запертые миссией провинции и знание правил (index.ts Ai2Env). */
export interface LayerEnv { readonly locked: Locked; readonly rules: Rules }

/** Х-0: решает ли провинция `province` в сутки `day`. */
export const isDue = (day: number, province: number, P: Readonly<Ai2Params>): boolean =>
  day % P.ECON_PERIOD === province % P.ECON_PERIOD;

/** Х-0: отсев — снимающие раньше ставящих, затем по приоритету (порядок внутри сохраняется), не больше MAX_COMMANDS. */
export function select(planned: readonly Planned[], P: Readonly<Ai2Params>): Command[] {
  return planned.map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.phase - b.p.phase || PRIO.indexOf(a.p.prio) - PRIO.indexOf(b.p.prio) || a.i - b.i)
    .slice(0, P.MAX_COMMANDS).map(x => x.p.cmd);
}

/** Решения хозяйства племени `obs.tribe` за сутки. */
export function provinceLayer(obs: AiObservation, P: Readonly<Ai2Params>, ctx: SimContext, env: LayerEnv = { locked: () => false, rules: noRules }): Command[] {
  const s = obs.state, tribe = obs.tribe, day = s.save.game.realm.day, params = ctx.params;
  const planned: Planned[] = [];
  s.save.game.realm.provinces.items.forEach((p, i) => {
    if (p.owner !== tribe || env.locked(s, i) || !isDue(day, i, P)) return;
    const o = observeProvince(s, tribe, i, { rules: env.rules, params });
    if (o.open) return;
    const labour = planLabour(o, tribe, P, env.rules, params);
    planned.push(...labour.planned, ...planTrash(o, tribe, P, params));
    const terrain = ctx.terrain?.(i) ?? null;
    const place = terrain ? env.rules.placer(s, i, terrain, params) : null;
    const anchors = p.buildings.filter(b => b.tribe === tribe).map(b => ({ x: b.x, y: b.y }));
    const build = planBuild(o, tribe, P, env.rules, params, labour, place, anchors);
    if (build) planned.push(build);
  });
  return select(planned, P);
}
