// Этап 44, критерий 3: сценарии своего ИИ со стартового состояния — партия Prophecy без игрока 3 года (арена), сиды 42 и 7;
// пороги журнала STAGE.md (44-1…44-4, Г-1, Ц-1, С-1) — scripts/ai2-scenarios-lib.ts `checks`. Остальные сиды, медиана 44-3
// и время 44-5 — tests/full/ai2-arena.test.ts (THEO_FULL). Отчёт — stages/44-ai2-economy/out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { CHECK_SCENARIOS, checks, runScenario } from '../../scripts/ai2-scenarios-lib.ts';

const files = diskFiles();

describe('сценарии своего ИИ: старт Prophecy, 3 года (пороги журнала STAGE.md)', () => {
  for (const sc of CHECK_SCENARIOS.filter(x => !x.states.length))
    it(sc.id, async () => {
      const r = await runScenario(files, sc);
      const rows = checks(r);
      expect(rows.length).toBeGreaterThan(30); // число: 5 племён × 6 порогов + сумма
      expect(rows.filter(c => !c.ok).map(c => `${c.tribe}: ${c.threshold} — ${c.value}`)).toEqual([]);
    }, 300_000);
});
