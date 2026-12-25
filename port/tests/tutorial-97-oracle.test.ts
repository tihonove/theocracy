// Этап 97: туториал против кадров эталона (work/97-tutorial/oracle — stages/97-tutorial/src/oracle97.py; нет записи — пропуск).
// Субтитры уроков 1–7: полоса (0, 420, 640, 60) экрана ролика до пикселя; само видео до пикселя не сверить (декодеры разные) —
// сверяется только его место (рамка не-чёрных пикселей). Моменты — время кадра от начала ролика (L1_TIMES oracle97.py).
import { describe, expect, it } from 'vitest';
import { createFrame } from '../src/view/index.ts';
import { paintSubtitle, parseSubtitles, SUBTITLE_FONT, SUBTITLE_RECT, subtitleAt, subtitleReader, subtitleUnits } from '../src/view/tutorial/subtitles.ts';
import { diff, HAS_ORACLE, oraclePng, tutorialRes } from './lib/tutorial97.ts';

const subPath = (prefix: string, n: number) => `${prefix}/tutorial${n}.txt`;
const L1: [string, number][] = [['025', 2.5], ['052', 5.2], ['080', 8.0], ['150', 15.0], ['220', 22.0], ['295', 29.5], ['315', 31.5], ['370', 37.0], ['430', 43.0], ['500', 50.0]]; // число: oracle97.py L1_TIMES
const LATER: [number, string, number][] = [2, 3, 4, 5, 6, 7].flatMap(n => [[n, '06s', 6], [n, '12s', 12]] as [number, string, number][]); // число: oracle97.py lesson_n — 6 с и ещё 6 с

describe.skipIf(!HAS_ORACLE)('туториал против эталона: субтитры', () => {
  const strip = async (n: number, t: number, shot: string) => {
    const res = await tutorialRes(), path = subPath(res.str('tutorial_scripting_prefix'), n);
    await res.load([SUBTITLE_FONT, path]);
    const text = subtitleAt(subtitleReader(parseSubtitles(res.text(path))), subtitleUnits(t));
    const f = createFrame(640, 480); // число: экран ролика
    paintSubtitle(f, res.font(SUBTITLE_FONT), text);
    return { d: diff(f, oraclePng(shot), SUBTITLE_RECT), text };
  };
  it.each(L1)('урок 1, B1-%s (%s с): полоса субтитров до пикселя', async (k, t) => {
    const { d } = await strip(1, t, `B1-${k}`);
    expect(d).toEqual({ bad: 0, first: '', box: [Infinity, Infinity, -1, -1] });
  });
  it('урок 1: текст есть во всех кадрах, кроме паузы между записями (B1-052, u = 125)', async () => {
    const shown = await Promise.all(L1.map(async ([k, t]) => (await strip(1, t, `B1-${k}`)).text !== null));
    expect(L1.filter((_, i) => !shown[i]).map(([k]) => k)).toEqual(['052']);
  });
  it.each(LATER)('урок %s, кадр %s (%s с): полоса субтитров до пикселя', async (n, k, t) => {
    const { d } = await strip(n, t, `B${n}-${k}`);
    expect(d).toEqual({ bad: 0, first: '', box: [Infinity, Infinity, -1, -1] });
  });
  it('уроки 2–7: в каждом хотя бы один из двух кадров — с текстом', async () => {
    const shown = await Promise.all(LATER.map(async ([n, k, t]) => (await strip(n, t, `B${n}-${k}`)).text !== null));
    for (const n of [2, 3, 4, 5, 6, 7]) expect(LATER.some(([m], i) => m === n && shown[i]), `урок ${n}`).toBe(true); // число: уроки 2–7
  });
});
