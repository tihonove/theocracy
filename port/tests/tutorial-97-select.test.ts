// Этап 97: экран выбора урока — ввод мышью и клавишами (app/tutorial.ts) и кадры против эталона (сеанс e97-a, oracle97.py):
// тот же ввод в те же моменты (время — из журнала эталона e97-a.events.log / game.tlog) — весь экран 800×600 до пикселя, кроме
// прямоугольника курсора move.spn. Нет файлов игры или кадров — пропуск.
import { describe, expect, it } from 'vitest';
import { POINTER_FILE, pointerFiles } from '../src/app/panels/cursors.ts';
import { lessonOfVideo, tutorialBack, tutorialFrame, tutorialInput, tutorialPressed, tutorialStart, tutorialVideo, tutorialView, type Tutorial } from '../src/app/tutorial.ts';
import { keyCodeOf } from '../src/input/keys.ts';
import type { InputEvent } from '../src/input/index.ts';
import { createFrame, type Resources } from '../src/view/index.ts';
import { DESC_RECT, missingRect, missingText, paintTutorialSelect, tutorialFiles, tutorialLayout, TUTORIAL_LESSONS } from '../src/view/tutorial/select.ts';
import { diff, HAS_ORACLE, HAS_TUTORIAL, oraclePng, tutorialRes } from './lib/tutorial97.ts';

type Pt = readonly [number, number];
const PARK: Pt = [790, 590], EXIT: Pt = [202, 564], START: Pt = [587, 564]; // число: oracle97.py
const LESSON = (i: number): Pt => [169, 133 + 47 * i]; // число: oracle97.py — середина кнопки урока i
const K = { Escape: keyCodeOf('Escape'), Return: keyCodeOf('Enter'), Down: keyCodeOf('ArrowDown'), Two: keyCodeOf('2', 'Digit2'), Space: keyCodeOf(' ') };

async function setup() {
  const res = await tutorialRes();
  await res.load([...tutorialFiles(res), ...pointerFiles()]);
  return { res, lay: tutorialLayout(res) };
}

