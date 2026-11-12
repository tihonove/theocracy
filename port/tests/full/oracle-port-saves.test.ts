// check:full (THEO_FULL=1, живой эталон): сохранения, сделанные ПОРТОМ через интерфейс (tests/lib/port-saves.ts — тот же
// код, что play.html), эталон загружает через меню Load, показывает Realm и пересохраняет (stages/6-shell/src/port_saves.py).
// Записи — work/6-shell/port-saves/ и work/6-shell/frames/port-save-*/ (манифест stages/6-shell/out/manifest-port-saves.sha256);
// по записям без эталона сверяет tests/port-saves.test.ts.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSave } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { buildPortSaves, checkPortSave, PORT_SAVES_DIR } from '../lib/port-saves.ts';

describe('эталон: .tsg порта загружается (критерий 12 этапа 6)', () => {
  it('четыре сохранения порта → Load в эталоне → Loading OK, кадр Realm = порт, пересохранение = порт', async () => {
    const ps = await buildPortSaves();
    for (const p of ps) {
      const d = join(PORT_SAVES_DIR(), p.name);
      mkdirSync(d, { recursive: true });
      writeFileSync(join(d, 'P.tsg'), p.bytes);
      writeFileSync(join(d, 'P.json'), JSON.stringify({ slot: p.slot, title: p.title, note: p.note, intro: readSave(p.bytes).game.scenarioFlag !== 0 }, null, 1) + '\n');
    }
    execFileSync('python3', ['-I', join(repoRoot, 'stages/6-shell/src/port_saves.py'), 'shoot', ...ps.map(p => p.name)], { stdio: 'inherit', timeout: 1_800_000 });
    for (const p of ps) {
      const c = await checkPortSave(p);
      console.log(JSON.stringify(c));
      expect(c.loadingOk).toBe(true);
      if (c.intro) { expect(c.introShown).toBe(true); continue; }
      expect(c.savingOk).toBe(true);
      expect(c.qDiff).toBe(0);
      expect(c.frame.matched).toBe(c.frame.total);
    }
  }, 2_000_000);
});
