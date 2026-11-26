// check:full (THEO_FULL=1, живой эталон), этап 21, критерий 3: пересъёмка сценариев звука скриптом
// stages/21-sound/src/soundlog.py (record --out — в свежий каталог work/21-sound/full/<метка>/, out/records не трогается) и сверка
// порта с новой записью так же, как tests/sound/scenarios.test.ts по записям в git. ~3 мин (эталон под блокировкой).
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from '../lib/data.ts';
import { readRec, replay, verdict } from '../sound/replay.ts';

const R4 = '10-realm/scenarios/m4-w-22-enter/before.tsg';
const RUNS: [string, string | null, number][] = [['province', null, 3], ['enter-22', R4, 5], ['work-loops', '5-core/saves/s6-year/X.tsg', 9]];

describe('эталон: сценарии звука сняты заново и сошлись с портом (сервер игры — строка в строку)', () => {
  it('province, enter-22, work-loops', async () => {
    const out = join(workDir(), '21-sound/full', `full-${Date.now()}`);
    execFileSync('python3', ['-I', join(repoRoot, 'stages/21-sound/src/soundlog.py'), 'record', ...RUNS.map(r => r[0]), '--out', out],
      { stdio: 'inherit', timeout: 1_800_000 });
    for (const [name, save, n] of RUNS) {
      const rec = readRec(`${name}-1`, out);
      const v = verdict(rec, (await replay(rec, save)).log);
      expect(v.srv[1].oracle, name).toBe(n);
      expect(v.srv[1].diff, name).toEqual([]);
      expect(v.probes.port, name).toEqual(v.probes.oracle);
    }
  }, 2_000_000);
});