describe.skipIf(!HAS_TUTORIAL)('экран выбора урока: ввод', () => {
  const run = async () => {
    const { res, lay } = await setup();
    let t = tutorialStart(res);
    const send = (e: InputEvent) => { const r = tutorialInput(t, e, lay, res); t = r.t; return r.out; };
    const click = (p: Pt) => { send({ kind: 'move', x: p[0], y: p[1] }); const a = send({ kind: 'down', x: p[0], y: p[1], button: 0 }); const b = send({ kind: 'up', x: p[0], y: p[1], button: 0 }); return a ?? b; };
    const key = (code: number) => send({ kind: 'key', code, qualifier: 0 });
    return { res, lay, get t() { return t; }, set t(v: Tutorial) { t = v; }, send, click, key };
  };

  it('вход: урок 1 выбран, свиток с начала (20 − высота окна), подписи «ролика нет» нет', async () => {
    const s = await run();
    expect(s.t.lesson).toBe(0);
    expect(s.t.scroll.scroll).toBe(20 - DESC_RECT.h); // число: FUN_081f4ac0
    expect(s.t.missing).toBeNull();
  });

  it('мышь: урок выбирается при нажатии (не при отпускании), новое описание с начала; выбранный урок не нажимается', async () => {
    const s = await run();
    s.t = tutorialFrame(s.t, 3_000_000, ...PARK, s.lay, s.res); // число: 3 с — свиток уехал
    expect(s.t.scroll.scroll).toBeGreaterThan(20 - DESC_RECT.h); // число: то же
    s.send({ kind: 'move', x: LESSON(3)[0], y: LESSON(3)[1] });
    expect(s.send({ kind: 'down', x: LESSON(3)[0], y: LESSON(3)[1], button: 0 })).toBeNull();
    expect(s.t.lesson).toBe(3);
    expect(tutorialPressed(s.t)).toBe('lesson3'); // нажата, пока не отпущена (A09)
    expect(s.t.scroll.scroll).toBe(20 - DESC_RECT.h); // число: свиток заново
    s.send({ kind: 'up', x: LESSON(3)[0], y: LESSON(3)[1], button: 0 });
    expect(tutorialPressed(s.t)).toBeNull();
    const before = s.t;
    s.click(LESSON(3)); // выбранный — недоступен (+0xb5): ни нового свитка, ни нажатия
    expect(s.t.desc).toBe(before.desc);
    expect(s.t.buttons.focus).toBeNull();
    for (let i = 0; i < TUTORIAL_LESSONS; i++) { s.click(LESSON(i)); expect(s.t.lesson).toBe(i); }
    s.click([30, 30]); // мимо кнопок — ничего
    expect(s.t.lesson).toBe(TUTORIAL_LESSONS - 1);
    s.send({ kind: 'down', x: LESSON(0)[0], y: LESSON(0)[1], button: 2 }); // правая — ничего (фокус ещё на прошлом месте)
    expect(s.t.lesson).toBe(TUTORIAL_LESSONS - 1);
  });

  it('мышь: Exit и Start — при отпускании над кнопкой; увёл курсор с нажатой — ничего', async () => {
    const s = await run();
    s.click(LESSON(2));
    expect(s.click(START)).toBe('start');
    expect(s.click(EXIT)).toBe('exit');
    s.send({ kind: 'move', x: EXIT[0], y: EXIT[1] });
    expect(s.send({ kind: 'down', x: EXIT[0], y: EXIT[1], button: 0 })).toBeNull();
    expect(tutorialPressed(s.t)).toBe('exit');
    s.send({ kind: 'move', ...{ x: PARK[0], y: PARK[1] } });
    expect(s.send({ kind: 'up', x: PARK[0], y: PARK[1], button: 0 })).toBeNull();
  });

  it('клавиши: Escape — выход, Return — старт выбранного урока; стрелка, цифра, пробел — ничего (A11)', async () => {
    const s = await run();
    s.click(LESSON(4));
    for (const c of [K.Down, K.Two, K.Space]) expect(s.key(c)).toBeNull();
    expect(s.t.lesson).toBe(4);
    expect(s.key(K.Return)).toBe('start');
    expect(s.key(K.Escape)).toBe('exit');
    expect(s.send({ kind: 'keyup', code: K.Escape })).toBeNull();
    expect(s.key(K.Return)).toBe('start');
    expect(s.send({ kind: 'key', code: K.Return, qualifier: 1 })).toBeNull(); // с Shift — нет (квалификатор клавиши 0, как у прочих кнопок порта; не сверено)
  });

  it('ролика нет: экран заново (урок 1) с подписью; следующее нажатие подпись снимает', async () => {
    const s = await run();
    s.click(LESSON(5));
    s.t = tutorialBack(s.res, 5);
    expect(s.t.lesson).toBe(0);
    expect(tutorialView(s.t).missing).toBe(5);
    s.click(LESSON(1));
    expect(s.t.missing).toBeNull();
    s.t = tutorialBack(s.res, 2);
    s.key(K.Return);
    expect(s.t.missing).toBeNull();
  });

  it('свиток: 10 пикс/с (DAT_084c80bc), останавливается в конце', async () => {
    const s = await run();
    const t1 = tutorialFrame(s.t, 2_510_000, ...PARK, s.lay, s.res); // число: A01 — 2,51 с после открытия
    expect(t1.scroll.scroll - s.t.scroll.scroll).toBe(25); // число: 25 пикс
    expect(tutorialFrame(t1, 0, ...PARK, s.lay, s.res)).toBe(t1); // ничего не изменилось — то же состояние
    const end = tutorialFrame(s.t, 600_000_000, ...PARK, s.lay, s.res); // число: 10 мин
    expect(end.scroll.running).toBe(false);
    expect(end.scroll.scroll).toBe(s.t.desc.scrollEnd);
  });

  it('имена роликов уроков: tutorial1…tutorial7 ↔ урок 0…6', () => {
    for (let i = 0; i < TUTORIAL_LESSONS; i++) expect(lessonOfVideo(tutorialVideo(i))).toBe(i);
    for (const n of [null, 'intro', 'tutorial0', 'tutorial8', 'tutorial12']) expect(lessonOfVideo(n)).toBeNull();
  });

  it('вид: подпись «ролика нет» — по центру внизу, своим текстом; без неё — тот же кадр, что у оригинала', async () => {
    const s = await run();
    const a = createFrame(), b = createFrame();
    paintTutorialSelect(a, s.res, s.lay, tutorialView(tutorialBack(s.res)));
    paintTutorialSelect(b, s.res, s.lay, tutorialView(tutorialBack(s.res, 2)));
    let n = 0, y0 = 600, y1 = 0; // число: высота кадра
    for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) { n++; const y = Math.floor(i / 800); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } // число: ширина кадра
    expect(n).toBeGreaterThan(50); // число: буквы подписи
    const r = missingRect(s.res, 2);
    expect([y0, y1]).toEqual([r.y, r.y + r.h - 1]);
    expect(r.y + r.h).toBeLessThan(600); // число: в кадре
    expect(missingText(2)).toContain('tutorial3.mpg');
  });
});

function cursorRect(res: Resources, [x, y]: Pt) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fr of res.sprite(POINTER_FILE.move).sprite.frames) if (fr.width) { x0 = Math.min(x0, x + fr.x); y0 = Math.min(y0, y + fr.y); x1 = Math.max(x1, x + fr.x + fr.width); y1 = Math.max(y1, y + fr.y + fr.height); }
  return { x0, y0, x1, y1 };
}

