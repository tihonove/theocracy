// Этап 97, критерий 5: сценарии «ввод → экраны» для каждого из 7 уроков через AppSession (как страница игры, только ролик не
// играет — его конец и время подаёт тест): меню → Tutorials → урок N → Start → ролик урока в очереди, субтитры по его времени
// (полоса — против кадров эталона B{N}-06s/12s, у урока 1 — 10 моментов) → конец / Escape → экран выбора заново, урок 1 (против
// B{N}-escape) → Exit → меню (B9). Музыка: экран выбора — режим меню, ролик — стоп. Ролика нет — экран выбора с подписью.
// Нет файлов игры / кадров эталона — пропуск (сверка с эталоном — только при кадрах).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { POINTER_FILE } from '../src/app/panels/cursors.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { keyCodeOf } from '../src/input/keys.ts';
import { musicScreenOf } from '../src/sound/index.ts';
import { createFrame, type Frame, type Resources, type TextButton } from '../src/view/index.ts';
import { DESC_RECT, missingRect } from '../src/view/tutorial/select.ts';
import { SUBTITLE_RECT } from '../src/view/tutorial/subtitles.ts';
import { diff, HAS_ORACLE, HAS_TUTORIAL, oraclePng } from './lib/tutorial97.ts';

type Pt = readonly [number, number];
const PARK: Pt = [790, 590], EXIT: Pt = [202, 564], START: Pt = [587, 564]; // число: oracle97.py
const LESSON = (i: number): Pt => [169, 133 + 47 * i]; // число: oracle97.py
const ESC = keyCodeOf('Escape'), RET = keyCodeOf('Enter');
const L1: [string, number][] = [['025', 2.5], ['052', 5.2], ['080', 8.0], ['150', 15.0], ['220', 22.0], ['295', 29.5], ['315', 31.5], ['370', 37.0], ['430', 43.0], ['500', 50.0]]; // число: oracle97.py L1_TIMES
/** Сеансы e97-b*: от Escape до снимка B{N}-escape, с (events.log); создание экрана после Escape в журнале не записано — свиток
 *  ищется в ±0,3 с вокруг (кадр должен совпасть целиком хотя бы при одном сдвиге). */
const ESC_TO_SHOT: Record<number, number> = { 1: 26.739 - 23.999, 2: 26.765 - 24.010, 3: 26.667 - 23.939, 4: 26.683 - 23.966, 5: 26.734 - 24.004, 6: 26.550 - 23.838 }; // число: e97-b1 … e97-b7-1

const center = (b: TextButton) => ({ x: b.rect.x + (b.rect.w >> 1), y: b.rect.y + (b.rect.h >> 1) });
function click(app: AppSession, p: Pt) {
  app.input({ kind: 'move', x: p[0], y: p[1] }); app.tick(0);
  app.input({ kind: 'down', x: p[0], y: p[1], button: 0 }); app.tick(0);
  app.input({ kind: 'up', x: p[0], y: p[1], button: 0 }); app.tick(0);
}
const move = (app: AppSession, p: Pt) => { app.input({ kind: 'move', x: p[0], y: p[1] }); app.tick(0); };

async function openTutorial(has: (n: string) => boolean = () => true) {
  const app = await AppSession.open(diskFiles());
  const wanted: string[] = [];
  app.enableVideos(has, n => wanted.push(n));
  const b = app.lay.menu.buttons.find(x => x.id === 'tutorial')!;
  const c = center(b);
  click(app, [c.x, c.y]);
  await app.settled();
  app.tick(0);
  return { app, wanted };
}

function cursorSkip(res: Resources, [x, y]: Pt) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fr of res.sprite(POINTER_FILE.move).sprite.frames) if (fr.width) { x0 = Math.min(x0, x + fr.x); y0 = Math.min(y0, y + fr.y); x1 = Math.max(x1, x + fr.x + fr.width); y1 = Math.max(y1, y + fr.y + fr.height); }
  return (px: number, py: number) => px >= x0 && px < x1 && py >= y0 && py < y1;
}
const stripOf = (app: AppSession, name: string, t: number): { f: Frame; text: string | null } => {
  const s = app.videoSubtitles(name)!;
  s.at(t);
  const f = createFrame(640, 480); // число: экран ролика
  for (let y = 0; y < SUBTITLE_RECT.h; y++) f.px.set(s.frame.px.subarray(y * SUBTITLE_RECT.w, (y + 1) * SUBTITLE_RECT.w), (SUBTITLE_RECT.y + y) * 640 + SUBTITLE_RECT.x); // число: ширина экрана ролика
  return { f, text: s.text };
};

