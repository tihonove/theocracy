// Срезы партии эталона (stages/13-playthrough/out/records/play.json, в git) — без work/: что показал эталон на отметках
// партии (критерий 7). Сверку порта с этими же срезами делают тесты кусков c0…c6 и play-chain (им нужны «до» из work/).
import { describe, expect, it } from 'vitest';
import { chunkRecord } from './lib/play.ts';

const START = 518058, YEAR = 365; // число: 1419/07/04; сутки в году (calendar.ts)

describe('срезы сквозной партии эталона', () => {
  it('партия: 1419/07/04 → 1424/07/08 — не меньше 5 лет, куски без ошибок, вехи по порядку', () => {
    const ids = ['c0', 'c1', 'c2', 'c3', 'c4', 'c6'];
    for (const id of ids) expect(chunkRecord(id).err ?? null).toBeNull();
    const days = ids.flatMap(id => chunkRecord(id).marks.map(m => m.control.day));
    expect(days[0]).toBe(START);
    expect(days.every((d, i) => i === 0 || d >= days[i - 1])).toBe(true);
    expect(days.at(-1)! - START).toBeGreaterThanOrEqual(5 * YEAR);
  });
  it('c0: лесопилка строится (8 рабов), казарма учит (2 раба), 24 воина — отряд Realm', () => {
    const c = chunkRecord('c0').marks.find(m => m.file === 'c0.tsg')!.control;
    expect(c.player[25].buildings.at(-1)).toEqual([17, 24, 75, 1, 0, 0]); // число: Hut (24, 75), строится
    expect(c.units).toEqual([[0, 0, 24, 25]]); // число: отряд игрока: 24 человека в 25
  });
  it('c2: 32 сдалась и перешла игроку; c3: Sun2 — мана 100 → 70, опыт 9', () => {
    const x = chunkRecord('c2').extra;
    expect(x.battleLog).toContain('Enemy surrenders.');
    expect(chunkRecord('c2').marks.at(-1)!.control.owners[32]).toBe(0); // число: провинция 32
    expect(chunkRecord('c3').marks.at(-1)!.control.tribes[0].mana[0]).toBe(70); // число: 100 − 30
    expect(chunkRecord('c3').extra.priestAfter.xp).toBe(9); // число: ⌊33·30/100⌋
  });
  it('c6: миссия 1 стартовала 1424/07/04 (брифинг), миссия 2 — на 1424/09/13 (взятие 32 + 5 лет)', () => {
    const r = chunkRecord('c6');
    expect(r.events.filter(e => e.kind === 'briefing').map(e => e.date)).toEqual(['1424/07/04']);
    const m = r.marks.at(-1)!.control.missions.missions;
    expect([m[0][0], m[0].slice(1, 4)]).toEqual([519883, [0, 1, 1]]); // число: 1424/07/04; complete 0, active 1, initialized 1
    expect(m[1][0]).toBe(519932); // число: 1424/09/13
  });
});
