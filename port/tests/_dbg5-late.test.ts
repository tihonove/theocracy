import { it } from 'vitest';
import { alive, replayScene } from './lib/late.ts';
import { diffPaths } from './playthrough/lib/control.ts';
it('dbg5', async () => {
  for (const id of process.env.SCENES!.split(',')) {
    const run = await replayScene(id);
    console.log(`@@ ${id} lines=${run.lines} known=${JSON.stringify(run.daily.flatMap(d => d.diff.map(x => `${d.day} ${x}`)))}`);
    for (const v of run.visits) console.log(`@@ ${id} visit ${v.prov} men=${JSON.stringify(diffPaths(alive(v.byPort), alive(v.byOracle ?? {})))} in=${JSON.stringify(diffPaths(v.mhInside, v.mhInsideOracle ?? v.mhInside))} after=${JSON.stringify(diffPaths(v.mhAfter, v.mhAfterOracle ?? v.mhAfter))} own=${JSON.stringify(diffPaths(v.ownersAfter, v.ownersAfterOracle ?? v.ownersAfter))}`);
    console.log(`@@ ${id} windows=${JSON.stringify(run.windows)}`);
  }
}, 900000);
