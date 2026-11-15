// Кадры и сохранения эталона куска В1 этапа 16 (stages/16-panels-rest/src/v1_frames.py): work/16-panels-rest/v1/.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, type GameState } from '../../src/core/index.ts';
import { workDir } from './data.ts';

export const V1 = join(workDir(), '16-panels-rest/v1');
export const v1Frame = (set: string, name: string) => {
  const b = readFileSync(join(V1, 'frames', set, `${name}.png`));
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
};
export const v1Has = (set: string) => existsSync(join(V1, 'frames', set, 'run.json'));
export const v1Save = (rel: string): GameState => { const b = readFileSync(join(V1, rel)); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), null); };
export const v1After = (): GameState => { const b = readFileSync(join(V1, 'frames/v1-new/after.tsg')); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), null); };
