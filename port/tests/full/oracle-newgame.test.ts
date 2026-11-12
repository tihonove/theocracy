// check:full (THEO_FULL=1, живой эталон): новая партия ПОРТА (port-saves «new-province» — тот же код, что play.html)
// в эталоне: Load → Realm → пересохранение Q → вход в провинцию 25 → кадры → Realm → сохранение R
// (stages/7-economy/src/newgame_oracle.py). Записи — work/7-economy/newgame/ (манифест stages/7-economy/out/
// manifest-newgame.sha256); по записям без эталона сверяет tests/newgame-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { buildPortSaves } from '../lib/port-saves.ts';
import { checkNewGameRecord, NEWGAME_DIR } from '../lib/newgame-oracle.ts';

describe('эталон: новая партия порта загружается и входит в провинцию (критерий 10 этапа 7)', () => {
  it('P → Load → Realm → Q; провинция 25 без падения; R', async () => {
    const p = (await buildPortSaves()).find(x => x.name === 'new-province')!;
    const d = NEWGAME_DIR();
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'P.tsg'), p.bytes);
    writeFileSync(join(d, 'P.json'), JSON.stringify({ slot: p.slot, title: p.title, note: p.note }, null, 1) + '\n');
    execFileSync('python3', ['-I', join(repoRoot, 'stages/7-economy/src/newgame_oracle.py'), 'shoot'], { stdio: 'inherit', timeout: 1_800_000 });
    const c = await checkNewGameRecord(p.bytes);
    console.log(JSON.stringify(c));
    expect(c.loadingOk && c.savingOk && c.province && !c.fatal).toBe(true);
  }, 2_000_000);
});
