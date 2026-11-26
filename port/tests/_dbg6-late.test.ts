import { it } from 'vitest';
import { resolveModules } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { replayScene } from './lib/late.ts';
it('dbg6', async () => {
  const mods = resolveModules(PLAY_MODULES, REGISTRY) as any;
  let n = 0;
  for (const [a, f] of [['economy', 'provincesPass'], ['magic', 'provincesPass'], ['missions', 'day'], ['missions', 'afterDays'], ['realm', 'day'], ['realm', 'unitsAdvance'], ['ai', 'think']]) {
    const g = mods[a][f]; if (!g) continue;
    mods[a][f] = (x: any, ...r: any[]) => { const s = x.state ?? x; const c0 = s.rng.main.count; const v = g(x, ...r); if (s.rng.main.count !== c0 && n < 30) { n++; console.log(`${s.save.game.realm.day} ${a}.${f}${x.tribe !== undefined ? '#' + x.tribe : ''}: ${c0} → ${s.rng.main.count}`); } return v; };
  }
  await replayScene(process.env.SCENE!, { mods });
}, 600000);
