// Сценарии против эталона (критерий 3 этапа 22): журнал CD эталона (stages/22-music/out/records/*.cd.log, снят
// stages/22-music/src/cdlog.py) против журнала порта на тех же переходах экранов. Как сверяется — music-replay.ts;
// итоги и расхождения — stages/22-music/out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CdMusic, recordingMusicPlayer } from '../../src/sound/index.ts';
import { POLL } from '../../src/sound/music.gen.ts';
import { parseRecord, replay } from './music-replay.ts';

const RECORDS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../stages/22-music/out/records');
const names = readdirSync(RECORDS).filter(f => f.endsWith('.cd.log')).map(f => f.replace(/\.cd\.log$/, '')).sort();
const rec = (n: string) => parseRecord(n, readFileSync(join(RECORDS, `${n}.cd.log`), 'utf8'));
const POLL_MS = POLL.sleepUs * POLL.times / 1000; // число: мкс в мс

describe('журнал CD: порт против эталона (out/records)', () => {
  it('записей не меньше 6 переходов экранов', () => { expect(names.length).toBeGreaterThanOrEqual(6); });

  for (const n of names) {
    it(`${n}: строка в строку (поток, событие, дорожка, режим, CD Tracks, счётчик ГСЧ)`, () => {
      const r = rec(n);
      expect(r.steps.length, 'шаги в заголовке записи').toBeGreaterThan(0);
      const res = replay(r);
      expect(res.mismatches).toEqual([]);
      expect(res.extra).toEqual([]);
      expect(res.stepsLeft).toEqual([]);
      expect(res.compared).toBeGreaterThan(2);
    });
  }

  it('поток опроса эталона: период 50 × 100 мс плюс накладные (< 2 %) — порт опрашивает ровно раз в 5 с (§5)', () => {
    const gaps: number[] = [];
    for (const n of names) {
      let last = -1;
      for (const l of rec(n).lines.filter(x => x.th === 'cd')) {
        if (last >= 0 && l.ms - last > 1000) gaps.push(l.ms - last); // число: строки одного опроса идут подряд
        last = l.ms;
      }
    }
    expect(gaps.length).toBeGreaterThan(5);
    // опрос пропускается (не пишет ioctl), когда CD Tracks выкл/режим 4 — тогда разрыв кратен периоду
    for (const g of gaps) {
      const k = Math.round(g / POLL_MS);
      expect(k).toBeGreaterThanOrEqual(1);
      expect(g / k).toBeGreaterThanOrEqual(POLL_MS);
      expect(g / k).toBeLessThan(POLL_MS * 1.02);
    }
    // порт: опросы ровно через POLL_MS
    const m = new CdMusic(recordingMusicPlayer());
    m.frame('menu');
    m.tick(POLL_MS * 1000 * 3);
    expect(m.log.filter(l => l.th === 'cd').map(l => l.ms)).toEqual([POLL_MS, POLL_MS * 2, POLL_MS * 3]);
  });
});
