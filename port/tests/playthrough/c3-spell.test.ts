// Сквозная партия, кусок c3 (сценарий «д», заклинание): эталон — Load c2/won2 → 25: консоль `man sunpriest 0 1`,
// `mannaking 100` (подмостки: у игрока нет пирамиды и жрецов) → Realm → prespell.tsg; снова 25: жрец щелчком, Delete
// (кнопка 1 — Sun2 «Arms of the Father», на себя) → 12 с → Realm → spell.tsg (тот же день). Порт: prespell.tsg (ГСЧ памяти)
// → enterProvince 25 → cast (Sun2, жрец №275) → кадры → leaveProvince.
import { describe, expect, it } from 'vitest';
import { control, diffPaths, menOf } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playSave, playState, playWorld } from './lib/play.ts';

const PRIEST = 275, SUN2 = 2; // число: №жреца (meta.json c3), Sun2 = заклинание 2 (spells.ts)

describe.skipIf(!hasPlay('c3', 'prespell.tsg'))('c3: заклинание Sun2 жрецом Солнца', () => {
  it('мана Солнца 100 → 70, опыт жреца 0 → 9 (⌊33·30/100⌋); вся провинция и мир = spell.tsg', async () => {
    const s = playState('c3', 'prespell.tsg');
    const w = await playWorld(s, [25]); // число: Halls of Freedom
    apply(s, [{ type: 'enterProvince', province: 25 }], w);
    const ev = apply(s, [{ type: 'cast', tribe: 0, spell: SUN2, caster: PRIEST }], w);
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    frames(s, 300, w); // число: кадров — концентрация Солнца 50 (этап 9) с запасом
    apply(s, [{ type: 'leaveProvince' }], w);
    const o = playSave('c3', 'spell.tsg');
    expect(diffPaths(control(s.save), control(o))).toEqual([]);
    const priest = (x: typeof o) => x.game.realm.provinces.items[25].men.flatMap(l => menOf(l)).find(m => m.index === PRIEST)!;
    expect([s.save.game.tribes[0].mana[0], priest(s.save).xp]).toEqual([70, 9]); // число: эталон meta.json c3 (manaAfter, priestAfter)
    expect([o.game.tribes[0].mana[0], priest(o).xp]).toEqual([70, 9]); // число: то же в spell.tsg
    expect(chunkRecord('c3').extra.priestAfter.xp).toBe(9); // число: память эталона после заклинания
  }, 120000);
});
