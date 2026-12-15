// Этап 61: логика роликов без DOM (src/app/video-cues.ts) и очередь «ролик / окно» (src/app/missions/windows.ts).
// Источник поведения — stages/61-video/out/research.md (§1.1 — как играет, §1.2 и §2 — где и в каком порядке с окнами).
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/core/index.ts';
import { MissionWindows } from '../src/app/missions/windows.ts';
import {
  classicVideoRect, insertVideo, StallWatch, VIDEO_WATCH, movieVolume, MOVIE_CHANNEL, MOVIE_SCREEN, PROPHECY_VIDEO, skipKey, START_VIDEOS, synthSkipAllowed,
  VideoCues, videoCueOf, videosOff, webVideoRect, WIN_VIDEO,
} from '../src/app/video-cues.ts';

const info = (mission: number, text: string): GameEvent => ({ type: 'missionInfo', mission, text, bg: 'n1', overlay: 'lib' });
const started = (mission: number, early = false): GameEvent => ({ type: 'missionStarted', mission, province: 28, early });
const result = (mission: number, r: number, silent = false): GameEvent => ({ type: 'missionResult', mission, result: r, silent });
const landing = (first: boolean): GameEvent => ({ type: 'spainLanding', timer: 2, province: 25, unit: 1, force: 80, landingsLeft: 2, first });

describe('событие → ролик (research.md §1.2, §2)', () => {
  it('таблица: ролики Prophecy и что роликом не является', () => {
    const rows: [GameEvent, string | null][] = [
      [started(3), 'scroll'], [started(6), 'dragon'], [started(3, true), null], [started(6, true), null], [started(1), null],
      [result(7, 1), 'armory'], [result(8, 1), 'tworings'], [result(7, 2), null], [result(8, 2), null], [result(7, 1, true), null], [result(3, 1), null],
      [landing(true), 'spain'], [landing(false), null], [info(3, 'mission03_text_s0'), null], [{ type: 'enteredProvince', province: 1 } as GameEvent, null],
    ];
    for (const [e, name] of rows) expect(videoCueOf(e)?.name ?? null, JSON.stringify(e)).toBe(name);
    expect(videoCueOf(result(8, 1))).toEqual({ name: 'tworings', beforeWindowOf: 8 });
    expect(START_VIDEOS).toEqual(['ubi_logo', 'logo', 'intro']);
    expect([PROPHECY_VIDEO, WIN_VIDEO]).toEqual(['josda', 'end']);
  });

  it('insertVideo: в конец; tworings — перед последним не открытым окном М8; открытое окно не обгоняется', () => {
    const q: unknown[] = [{ mission: 8, text: 'a' }];
    insertVideo(q, { name: 'tworings', beforeWindowOf: 8 }, 0);
    expect(q).toEqual([{ video: 'tworings' }, { mission: 8, text: 'a' }]);
    const q2: unknown[] = [{ mission: 8, text: 'open' }];
    insertVideo(q2, { name: 'tworings', beforeWindowOf: 8 }, 1);
    expect(q2).toEqual([{ mission: 8, text: 'open' }, { video: 'tworings' }]);
    const q3: unknown[] = [{ mission: 0, text: 'spain' }];
    insertVideo(q3, { name: 'spain' }, 0);
    expect(q3).toEqual([{ mission: 0, text: 'spain' }, { video: 'spain' }]);
  });
});

