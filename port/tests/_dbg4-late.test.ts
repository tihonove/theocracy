import { it } from 'vitest';
import { resolveModules } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { replayScene } from './lib/late.ts';
it('dbg4', async () => {
  const mods = resolveModules(PLAY_MODULES, REGISTRY) as any;
  for (const [a, f] of [['missions', 'provinceEnter'], ['combat', 'radarPrep'], ['ai', 'provinceEnter'], ['economy', 'provinceEnter'], ['combat', 'mapPrep'], ['combat', 'shellEnter']]) {
    const g = mods[a][f]; if (!g) continue;
    mods[a][f] = (s: any, ...r: any[]) => { const c0 = s.rng.main.count; const v = g(s, ...r); console.log(`${a}.${f}: ${c0} → ${s.rng.main.count}`); return v; };
  }
  await replayScene(process.env.SCENE!, { mods });
}, 600000);
