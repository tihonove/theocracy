// Сквозная партия, кусок c4 (сценарий «а», экономика + стройка + обучение год): Load c3/spell (1419/09/16) → время Realm
// до 1420/07/05 (314 суток, вехи каждые 40 суток). Сверка: каждые сутки — ГСЧ (роды, ИИ), владельцы, казна, отношения,
// мана, ИИ; на 8 вехах — control(): люди по кастам и их номера (новорождённые), постройки (стройка лесопилки), запасы,
// школы, квоты, ИИ, миссии.
import { describe, expect, it } from 'vitest';
import { firstDaily, hasPlay, marks, playState, runChunk } from './lib/play.ts';

describe.skipIf(!hasPlay('c4', 'before.tsg'))('c4: год Realm после заклинания (экономика, стройка, обучение, ИИ)', () => {
  it('before → m01…m07 → y1: каждые сутки и все вехи — побитово', () => {
    const s = playState('c4', 'before.tsg');
    const r = runChunk('c4', s, marks('c4').at(-1)!.day, { from: 'before.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.lines).toBe(314); // число: суток трассы 518111…518424
    expect(r.marks.filter(m => m.diff.length)).toEqual([]);
    expect(r.marks.length).toBe(8); // число: вех m01…m07, y1
    const born = r.ev.filter(e => e.type === 'born').reduce((a, e) => a + (e as { count: number }).count, 0);
    expect(born).toBeGreaterThan(0); // роды были — номера новорождённых сверены на вехах (control.indices)
    const hut = s.save.game.realm.provinces.items[25].buildings.find(b => b.x === 24 && b.y === 75)!; // число: лесопилка c0
    expect(hut.underConstruction).toBe(0); // достроена
  }, 300000);
});
