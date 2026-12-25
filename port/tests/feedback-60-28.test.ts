// Этап 60, замечание 28 (stages/60-feedback-11/out/research.md, «28»; differences.md): стартовое меню веб-режима — работают только
// Prophecy и Load (корневой CLAUDE.md, «Цель»), прочие пункты серые (вида «неактивна» у пунктов оригинала нет — серый шрифт
// программно, MENU_WEB.gray) и не отзываются ни на наведение, ни на нажатие, ни на горячую клавишу: нет нажатого вида, звука и
// действия. Prophecy и Load — как были. Классический режим — как оригинал: все пункты обычные и нажимаются как раньше.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift, MENU_WEB } from '../src/app/web-mode.ts';
import { pressedOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { REGISTRY } from '../src/registry.ts';
import { originalSound, recordingMixer } from '../src/sound/index.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';
import { createFrame } from '../src/view/frame.ts';
import { grayFont, MENU_FONT, paintMenu } from '../src/view/menu.ts';

type Pt = { x: number; y: number };
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const OMIT = new Set(['phase']);
const shellOf = (a: AppSession): string => JSON.stringify(a.shell, (k, v: unknown) => (OMIT.has(k) ? undefined : v));
const ALL = ['single', 'multi', 'intro', 'load', 'credits', 'help', 'exit', 'tutorial', 'scenario']; // MENU_ITEMS
const ON = ['single', 'tutorial', 'load', 'help', 'credits', 'intro']; // работают в веб-режиме (этап 98: нижние кнопки)

async function open(web: boolean, W = 1066): Promise<AppSession> { // число: W окна 1280×720
  const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
  const a = await AppSession.open(diskFiles(), 'sound=original', reg, memoryStore(), muteMusicPlayer(), { mode: web ? 'web' : 'classic' });
  if (web) a.resize(W);
  return a;
}
const rgb = (p: number): [number, number, number] => [(p >> 11) * 255 / 31, ((p >> 5) & 63) * 255 / 63, (p & 31) * 255 / 31]; // число: 565

describe('серый шрифт', () => {
  it('каждый цвет — серый (каналы равны с точностью 565) той же яркости × k', async () => {
    const a = await open(false), font = a.res.font(MENU_FONT), g = grayFont(font, MENU_WEB.gray);
    expect(g.mft).toBe(font.mft);
    for (let i = 1; i < 10; i++) { // число: индексы глифов меню (menu.mft: 0…9)
      const [r, gg, b] = rgb(g.pal[0][i]), [r0, g0, b0] = rgb(font.pal[0][i]);
      expect(Math.abs(r - gg)).toBeLessThan(9); expect(Math.abs(r - b)).toBeLessThan(1); // число: шаг канала 565 (5 и 6 бит)
      expect(Math.abs(r - Math.min(255, (0.299 * r0 + 0.587 * g0 + 0.114 * b0) * MENU_WEB.gray))).toBeLessThan(9); // число: Rec. 601; шаг 565
    }
  });
});

describe('веб-режим: серые пункты', () => {
  it('неактивны все, кроме Prophecy, Tutorials (этап 97), Load и нижних кнопок (этап 98); ввода у них нет — регионы меню только эти', async () => {
    const a = await open(true);
    expect(MENU_WEB.enabled).toEqual(ON); // этап 97: Tutorials; этап 98: + Help, Credits, Intro (слово человека 2026-12-24)
    expect([...a.lay.menu.disabled!.ids].sort()).toEqual(ALL.filter(x => !MENU_WEB.enabled.includes(x)).sort());
    expect(regionsOf(a.shell, a.lay, hit(a)).map(r => r.id).sort()).toEqual([...ON].sort());
  });

  it('кадр: серые пункты нарисованы серым шрифтом, остальное (фон, Prophecy, Load) — как в классике', async () => {
    const w = await open(true), c = await open(false), cx = centerShift(1066); // число: W
    const park = { x: 600, y: 590 }; // число: курсор в стороне от пунктов
    c.input({ kind: 'move', ...park }); w.input({ kind: 'move', x: park.x + cx, y: park.y }); c.tick(0); w.tick(0);
    const cf = c.render(), wf = w.render(), W = wf.width;
    const off = w.lay.menu.buttons.filter(b => w.lay.menu.disabled!.ids.has(b.id)).map(b => b.rect);
    let changed = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: картинка 800
      const a = cf.px[y * 800 + x], b = wf.px[y * W + x + cx]; // число: то же
      const inOff = off.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      if (!inOff) { if (a !== b) throw new Error(`(${x}, ${y}) вне серых пунктов отличается`); continue; }
      if (a !== b) { changed++; const [r, g, bb] = rgb(b); expect(Math.abs(r - bb)).toBeLessThan(1); expect(Math.abs(r - g)).toBeLessThan(9); } // число: серый (шаг 565)
    }
    expect(changed).toBeGreaterThan(500); // число: буквы серых пунктов (этап 98: Help, Credits, Intro не серые)
    // вид — тот же, что paintMenu с серым шрифтом на этих пунктах
    const f = createFrame();
    paintMenu(f, w.res, w.lay.menu, null);
    for (let y = 0; y < 600; y += 3) for (let x = 0; x < 300; x++) expect(wf.px[y * W + x + cx], `${x},${y}`).toBe(f.px[y * 800 + x]); // число: подвыборка; столбцы пунктов
  });

  it('наведение, нажатие, отпускание серых пунктов — ни нажатого вида, ни звука, ни действия; Prophecy — как раньше', async () => {
    const a = await open(true), cx = centerShift(1066); // число: W
    const s0 = shellOf(a), log0 = a.log.length, snd0 = a.sound!.log.length, f0 = a.render().px.slice();
    for (const b of a.lay.menu.buttons.filter(x => a.lay.menu.disabled!.ids.has(x.id))) {
      const p = { x: mid(b.rect).x + cx, y: mid(b.rect).y };
      a.input({ kind: 'move', ...p }); a.tick(0);
      expect(a.shell.buttons.focus, `${b.id}: фокус`).toBeNull();
      a.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); a.tick(0);
      expect(pressedOf(a.shell.buttons), `${b.id}: нажат`).toBeNull();
      a.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); a.tick(0);
      await a.settled();
      expect(a.shell.screen, b.id).toBe('menu');
      expect(a.shell.windows?.menuExit ?? false, b.id).toBe(false); // Exit — окна «Are you sure…» нет
    }
    // этап 98: Help больше не серый — горячая клавиша Shift+H открывает справку (tests/menu-buttons-98.test.ts)
    a.input({ kind: 'move', x: 600 + cx, y: 590 }); a.tick(0); // число: курсор туда же, где был в начале (0,0 → в сторону)
    expect(a.log.length, 'действия').toBe(log0);
    expect(a.sound!.log.slice(snd0), 'звуки').toEqual([]);
    a.input({ kind: 'move', x: cx, y: 0 }); a.tick(0); // курсор в исходную точку (0, 0) картинки
    // оболочка та же (кроме учёта кнопок мыши ввода — buttons: ни фокуса, ни нажатого)
    const diff = (x: string, y: string) => { const A = JSON.parse(x) as Record<string, unknown>, B = JSON.parse(y) as Record<string, unknown>; return Object.keys({ ...A, ...B }).filter(k => JSON.stringify(A[k]) !== JSON.stringify(B[k])); };
    expect(diff(shellOf(a), s0).filter(k => k !== 'buttons')).toEqual([]);
    expect(a.shell.buttons.focus).toBeNull(); expect(pressedOf(a.shell.buttons)).toBeNull();
    expect(Buffer.from(a.render().px.buffer).equals(Buffer.from(f0.buffer)), 'кадр').toBe(true);
    // Prophecy работает как раньше
    const pr = a.lay.menu.buttons.find(b => b.id === 'single')!;
    a.input({ kind: 'move', x: mid(pr.rect).x + cx, y: mid(pr.rect).y }); a.tick(0);
    a.input({ kind: 'down', x: mid(pr.rect).x + cx, y: mid(pr.rect).y, button: 0, qualifier: 0 }); a.tick(0);
    expect(pressedOf(a.shell.buttons)).toBe('single');
    a.input({ kind: 'up', x: mid(pr.rect).x + cx, y: mid(pr.rect).y, button: 0, qualifier: 0 }); a.tick(0);
    expect(a.shell.screen).toBe('intro');
  });

  it('Load — как раньше: экран загрузки', async () => {
    const a = await open(true), cx = centerShift(1066), r = a.lay.menu.buttons.find(b => b.id === 'load')!.rect; // число: W
    const p = { x: mid(r).x + cx, y: mid(r).y };
    a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); a.tick(0); a.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); a.tick(0);
    await a.settled();
    expect(a.shell.screen).toBe('load');
  });
});

