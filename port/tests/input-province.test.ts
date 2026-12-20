// Ввод → камера, вид, выделение, команды (критерий 11 этапа 6). Источник — src/app/province-input.ts (FUN_081e76e0,
// FUN_081e75b0, FUN_081e0510, FUN_081e2330, кнопки FUN_080bc060), клавиши скорости Realm — cBigMap::Notify 0x81a9780.
// Всё в node на файлах игры; скорость прокрутки — settings51 сохранения (80 ✅).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { provInputIdle, provScrollFrame, selRect, setView, type ProvCamLike, type ProvinceCtx } from '../src/app/province-input.ts';
import { PROVINCE_FRAME_US, saveGame, timerLocked, type Man } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { boundView, mapWindow, nearToFar, farToNear, manRect, peopleOnScreen, worldPx, type Pt } from '../src/view/province/index.ts';
import { knobX, realmSliderDragTo, SLIDER, type TextButton } from '../src/view/index.ts';

const files = diskFiles();
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ESC = 1, F1 = 0x26, F2 = 0x27, F3 = 0x28, RIGHT = 0x33, LEFTK = 0x35, DOWN = 0x34;

function click(app: AppSession, p: Pt, qualifier = 0, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button, qualifier }); app.tick(0);
  app.input({ kind: 'up', ...p, button, qualifier }); app.tick(0);
}
function drag(app: AppSession, a: Pt, b: Pt, qualifier = 0) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0, qualifier }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0, qualifier }); app.tick(0);
}
const menuBtn = (app: AppSession, id: string) => app.lay.menu.buttons.find((b: TextButton) => b.id === id)!;

/** Prophecy → Ok: провинция 25 (как оригинал). */
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files);
  click(app, center(menuBtn(app, 'single').rect));
  app.input({ kind: 'key', code: 0x48, qualifier: 0 }); // Enter — Ok заставки
  await app.settled();
  app.tick(0);
  expect(app.shell.prov).not.toBeNull();
  return app;
}
const ctxOf = (app: AppSession): ProvinceCtx => app.provinceCtx()!;
const cam = (app: AppSession) => app.shell.prov!;