describe('очередь окон миссий с роликами — порядок оригинала', () => {
  const run = (events: GameEvent[]): (string)[] => {
    const w = new MissionWindows();
    w.videos = () => true;
    w.scan(events);
    return w.queue.map(q => ('video' in q ? `video:${q.video}` : `window:${q.text}`));
  };
  it('scroll и dragon — до окна брифинга (missionStarted раньше missionInfo) ✅ порядок s12-m3, s28-m6', () => {
    expect(run([started(3), info(3, 'mission03_text_s0')])).toEqual(['video:scroll', 'window:mission03_text_s0']);
    expect(run([started(6), info(6, 'mission06_text_s0')])).toEqual(['video:dragon', 'window:mission06_text_s0']);
  });
  it('armory — после окна успеха М7; spain — после окна высадки ✅ порядок s41b-b-m7, a3-a1-spain', () => {
    expect(run([info(7, 'mission07_text_e0'), result(7, 1)])).toEqual(['window:mission07_text_e0', 'video:armory']);
    expect(run([info(0, 'missionSpain_info_0'), landing(true)])).toEqual(['window:missionSpain_info_0', 'video:spain']);
  });
  it('tworings — до окна успеха М8 (в журнале порта окно раньше события) ✅ порядок s41b-b-m8', () => {
    expect(run([info(8, 'mission08_text_e0'), result(8, 1)])).toEqual(['video:tworings', 'window:mission08_text_e0']);
  });
  it('выключено (тесты, лаборатория, страница без роликов) — роликов в очереди нет; ролика нет — не ставится', () => {
    const w = new MissionWindows();
    w.scan([started(3), info(3, 'mission03_text_s0'), result(7, 1)]);
    expect(w.queue.map(q => 'video' in q)).toEqual([false]);
    expect(w.video).toBeNull();
    const w2 = new MissionWindows();
    w2.videos = n => n === 'armory';
    w2.scan([started(3), info(3, 'mission03_text_s0'), info(7, 'mission07_text_e0'), result(7, 1)]);
    expect(w2.queue.map(q => ('video' in q ? q.video : q.text))).toEqual(['mission03_text_s0', 'mission07_text_e0', 'armory']);
  });
  it('ролик в голове: video, modal, openNext не открывает окно; videoDone — дальше', async () => {
    const w = new MissionWindows();
    w.videos = () => true;
    w.scan([started(3), info(3, 'mission03_text_s0')]);
    expect(w.video).toBe('scroll');
    expect(w.modal).toBe(true);
    await w.openNext({ load: async () => { throw new Error('не должен грузить'); } } as never);
    expect(w.info).toBeNull();
    w.videoDone();
    expect(w.video).toBeNull();
    expect(w.queue).toHaveLength(1);
  });
});

describe('VideoCues: очередь оболочки', () => {
  it('выключена — cue ничего не ставит; включена — по порядку', () => {
    const c = new VideoCues();
    c.cue(...START_VIDEOS);
    expect(c.queue).toEqual([]);
    c.has = () => true;
    c.cue(...START_VIDEOS, PROPHECY_VIDEO);
    expect(c.queue).toEqual(['ubi_logo', 'logo', 'intro', 'josda']);
    const d = new VideoCues();
    d.has = n => n !== 'logo';
    d.cue(...START_VIDEOS);
    expect(d.queue).toEqual(['ubi_logo', 'intro']);
  });
});

describe('пропуск — только отпускание Escape (research.md §1.1 п. 6 ✅)', () => {
  it('keyup Escape — да; keydown Escape, пробел, Enter, мышь — нет', () => {
    expect(skipKey({ type: 'keyup', key: 'Escape' })).toBe(true);
    expect(skipKey({ type: 'keydown', key: 'Escape' })).toBe(false);
    for (const key of [' ', 'Enter', 'a']) expect(skipKey({ type: 'keyup', key })).toBe(false);
    expect(skipKey({ type: 'mouseup', key: '' })).toBe(false);
  });
  it('синтез (Esc забрал браузер) — не второй пропуск за то же нажатие', () => {
    expect(synthSkipAllowed(null, 1000, 600)).toBe(true);
    expect(synthSkipAllowed(1000, 1500, 600)).toBe(false);
    expect(synthSkipAllowed(1000, 1700, 600)).toBe(true);
  });
});

