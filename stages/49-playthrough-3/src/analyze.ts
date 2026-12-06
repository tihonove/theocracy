// Этап 49: копия analyze.ts этапа 30 (+ куски e1…e3). Этап 30: копия analyze.ts этапа 13 (записи work/49-playthrough-3/play, куски c0…c7, b32).
// Срезы записей партии для тестов порта (в git): node --import ./register.mjs analyze.ts → out/records/play.json.
// Из work/13-playthrough/play/<кусок>/: вехи (meta.json saves: день, ГСЧ памяти) → control() того же кода, что у тестов;
// day.jsonl → сжатые строки (compact); события куска (окна, консоль), итоги боя (c2) и заклинания (c3).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { readSave } from '../../../port/src/core/save/index.ts';
import { control } from '../../../port/tests/playthrough/lib/control.ts';
import { compact, lineOf, type DayLine } from '../../../port/tests/playthrough/lib/play.ts';

const W = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '49-playthrough-3/play');
const OUT = new URL('../out/records/play.json', import.meta.url);
const chunks: Record<string, unknown> = {};
for (const id of ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'b32', 'e1', 'e2', 'e3']) {
  const d = join(W, id);
  if (!existsSync(join(d, 'meta.json'))) continue;
  const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8'));
  const marks = (meta.saves ?? []).map((m: any) => ({ file: m.file, day: m.day, rng: m.rng, control: control(readSave(new Uint8Array(readFileSync(join(d, m.file))))) }));
  if (existsSync(join(d, 'before.tsg'))) marks.unshift({ file: 'before.tsg', day: meta.loaded?.day, rng: meta.loaded?.rng, control: control(readSave(new Uint8Array(readFileSync(join(d, 'before.tsg'))))) });
  const daily = existsSync(join(d, 'day.jsonl'))
    ? readFileSync(join(d, 'day.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as DayLine).map(l => compact(l.day, lineOf(l)))
    : [];
  const pick = (...k: string[]) => Object.fromEntries(k.filter(x => meta[x] !== undefined).map(x => [x, meta[x]]));
  chunks[id] = {
    src: meta.src, edited: meta.edited ?? null, err: meta.err, missed: meta.missed ?? [],
    events: (meta.events ?? []).map((e: any) => ({ kind: e.kind, day: e.day, date: e.date, rng: e.rng, ...(e.cmd ? { cmd: e.cmd, out: e.out } : {}), ...(e.log ? { log: e.log.slice(-6) } : {}) })),
    marks, daily,
    extra: pick('steps', 'enter', 'end', 'battleEnded', 'frames', 'battleLog', 'ownersAfter', 'priest', 'priestBefore', 'priestAfter', 'manaAfter', 'cast', 'missionstat', 'arriveLog', 'units', 'afterContinue', 'exitLog', 'enterLog', 'frameAtEscape', 'province', 'enterRetry'),
  };
}
writeFileSync(OUT, JSON.stringify({ about: 'stages/49-playthrough-3/src/analyze.ts из work/49-playthrough-3/play (play3_oracle.py)', chunks }) + '\n');
console.log(Object.keys(chunks).join(' '), '→', OUT.pathname);