describe('классика — как оригинал', () => {
  it('серых пунктов нет, регионы — все 9 пунктов; Credits нажимается (нажатый вид, титры — этап 98), Exit открывает окно', async () => {
    const c = await open(false);
    expect(c.lay.menu.disabled).toBeUndefined();
    expect(regionsOf(c.shell, c.lay, hit(c)).map(r => r.id).sort()).toEqual([...ALL].sort());
    const f = createFrame();
    paintMenu(f, c.res, { ...c.lay.menu, disabled: undefined }, null);
    const cr = c.lay.menu.buttons.find(b => b.id === 'credits')!.rect;
    c.input({ kind: 'move', ...mid(cr) }); c.tick(0);
    c.input({ kind: 'down', ...mid(cr), button: 0, qualifier: 0 }); c.tick(0);
    expect(pressedOf(c.shell.buttons)).toBe('credits');
    c.input({ kind: 'up', ...mid(cr), button: 0, qualifier: 0 }); c.tick(0);
    await c.settled();
    expect(c.credits).toEqual({ index: 0 }); // этап 98: титры (картинки грузятся — после settled)
    c.input({ kind: 'key', code: 1, qualifier: 0 }); // Escape — снова меню
    expect([c.credits, c.shell.screen]).toEqual([null, 'menu']);
    const ex = c.lay.menu.buttons.find(b => b.id === 'exit')!.rect;
    c.input({ kind: 'move', ...mid(ex) }); c.tick(0); c.input({ kind: 'down', ...mid(ex), button: 0, qualifier: 0 }); c.tick(0); c.input({ kind: 'up', ...mid(ex), button: 0, qualifier: 0 }); c.tick(0);
    expect(c.shell.windows?.menuExit).toBe(true);
  });

  it('кадр меню классики — прежний: пункты шрифтом меню (paintMenu без серых)', async () => {
    const c = await open(false);
    c.input({ kind: 'move', x: 600, y: 590 }); c.tick(0); // число: курсор в стороне
    const cf = c.render(), f = createFrame();
    paintMenu(f, c.res, c.lay.menu, null);
    for (let y = 0; y < 600; y += 2) for (let x = 0; x < 300; x++) expect(cf.px[y * 800 + x], `${x},${y}`).toBe(f.px[y * 800 + x]); // число: подвыборка; столбцы пунктов
  });
});