describe('прокрутка провинции (FUN_081e75b0, FUN_081e76e0 — режим 1)', () => {
  it('скорость — settings51 сохранения (у init.dat 50; .gamesettings эталона — 80 ✅), стрелка вправо при 80: +⌊80·32/100⌋ = 25 за кадр, затем /2', async () => {
    const app = await inProvince();
    expect(ctxOf(app).speed).toBe(app.game!.state.save.game.settings51);
    const c = { ...ctxOf(app), speed: 80 };
    const pointer = { x: 400, y: 300 };
    const base: ProvCamLike = { ...cam(app), view: { x: 2000, y: 1200 }, viewId: 0, input: provInputIdle() };
    let k = { ...base, input: { ...provInputIdle(), arrows: [false, true, false, false] as [boolean, boolean, boolean, boolean] } };
    k = provScrollFrame(k, pointer, c);
    expect(k.view).toEqual({ x: 2025, y: 1200 });
    expect(k.input!.kv).toEqual({ x: 12, y: 0 });
    k = provScrollFrame(k, pointer, c); // держим: 12 + 25 = 37
    expect(k.view.x).toBe(2062);
    k = { ...k, input: { ...k.input!, arrows: [false, false, false, false] } };
    const xs: number[] = [];
    for (let i = 0; i < 6; i++) { k = provScrollFrame(k, pointer, c); xs.push(k.view.x); } // отпустили: 18, 9, 4, 2, 1, 0
    expect(xs).toEqual([2080, 2089, 2093, 2095, 2096, 2096]);
    // вверх и влево: y −= ⌊80/5⌋ = 16, x −= 25
    let u = { ...base, input: { ...provInputIdle(), arrows: [true, false, false, true] as [boolean, boolean, boolean, boolean] } };
    u = provScrollFrame(u, pointer, c);
    expect(u.view).toEqual({ x: 1975, y: 1184 });
  });
  it('курсор в крайнем столбце/строке экрана — скорость ±80/2 = 40; границы BoundCoord', async () => {
    const app = await inProvince();
    const c = { ...ctxOf(app), speed: 80 };
    const base: ProvCamLike = { ...cam(app), view: { x: 2000, y: 1200 }, viewId: 0, input: provInputIdle() };
    expect(provScrollFrame(base, { x: 799, y: 599 }, c).view).toEqual({ x: 2040, y: 1240 });
    expect(provScrollFrame(base, { x: 0, y: 0 }, c).view).toEqual({ x: 1960, y: 1160 });
    expect(provScrollFrame(base, { x: 798, y: 1 }, c).view).toEqual({ x: 2000, y: 1200 });
    // упор в границу: камера не уходит дальше BoundCoord1
    const win = mapWindow(base.panel), world = worldPx(c.grid, false);
    let b = { ...base, view: boundView({ x: 1e6, y: 1e6 }, win, world, false) };
    const lim = b.view;
    for (let i = 0; i < 5; i++) b = provScrollFrame(b, { x: 799, y: 599 }, c);
    expect(b.view).toEqual(lim);
    // дальний вид — FUN_081d9190
    let f = setView(base, 1, c);
    const fl = boundView({ x: -1e6, y: -1e6 }, win, worldPx(c.grid, true), true);
    for (let i = 0; i < 100; i++) f = provScrollFrame(f, { x: 0, y: 0 }, c);
    expect(f.view).toEqual(fl);
  });
  it('шаг прокрутки — кадр провинции ядра (тот же такт, что люди), отставание не догоняется', async () => {
    // этап 18: своего накопителя у ввода нет — прокрутка в такт кадра провинции ядра (provinceFrameDue: кадр в ближайший
    // такт, acc + dt/2 ≥ 83 333); раньше здесь был provTick со своим накопителем и правилом «первый такт после границы»
    const app = await inProvince();
    app.input({ kind: 'move', x: 799, y: 300 });
    const x0 = cam(app).view.x, f0 = (app.game!.state.screen as { frames: number }).frames;
    const S2 = app.game!.state.save.game.settings51 >> 1; // режим 1: у края скорость S/2 (ставится, не прибавляется)
    app.tick(40_000); // число: 40 000 + 20 000 < 83 333 — кадра нет
    expect(cam(app).view.x).toBe(x0);
    app.tick(40_000); // число: 80 000 + 20 000 ≥ 83 333 — кадр (ближе к этому такту, чем к следующему)
    expect(cam(app).view.x).toBe(x0 + S2);
    expect(app.game!.state.screen).toMatchObject({ frames: f0 + 1, accUs: 80_000 - PROVINCE_FRAME_US }); // число: остаток со знаком
    app.tick(10 * PROVINCE_FRAME_US); // один кадр, не десять
    expect(cam(app).view.x).toBe(x0 + 2 * S2);
    expect(app.game!.state.screen).toMatchObject({ frames: f0 + 2, accUs: 0 });
  });
  it('через приложение: стрелка держится до keyup; в Realm и меню стрелки ничего не делают', async () => {
    const app = await inProvince();
    app.input({ kind: 'move', x: 400, y: 300 });
    const x0 = cam(app).view.x;
    app.input({ kind: 'key', code: LEFTK, qualifier: 0 });
    for (let i = 0; i < 3; i++) app.tick(PROVINCE_FRAME_US);
    const x1 = cam(app).view.x;
    expect(x1).toBeLessThan(x0);
    app.input({ kind: 'keyup', code: LEFTK });
    for (let i = 0; i < 20; i++) app.tick(PROVINCE_FRAME_US);
    const x2 = cam(app).view.x;
    for (let i = 0; i < 5; i++) app.tick(PROVINCE_FRAME_US);
    expect(cam(app).view.x).toBe(x2); // остановилась
    app.input({ kind: 'key', code: DOWN, qualifier: 0 });
    app.tick(PROVINCE_FRAME_US);
    expect(cam(app).input!.arrows[2]).toBe(true);
  });
});

