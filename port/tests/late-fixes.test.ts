// Исправления этапа 28 по сверке поздней игры (stages/28-verify-late/out/scenarios.md «Исправления»), тест — ссылка на источник.
import { describe, expect, it } from 'vitest';
import { birthStep } from '../src/economy/formulas.ts';
import { selap } from './lib/realm.ts';

describe('Province_EatHealBirth 0x81db7e0 (cProvince.c): накопитель рождений — u32', () => {
  const P = selap();
  it('uVar9 = local_a0 * uVar9 + birthAccumulator — переполнение 2^32 после прыжка `date` на 10 лет (сцены m4, m6, m10 ✅)', () => {
    const sec = 3650 * 86400; // число: 10 лет в секундах (DAY_SECONDS · сутки)
    const n = 20; // число: взрослых (≤ MAX_EFFECTIVE_FUCKER)
    const unit = P.FUCK_PER_BIRTH * 86400; // число: DAY_SECONDS
    const wrapped = (Math.imul(n, sec) >>> 0);
    const r = birthStep(0, n, sec, 0, P);
    expect(r.births).toBe(Math.floor(wrapped / unit));
    expect(r.acc).toBe(wrapped % unit);
    expect(n * sec).toBeGreaterThan(2 ** 32); // число: без переполнения рождений было бы больше
    expect(r.births).toBeLessThan(Math.floor((n * sec) / unit));
  });
  it('без переполнения — как раньше: сутки, 6 взрослых', () => {
    const r = birthStep(0, 6, 86400, 0, P); // число: сутки, 6 взрослых
    expect(r).toEqual({ acc: 6 * 86400, births: 0 }); // число: 6 чел.·суток < FUCK_PER_BIRTH
  });
});
