// Этап 49, критерий 3: срезы новой съёмки партии (stages/49-playthrough-3/out/records/, в git) — без work/. Сверку порта
// делают p3-chunks, p3-chain, p3-c5-port-save, p3-b32, p3-enter, p3-sound. Дальше — текст этапа 30.
// Этап 30, критерий 3: срезы сквозной партии эталона со звуком (stages/30-playthrough-2/out/records/, в git) — без work/: что
// показал эталон на отметках партии. Сверку порта с этими срезами делают p2-chunks, p2-chain, p2-c5-port-save, p2-b32 (им нужны
// «до» из work/) и p2-sound (звук и музыка: c0 — от новой партии, без work/).
import { describe, expect, it } from 'vitest';
import { chunkRecord, PLAY49, setPlaySource } from './lib/play.ts';
import { dayStarts, hasRec, soundRec } from './lib/p2-sound.ts';
import { setSoundSource, SOUND49 } from './lib/p2-sound.ts';
import { c0Frames } from './lib/p2-play.ts';

setPlaySource(PLAY49);
setSoundSource(SOUND49);
const START = 518058, YEAR = 365; // число: 1419/07/04; сутки в году (calendar.ts)
const CHUNKS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'b32', 'e1', 'e2', 'e3']; // этап 49: e1…e3 — вход и выход

describe('срезы сквозной партии эталона со звуком (этап 49)', () => {
  it('партия 1419/07/04 → 1424/09/16 — больше 5 лет; куски без ошибок; вехи по порядку', () => {
    for (const id of CHUNKS) expect(chunkRecord(id).err ?? null, id).toBeNull();
    const ids = ['c0', 'c1', 'c2', 'c3', 'c4', 'c6', 'c7'];
    const days = ids.flatMap(id => chunkRecord(id).marks.map(m => m.control.day));
    expect(days[0]).toBe(START);
    expect(days.every((d, i) => i === 0 || d >= days[i - 1])).toBe(true);
    expect(days.at(-1)! - START).toBeGreaterThanOrEqual(5 * YEAR);
    expect(days.at(-1)).toBe(519935); // число: 1424/09/16
  });
  it('лагерь (c0), бой c2 (32 → игроку), заклинание c3 (мана 100 → 70), брифинги миссий 1 и 2, бой b32 (поражение)', () => {
    expect(chunkRecord('c0').marks.at(-1)!.control.units).toEqual([[0, 0, 24, 25]]); // число: отряд 24 человека в 25 (лагерь)
    expect(chunkRecord('c2').extra.battleLog).toContain('Enemy surrenders.');
    expect(chunkRecord('c2').marks.at(-1)!.control.owners[32]).toBe(0); // число: провинция 32
    expect(chunkRecord('c3').marks.at(-1)!.control.tribes[0].mana[0]).toBe(70); // число: 100 − 30
    expect(chunkRecord('c6').events.filter(e => e.kind === 'briefing').map(e => e.date)).toEqual(['1424/07/04']);
    expect(chunkRecord('c7').events.filter(e => e.kind === 'briefing').map(e => e.date)).toEqual(['1424/09/13']);
    expect(chunkRecord('c7').marks.at(-1)!.control.missions.missions[1].slice(1, 4)).toEqual([0, 1, 1]); // миссия 2: active, initialized
    expect(chunkRecord('b32').extra.ownersAfter[32]).toBe(1); // число: 32 у Axocopan — поражение
    expect(chunkRecord('c5').src).toContain('_port-c5.tsg'); // Load сохранения порта эталоном
  });
  it('журналы звука и CD каждого куска; ввод по кадрам; кадры действий c0', () => {
    for (const id of CHUNKS) {
      expect(hasRec(id, 'sound') && hasRec(id, 'cd'), id).toBe(true);
      const r = soundRec(id);
      expect(r.inputs.length, id).toBeGreaterThan(0);
      expect(r.lines.length, id).toBeGreaterThan(0);
    }
    expect(dayStarts('c4').size).toBeGreaterThan(300); // число: суток c4 (314)
    expect(c0Frames()).toEqual({ tent: 168, cmd: 288 }); // число: кадры провинции действий c0 (новая съёмка)
  });
});