describe('смена вида (FUN_081d8970 / FUN_081d8c30 / FUN_081d8ed0, F1–F3, кнопки w1/w2/w3)', () => {
  it('F2 — дальний (nearToFar + BoundCoord2), F1 — ближний с центром в точке курсора', async () => {
    const app = await inProvince();
    const c = ctxOf(app), win = mapWindow(cam(app).panel);
    const v0 = cam(app).view;
    app.input({ kind: 'key', code: F2, qualifier: 0 });
    expect(cam(app).viewId).toBe(1);
    expect(cam(app).view).toEqual(boundView(nearToFar(v0, win), win, worldPx(c.grid, true), true));
    const vf = cam(app).view;
    app.input({ kind: 'move', x: 300, y: 200 });
    app.input({ kind: 'key', code: F1, qualifier: 0 });
    expect(cam(app).viewId).toBe(0);
    expect(cam(app).view).toEqual(boundView(farToNear(vf, { x: 300 - win.x, y: 200 - win.y }, win), win, worldPx(c.grid, false), false));
    app.input({ kind: 'key', code: F1, qualifier: 1 }); // Shift+F1 — справка (нет), вид тот же
    expect(cam(app).viewId).toBe(0);
    app.input({ kind: 'key', code: F3, qualifier: 0 });
    expect(cam(app).viewId).toBe(2);
    expect(app.game!.state.screen).toMatchObject({ kind: 'province' }); // вид — не команда ядра
  });
  it('кнопка «дальний», затем «ближний» — выбор точки (mouseState 2), клик по карте — ближний вид в точке', async () => {
    const app = await inProvince();
    const bar = app.lay.provinceBar!;
    const far = bar.find(b => b.id === 'prov-far')!, near = bar.find(b => b.id === 'prov-near')!;
    click(app, center(far.rect));
    expect(cam(app).viewId).toBe(1);
    click(app, center(near.rect));
    expect(cam(app)).toMatchObject({ viewId: 1, input: { mouse: 2 } });
    const vf = cam(app).view, win = mapWindow(cam(app).panel);
    click(app, { x: 200, y: 300 });
    expect(cam(app)).toMatchObject({ viewId: 0, input: { mouse: 0 } });
    expect(cam(app).view).toEqual(boundView(farToNear(vf, { x: 200 - win.x, y: 300 - win.y }, win), win, worldPx(ctxOf(app).grid, false), false));
    click(app, center(near.rect)); // уже ближний — ничего
    expect(cam(app).input!.mouse).toBe(0);
    click(app, center(bar.find(b => b.id === 'prov-provmap')!.rect));
    expect(cam(app).viewId).toBe(2);
    click(app, center(far.rect)); // с карты — выбор точки
    expect(cam(app).input!.mouse).toBe(3);
    click(app, { x: 200, y: 300 });
    expect(cam(app).viewId).toBe(1);
  });
  it('кнопка выхода в Realm (map.raw, 0x53; сообщение 0xbb) и Escape — leaveProvince', async () => {
    const app = await inProvince();
    click(app, center(app.lay.provinceBar!.find(b => b.id === 'prov-exit')!.rect));
    expect(app.shell.screen).toBe('realm');
    expect(app.log.some(a => a.type === 'leaveProvince')).toBe(true);
    const b = await inProvince();
    b.input({ kind: 'key', code: ESC, qualifier: 0 });
    expect(b.shell).toMatchObject({ screen: 'realm', prov: null });
  });
});

