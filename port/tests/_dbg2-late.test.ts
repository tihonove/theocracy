import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, resolveModules, stepInPlace, PROVINCE_FRAME_US } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { gameFile } from './lib/data.ts';
import { selap } from './lib/realm.ts';
import { playWorld } from './playthrough/lib/play.ts';
import { sceneDir } from './lib/late.ts';
it('dbg2', async () => {
  const id = process.env.SCENE!, prov = +process.env.PROV!;
  const s = loadGame(new Uint8Array(readFileSync(join(sceneDir(id), 'before.tsg'))));
  const world = { ...await playWorld(s, [prov]), gameText: (p: string) => parseTextFile(gameFile(p)).data };
  const mods = resolveModules(PLAY_MODULES, REGISTRY), P = selap();
  const t = (c: any[], dt: number) => stepInPlace(s, { dtUs: dt, commands: c }, mods, P, world);
  console.log('before', s.rng.main.count);
  t([{ type: 'enterProvince', province: prov }], 0);
  const row = [s.rng.main.count];
  for (let k = 0; k < 200; k++) { t([], PROVINCE_FRAME_US); row.push(s.rng.main.count); }
  console.log(row.join(' '));
  t([{ type: 'leaveProvince' }], 0); console.log('after leave', s.rng.main.count);
}, 600000);
