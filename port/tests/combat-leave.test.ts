// Выход из провинции, люди — cProvince::vslot2 0x81c9110 → FUN_081c9da0 → cMan::ChangeToEmuMode 0x80965a0 (этап 26):
// живой, не doing 2 и не призрак (doing 10) — выносливость до полной. ✅ c0.tsg эталона (сквозной тест — c0-start).
import { describe, expect, it } from 'vitest';
import { emuModeAll } from '../src/combat/index.ts';
import { C } from '../src/realm/index.ts';
import { man, start } from './lib/realm.ts';

describe('ChangeToEmuMode при выходе (0x80965a0)', () => {
  it('st = maxSt у живых, кроме doing 2 и призраков; мёртвым — нет', () => {
    const s = start();
    const p = s.save.game.realm.provinces.items[25];
    const mk = (i: number, o: Parameters<typeof man>[3]) => { const m = man(C.swordsman, 0, i, o); m.cur[1] = 100; return m; }; // число: ST до выхода
    const live = mk(40000, {}), d2 = mk(40001, { doing: 2 }), ghost = mk(40002, { doing: 10 }), dead = mk(40003, {}); // число: doing 2, 10 — по коду
    dead.cur[0] = 0;
    const lead = mk(40004, {}), mem = mk(40005, {});
    p.men[0].singles.push(live, d2, ghost, dead);
    p.men[0].groups.push({ leader: lead, members: [mem] } as never);
    emuModeAll(s, 25);
    expect([live, d2, ghost, dead, lead, mem].map(m => m.cur[1] === m.max[1])).toEqual([true, false, false, false, true, true]);
  });
});
