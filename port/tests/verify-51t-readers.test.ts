// Этап 51, кусок Т, критерий 13: читатели Man_IsVisibleToPlayer в рисовании заклинаний (app/magic-view.ts ufoSprites) и
// узлы жертв Nature4/Soul6 (magic/spells/betray.ts nodes*). Разбор — stages/51-verify-tails-2/out/part-t-fog.md.
// cSpell_Stars2/Sun2::vslot9 — выход, если жрец ≠ 0 или в постройке; cSpell_Nature4/Soul6::vslot9 — по узлу: жертва жива,
// видна (≠ 2), у Nature4 ещё узел не погашен (≠ −1) и жертва не в постройке 📖.
import { describe, expect, it } from 'vitest';
import { ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import type { Man, Province } from '../src/core/index.ts';
import { man } from './lib/realm.ts';

const STARS2 = 14, SUN2 = 2, STARS1 = 13; // число: номера классов
const CASTER = 5; // число: номера людей

function spell(no: number, o: Partial<ActiveSpell> = {}): ActiveSpell {
  return { id: 1, no, sphere: 0, tribe: 0, caster: CASTER, target: 0, startX: 100, startY: 50, targetX: 0, targetY: 0, dirX: 0, dirY: 0, posX: 100, posY: 50,
    flightMode: 0, flightSteps: 0, flightAccel: 0, flightSpeed: 0, flightProgress: 0, flightFromX: 0, flightFromY: 0, spTurn: 0, spX: 0, spY: 0,
    spLeg: 0, spStep: 0, spDir: 0, cost: 0, phase: PHASE.act, frame: 3, animFrames: 9, cancelled: false, totalDamage: 0, inserted: true, men: [], data: {}, ...o };
}
function prov(men: Man[], sp: ActiveSpell): Province {
  return { men: [{ singles: men, groups: [] }], combat: { ufos: [{ spell: sp.id }] }, magic: { spells: [sp] } } as unknown as Province;
}
const alive = (i: number, o: Partial<Man> = {}) => { const m = man(23, 0, i, o); m.cur[0] = 10; m.doing = 0; m.building = 0; return m; }; // число: HP 10, стоит

describe('этап 51, кр. 13: Stars2/Sun2 — рисуются только при видимом жреце', () => {
  for (const no of [STARS2, SUN2]) {
    it(`класс ${no}: виден (0) — рисуется; в засаде (1), в тумане (2), в постройке — нет`, () => {
      const c = alive(CASTER), p = prov([c], spell(no));
      expect(ufoSprites(p, undefined, () => 0)).toHaveLength(1);
      expect(ufoSprites(p, undefined, () => 1)).toHaveLength(0);
      expect(ufoSprites(p, undefined, () => 2)).toHaveLength(0);
      expect(ufoSprites(p)).toHaveLength(1); // нет тумана — виден
      c.building = 3;
      expect(ufoSprites(p, undefined, () => 0)).toHaveLength(0);
    });
  }
  it('прочие классы (Stars1) видимость жреца не спрашивают', () => {
    const p = prov([alive(CASTER)], spell(STARS1));
    expect(ufoSprites(p, undefined, () => 2)).toHaveLength(1);
  });
  it('жреца нет в провинции — рисуется (как до этапа)', () => {
    expect(ufoSprites(prov([], spell(STARS2)), undefined, () => 2)).toHaveLength(1);
  });
});
