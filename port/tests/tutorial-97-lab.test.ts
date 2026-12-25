// Этап 97, критерий 5: вид лаборатории `tutorial` (src/app/tutorial-lab.ts) — экран выбора урока и субтитры открываются адресом,
// кадр считается в Node. Снимки — регрессия картинки (sha256 кадра; сам кадр в git не лежит — в нём картинки и тексты игры; для
// глаз — work/97-tutorial/lab/*.png). Против эталона: экран выбора — tests/tutorial-97-select.test.ts, субтитры —
// tests/tutorial-97-oracle.test.ts; здесь — те же кадры, что у эталона, там, где момент известен (A01, A10, B1-080).
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@loaders/node/png.ts';
import { tutorialLabFrame, tutorialLabOpts } from '../src/app/tutorial-lab.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { frameToRgba } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { diff, HAS_ORACLE, HAS_TUTORIAL, oraclePng } from './lib/tutorial97.ts';

const OUT = join(workDir(), '97-tutorial/lab');
const CASES: [addr: string, status: string, width?: number][] = [
  ['', 'урок 1 (lesson0)'], ['t=2.51', 'урок 1 (lesson0)'],
  ...[1, 2, 3, 4, 5, 6].map((i): [string, string] => [`lesson=${i}&t=6`, `урок ${i + 1} (lesson${i})`]), // число: 6 с — описание видно
  ['lesson=3&t=30', 'урок 4 (lesson3)'], ['down=start', 'урок 1'], ['lesson=2&missing=2', 'урок 3'],
  ['movie=0&t=2.5', 'ролик урока 1; t 2.5 с; субтитры: 1 стр.'], ['movie=0&t=8', 'ролик урока 1; t 8 с; субтитры: 2 стр.'],
  ['movie=0&t=5.2', 'ролик урока 1; t 5.2 с; субтитры: нет'], ['movie=3&t=12', 'ролик урока 4; t 12 с; субтитры: 1 стр.'], ['movie=6&t=12', 'ролик урока 7; t 12 с; субтитры: 2 стр.'],
  ['lesson=1&t=6&fw=1422', 'урок 2', 1422], ['movie=0&t=8&fw=1066', 'ролик урока 1', 1066], // число: веб-кадры
];
const name = (addr: string) => `${addr.replace(/[&=.]/g, '_') || 'index'}.png`;

describe.skipIf(!HAS_TUTORIAL)('лаборатория: вид tutorial', () => {
  it('вид есть в списке', () => expect(findView('tutorial')!.title).toContain('этап 97'));
  it('адрес: чужое и вне пределов отбрасывается', () => {
    expect(tutorialLabOpts(new URLSearchParams('lesson=7&t=-1&down=x&missing=9&movie=abc&fw=640'))).toEqual({ lesson: undefined, missing: undefined, movie: undefined });
    expect(tutorialLabOpts(new URLSearchParams('lesson=6&t=1.5&down=exit&fw=1066'))).toEqual({ lesson: 6, t: 1.5, down: 'exit', missing: undefined, movie: undefined, fw: 1066 });
  });
  it.each(CASES)('?%s', async (addr, status, width = 800) => { // число: ширина кадра
    const r = await tutorialLabFrame(diskFiles(), tutorialLabOpts(new URLSearchParams(addr)));
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, name(addr)), encodePng({ width: r.f.width, height: r.f.height, rgba: new Uint8Array(frameToRgba(r.f).buffer) }));
    expect(r.f.width).toBe(width);
    expect(r.status).toContain(status);
    expect(r.status).not.toContain('нет файлов');
    expect(createHash('sha256').update(r.f.px).digest('hex').slice(0, 16)).toMatchSnapshot(); // число: знаков хеша
  });
  it('разные адреса — разные кадры', async () => {
    const all = await Promise.all(CASES.map(async ([a]) => createHash('sha256').update((await tutorialLabFrame(diskFiles(), tutorialLabOpts(new URLSearchParams(a)))).f.px).digest('hex')));
    expect(new Set(all).size).toBe(CASES.length);
  });
  it.skipIf(!HAS_ORACLE)('кадры лаборатории = кадры эталона: A01 (t 2,51 с), A10 (урок 3, 2,08 с) — кроме курсора; B1-080 — полоса субтитров', async () => {
    const park = (x: number, y: number) => x >= 780 && y >= 580; // число: курсор в углу (PARK 790, 590)
    for (const [addr, shot] of [['t=2.51', 'A01-select'], ['lesson=2&t=2.08', 'A10-lesson3-up']] as const) {
      const { f } = await tutorialLabFrame(diskFiles(), tutorialLabOpts(new URLSearchParams(addr)));
      expect(diff(f, oraclePng(shot), { x: 0, y: 0, w: 800, h: 600 }, { skip: park }).bad, shot).toBe(0);
    }
    const { f } = await tutorialLabFrame(diskFiles(), tutorialLabOpts(new URLSearchParams('movie=0&t=8')));
    expect(diff(f, oraclePng('B1-080'), { x: 0, y: 420, w: 640, h: 60 }, { fx: 80, fy: 60 }).bad).toBe(0); // число: экран ролика — по центру кадра (80, 60)
  });
});
