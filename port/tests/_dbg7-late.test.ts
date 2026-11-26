import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame } from '../src/core/index.ts';
import { alive, menBy, replayScene, sceneDir } from './lib/late.ts';
import { diffPaths } from './playthrough/lib/control.ts';
it('dbg7', async () => {
  const id = process.env.SCENE!;
  const run = await replayScene(id);
  const a = loadGame(new Uint8Array(readFileSync(join(sceneDir(id), 'after.tsg'))));
  for (let p = 0; p < 44; p++) { const d = diffPaths(alive(menBy(run.s, p)), alive(menBy(a, p))); if (d.length) console.log('@@', p, d.join('; ')); }
  console.log('@@ acc', run.s.save.game.realm.provinces.items.map((p, i) => p.owner === 0 ? `${i}:${p.birthAccumulator}/${a.save.game.realm.provinces.items[i].birthAccumulator} last ${p.lastEmulateDay}/${a.save.game.realm.provinces.items[i].lastEmulateDay}` : '').filter(Boolean).join(' '));
}, 600000);
