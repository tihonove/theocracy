// Этап 74, п. 5: порт — счётчик кадра предметов на земле (+0x210, Man.mitem.unk) столицы 25 сохранения человека save02,
// тот же путь, что oracle74.py: Load → 25 (такты) → Realm (дни) → 32 (такты). Печать: счётчики предметов 25 на каждом шаге.
//   cd stages/74-tails/src && node --import ./register.mjs mitem-closed.ts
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

const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const s = await openSession(buildCatalog(readOracleDescs(), ['save02.tsg']), src,
  parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=25&t=0`));
const g = s.state.save.game;
const items = () => menOf(g.realm.provinces.items[25]!.men[9]!).filter(m => m.caste === 5).map(m => m.mitem!.unk);
const date = () => g.realm.day;
const show = (tag: string) => console.log(`${tag.padEnd(14)} экран ${s.state.screen.kind}${'province' in s.state.screen ? ' ' + s.state.screen.province : ''} такт ${s.ticks} дата ${date()} c210 ${items().join(',')}`);
show('load');
s.step(); show('in25 t1');
for (let i = 0; i < 7; i++) s.step(); show('in25 +7');
await s.send({ type: 'leaveProvince' }); s.step(); show('realm'); await s.send({ type: 'resume' });
for (let i = 0; i < 150; i++) s.step(); show('realm +150');
await s.send({ type: 'enterProvince', province: 32 }); s.step(); show('in32');
for (let i = 0; i < 73; i++) s.step(); show('in32 +73');
await s.send({ type: 'leaveProvince' }); s.step(); await s.send({ type: 'enterProvince', province: 25 }); s.step(); show('back25');
