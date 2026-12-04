// Этап 53, кусок 5 (кр. 3: «прокрутка у края и границы карты работают на всей ширине, край карты не показывает мусор»):
// W 1422 (самый широкий кадр матрицы) — камера в каждом из четырёх углов мира (граница вида), ближний и дальний вид, панель
// закрыта / посреди выезда / открыта, провинция 25 и самая узкая карта (map13): кадр, залитый «мусором» перед рисованием,
// мусора не показывает. Исключение — единичные пиксели, которые земля не закрывает у нижнего края мира провинции 25 (есть и в
// классике, до этапа): каждый такой пиксель одиночный, а в той части мира, что видна и классике в том же углу, — те же точки мира. Прокрутка у края — все четыре края и углы, панель закрыта и открыта: та же сторона, что у
// классики в соответствующей точке (столбец 799 классики ↔ W − 1 широкого кадра, строки 0 и 599 — те же).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellToProvince, type ShellHit } from '../src/app/shell.ts';
import { camWindow } from '../src/app/province-input.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { boundView, mapPath, sceneMap, VIEW_FAR, worldPx } from '../src/view/province/index.ts';

const files = diskFiles();
const ENTER = 0x48, F1 = 0x26, F2 = 0x27, SPACE = 0x51; // число: eKeyCode
const DT = 16667; // число: кадр 60 Гц
const MARK = 0xf81f; // число: пурпурный — «прошлый кадр»
const key = (a: AppSession, code: number) => { a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); };
const ticks = (a: AppSession, n: number) => { for (let i = 0; i < n; i++) a.tick(DT); };

/** Партия Prophecy, провинция 25; классика (w не задан) или веб шириной w. */
async function session(w?: number): Promise<AppSession> {
  const app = await AppSession.open(files, {}, {}, undefined, undefined, { mode: w ? 'web' : 'classic' });
  if (w) app.resize(w);
  const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect, cx = centerShift(app.frameWidth());
  app.input({ kind: 'move', x: r.x + 5 + cx, y: r.y + 5 }); app.tick(0); // число: внутрь кнопки
  app.input({ kind: 'down', x: r.x + 5 + cx, y: r.y + 5, button: 0 }); app.tick(0);
  app.input({ kind: 'up', x: r.x + 5 + cx, y: r.y + 5, button: 0 }); app.tick(0);
  key(app, ENTER); await app.settled(); app.tick(0);
  app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.tick(0); // число: середина карты
  return app;
}
/** Камера — в угол мира (граница вида от окна этой камеры). */
function corner(a: AppSession, sx: number, sy: number): void {
  const c = a.shell.prov!, far = c.viewId === VIEW_FAR;
  const grid = sceneMap(a.res, a.game!.state.save.game.realm.provinces.items[a.shell.province!]!).grid;
  const view = boundView({ x: sx * 1e6, y: sy * 1e6 }, camWindow(c), worldPx(grid, far), far); // число: далеко за край
  a.shell = { ...a.shell, prov: { ...c, view } };
  a.tick(0);
}
/** Кадр, залитый мусором перед рисованием: точки мусора — в точках мира (вне окна карты — строкой «bar»). */
function garbage(a: AppSession): string[] {
  a.render().px.fill(MARK);
  const f = a.render(), c = a.shell.prov!, win = camWindow(c), out: string[] = [];
  for (let i = 0; i < f.px.length; i++) {
    if (f.px[i] !== MARK) continue;
    const x = i % f.width, y = (i / f.width) | 0;
    const inWin = x >= win.x && x < win.x + win.w && y >= win.y && y < win.y + win.h;
    const lone = [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([dx, dy]) => f.px[(y + dy) * f.width + x + dx] !== MARK);
    out.push(inWin ? `${x - win.x + c.view.x},${y - win.y + c.view.y}${lone ? '' : ' не одиночный'}` : `bar ${x},${y}`);
  }
  return out;
}
/** Прямоугольник мира, видимый окном карты камеры. */
const seen = (a: AppSession) => { const c = a.shell.prov!, w = camWindow(c); return { x: c.view.x, y: c.view.y, w: w.w, h: w.h }; };
const inside = (p: string, r: { x: number; y: number; w: number; h: number }) => { const [x, y] = p.split(',').map(Number); return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; };

/** Панель: закрыта / посреди выезда / открыта — вызов перед каждым снимком. */
function panelTo(a: AppSession, s: 'closed' | 'mid' | 'open'): void {
  const settle = () => { for (let i = 0; i < 60 && a.shell.prov?.slide; i++) a.tick(DT); }; // число: 1 с
  settle();
  if (s === 'mid') {
    key(a, SPACE);
    for (let i = 0; i < 40; i++) { const o = a.shell.prov!.slide?.off ?? 0; if (o > 0 && o < 160) return; a.tick(DT); } // число: путь 0xa0
    throw new Error('панель не выезжает');
  }
  if (a.shell.prov!.panel !== (s === 'open')) { key(a, SPACE); settle(); }
}

