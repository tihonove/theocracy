// Проба: где лес (клетка карты типа 3) рядом с людьми игрока — провинция P сохранения (по умолчанию новая партия, init.dat → 25).
//   cd port && node ../stages/33-feedback-3/src/probe-forest.ts [save.tsg] [провинция]
import { readFileSync } from 'node:fs';
import { loadGame, menOf } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { Resources } from '../../../port/src/view/index.ts';
import { cellIndex, manToCell, sceneMap, screenFiles } from '../../../port/src/view/province/index.ts';
import { requireGameDir } from '../../../port/src/platform/node/gamedir.ts';
import { join } from 'node:path';

const file = process.argv[2] ?? join(requireGameDir(), 'data/campaign/init.dat');
const pi = Number(process.argv[3] ?? 25);
const g = loadGame(new Uint8Array(readFileSync(file)));
const p = g.save.game.realm.provinces.items[pi];
const res = new Resources(diskFiles());
await res.load(screenFiles(p));
const m = sceneMap(res, p);
const men = p.men.flatMap(menOf).filter(x => x.building === 0);
console.log('men', men.length, 'tribes', [...new Set(men.map(x => x.tribe))], 'grid', m.grid.w, m.grid.h);
const own = men.filter(x => x.tribe === 0);
const cx = own.reduce((s, x) => s + x.x, 0) / own.length, cy = own.reduce((s, x) => s + x.y, 0) / own.length;
console.log('own centre (men cells)', cx.toFixed(1), cy.toFixed(1), 'vision', [...new Set(own.map(x => x.visionBase))]);
// ближайшие клетки людей, у которых под ними лес
let best: [number, number, number][] = [];
for (let y = 0; y < 3 * m.grid.h; y++) for (let x = 0; x < 3 * m.grid.w; x++) {
  const c = manToCell(x, y);
  if (c.x < 0 || c.y < 0 || c.y >= m.grid.h || c.x >= m.grid.w) continue;
  if (m.flags[cellIndex(m.grid, c.x, c.y)] !== 3) continue;
  best.push([Math.hypot(x - cx, (y - cy) / 2), x, y]);
}
best.sort((a, b) => a[0] - b[0]);
console.log('forest men-cells nearest', best.slice(0, 10));
const types = new Map<number, number>(); for (const f of m.flags) types.set(f, (types.get(f) ?? 0) + 1);
console.log('terrain types', [...types]);
