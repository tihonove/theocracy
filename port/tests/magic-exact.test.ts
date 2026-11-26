// Этап 27, критерий 3: заклинания против записи эталона кадр в кадр — ГСЧ RandomServer, люди провинции (клетка, HP/ST/ATT/DEF
// и максимумы, опыт, действие, режим, статус, бонусы, сопротивления, оглушение/ослепление/невидимость, «держит заклинание»),
// объекты заклинаний ufoList (номер, фаза, кадр фазы, totalDamage, отмена, жрец, цель, пиксель цели, позиция, цена), мана
// племён 0 и 1. Записи — stages/27-verify-magic/src/magic_oracle.py (work/27-verify-magic/spells/<сцена>/, манифест
// out/manifest-magic.sha256), срез — out/records/magic-exact.json. Сцены и итог — stages/27-verify-magic/out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { END, EXPECT, fitCasts, hasScene, loadScene, magicRun, SCENES } from './lib/magic-exact.ts';

const scenes = Object.entries(EXPECT).filter(([n]) => hasScene(n));
describe.skipIf(!scenes.length)('заклинание против записи эталона кадр в кадр (Load, консоль, приказы)', () => {
  it.each(scenes)('%s', async (n, exp) => {
    const sc = loadScene(n);
    const fit = await fitCasts(sc); // кадр приказа — из окна ввода (снимков у щелчка нет), сверкой
    const r = await magicRun(sc);
    const upTo = (f: number) => (f === END ? 'конца' : String(f - 1));
    console.log(`${n}: ГСЧ входа ${r.enterPort}/${r.enterOracle}; до кадра ${r.last}: ГСЧ до ${upTo(r.rng)}, люди до ${upTo(r.men)}, заклинания до ${upTo(r.spells)}, мана до ${upTo(r.mana)}, сервер до ${upTo(r.srv)}; снимков ${r.frames}, с заклинаниями ${r.spellFrames} (№ ${r.seen.join(', ')}), ударов ${r.hpDrops}; ${fit.join('; ')}; ${r.why.join('; ')}`);
    expect(r.enterPort).toBe(r.enterOracle);
    const tf = SCENES[n].transient;
    if (tf) { // ChPriest: объекта в снимках нет — бросок (ГСЧ его vslot8) и отмена чужого заклинания (сверены кадр в кадр выше)
      const rolls = sc.calls.filter(c => c.pf <= r.last && c.at[0]?.startsWith(tf)).length;
      const cancels = sc.trace.filter((row, i) => row.f <= r.last && row.ufo.some(u => u.cancelled && !sc.trace[i - 1]?.ufo.some(v => v.cancelled))).length;
      console.log(`${n}: бросков ${tf} — ${rolls}, отмен чужих заклинаний — ${cancels}`);
      expect(rolls, 'в записи есть само заклинание (бросок)').toBeGreaterThan(0);
      expect(cancels).toBeGreaterThan(0);
    } else expect(r.seen, 'в записи есть само заклинание').toContain(SCENES[n].no);
    if (!tf) expect(r.spellFrames).toBeGreaterThan(0);
    for (const k of ['rng', 'men', 'spells', 'mana', 'srv'] as const) {
      if (exp[k] === END) expect(r[k], k).toBe(END); else expect(r[k], k).toBeGreaterThan(exp[k]);
    }
  }, 900_000);
});
