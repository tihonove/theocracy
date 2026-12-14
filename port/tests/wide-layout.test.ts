// Этап 53, кусок 1 (stages/53-wide-screen/out/design.md §1, §2, §4): логический кадр веб-режима W×600 — frameFit по окну;
// слой center — экраны 800×600 рисуются в классический кадр и переносятся в широкий по центру (cx = (W − 800)/2), по бокам
// чёрный заполнитель; ввод — точка W×600 → x − cx (движение и отпускание прижаты к краю картинки; нажатие в заполнителе
// отброшено вместе со своим отпусканием); resize не трогает партию. Классический режим — тот же объект кадра и ввод как есть.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { centerShift, fitWidth, frameFit, MODES } from '../src/app/web-mode.ts';
import { saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import type { Frame } from '../src/view/index.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ENTER = 0x48, ESC = 1; // число: eKeyCode Return, Escape

/** Щелчок в точке логического кадра (как main.ts: движение, нажатие, отпускание). */
function click(app: AppSession, p: Pt, button = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
/** Точка экрана 800×600 → точка широкого кадра сессии. */
const wide = (app: AppSession, p: Pt): Pt => ({ x: p.x + centerShift(app.frameWidth()), y: p.y });
/** Оболочка без счётчика курсора (phase тикает каждый такт, cSprClick::Process). */
const shellOf = (app: AppSession): string => JSON.stringify(app.shell, (k, v: unknown) => (k === 'phase' ? undefined : v));
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };

async function pair(w = 1066): Promise<{ c: AppSession; web: AppSession }> { // число: W окна 1280×720
  const c = await AppSession.open(files);
  const web = await AppSession.open(files, {}, {}, undefined, undefined, { mode: 'web' });
  web.resize(w);
  web.lay.menu = { ...web.lay.menu, disabled: undefined }; // этап 60: серые пункты меню веб-режима — tests/feedback-60-28.test.ts; здесь — только раскладка слоя center
  return { c, web };
}
/** То же действие в обеих сессиях: в классике — точка как есть, в широкой — со сдвигом. */
function clickBoth(c: AppSession, web: AppSession, p: Pt): void { click(c, p); click(web, wide(web, p)); }

/** Широкий кадр = классический по центру, по бокам — ноль (чёрный). */
function expectCentered(wf: Frame, cf: Frame): void {
  expect(cf.width).toBe(800);
  expect(wf.height).toBe(cf.height);
  const cx = (wf.width - cf.width) / 2; // число: половина
  let side = 0, diff = 0;
  for (let y = 0; y < wf.height; y++) {
    for (let x = 0; x < wf.width; x++) {
      const v = wf.px[y * wf.width + x];
      if (x < cx || x >= cx + cf.width) { if (v !== 0) side++; } else if (v !== cf.px[y * cf.width + x - cx]) diff++;
    }
  }
  expect({ side, diff }).toEqual({ side: 0, diff: 0 });
}

describe('frameFit — таблица design.md §1', () => {
  const T: [vw: number, vh: number, w: number, k: number, cssW: number, cssH: number, left: number, top: number][] = [
    [1280, 720, 1066, 1.2, 1279.2, 720, 0.4, 0], // число: строки таблицы §1
    [1920, 1080, 1066, 1.8, 1918.8, 1080, 0.6, 0], // число: то же
    [2560, 1080, 1422, 1.8, 2559.6, 1080, 0.2, 0], // число: то же
    [1920, 950, 1212, 950 / 600, 1212 * 950 / 600, 950, (1920 - 1212 * 950 / 600) / 2, 0], // число: то же
    [1000, 800, 800, 1.25, 1000, 750, 0, 25], // число: то же (окно e2e прежних этапов)
    [3840, 1080, 1440, 1.8, 2592, 1080, 624, 0], // число: то же (32:9 — предел 1440)
    [800, 600, 800, 1, 800, 600, 0, 0], // число: 4:3 — кадр оригинала 1:1
    [1281, 720, 1066, 1.2, 1279.2, 720, 0.9, 0], // число: 1067,5 → чётное вниз
    [1602, 900, 1068, 900 / 600, 1602, 900, 0, 0], // число: 1068 ровно — чётное, k по высоте = по ширине
    [1000, 1000, 800, 1.25, 1000, 750, 0, 125], // число: квадрат — полосы сверху/снизу
  ];
  it.each(T)('%i×%i → W %i, k %f', (vw, vh, w, k, cssW, cssH, left, top) => {
    const f = frameFit(vw, vh);
    expect(f.w).toBe(w);
    expect(f.h).toBe(600); // число: высота кадра
    expect(f.k).toBeCloseTo(k, 9);
    expect(f.cssW).toBeCloseTo(cssW, 9); expect(f.cssH).toBeCloseTo(cssH, 9);
    expect(f.left).toBeCloseTo(left, 9); expect(f.top).toBeCloseTo(top, 9);
    expect(f.w % 2).toBe(0); // число: чётность
  });
  it('окно без площади: vh = 0 — предел ширины, масштаб 0; 0 × 0 — 800, масштаб 0', () => {
    expect(frameFit(1280, 0)).toMatchObject({ w: 1440, k: 0 }); // число: maxW
    expect(frameFit(0, 0)).toMatchObject({ w: 800, k: 0 }); // число: minW
    expect(frameFit(0, 720)).toMatchObject({ w: 800, k: 0 }); // число: то же
  });
  it('классический режим — всегда 800 (тот же расчёт масштаба)', () => {
    expect(MODES.classic.frame).toEqual({ h: 600, minW: 800, maxW: 800 }); // число: кадр оригинала
    expect(MODES.web.frame).toEqual({ h: 600, minW: 800, maxW: 1440 }); // число: design.md §1
    expect(frameFit(2560, 1080, MODES.classic.frame)).toMatchObject({ w: 800, k: 1.8, cssW: 1440 }); // число: 1080/600
  });
  it('fitWidth: чётное вниз, в границах; centerShift — половина добавки', () => {
    const r = MODES.web.frame;
    expect([1066, 1067, 1066.9, 799, 800, 801, 1439, 1440, 1441, 1442, 5000, -3, NaN].map(w => fitWidth(w, r)))
      .toEqual([1066, 1066, 1066, 800, 800, 800, 1438, 1440, 1440, 1440, 1440, 800, 800]); // число: таблица
    expect([800, 802, 1066, 1440].map(centerShift)).toEqual([0, 1, 133, 320]); // число: (W − 800)/2
  });
});

describe('слой center: картинка 800×600 по центру широкого кадра', () => {
  it('меню, заставка, Load, Realm — пиксели = классический кадр со сдвигом, бока чёрные (W 1066 и 1422)', async () => {
    for (const w of [1066, 1422]) { // число: W окон 1280×720 и 2560×1080
      const { c, web } = await pair(w);
      const both = () => { c.tick(0); web.tick(0); const f = web.render(); expect(f.width).toBe(w); expectCentered(f, c.render()); };
      const park = { x: 400, y: 590 }; // число: курсор в пустом месте
      c.input({ kind: 'move', ...park }); web.input({ kind: 'move', ...wide(web, park) });
      both(); // меню
      const load = center(c.lay.menu.buttons.find(b => b.id === 'load')!.rect);
      clickBoth(c, web, load); await c.settled(); await web.settled();
      expect(web.shell.screen).toBe('load');
      both();
      key(c, ESC); key(web, ESC); await c.settled(); await web.settled();
      expect(web.shell.screen).toBe('menu');
      clickBoth(c, web, center(c.lay.menu.buttons.find(b => b.id === 'single')!.rect));
      expect(web.shell.screen).toBe('intro');
      both();
      key(c, ENTER); key(web, ENTER); await c.settled(); await web.settled(); c.tick(0); web.tick(0);
      expect(web.shell.screen).toBe('game');
      key(c, ESC); key(web, ESC); await c.settled(); await web.settled(); c.tick(0); web.tick(0);
      expect(web.shell.screen).toBe('realm');
      c.input({ kind: 'move', ...park }); web.input({ kind: 'move', ...wide(web, park) });
      both();
    }
  }, 120_000);
  it('щелчок Prophecy в широком кадре — те же действия и та же оболочка, что в классике', async () => {
    const { c, web } = await pair();
    clickBoth(c, web, center(c.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    expect(web.shell.screen).toBe('intro');
    expect(web.log).toEqual(c.log);
    expect(JSON.stringify(web.shell)).toBe(JSON.stringify(c.shell));
  });
  it('заполнитель — чёрный и после чужих пикселей в широком кадре (перекрашивается каждый кадр)', async () => {
    const { c, web } = await pair(1422); // число: W 2560×1080
    web.render().px.fill(0xffff); // число: белый
    expectCentered(web.render(), c.render());
  });
});

describe('ввод слоя center', () => {
  it('движение: x − cx, прижато к краю картинки (слева и справа); y как есть', async () => {
    const { web } = await pair(); // cx = 133
    const at = (x: number) => { web.input({ kind: 'move', x, y: 300 }); return web.shell.pointer; }; // число: строка
    expect(at(533)).toEqual({ x: 400, y: 300 }); // число: середина
    expect(at(133)).toEqual({ x: 0, y: 300 }); // число: левый край картинки
    expect(at(132)).toEqual({ x: 0, y: 300 }); // число: заполнитель слева — край
    expect(at(0)).toEqual({ x: 0, y: 300 });
    expect(at(932)).toEqual({ x: 799, y: 300 }); // число: правый край картинки
    expect(at(933)).toEqual({ x: 799, y: 300 }); // число: заполнитель справа — край
    expect(at(1065)).toEqual({ x: 799, y: 300 }); // число: край кадра
    expect(web.rawPointer()).toEqual({ x: 1065, y: 300 }); // число: сырая точка — как пришла
  });
  for (const [side, x] of [['слева', 0], ['слева у картинки', 132], ['справа у картинки', 933], ['справа', 1065]] as const) { // число: столбцы W 1066
    it(`нажатие в заполнителе ${side} (x ${x}) — ни состояния, ни журнала, ни версии кадра; отпускание тоже не идёт`, async () => {
      const { web } = await pair();
      const y = center(web.lay.menu.buttons.find(b => b.id === 'single')!.rect).y; // строка Prophecy
      web.input({ kind: 'move', x, y }); web.tick(0);
      const shell = shellOf(web), log = web.log.length, v = web.frameVersion();
      for (const button of [0, 2]) { // число: левая и правая кнопки
        web.input({ kind: 'down', x, y, button }); web.tick(0);
        web.input({ kind: 'up', x, y, button }); web.tick(0);
      }
      expect(shellOf(web)).toBe(shell);
      expect(web.log.length).toBe(log);
      expect(web.frameVersion()).toBe(v);
      expect(web.shell.screen).toBe('menu');
    });
  }
  it('на краю картинки (x = cx и cx + 799) нажатие идёт', async () => {
    const { web } = await pair();
    for (const x of [133, 932]) { // число: крайние столбцы картинки при W 1066
      web.input({ kind: 'down', x, y: 590, button: 0 }); // число: пустая строка
      expect(web.shell.mouseDown).toBe(true);
      web.input({ kind: 'up', x, y: 590, button: 0 }); // число: то же
      expect(web.shell.mouseDown).toBe(false);
    }
  });
  it('отпускание отброшенного нажатия не идёт и на картинке; следующий щелчок — обычный', async () => {
    const { web } = await pair();
    const p = wide(web, center(web.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    web.input({ kind: 'move', x: 5, y: p.y }); // число: заполнитель слева
    web.input({ kind: 'down', x: 5, y: p.y, button: 0 }); // число: то же
    web.input({ kind: 'move', ...p }); web.tick(0);
    const v = web.frameVersion(), shell = shellOf(web);
    web.input({ kind: 'up', ...p, button: 0 }); web.tick(0);
    expect(web.frameVersion()).toBe(v);
    expect(shellOf(web)).toBe(shell);
    expect(web.shell.screen).toBe('menu');
    // другая кнопка не снимает отметку: отпускание левой после отброшенного правого нажатия — идёт
    web.input({ kind: 'down', x: 5, y: p.y, button: 2 }); // число: правая в заполнителе
    web.input({ kind: 'down', ...p, button: 0 });
    web.input({ kind: 'up', ...p, button: 0 }); web.tick(0);
    expect(web.shell.screen).toBe('intro');
  });
  it('отпускание отброшенного нажатия потерялось — новое нажатие той же кнопки на картинке идёт, и его отпускание тоже', async () => {
    const { web } = await pair();
    const p = wide(web, center(web.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    web.input({ kind: 'down', x: 1060, y: p.y, button: 0 }); // число: заполнитель справа
    web.input({ kind: 'move', ...p }); web.tick(0);
    web.input({ kind: 'down', ...p, button: 0 });
    expect(web.shell.mouseDown).toBe(true);
    web.input({ kind: 'up', ...p, button: 0 }); web.tick(0);
    expect(web.shell.mouseDown).toBe(false);
    expect(web.shell.screen).toBe('intro');
  });
  it('отпускание в заполнителе после нажатия на картинке — идёт, прижатым к краю (слева и справа)', async () => {
    const { web } = await pair();
    for (const [x, px] of [[2, 0], [1063, 799]]) { // число: заполнитель слева и справа → край картинки
      web.input({ kind: 'down', x: 533, y: 590, button: 0 }); // число: середина, пустая строка
      expect(web.shell.mouseDown).toBe(true);
      web.input({ kind: 'up', x, y: 590, button: 0 }); // число: то же
      expect(web.shell.mouseDown).toBe(false);
      expect(web.shell.pointer).toEqual({ x: px, y: 590 }); // число: то же
    }
  });
});

describe('resize', () => {
  it('посреди партии (провинция и Realm) — партия та же (байты saveGame), экран тот же, версия кадра растёт', async () => {
    const { web } = await pair();
    click(web, wide(web, center(web.lay.menu.buttons.find(b => b.id === 'single')!.rect)));
    key(web, ENTER); await web.settled(); web.tick(0);
    expect(web.shell.screen).toBe('game');
    for (const screen of ['game', 'realm'] as const) {
      if (screen === 'realm') { key(web, ESC); await web.settled(); web.tick(0); }
      expect(web.shell.screen).toBe(screen);
      const bytes = Buffer.from(saveGame(web.game!.state)), state = web.game!.state;
      for (const w of [1422, 800, 1066, 1440]) { // число: смены окна
        const v = web.frameVersion();
        web.resize(w);
        expect(web.frameWidth()).toBe(w);
        expect(web.frameVersion()).toBeGreaterThan(v);
        expect(web.render().width).toBe(w);
        web.tick(0);
      }
      expect(web.game!.state).toBe(state);
      expect(Buffer.from(saveGame(web.game!.state)).equals(bytes)).toBe(true);
      expect(web.shell.screen).toBe(screen);
    }
  }, 60_000);
  it('та же ширина — ничего (версия кадра та же); ширина приводится к границам; 800 — кадр сессии без копии', async () => {
    const { web } = await pair();
    const v = web.frameVersion(), f = web.render();
    web.resize(1066); web.resize(1067); // число: то же после приведения
    expect(web.frameVersion()).toBe(v);
    expect(web.render()).toBe(f); // тот же объект широкого кадра
    web.resize(5000); expect(web.frameWidth()).toBe(1440); // число: предел
    web.resize(100); expect(web.frameWidth()).toBe(800); // число: низ
    expect(web.render()).toBe(web.frame);
    web.input({ kind: 'move', x: 850, y: 300 }); // число: при 800 — как есть (как классика)
    expect(web.shell.pointer).toEqual({ x: 850, y: 300 }); // число: то же
  });
  it('сырая точка держится за центр картинки; точка игры при смене ширины не прыгает и догоняет сырую', async () => {
    const { web } = await pair();
    web.input({ kind: 'move', x: 500, y: 300 }); // число: точка при W 1066 → 367
    expect(web.shell.pointer).toEqual({ x: 367, y: 300 }); // число: 500 − 133
    web.resize(1422); // число: cx 311
    expect(web.rawPointer()).toEqual({ x: 678, y: 300 }); // число: 500 + 178
    expect(web.shell.pointer).toEqual({ x: 367, y: 300 }); // число: та же
    web.resize(800); // число: cx 0
    expect(web.rawPointer()).toEqual({ x: 367, y: 300 }); // число: та же
    web.input({ kind: 'move', x: 2, y: 300 }); web.resize(1440); // число: край слева → 2 + 320
    expect(web.rawPointer()).toEqual({ x: 322, y: 300 }); // число: то же
    web.input({ kind: 'move', x: 1430, y: 300 }); web.resize(1066); // число: правый заполнитель 1440 → сырая прижата к кадру 1066
    expect(web.rawPointer()).toEqual({ x: 1065, y: 300 }); // число: 1430 − 187 = 1243 → W − 1
    expect(web.shell.pointer).toEqual({ x: 799, y: 300 }); // число: край
    web.resize(1440); web.input({ kind: 'move', x: 5, y: 300 }); web.resize(1066); // число: левый заполнитель 1440 → 5 − 187 < 0
    expect(web.rawPointer()).toEqual({ x: 0, y: 300 }); // число: прижата к левому краю кадра
    expect(web.shell.pointer).toEqual({ x: 0, y: 300 }); // число: край
    // точка игры отстала (новое меню, сброс оболочки) — смена ширины ставит её по сырой
    web.input({ kind: 'move', x: 600, y: 200 }); // число: → 467
    web.shell = { ...web.shell, pointer: { x: 0, y: 0 } };
    web.resize(1422); // число: сырая 600 + 178
    expect(web.shell.pointer).toEqual({ x: 467, y: 200 }); // число: та же точка картинки
    web.shell = { ...web.shell, pointer: { x: 467, y: 0 } }; // отстала только по y
    web.resize(1066); // число: сырая 778 − 178
    expect(web.shell.pointer).toEqual({ x: 467, y: 200 }); // число: то же
    // в кадре 800 точка игры = сырая (как есть)
    web.shell = { ...web.shell, pointer: { x: 0, y: 0 } };
    web.resize(800); // число: сырая 600 − 133
    expect(web.shell.pointer).toEqual({ x: 467, y: 200 }); // число: то же
  });
  it('клавиши (нажатие и отпускание) сырую точку мыши не трогают: смена ширины после них — та же точка картинки', async () => {
    const { web } = await pair();
    web.input({ kind: 'move', x: 500, y: 300 }); // число: точка при W 1066 → 367
    web.input({ kind: 'key', code: ENTER, qualifier: 0 }); web.input({ kind: 'keyup', code: ENTER });
    expect(web.rawPointer()).toEqual({ x: 500, y: 300 }); // число: та же
    web.resize(1422); // число: cx 311
    expect(web.rawPointer()).toEqual({ x: 678, y: 300 }); // число: 500 + 178
    expect(web.shell.pointer).toEqual({ x: 367, y: 300 }); // число: та же точка картинки
  });
});

describe('классический режим — как до этапа', () => {
  it('resize ничего не делает; render — тот же объект this.frame; ввод как есть (без сдвига и прижима)', async () => {
    const c = await AppSession.open(files);
    const f = c.render(), px = Uint16Array.from(f.px), v = c.frameVersion();
    expect(f).toBe(c.frame);
    for (const w of [1066, 1440, 800]) { // число: любые
      c.resize(w);
      expect(c.frameWidth()).toBe(800); // число: кадр оригинала
      expect(c.render()).toBe(c.frame);
      expect(c.frameVersion()).toBe(v);
    }
    const g = c.render();
    expect(g).toBe(c.frame);
    expect(Buffer.from(g.px.buffer).equals(Buffer.from(px.buffer))).toBe(true);
    c.input({ kind: 'move', x: 850, y: 300 }); // число: за кадром — как есть
    expect(c.shell.pointer).toEqual({ x: 850, y: 300 }); // число: то же
    c.input({ kind: 'down', x: -5, y: 300, button: 0 }); // число: «заполнителя» нет — нажатие идёт
    expect(c.shell.mouseDown).toBe(true);
    c.input({ kind: 'up', x: 900, y: 300, button: 0 }); // число: то же
    expect(c.shell).toMatchObject({ mouseDown: false, pointer: { x: 900, y: 300 } }); // число: то же
  });
});