describe('W 1422: край мира — ни пикселя мусора (углы мира × вид × панель)', () => {
  for (const map of ['25', 'map13']) {
    it(`провинция ${map}: ближний и дальний вид, четыре угла, панель закрыта / посреди выезда / открыта`, async () => {
      const c = await session(), w = await session(1422); // число: W
      if (map === 'map13') {
        for (const a of [c, w]) {
          const items = a.game!.state.save.game.realm.provinces.items, i = items.findIndex(p => /map13\.map$/i.test(mapPath(p)));
          expect(i).toBeGreaterThanOrEqual(0);
          a.shell = shellToProvince(a.shell, i, a.frames);
          (a as unknown as { enterScreen(p: number, send: boolean): void }).enterScreen(i, false);
          await a.settled(); a.tick(0);
        }
      }
      let shots = 0, holes = 0;
      for (const view of [F1, F2]) {
        for (const a of [c, w]) key(a, view);
        for (const p of ['closed', 'mid', 'open'] as const) {
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
            const what = `${map} вид ${view === F1 ? 'ближний' : 'дальний'} панель ${p} угол ${sx},${sy}`;
            for (const a of [c, w]) { panelTo(a, p === 'mid' ? 'closed' : p); if (p === 'mid') panelTo(a, 'mid'); corner(a, sx, sy); }
            const gw = garbage(w), gc = garbage(c);
            expect(gw.filter(g => g.startsWith('bar') || g.endsWith('не одиночный')), what).toEqual([]); // ни полос, ни пятен
            expect(gc.filter(g => g.startsWith('bar') || g.endsWith('не одиночный')), what).toEqual([]);
            const rc = seen(c), rw = seen(w);
            // общая часть мира двух окон: точки — те же
            expect(gw.filter(g => inside(g, rc)).sort(), what).toEqual(gc.filter(g => inside(g, rw)).sort());
            holes += gw.length;
            shots++;
          }
        }
      }
      expect(shots).toBe(24); // число: 2 вида × 3 панели × 4 угла
      if (map === 'map13') expect(holes).toBe(0);
      else expect(holes).toBeLessThan(150); // число: единичные точки у нижнего края мира (24 снимка)
    }, 240_000);
  }
});

describe('W 1422: прокрутка у каждого края и угла — та же сторона, что у классики (панель закрыта и открыта)', () => {
  it('края 0 / W − 1 (классика 799) и строки 0 / 599; углы', async () => {
    const W = 1422; // число: W
    const c = await session(), w = await session(W);
    for (const panel of [false, true]) {
      for (const a of [c, w]) { if (a.shell.prov!.panel !== panel) key(a, SPACE); for (let i = 0; i < 60 && a.shell.prov?.slide; i++) a.tick(DT); } // число: 1 с
      const pts: [number, number][] = [[0, 300], [1, 300], [2, 300], [-1, 0], [-1, 1], [-1, 599], [-1, 598], [0, 0], [1, 599], [0, 599], [1, 0]]; // число: x: 0 — левый край, 1 — правый, 2 — середина; −1 — середина по x
      for (const [ix, y] of pts) {
        const xw = ix === 0 ? 0 : ix === 1 ? W - 1 : W >> 1, xc = ix === 0 ? 0 : ix === 1 ? 799 : 400; // число: столбцы краёв
        const step = (a: AppSession, x: number) => {
          const g = a.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25
          const far = a.shell.prov!.viewId === VIEW_FAR, grid = sceneMap(a.res, g).grid;
          const mid = boundView({ x: 2000, y: 1500 }, camWindow(a.shell.prov!), worldPx(grid, far), far); // число: точка внутри мира
          a.shell = { ...a.shell, prov: { ...a.shell.prov!, view: mid } };
          a.input({ kind: 'move', x, y }); ticks(a, 20); // число: кадров
          const v = a.shell.prov!.view, d = { x: Math.sign(v.x - mid.x), y: Math.sign(v.y - mid.y) };
          a.input({ kind: 'move', x: a.frameWidth() >> 1, y: 300 }); ticks(a, 60); // число: середина; затухание
          return d;
        };
        const dc = step(c, ix === -1 ? 400 : xc), dw = step(w, ix === -1 ? W >> 1 : xw); // число: середина
        expect(dw, `панель ${panel} точка ${ix},${y}`).toEqual(dc);
        if (ix === 0 || ix === 1 || y === 0 || y === 599) expect(dw.x !== 0 || dw.y !== 0, `${ix},${y}`).toBe(true); // число: края — едет
      }
    }
  }, 120_000);
});

describe('W 1066 и 1422: регионы боковой панели при каждом сдвиге выезда — классика со сдвигом dx', () => {
  it('сдвиг 0…160, панели людей и построек: те же кнопки (и та же отсечка у правого края кадра), что у классики', async () => {
    const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
    for (const W of [1066, 1422]) { // число: W
      const c = await session(), w = await session(W), dx = W - 800; // число: добавка
      for (const k of [0, 0x0d]) { // число: 0 — панель людей (выделен герой 768 провинции 25 — у панели кнопки), eKeyCode b — панель построек
        for (const a of [c, w]) { if (!k) a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [768], selSlots: [768] } }; if (!a.shell.prov!.panel) key(a, SPACE); for (let i = 0; i < 60 && a.shell.prov?.slide; i++) a.tick(DT); if (k) key(a, k); for (let i = 0; i < 60 && a.shell.prov?.slide; i++) a.tick(DT); } // число: 1 с
        let seen = 0, edge = 0;
        for (let off = 0; off <= 160; off++) { // число: путь выезда
          const at = (a: AppSession) => regionsOf({ ...a.shell, prov: { ...a.shell.prov!, slide: { off, anim: true } } }, a.lay, hit(a)).filter(r => r.rect.x >= 600); // число: правее полосы — панель (и sp)
          const rc = at(c).map(r => ({ ...r, rect: { ...r.rect, x: r.rect.x + dx } })), rw = at(w);
          expect(rw, `W ${W} сдвиг ${off}`).toEqual(rc);
          seen += rw.filter(r => r.id !== 'prov-sp').length;
          edge += rw.filter(r => r.rect.x === W - 1).length;
        }
        expect(seen, `W ${W} панель ${k}`).toBeGreaterThan(0); // кнопки панели есть
        if (k) expect(edge, `W ${W}`).toBeGreaterThan(0); // кнопка, начинающаяся в последнем столбце кадра, — ещё кнопка (классика: x 799 < 800)
      }
    }
  }, 120_000);
});
