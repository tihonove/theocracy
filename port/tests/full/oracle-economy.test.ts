// check:full (THEO_FULL=1, живой эталон), этап 7, критерий 3: пересъёмка сценария e7-work (лесопилка 8 рабов, ферма
// 4 раба, Load → 20/40/60 суток Realm → сохранения) скриптом stages/7-economy/src/economy_oracle.py в свежий каталог
// work/7-economy/full/<метка>/ и сверка порта с ним (как tests/economy-oracle.test.ts по записям). ~4 мин.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { loadGame, readSave } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from '../lib/data.ts';
import { compareEconomy, newbornsSeen, runDaysWithBirths, scenFile, scenMeta, scenSave, showDiff } from '../lib/economy-oracle.ts';

describe('эталон: сценарий экономики снят заново и сошёлся с портом', () => {
  it('e7-work: 3 вехи, разница по полям экономики 0', () => {
    const tag = `full-${Date.now()}`;
    const out = join(workDir(), '7-economy/full', tag);
    execFileSync('python3', ['-I', join(repoRoot, 'stages/7-economy/src/economy_oracle.py'), 'e7-work', '--tag', tag, '--out', out],
      { stdio: 'inherit', timeout: 1_800_000 });
    const id = join(out, 'e7-work');
    const meta = scenMeta(id);
    expect(meta.saves.length).toBe(3); // число: вехи 20/40/60 суток (TIMED в economy_oracle.py)
    const s = loadGame(scenFile(id, 'before.tsg'));
    const afters = meta.saves.map(sv => scenSave(id, sv.file));
    const seen = newbornsSeen(readSave(scenFile(id, 'before.tsg')), afters);
    for (const a of afters) {
      runDaysWithBirths(s, a.game.realm.day, seen);
      expect(showDiff(compareEconomy(s.save, a))).toBe('');
    }
  }, 2_000_000);
});
