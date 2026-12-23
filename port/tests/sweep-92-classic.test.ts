// Этап 92, перебор (3), режим «classic»: все провинции init.dat × (вид хозяина + вход игрока с каждой точки входа) через AppSession —
// картинки построек загружены, след не чёрный, тайл 0 — чёрный ромб, как у оригинала ✅. Что и как — tests/lib/sweep-92.ts.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDING_TYPES } from '../src/core/index.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';
import { dropped, entryCount, provinceCount, visit } from './lib/sweep-92.ts';

const HAS = existsSync(join(gameDir(), 'data'));
describe.skipIf(!HAS)('этап 92, перебор (3), classic: провинции × вход', () => {
  const n = HAS ? provinceCount() : 0;
  for (let P = 0; P < n; P++) {
    it(`провинция ${P}`, async () => {
      const found: string[] = [];
      for (let e = -1; e < entryCount(P); e++) {
        const v = await visit('classic', P, e, t => BUILDING_TYPES[t]);
        expect(v.buildings).toBeGreaterThan(0);
        found.push(...v.problems.map(x => `${e < 0 ? 'хозяин' : `вход ${e}`}: ${x}`));
      }
      expect(found).toEqual([]);
    }, 300_000);
  }
  it('второе племя ИИ убрано только в провинции 11 (init.dat)', () => { if (dropped.size) expect([...dropped]).toEqual([11]); });
});
