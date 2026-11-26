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

// Province_ChangeOwner(prov, new, 1) 0x81d6570 → Province_TransferTribe(prov, t, new, 1) 0x81d6340: каждый живой человек
// прежних племён понижается «до упора» (FUN_081bf000 → Man_CloneAsCaste 0x81bed40, 2 Rnd конструктора) ✅ сцена m10f
// (М10: 38 → Iztahuacan, все 67 — рабы, ГСЧ +104 побитово). Исполняет Realm (realm/province.ts transferTribeChain).
import { resolveModules, stepInPlace, menOf, type GameState } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { DEMOTE } from '../src/combat/capture.ts';
import { FIGHTER } from '../src/economy/men.ts';
import { DEMOTE_CASTE, FIGHTER_CASTES } from '../src/realm/province.ts';
import { start } from './lib/economy.ts';

describe('Province_ChangeOwner с флагом 1 — понижение до рабов в закрытой провинции (TransferTribe 0x81d6340)', () => {
  const P = selap();
  const HOME = 25, TO = 4, SLAVE = 25, NO = 42; // число: провинция игрока, Iztahuacan, каста раба, «нельзя»
  const mods = resolveModules('realm=original', REGISTRY);
  const living = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME].men[TO]).filter(m => m.cur[0] > 0 && m.doing !== 10); // число: призрак
  const run = (chain: boolean) => {
    const s = start();
    const before = menOf(s.save.game.realm.provinces.items[HOME].men[0]).filter(m => m.cur[0] > 0).map(m => ({ ...m }));
    const r0 = s.rng.main.count;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceChangeOwner', province: HOME, tribe: TO, chain }] }, mods, P);
    return { s, before, rngUsed: s.rng.main.count - r0 };
  };
  it('таблицы — копии модулей боя (DEMOTE) и экономики (FIGHTER)', () => {
    expect(DEMOTE_CASTE).toEqual(DEMOTE);
    expect([...FIGHTER_CASTES].sort((a, b) => a - b)).toEqual([...FIGHTER].sort((a, b) => a - b));
  });
  it('с флагом: все живые — рабы нового племени (кроме тех, кого понижать некуда), номера сохранены; 2 Rnd на шаг понижения', () => {
    const { s, before, rngUsed } = run(true);
    expect(s.save.game.realm.provinces.items[HOME].owner).toBe(TO);
    const after = living(s);
    expect(after.length).toBe(before.length);
    // шаги понижения: по таблице до '*' (Comm1 — сначала каста подчинённых heroId) — 2 Rnd на шаг
    const steps = (m: { caste: number; isHighPriest?: number; heroId?: number }): number => {
      let n = 0, c = m.caste;
      for (;;) {
        const d = DEMOTE[c];
        const next = d === undefined ? NO : d === null ? (n === 0 ? m.heroId ?? NO : NO) : typeof d === 'number' ? d : d[m.isHighPriest ? 1 : 0];
        if (next === NO) return n;
        n++; c = next;
      }
    };
    expect(rngUsed).toBe(2 * before.reduce((a, m) => a + steps(m), 0)); // число: 2 Rnd конструктора cMan::cMan на клон
    for (const m of after) expect(DEMOTE[m.caste] === NO || m.caste === SLAVE, `каста ${m.caste}`).toBe(true);
    expect(new Set(after.map(m => m.index))).toEqual(new Set(before.map(m => m.index)));
  });
  it('без флага — касты прежние, ГСЧ не тратится (захват ИИ, М9: Province_ChangeOwner(prov, игрок, 0))', () => {
    const { s, before, rngUsed } = run(false);
    expect(rngUsed).toBe(0);
    expect(living(s).map(m => m.caste).sort()).toEqual(before.map(m => m.caste).sort());
  });
});
