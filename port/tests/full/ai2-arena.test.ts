// Этап 44, критерий 3 (полный набор, THEO_FULL — эталон не нужен, но прогон долгий: ≈ 13 партий по 3 года): арена 3 года ×
// 5 сидов со старта (44-1…44-4, Г-1, Ц-1, С-1 по каждому; 44-3 — медиана по сидам; 44-5 — время арены) и каждое состояние
// каталога states/built/ai2.ts отдельной партией. Обычный check — tests/ai2/scenarios-*.test.ts (10 сценариев).
// Отчёт с теми же числами — `node scripts/ai2-scenarios.ts --set full --out ../stages/44-ai2-economy/out`.
import { describe, expect, it } from 'vitest';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { checks, FULL_SCENARIOS, median, runScenario, THRESHOLDS, YEARS, type ScenarioResult } from '../../scripts/ai2-scenarios-lib.ts';

const files = diskFiles();

describe('свой ИИ: арена 3 года × 5 сидов и каждое состояние каталога (THEO_FULL)', () => {
  it('пороги журнала STAGE.md: каждый сценарий; 44-3 — медиана по сидам; 44-5 — арена не дольше 10 минут', async () => {
    const results: ScenarioResult[] = [];
    for (const sc of FULL_SCENARIOS) results.push(await runScenario(files, sc));
    const bad = results.flatMap(r => checks(r)).filter(c => !c.ok).map(c => `${c.scenario} / ${c.tribe}: ${c.threshold} — ${c.value}`);
    expect(bad).toEqual([]);
    const starts = results.filter(r => !r.scenario.states.length);
    const ratios = starts.map(r => r.tribes.reduce((a, t) => a + t.people[YEARS], 0) / r.tribes.reduce((a, t) => a + t.people[0], 0));
    expect(median(ratios)).toBeGreaterThanOrEqual(THRESHOLDS.growth);
    expect(starts.reduce((a, r) => a + r.wallMs, 0)).toBeLessThanOrEqual(THRESHOLDS.arenaMs);
  }, 1_800_000);
});