describe('выделение (FUN_081e0510, команды трубы 8/10/0xb/0xd/0xf)', () => {
  const own = (app: AppSession) => {
    const c = cam(app), win = mapWindow(c.panel);
    return peopleOnScreen(ctxOf(app).province, c.view, win).filter(x => x.man.tribe === ctxOf(app).playerTribe && x.man.cur[0] > 0 && x.man.doing !== 10);
  };
  it('щелчок по своему — выделен только он; Shift — переключить; по пустому — снять', async () => {
    const app = await inProvince();
    const men = own(app);
    expect(men.length).toBeGreaterThan(1);
    const p = (m: { man: Man; c: Pt }) => center(manRect(m.man, m.c));
    click(app, p(men[0]));
    expect(cam(app).selectedMen).toEqual([men[0].man.index]);
    click(app, p(men[1]), 1);
    expect(cam(app).selectedMen.sort()).toEqual([men[0].man.index, men[1].man.index].sort());
    click(app, p(men[1]), 1);
    expect(cam(app).selectedMen).toEqual([men[0].man.index]);
    click(app, p(men[1]));
    expect(cam(app).selectedMen).toEqual([men[1].man.index]);
    // пустое место (верхний левый угол окна карты — земля без людей)
    const empty = { x: 5, y: 40 };
    click(app, empty);
    expect(cam(app).selectedMen).toEqual([]);
  });
  it('рамка ≥ 10×10 — свои в рамке; меньше — щелчок; рамка тянется в любую сторону (x = min)', async () => {
    const app = await inProvince();
    const win = mapWindow(cam(app).panel);
    // в рамке — свои, чья рамка касты пересекается с рамкой выделения (FUN_081dde10: пересечение ≥ 1×1; обход матрицы людей
    // от клетки угла рамки: −1…+((w+31)>>5)+1 клеток, −2…+(h+9)/10+3 строк — этап 21, С7): кого обход не достал — центр за окном
    const inSel = (x0: number, y0: number, x1: number, y1: number) => own(app).filter(x => {
      const b = manRect(x.man, x.c);
      return Math.min(b.x + b.w, x1) - Math.max(b.x, x0) >= 1 && Math.min(b.y + b.h, y1) - Math.max(b.y, y0) >= 1;
    });
    const check = (x0: number, y0: number, x1: number, y1: number) => {
      const exp = inSel(x0, y0, x1, y1), got = cam(app).selectedMen;
      expect(got.length).toBeGreaterThan(0);
      expect(got.every(i => exp.some(x => x.man.index === i))).toBe(true);
      for (const x of exp) if (!got.includes(x.man.index)) expect(x.c.x >= win.x + win.w || x.c.y >= win.y + win.h).toBe(true);
      return [...got].sort();
    };
    drag(app, { x: win.x + 1, y: win.y + 1 }, { x: win.x + win.w - 2, y: win.y + win.h - 2 });
    const all = check(win.x + 1, win.y + 1, win.x + win.w - 2, win.y + win.h - 2);
    // вверх-влево — та же рамка (x = min, w = |разница|; ✅ кадр drag-back этапа 14); рамка на пиксель больше — обход матрицы
    // от другой клетки угла может достать столбец за краем окна (как у оригинала: окно обхода — от клетки угла)
    drag(app, { x: win.x + win.w - 1, y: win.y + win.h - 1 }, { x: win.x, y: win.y });
    const back = check(win.x, win.y, win.x + win.w - 1, win.y + win.h - 1);
    expect(all.every(i => back.includes(i))).toBe(true);
    // рамка в мире текущего вида
    const c = { ...cam(app), view: { x: 0, y: 0 }, input: { ...provInputIdle(), drag: { x: 100, y: 200 } } };
    expect(selRect(c, { x: win.x + 50, y: win.y + 150 })).toEqual({ x: 50, y: 150, w: 50, h: 50 }); // влево-вверх: x = min, w = |dx|
    expect(selRect(c, { x: win.x + 150, y: win.y + 260 })).toEqual({ x: 100, y: 200, w: 50, h: 60 });
    expect(selRect({ ...c, input: provInputIdle() }, { x: 0, y: 0 })).toBeNull();
  });
  it('правая кнопка в провинции — приказы (не в этапе): выделение и состояние игры не меняются', async () => {
    const app = await inProvince();
    const before = saveGame(app.game!.state);
    click(app, { x: 400, y: 300 }, 0, 2);
    app.tick(PROVINCE_FRAME_US);
    expect(saveGame(app.game!.state)).toEqual(before);
  });
});

describe('Realm: пауза, скорость (ползунок, клавиши b/n/m → speedKey)', () => {
  async function inRealm() {
    const app = await inProvince();
    app.input({ kind: 'key', code: ESC, qualifier: 0 });
    await app.settled();
    app.tick(0);
    expect(app.shell.screen).toBe('realm');
    return app;
  }
  it('b / n / m → speedKey 1 / 50 / 100 (FUN_081f9390: время пущено, мс на сутки 1000 / 20 / 10)', async () => {
    const app = await inRealm();
    expect(timerLocked(app.game!.state.timer)).toBe(true);
    app.input({ kind: 'key', code: 0x19, qualifier: 0 }); // n
    app.tick(0);
    expect(timerLocked(app.game!.state.timer)).toBe(false);
    expect(app.game!.state.save.game.realm.msPerDay).toBe(20);
    app.input({ kind: 'key', code: 0x18, qualifier: 0 }); // m
    app.tick(0);
    expect(app.game!.state.save.game.realm.msPerDay).toBe(10);
    app.input({ kind: 'key', code: 0xd, qualifier: 0 }); // b
    app.tick(0);
    expect(app.game!.state.save.game.realm.msPerDay).toBe(1000);
    expect(app.log.filter(a => a.type === 'speedKey').length).toBe(3);
  });
  it('ползунок (этап 82): бегунок взят за точку нажатия — timeScale при каждой смене значения; отпустили — конец', async () => {
    const app = await inRealm();
    const y = SLIDER.y + 3, k0 = knobX(app.res, app.realmView()!.scale), x0 = k0 + 4; // взять в 4 пикс. от левого края
    app.input({ kind: 'move', x: x0, y }); app.tick(0);
    app.input({ kind: 'down', x: x0, y, button: 0 }); app.tick(0);
    expect(app.shell.sliderDrag).toBe(4); // точка взятия
    expect(app.log.filter(a => a.type === 'timeScale').length).toBe(0); // нажатие значение не меняет
    app.input({ kind: 'move', x: x0 + 30, y: y + 40 }); app.tick(0); // строка не важна
    const v = realmSliderDragTo(app.res, 4, x0 + 30);
    expect(app.realmView()!.scale).toBe(v);
    app.input({ kind: 'move', x: x0 + 30, y: y + 40 }); app.tick(0); // то же значение — без команды
    app.input({ kind: 'move', x: x0 + 1000, y }); app.tick(0); // за правый край — 100
    app.input({ kind: 'up', x: x0 + 1000, y, button: 0 }); app.tick(0);
    expect(app.shell.sliderDrag).toBeNull();
    const sent = app.log.filter((a): a is { type: 'timeScale'; value: number } => a.type === 'timeScale' && 'value' in a).map(a => a.value);
    expect(sent).toEqual([v, 100]);
    expect(app.game!.state.save.game.realm.msPerDay).toBe(10);
    app.input({ kind: 'move', x: x0 - 200, y }); app.tick(0); // не взят — ничего
    expect(app.log.filter(a => a.type === 'timeScale' && 'value' in a).length).toBe(2);
  });
});