// Сеанс e97-a: время (с) — из журнала эталона: открытие и выбор урока — строки «LINES = n» (свиток создан), клавиши и снимки —
// метки e97-a.events.log.
type Step = { at: number } & ({ shot: string; here?: true } | { click: Pt } | { move: Pt } | { down: true } | { up: true } | { key: number });
const A: Step[] = [
  { at: 4.592, shot: 'A01-select' }, { at: 4.9, move: LESSON(0) }, { at: 5.415, shot: 'A01b-select-hover-lesson1', here: true },
  ...[1, 2, 3, 4, 5, 6].flatMap((i): Step[] => [{ at: [5.978, 8.071, 10.143, 12.300, 14.419, 16.502][i - 1]!, click: LESSON(i) },
    { at: [7.491, 9.572, 11.651, 13.839, 15.927, 18.029][i - 1]!, shot: `A0${i + 1}-lesson${i + 1}` }]),
  { at: 18.593, click: LESSON(6) }, { at: 20.153, shot: 'A08-lesson7-again' },
  { at: 20.391, move: LESSON(2) }, { at: 20.694, down: true }, { at: 21.273, shot: 'A09-lesson3-down', here: true }, { at: 21.499, up: true },
  { at: 22.172, move: PARK }, { at: 22.773, shot: 'A10-lesson3-up' },
  { at: 23.014, key: K.Down }, { at: 23.375, key: K.Return }, { at: 23.716, key: K.Two }, { at: 24.068, key: K.Space },
  { at: 24.69, move: PARK }, { at: 25.291, shot: 'A11-keys' }, { at: 25.494, key: K.Escape },
];
const OPEN = 2.082, REOPEN = 28.566; // число: e97-a.game.tlog — «LINES = 6» при открытии экрана

describe.skipIf(!HAS_ORACLE)('экран выбора урока против эталона (e97-a)', () => {
  it('тот же ввод в те же моменты — те же кадры, до пикселя (кроме курсора; A11 — кроме подписи «ролика нет»)', async () => {
    const { res, lay } = await setup();
    let t: Tutorial | null = tutorialStart(res), now = OPEN, at: Pt = PARK;
    const advance = (to: number) => { if (t) t = tutorialFrame(t, Math.round((to - now) * 1e6), ...at, lay, res); now = to; }; // число: мкс в секунде
    const send = (e: InputEvent) => {
      const r = tutorialInput(t!, e, lay, res);
      t = r.t;
      if (r.out === 'exit') t = null;
      if (r.out === 'start') t = tutorialBack(res, r.t.lesson); // в сеансе e97-a роликов нет (A11: «no movie found»)
    };
    const results: string[] = [];
    const check = (name: string, skipMissing: boolean) => {
      const f = createFrame();
      paintTutorialSelect(f, res, lay, tutorialView(t!));
      const c = cursorRect(res, at), n = missingRect(res, t!.missing ?? 0); // A11: после Return ролика урока 3 нет — подпись порта (у оригинала её нет)
      const d = diff(f, oraclePng(name), { x: 0, y: 0, w: 800, h: 600 }, { skip: (x, y) => (x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1) || (skipMissing && y >= n.y && y < n.y + n.h && x >= n.x && x < n.x + n.w) });
      results.push(`${name}: ${d.bad}${d.bad ? ` (${d.first})` : ''}`);
    };
    for (const s of A) {
      advance(s.at);
      if ('shot' in s) { if (!s.here && at !== PARK) { at = PARK; send({ kind: 'move', x: at[0], y: at[1] }); } check(s.shot, s.shot === 'A11-keys'); } // oracle97.py: перед снимком курсор — в угол
      else if ('click' in s) { at = s.click; send({ kind: 'move', x: at[0], y: at[1] }); send({ kind: 'down', x: at[0], y: at[1], button: 0 }); send({ kind: 'up', x: at[0], y: at[1], button: 0 }); }
      else if ('move' in s) { at = s.move; send({ kind: 'move', x: at[0], y: at[1] }); }
      else if ('down' in s) send({ kind: 'down', x: at[0], y: at[1], button: 0 });
      else if ('up' in s) send({ kind: 'up', x: at[0], y: at[1], button: 0 });
      else send({ kind: 'key', code: s.key, qualifier: 0 });
    }
    expect(t).toBeNull(); // Escape — выход в меню
    t = tutorialStart(res); now = REOPEN; at = PARK;
    advance(31.123); // число: снимок A17
    check('A17-reopen', false);
    expect(results).toEqual(results.map(r => r.replace(/: .*/, ': 0')));
    expect(results).toHaveLength(13); // число: A01, A01b, A02…A11, A17 — всё сверено
  });
});