describe.skipIf(!HAS_TUTORIAL)('туториал: сценарии уроков (AppSession)', () => {
  it.each([0, 1, 2, 3, 4, 5, 6])('урок %s: меню → Tutorials → урок → Start → субтитры → Escape → экран выбора → Exit → меню', async lesson => {
    const { app } = await openTutorial();
    expect(app.tutorial?.lesson).toBe(0);
    expect(app.musicScreen()).toEqual(musicScreenOf('menu')); // режим 0 — дорожка меню идёт дальше
    expect(app.layoutOf()).toBe('center');
    if (lesson) click(app, LESSON(lesson));
    expect(app.tutorial?.lesson).toBe(lesson);
    click(app, START);
    const name = `tutorial${lesson + 1}`;
    expect(app.videoNow()).toBe(name);
    const v0 = app.frameVersion();
    app.input({ kind: 'down', x: LESSON(3)[0], y: LESSON(3)[1], button: 0 }); // ввод во время ролика теряется
    app.tick(16_000); // число: кадр
    expect(app.tutorial?.lesson).toBe(lesson);
    app.videoStarted(); // страница: ролик найден — музыка стоп
    // субтитры по времени ролика (у порта — currentTime <video>)
    const times = lesson === 0 ? L1.map(([, t]) => t) : [6, 12]; // число: oracle97.py
    const texts = times.map(t => stripOf(app, name, t).text);
    expect(texts.some(t => t !== null), 'в первые секунды есть субтитры').toBe(true);
    expect(stripOf(app, name, 10_000).text).toBeNull(); // число: после конца записей — пусто
    app.videoDone(); // Escape (страница: отпускание Escape — пропуск) или конец ролика
    expect(app.videoNow()).toBeNull();
    expect(app.tutorial).toMatchObject({ lesson: 0, missing: null });
    expect(app.tutorial!.scroll.scroll).toBe(20 - DESC_RECT.h); // число: свиток заново
    expect(app.frameVersion()).toBeGreaterThan(v0);
    move(app, PARK);
    click(app, EXIT);
    expect(app.tutorial).toBeNull();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
  });

  it('клавиши: Return — ролик выбранного урока, Escape — меню', async () => {
    const { app } = await openTutorial();
    click(app, LESSON(4));
    app.input({ kind: 'key', code: RET, qualifier: 0 }); app.tick(0);
    expect(app.videoNow()).toBe('tutorial5');
    app.videoDone();
    app.input({ kind: 'key', code: ESC, qualifier: 0 }); app.tick(0);
    expect(app.tutorial).toBeNull();
    expect(app.shell.screen).toBe('menu');
  });

  it('ролика нет (не готов или не импортирован): ролик не ставится, библиотеку просят, экран выбора заново с подписью; видно в кадре', async () => {
    const { app, wanted } = await openTutorial(() => false);
    click(app, LESSON(2));
    click(app, START);
    expect(app.videoNow()).toBeNull();
    expect(wanted).toEqual(['tutorial3']);
    expect(app.tutorial).toMatchObject({ lesson: 0, missing: 2 });
    const f = app.render(), r = missingRect(app.res, 2);
    let white = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (f.px[y * 800 + x] === 0xffff) white++; // число: ширина кадра; белый 565
    expect(white).toBeGreaterThan(20); // число: буквы подписи
    click(app, LESSON(1)); // следующее нажатие снимает подпись
    expect(app.tutorial?.missing).toBeNull();
  });

  it('страница без роликов (has не задан — лаборатория, ?novideo): то же — подпись', async () => {
    const app = await AppSession.open(diskFiles());
    const c = center(app.lay.menu.buttons.find(x => x.id === 'tutorial')!);
    click(app, [c.x, c.y]); await app.settled(); app.tick(0);
    click(app, START);
    expect(app.tutorial?.missing).toBe(0);
    expect(app.videoSubtitles('intro')).toBeNull();
  });

  it('веб-режим: пункт Tutorials не серый, экран выбора — 800×600 по центру, бока чёрные', async () => {
    const app = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    expect(app.lay.menu.disabled?.ids.has('tutorial')).toBe(false);
    app.resize(1066); // число: широкий кадр
    const b = app.lay.menu.buttons.find(x => x.id === 'tutorial')!, c = center(b), cx = (app.frameWidth() - 800) / 2; // число: кадр оригинала
    click(app, [c.x + cx, c.y]); await app.settled(); app.tick(0);
    expect(app.tutorial?.lesson).toBe(0);
    expect(app.layoutOf()).toBe('center');
  });
});

describe.skipIf(!HAS_ORACLE)('туториал: сценарии против эталона (e97-b*)', () => {
  it.each([0, 1, 2, 3, 4, 5, 6])('урок %s: полосы субтитров до пикселя; экран выбора после Escape — весь кадр (кроме курсора)', async lesson => {
    const { app } = await openTutorial();
    if (lesson) click(app, LESSON(lesson));
    click(app, START);
    const name = `tutorial${lesson + 1}`, n = lesson + 1;
    const shots: [string, number][] = lesson === 0 ? L1.map(([k, t]) => [`B1-${k}`, t]) : [[`B${n}-06s`, 6], [`B${n}-12s`, 12]]; // число: oracle97.py
    for (const [shot, t] of shots) expect(diff(stripOf(app, name, t).f, oraclePng(shot), SUBTITLE_RECT).bad, shot).toBe(0);
    app.videoDone(); // курсор так и стоит над Start: в кадрах эталона после ролика он там же (снимок без движения мыши)
    if (lesson === 0) return; // B1-after-escape — после зависшего конца ролика, момент создания экрана неизвестен (свиток — в tutorial-97-select)
    const ref = oraclePng(`B${n}-escape`), skip = cursorSkip(app.res, START), dt = ESC_TO_SHOT[lesson]!;
    let best = Infinity;
    const base = app.tutorial!;
    for (let ms = -300; ms <= 300; ms += 50) { // число: ±0,3 с шагом 50 мс
      app.tutorial = base;
      app.tick(Math.round((dt + ms / 1000) * 1e6)); // число: мкс
      best = Math.min(best, diff(app.render(), ref, { x: 0, y: 0, w: 800, h: 600 }, { skip }).bad); // число: кадр
    }
    expect(best, `B${n}-escape`).toBe(0);
    if (lesson === 6) { // B9: Exit → меню
      click(app, EXIT);
      move(app, PARK);
      expect(diff(app.render(), oraclePng('B9-exit-menu'), { x: 0, y: 0, w: 800, h: 600 }, { skip: cursorSkip(app.res, PARK) }).bad).toBe(0); // число: кадр
    }
  });
});
