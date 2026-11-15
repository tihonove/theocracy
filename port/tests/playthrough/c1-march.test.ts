// Сквозная партия, кусок c1 (сценарий «в», поход через Realm): Load c0 (1419/07/04, отряд 24 воинов в городе 25; темп
// 200 мс/сутки — правка эталона «только темп») → Attack 32 (Caravan Command Panel = unitEnter) → сутки до прихода к входу 32
// (1419/09/13, «Unit arrived to enter-position», отряд → люди у входа). Сверка: каждые сутки — ГСЧ, владельцы, казна,
// отношения, мана, ИИ (срез day.jsonl), на вехах t1…t4, arr — control() (экономика 25: люди по кастам, номера, постройки,
// запасы; ИИ; отряды; миссии). Записи: stages/13-playthrough/out/records/play.json (c1).
import { describe, expect, it } from 'vitest';
import { firstDaily, hasPlay, marks, playState, runChunk } from './lib/play.ts';

describe.skipIf(!hasPlay('c1', 'before.tsg'))('c1: поход 25 → 32 через Realm (Attack)', () => {
  it('before → t1…t4 → arr (49 суток): каждые сутки и все вехи — побитово', () => {
    const s = playState('c1', 'before.tsg');
    const end = marks('c1').at(-1)!.day;
    const r = runChunk('c1', s, end, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: 32 }] } }); // число: отряд 0 → 32
    expect(firstDaily(r)).toBe('');
    expect(r.lines).toBe(49); // число: суток трассы 518059…518107
    expect(r.marks.map(m => [m.file, m.diff])).toEqual(['t1', 't2', 't3', 't4', 'arr'].map(f => [`${f}.tsg`, []]));
    expect(r.ev.filter(e => e.type === 'unitEntered' || e.type === 'provinceAttacked').map(e => e.type)).toContain('provinceAttacked');
    const p = s.save.game.realm.provinces.items[32]; // число: Mirror of Kauni
    expect(p.enterPositions.reduce((a, e) => a + e.men.groups.length + e.men.singles.length, 0)).toBeGreaterThan(0); // люди отряда у входа
    expect(s.save.game.realm.realmUnits.items.filter(u => u.fields[4] === 0)).toEqual([]); // отряда игрока нет («Unit Died» эталона)
  }, 300000);
});