describe('место ролика', () => {
  // этап 63 (замечание 31): было — экран 640×480 растянут на кадр ×1,25 (608×300 → 760×375); теперь 1:1 в пикселях кадра
  it('классический: ролик 1:1 в пикселях кадра 800×600, по центру кадра (этап 63, замечание 31)', () => {
    expect(MOVIE_SCREEN).toEqual({ w: 640, h: 480 }); // экран оригинала (§1.1 п. 3) — справка, место по нему не считается
    expect(classicVideoRect({ x: 10, y: 20, w: 800, h: 600 }, 608, 300)).toEqual({ x: 106, y: 170, w: 608, h: 300 });
    // ubi_logo 480×360 — у оригинала x 80…559 на экране 640 (§1.1 п. 4 ✅); в кадре 800 — 160…639
    expect(classicVideoRect({ x: 0, y: 0, w: 800, h: 600 }, 480, 360)).toEqual({ x: 160, y: 120, w: 480, h: 360 });
    // кадр, отмасштабированный страницей вдвое меньше — ролик вместе с ним
    expect(classicVideoRect({ x: 0, y: 0, w: 400, h: 300 }, 608, 300)).toEqual({ x: 48, y: 75, w: 304, h: 150 });
  });
  it('веб: вписан в окно с сохранением пропорций, по центру', () => {
    const r = webVideoRect({ x: 0, y: 0, w: 1000, h: 800 }, 608, 300);
    expect(r.w).toBe(1000);
    expect(r.h).toBeCloseTo(1000 * 300 / 608, 6);
    expect(r.y).toBeCloseTo((800 - r.h) / 2, 6);
    expect(webVideoRect({ x: 0, y: 0, w: 1920, h: 400 }, 608, 300)).toEqual({ x: (1920 - 608 * 4 / 3) / 2, y: 0, w: 608 * 4 / 3, h: 400 });
    expect(webVideoRect({ x: 0, y: 0, w: 10, h: 10 }, 0, 0)).toEqual({ x: 0, y: 0, w: 10, h: 10 });
  });
});

describe('громкость и параметр адреса', () => {
  it('канал cVolume(100, 100) из 256 под мастером микшера (§1.1 п. 9 📖)', () => {
    expect(MOVIE_CHANNEL).toEqual({ volume: 100, max: 256 });
    expect(movieVolume(0.5)).toBeCloseTo(0.5 * 100 / 256, 9);
    expect(movieVolume(0)).toBe(0);
    expect(movieVolume(10)).toBe(1);
  });
  it('?novideo — без роликов', () => {
    expect(videosOff('?novideo')).toBe(true);
    expect(videosOff('?classic&novideo=1')).toBe(true);
    expect(videosOff('?classic')).toBe(false);
  });
});

describe('сторож проигрывателя (StallWatch, VIDEO_WATCH)', () => {
  it('время не идёт stallMs после старта — застрял; идёт — нет', () => {
    const w = new StallWatch(1000);
    expect(w.check(0, 0)).toBe(false); // первый взгляд — отсчёт с него
    expect(w.check(999, 0)).toBe(false);
    expect(w.check(1000, 0)).toBe(true);
    const g = new StallWatch(1000);
    for (let t = 0; t <= 5000; t += 250) expect(g.check(t, t / 1000)).toBe(false); // ролик идёт — сторож молчит
  });
  it('застрял посреди ролика: отсчёт — от последнего движения', () => {
    const w = new StallWatch(1000);
    w.check(0, 0); w.check(500, 0.4); w.check(1000, 0.9);
    expect(w.check(1999, 0.9)).toBe(false);
    expect(w.check(2000, 0.9)).toBe(true);
  });
  it('страница скрыта (paused) — часы сторожа стоят; после показа отсчёт заново', () => {
    const w = new StallWatch(1000);
    w.check(0, 1);
    expect(w.check(5000, 1, true)).toBe(false);
    expect(w.check(5999, 1)).toBe(false);
    expect(w.check(6000, 1)).toBe(true);
  });
  it('настройки по умолчанию', () => {
    expect(VIDEO_WATCH).toEqual({ stallMs: 6000, pollMs: 250 });
    expect(new StallWatch().limitMs).toBe(VIDEO_WATCH.stallMs);
  });
});