describe('вид не меняет состояние игры сам: только команды ядра (критерий 11)', () => {
  it('прогон ввода: без команд saveGame байт-в-байт тот же; меняется только на тактах с командами', async () => {
    const app = await inProvince();
    const runner = app.game!.runner;
    let sent = 0;
    const orig = runner.send.bind(runner);
    runner.send = c => { sent++; orig(c); };
    const men = peopleOnScreen(ctxOf(app).province, cam(app).view, mapWindow(cam(app).panel)).filter(x => x.man.tribe === 0);
    const steps: (() => void)[] = [
      () => app.input({ kind: 'move', x: 400, y: 300 }),
      () => app.input({ kind: 'key', code: RIGHT, qualifier: 0 }),
      () => app.input({ kind: 'keyup', code: RIGHT }),
      () => app.input({ kind: 'move', x: 799, y: 599 }),
      () => app.input({ kind: 'key', code: F2, qualifier: 0 }),
      () => app.input({ kind: 'key', code: F1, qualifier: 0 }),
      () => click(app, center(manRect(men[0].man, men[0].c))),
      () => drag(app, { x: 2, y: 32 }, { x: 600, y: 500 }),
      () => click(app, center(app.lay.provinceBar!.find(b => b.id === 'prov-far')!.rect)),
      () => app.render(),
      () => app.input({ kind: 'key', code: ESC, qualifier: 0 }), // leaveProvince — команда
      () => app.render(),
      () => app.input({ kind: 'move', x: 700, y: 300 }),
      () => click(app, center(app.lay.realm.find(b => b.id === 'pause')!.rect)), // resume — команда
      () => click(app, center(app.lay.realm.find(b => b.id === 'pause')!.rect)), // pause — команда
      () => app.input({ kind: 'key', code: 0x19, qualifier: 0 }), // speedKey — команда (время пущено: дальше не тикаем)
    ];
    let changedWithout = 0, changedWith = 0, seen = 0;
    for (const step of steps) {
      const before = saveGame(app.game!.state);
      step();
      expect(saveGame(app.game!.state)).toEqual(before); // ввод сам ничего не меняет (команды — в очереди ядра)
      for (let t = 0; t < (step === steps[steps.length - 1] ? 1 : 3); t++) {
        // команда в очереди с прошлого такта (в т. ч. отправленная после settled() прошлого шага: leaveProvince ждёт
        // загрузок — этап 30, камера при выходе пишется в провинцию)
        const b = saveGame(app.game!.state), had = sent > seen;
        seen = sent;
        app.tick(t === 0 ? 0 : PROVINCE_FRAME_US);
        const same = Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(b));
        if (!same) { if (had) changedWith++; else changedWithout++; }
      }
      await app.settled();
    }
    expect(changedWithout).toBe(0);
    expect(changedWith).toBeGreaterThan(0);
    expect(sent).toBeGreaterThanOrEqual(4);
  });
});
