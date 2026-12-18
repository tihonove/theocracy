// Этап 74, п. 4: верховные жрецы игрока в пров. 32 сохранения человека save02 — в лесу ли, ближайшие клетки людей в лесу.
//   cd stages/74-tails/src && node --import ./register.mjs forest-cells.ts [провинция=32]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { menOf } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { screenPeople } from '../../../port/src/view/province/screen.ts';

const PROV = Number(process.argv[2] ?? 32);
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const app = await AppSession.open(files);
const s = await openSession(buildCatalog(readOracleDescs(), ['save02.tsg']), src,
  parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PROV}&t=0`));
const p = s.state.save.game.realm.provinces.items[PROV]!;
const sc = await provinceLabScreen(app, s.state, { prov: PROV });
const forest = screenPeople(app.res, sc)!.forest!;
const men = p.men.flatMap(menOf);
const occ = new Set(men.map(m => `${m.x},${m.y}`));
for (const m of men.filter(m => m.isHighPriest && m.tribe === 0)) {
  console.log(`#${m.index} caste ${m.caste} sphere ${m.sphere} (${m.x},${m.y}) forest=${forest(m)} building=${m.building}`);
  const c: [number, number, number][] = [];
  for (let dy = -120; dy <= 120; dy++) for (let dx = -40; dx <= 40; dx++) {
    const x = m.x + dx, y = m.y + dy;
    if (y < 320 && forest({ ...m, x, y }) && !occ.has(`${x},${y}`) && [[-1,0],[1,0],[0,-1],[0,1],[0,-2],[0,2]].every(([a,b]) => forest({ ...m, x: x + a, y: y + b }))) c.push([x, y, dx * dx * 4 + dy * dy]);
  }
  c.sort((a, b) => a[2] - b[2]);
  console.log('  лес рядом:', c.slice(0, 12).map(([x, y]) => `(${x},${y})`).join(' '));
}
console.log('люди в лесу:', men.filter(m => forest(m)).length, 'из', men.length);
