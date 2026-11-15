// Сквозная партия, кусок c0 (сценарий «а», стройка и обучение): новая партия → провинция 25 → эталон: лагерь (L) и 24 воина в
// него (отряд Realm), вид 2: лесопилка (Hut, тип 17) в (24, 75) и 8 рабов на стройку, казарма (№475) — 2 раба учиться → Realm
// → c0.tsg (518058). Порт: newGame (init.dat) → enterProvince 25 → build + assignWorkers ×2 → leaveProvince.
// Известное расхождение: в порте нет лагеря (Caravan Camp, клавиша L — cBld_Tent, этап 10/14) — воины остаются в 25,
// отряда Realm нет; поэтому из сравнения убраны 24 воина отряда и сам отряд (остальное — побитово).
import { describe, expect, it } from 'vitest';
import { menOf, provControl, type Control } from './lib/control.ts';
import { control, diffPaths } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playSave, playWorld } from './lib/play.ts';
import { start } from '../lib/economy.ts';

const HUT = 17, SLAVE = 25, BARRACK = 475; // число: тип Hut (Lumberyard), каста раба, №казармы 25 (c0.tsg)

describe.skipIf(!hasPlay('c0', 'c0.tsg'))('c0: новая партия → стройка, рабы на стройку, обучение (казарма)', () => {
  it('build + assignWorkers: постройки, назначения, запасы, люди, ИИ, миссии = c0.tsg; кроме отряда из лагеря (в порте лагеря нет)', async () => {
    const s = start();
    const w = await playWorld(s, [25]); // число: Halls of Freedom
    apply(s, [{ type: 'enterProvince', province: 25 }], w);
    apply(s, [{ type: 'build', tribe: 0, province: 25, building: HUT, x: 24, y: 75 }], w); // число: клетка лесопилки (c0.tsg)
    const b = s.save.game.realm.provinces.items[25].buildings.at(-1)!;
    expect([b.type, b.x, b.y, b.underConstruction]).toEqual([HUT, 24, 75, 1]); // число: (24, 75) — c0.tsg
    apply(s, [{ type: 'assignWorkers', tribe: 0, province: 25, building: b.index, caste: SLAVE, count: 8 }, // число: 8 рабов — c0.tsg
      { type: 'assignWorkers', tribe: 0, province: 25, building: BARRACK, caste: SLAVE, count: 2 }], w); // число: 2 раба — c0.tsg
    frames(s, 30, w); // число: кадров в провинции (у эталона — секунды; запасы и назначения от кадров не зависят)
    apply(s, [{ type: 'leaveProvince' }], w);
    const o = playSave('c0', 'c0.tsg');
    const unitMen = new Set(menOf(o.game.realm.realmUnits.items[0].men).map(m => m.index));
    expect(unitMen.size).toBe(24); // число: воинов в отряде эталона
    // известное: без лагеря воины в 25 — убрать их из провинции порта перед сравнением
    const p = structuredClone(s.save.game.realm.provinces.items[25]);
    p.men = p.men.map(l => ({ groups: l.groups.filter(g => !unitMen.has(g.leader.index)).map(g => ({ ...g, members: g.members.filter(m => !unitMen.has(m.index)) })), singles: l.singles.filter(m => !unitMen.has(m.index)) }));
    const mine: Control = { ...control(s.save), units: [], player: { 25: provControl(p) } };
    const theirs: Control = { ...control(o), units: [] };
    expect(diffPaths(mine, theirs)).toEqual([]);
    expect(chunkRecord('c0').marks.find(m => m.file === 'c0.tsg')!.control.units).toEqual([[0, 0, 24, 25]]); // число: отряд игрока 24 человека в 25
    expect(b.index).not.toBe(714); // число: у эталона №714 — №629 занял лагерь (порт: лагеря нет → №629)
  }, 120000);
});
