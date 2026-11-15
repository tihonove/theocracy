// Сквозная партия, кусок c5 (сценарий «е», сохранение → загрузка посередине, порт ⇄ эталон): порт берёт веху эталона
// c4/y1.tsg (1420/07/05), идёт 30 суток и пишет своё сохранение _port.tsg (PLAY_WRITE=1 — записать в work/); эталон
// грузит его (play_oracle.py c5) и идёт ещё 30 суток → p30.tsg + day.jsonl. Порт грузит то же _port.tsg и идёт те же сутки.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSave, saveGame } from '../../src/core/index.ts';
import { control, diffPaths } from './lib/control.ts';
import { firstDaily, hasPlay, marks, playBytes, playDir, playState, runChunk } from './lib/play.ts';

const DAYS = 30; // число: суток до сохранения порта (произвольно, play_oracle.py c5 — тоже 30)

describe.skipIf(!hasPlay('c4', 'y1.tsg'))('c5: сохранение порта ↔ эталон', () => {
  it('порт: y1 + 30 суток → сохранение; запись → разбор тождественна (модель; Load переворачивает члены отрядов, как оригинал — Д-1)', () => {
    const s = playState('c4', 'y1.tsg');
    const r = runChunk('c4', s, s.save.game.realm.day + DAYS);
    expect(r.marks).toEqual([]); // после y1 вех нет
    const bytes = saveGame(s);
    expect(diffPaths(JSON.parse(JSON.stringify(readSave(bytes))), JSON.parse(JSON.stringify(s.save)))).toEqual([]);
    if (process.env.PLAY_WRITE) writeFileSync(join(playDir('c5'), '_port.tsg'), bytes);
    if (hasPlay('c5', '_port.tsg')) expect(Buffer.compare(Buffer.from(playBytes('c5', '_port.tsg')), Buffer.from(bytes))).toBe(0); // порт детерминирован: тот же файл
  }, 120000);

  it.skipIf(!hasPlay('c5', 'p30.tsg'))('эталон грузит сохранение порта и идёт 30 суток = порт из того же файла (сутки и веха)', () => {
    const s = playState('c5', 'before.tsg');
    const end = marks('c5').at(-1)!.day;
    const r = runChunk('c5', s, end, { from: 'before.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.lines).toBeGreaterThan(25); // число: сутки трассы (30 минус пропуски)
    expect(r.marks.map(m => [m.file, m.diff])).toEqual([['p30.tsg', []]]);
    expect(diffPaths(control(s.save), control(playState('c5', 'p30.tsg').save))).toEqual([]);
  }, 120000);
});
