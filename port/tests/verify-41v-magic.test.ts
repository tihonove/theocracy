// Этап 41, кусок В (критерии 12, 13): сцены эталона против порта кадр в кадр (стенд этапа 27: ГСЧ, люди, заклинания ufoList,
// мана, сервер осмотра) — ягуары Nature6 за жрецом и дикие после его смерти (FollowMaster, хозяин +0x20c), заклинание на
// отряд, жрец ИИ, нейтралы, два наложения подряд, выделение и боковая панель (ГСЧ панели человека). Записи —
// stages/41-verify-tails/src/v_oracle.py (work/41-verify-tails/v/spells/<сцена>/, манифест out/manifest-part-v.sha256).
// Итог и расхождения — stages/41-verify-tails/out/part-v-refs-magic.md.
import { describe, expect, it } from 'vitest';
import { END } from './lib/magic-exact.ts';
import { magicRun } from './lib/magic-exact.ts';
import { V41, fitV41, hasV41, loadV41 } from './lib/v41-magic.ts';

/** Сцена → кадр, до которого порт обязан совпадать (END — до конца записи). */
export const EXPECT41: Record<string, { rng: number; men: number; spells: number; mana: number; srv: number }> = Object.fromEntries(
  Object.keys(V41).map(n => [n, { rng: END, men: END, spells: END, mana: END, srv: END }]));

const scenes = Object.entries(EXPECT41).filter(([n]) => hasV41(n));
describe.skipIf(!scenes.length)('кусок В: сцены эталона кадр в кадр', () => {
  it.each(scenes)('%s', async (n, exp) => {
    const sc = loadV41(n);
    const fit = await fitV41(sc);
    const r = await magicRun(sc);
    const upTo = (f: number) => (f === END ? 'конца' : String(f - 1));
    console.log(`${n}: ГСЧ входа ${r.enterPort}/${r.enterOracle}; до кадра ${r.last}: ГСЧ до ${upTo(r.rng)}, люди до ${upTo(r.men)}, заклинания до ${upTo(r.spells)}, мана до ${upTo(r.mana)}, сервер до ${upTo(r.srv)}; снимков ${r.frames}, с заклинаниями ${r.spellFrames} (№ ${r.seen.join(', ')}), ударов ${r.hpDrops}; ${fit.join('; ')}; ${r.why.join('; ')}`);
    expect(r.enterPort).toBe(r.enterOracle);
    if (V41[n].no) expect(r.seen, 'в записи есть само заклинание').toContain(V41[n].no);
    for (const k of ['rng', 'men', 'spells', 'mana', 'srv'] as const) {
      if (exp[k] === END) expect(r[k], k).toBe(END); else expect(r[k], k).toBeGreaterThan(exp[k]);
    }
  }, 900_000);
});
