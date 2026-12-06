// Этап 49, критерий 3: Load сохранения порта эталоном (как p2-c5-port-save этапа 30) — новая съёмка: PLAY_WRITE=1 пишет
// _port.tsg в work/49-playthrough-3/play/c5/, эталон грузит его (play3_oracle.py c5). Дальше — текст этапа 30.
// Этап 30, критерий 3 (Load сохранения порта эталоном, как c5 этапа 13): порт берёт веху эталона c4/y1.tsg своей съёмки, идёт
// 30 суток и пишет своё сохранение _port.tsg (PLAY_WRITE=1 — записать в work/49-playthrough-3/play/c5/); эталон грузит его
// (play2_oracle.py c5) и идёт ещё 30 суток → p30.tsg + day.jsonl; порт грузит то же _port.tsg и идёт те же сутки.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSave, saveGame } from '../../src/core/index.ts';
import { control, diffPaths } from './lib/control.ts';
import { firstDaily, hasPlay, marks, playBytes, playDir, playState, PLAY49, runChunk, setPlaySource } from './lib/play.ts';

setPlaySource(PLAY49);
const DAYS = 30; // число: суток до сохранения порта (как у этапа 13; play2_oracle.py c5 — тоже 30)

describe.skipIf(!hasPlay('c4', 'y1.tsg'))('c5 (этап 49): сохранение порта ↔ эталон', () => {
  it('порт: y1 + 30 суток → сохранение; запись → разбор тождественна; тот же файл, что в work/', () => {
    const s = playState('c4', 'y1.tsg');
    const r = runChunk('c4', s, s.save.game.realm.day + DAYS);
    expect(r.marks).toEqual([]); // после y1 вех нет
    const bytes = saveGame(s);
    expect(diffPaths(JSON.parse(JSON.stringify(readSave(bytes))), JSON.parse(JSON.stringify(s.save)))).toEqual([]);
    if (process.env.PLAY_WRITE) { mkdirSync(playDir('c5'), { recursive: true }); writeFileSync(join(playDir('c5'), '_port.tsg'), bytes); }
    if (hasPlay('c5', '_port.tsg')) expect(Buffer.compare(Buffer.from(playBytes('c5', '_port.tsg')), Buffer.from(bytes))).toBe(0); // порт детерминирован
  }, 120000);

  it.skipIf(!hasPlay('c5', 'p30.tsg'))('эталон грузит сохранение порта и идёт 30 суток = порт из того же файла (сутки и веха)', () => {
    const s = playState('c5', 'before.tsg');
    const r = runChunk('c5', s, marks('c5').at(-1)!.day, { from: 'before.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.lines).toBeGreaterThan(25); // число: сутки трассы (30 минус пропуски)
    expect(r.marks.map(m => [m.file, m.diff])).toEqual([['p30.tsg', []]]);
    expect(diffPaths(control(s.save), control(playState('c5', 'p30.tsg').save))).toEqual([]);
  }, 120000);
});
