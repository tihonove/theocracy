// Этап 71, критерий 3, пачка «эффект на людях»: кто рисуется через заклинание (cMan +0x1b0 ≠ 0) — порт против записей эталона
// этапа 27 (work/27-verify-magic/spells/<сцена>/trace.jsonl, поле людей effSpell = +0x1b0). Порт ведёт сцену кадр в кадр
// (magicRun, приказы — fitCasts) и на каждом снимке сравнивает множество людей провинции, у которых app/magic-view.ts
// manSpellLooks даёт вид, с людьми, у кого effSpell ≠ 0. Без записей тест пропускается.
import { describe, expect, it } from 'vitest';
import { fitCasts, hasScene, loadScene, magicRun } from './lib/magic-exact.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { menOf } from '../src/core/index.ts';
import { manSpellLooks } from '../src/app/magic-view.ts';

/** Сцены этапа 27: Sun4, Moon4, Soul4, Nature5 — свой мечник; Stars4 — всадник врага; Moon2, Nature2, Soul2 — на себя;
 *  Soul5 — телепорт жреца-одиночки. */
const SCENES = ['sun4', 'moon2', 'moon4', 'stars4', 'nature2', 'nature5', 'soul2', 'soul4', 'soul5'].filter(hasScene);

describe.skipIf(!SCENES.length)('эффект на людях: +0x1b0 порта против effSpell эталона кадр в кадр', () => {
  it.each(SCENES)('%s: на каждом снимке — те же люди под заклинанием', async name => {
    const sc = loadScene(name);
    await fitCasts(sc);
    const P = selapParams();
    const bad: string[] = [];
    let frames = 0, under = 0;
    const ex = await magicRun(sc, Number.POSITIVE_INFINITY, (s, f, r) => {
      const p = s.save.game.realm.provinces.items[sc.prov]!;
      const look = manSpellLooks(p, P);
      const port = p.men.flatMap(l => (l ? menOf(l) : [])).filter(m => look?.(m)).map(m => m.index).sort((a, b) => a - b);
      const oracle = Object.entries(r.men).filter(([, m]) => m.effSpell).map(([i]) => Number(i)).sort((a, b) => a - b);
      frames++; under += oracle.length;
      if (port.join() !== oracle.join() && bad.length < 5) bad.push(`@${f}: порт [${port}] ≠ эталон [${oracle}]`); // число: первые 5
    });
    expect(ex.why, 'сцена идёт кадр в кадр').toEqual([]);
    expect(bad).toEqual([]);
    expect(frames).toBeGreaterThan(0);
    expect(under, 'в записи есть люди под заклинанием').toBeGreaterThan(0);
  }, 600_000);
});
