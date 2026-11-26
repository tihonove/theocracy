import { it } from 'vitest';
import { start } from './lib/economy.ts';
import { playWorld } from './playthrough/lib/play.ts';
import { buildGrid, freeCell, mapByteAt, passable } from '../src/combat/grid.ts';
it('cells', async () => {
  const s = start();
  const w = await playWorld(s, [25]);
  const t = (w as any).terrain?.(25) ?? (w as any).terrains?.[25];
  const g = buildGrid(t);
  for (const [x, y] of [[73,115],[71,114],[187,331],[185,330],[185,335],[184,332]]) console.log('cell', x, y, mapByteAt(g, x, y).toString(16), passable(mapByteAt(g, x, y)), freeCell(g, x, y));
}, 120000);
