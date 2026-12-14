// Этап 57 (stages/57-realm-wide/out/differences.md): широкий Realm (realmFill wide) и выключатель (black — как этап 53).
// Умолчание сессии — black (прежние хэши wide-screens.test.ts не меняются), страницы — wide (main.ts); разбор адреса и
// хранилища; углы и концы полос у краёв окна, верхняя полоса разрезом, карта и окна — на месте, бока не зависят от окон и
// курсора; ввод: перенесённые кнопки, мёртвая щель, камень; прочие экраны и классика не трогаются.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift, REALM_FILL, REALM_FILLS, realmFillOf, type RealmFill } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { realmWideFiles } from '../src/view/realm/wide.ts';
import { MAP_FRAME, REALM_TOPBAR } from '../src/view/realm/realm.ts';
import type { Frame } from '../src/view/index.ts';

const ESC = 1; // число: eKeyCode Escape
type Pt = { x: number; y: number };
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
async function click(a: AppSession, p: Pt, button = 0): Promise<void> {
  a.input({ kind: 'move', ...p }); a.tick(0);
  a.input({ kind: 'down', ...p, button }); a.tick(0);
  a.input({ kind: 'up', ...p, button }); a.tick(0);
  await a.settled(); a.tick(0);
}

/** Веб-сессия шириной W на экране Realm (меню → Prophecy → Ok заставки → Escape из провинции). */
async function realmAt(W: number): Promise<AppSession> {
  const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
  a.resize(W);
  const cx = centerShift(W), pic = (p: Pt): Pt => ({ x: p.x + cx, y: p.y });
  await click(a, pic(mid(a.lay.menu.buttons.find(b => b.id === 'single')!.rect)));
  await click(a, pic(mid(regionsOf(a.shell, a.lay, hit(a)).find(r => r.id === 'ok')!.rect)));
  for (let i = 0; i < 4 && a.shell.screen !== 'realm'; i++) { a.input({ kind: 'key', code: ESC, qualifier: 0 }); a.tick(0); await a.settled(); a.tick(0); } // число: окна до Realm
  expect(a.shell.screen).toBe('realm');
  a.input({ kind: 'move', x: cx + 400, y: 300 }); a.tick(0); // число: курсор посередине картинки
  return a;
}

/** Нарисовать с видом v (картинки догружены, камень собран). */
async function renderWith(a: AppSession, v: RealmFill): Promise<Frame> {
  a.realmFill = v;
  await a.res.load(realmWideFiles());
  await a.realmReady();
  const f = a.render();
  return { width: f.width, height: f.height, px: f.px.slice() };
}
const center = (f: Frame): Uint16Array[] => { const cx = centerShift(f.width); return Array.from({ length: f.height }, (_, y) => f.px.slice(y * f.width + cx, y * f.width + cx + 800)); }; // число: картинка 800
const sides = (f: Frame): Uint16Array[] => { const cx = centerShift(f.width); return Array.from({ length: f.height }, (_, y) => Uint16Array.from([...f.px.subarray(y * f.width, y * f.width + cx), ...f.px.subarray(y * f.width + f.width - cx, (y + 1) * f.width)])); };
const lit = (rows: Uint16Array[]): number => { let n = 0, all = 0; for (const r of rows) { all += r.length; for (const p of r) if (p) n++; } return n / all; };
const OMIT = new Set(['phase']);
const shellOf = (a: AppSession): string => JSON.stringify(a.shell, (k, v: unknown) => (OMIT.has(k) ? undefined : v));

describe('?realmfill= — разбор адреса и хранилища', () => {
  it('сессия — black; страница: адрес → сохранённое → wide; мусор не считается', () => {
    expect(REALM_FILL.def).toBe('black');
    expect(REALM_FILL.pageDef).toBe('wide');
    expect([...REALM_FILLS].sort()).toEqual(['black', 'wide']);
    expect(realmFillOf('')).toBe('wide');
    expect(realmFillOf('?realmfill=nope')).toBe('wide');
    expect(realmFillOf('', 'black')).toBe('black');
    expect(realmFillOf('', 'zzz')).toBe('wide');
    expect(realmFillOf('?web&realmfill=wide&scale=area', 'black')).toBe('wide'); // адрес перекрывает сохранённое
    expect(realmFillOf('?realmfill=black', 'wide')).toBe('black');
    for (const v of REALM_FILLS) expect(REALM_FILL.labels[v].length).toBeGreaterThan(0);
  });
});

describe('выключатель black и прочие экраны', () => {
  it('black: середина — кадр 800, бока чёрные, курсор только по картинке', async () => {
    const a = await realmAt(1066); // число: W окна 1280×720
    expect(a.realmFill).toBe('black'); // умолчание сессии
    const f = await renderWith(a, 'black');
    expect(lit(sides(f))).toBe(0);
    expect(a.pointerFullWidth()).toBe(false);
  });

  it('прочие экраны слоя center (меню): этап 60 — при wide бока камнем, при black чёрные; классический кадр не трогается', async () => {
    const w = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    w.resize(1422); // число: W окна 2560×1080
    expect(lit(sides(await renderWith(w, 'black'))), 'black').toBe(0);
    expect(lit(sides(await renderWith(w, 'wide'))), 'wide').toBeGreaterThan(0.99); // число: камень на всю высоту
    expect(w.pointerFullWidth()).toBe(false);
    const c = await AppSession.open(diskFiles());
    const f0 = c.render(), px0 = f0.px.slice();
    c.realmFill = 'wide';
    const f1 = c.render();
    expect(f1).toBe(c.frame); // тот же объект кадра оригинала
    expect(f1.width).toBe(800); // число: кадр оригинала
    expect(Buffer.from(f1.px.buffer).equals(Buffer.from(px0.buffer))).toBe(true);
    expect(c.pointerFullWidth()).toBe(false);
  });

  it('камень ещё не собран — Realm с чёрными полями (без мусора); собран — новый кадр, широкий', async () => {
    const a = await realmAt(1066); // число: W окна 1280×720
    a.realmFill = 'wide';
    expect(lit(sides(a.render()))).toBe(0); // сборка только начата
    expect(a.pointerFullWidth()).toBe(false); // ввод — как у black, пока камня нет
    const v0 = a.frameVersion();
    await a.realmReady();
    expect(a.frameVersion()).not.toBe(v0);
    expect(lit(sides(a.render()))).toBeGreaterThan(0.9); // число: бока заполнены
    expect(a.pointerFullWidth()).toBe(true);
  });
});

describe('широкий Realm', () => {
  const px = (f: Frame, x: number, y: number): number => f.px[y * f.width + x];
  /** Доля непрозрачных пикселей картинки img, совпавших с кадром в точке (x, y). */
  const match = (a: AppSession, f: Frame, img: string, x: number, y: number): number => {
    const im = a.res.image(img);
    let n = 0, ok = 0;
    for (let r = 0; r < im.height; r++) for (let c = 0; c < im.width; c++) {
      const i = im.pixels[r * im.width + c];
      if (!i) continue;
      n++; if (px(f, x + c, y + r) === im.pal[i]) ok++;
    }
    return ok / n;
  };
  const region = (f: Frame, x0: number, x1: number, y0: number, y1: number): string => { const o: number[] = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) o.push(px(f, x, y)); return o.join(','); };

  for (const W of [1066, 1422]) { // число: W окон 1280×720 / 1920×1080 и 2560×1080
    {
      const v = 'wide' as const;
      it(`wide, W ${W}: углы и концы полос у краёв окна, в середине их нет, содержимое на месте, фон не зависит от окон и курсора`, async () => {
        const a = await realmAt(W), cx = centerShift(W), dx = W - 800; // число: картинка 800
        const ref = await renderWith(a, 'black'); // кадр 800 по центру (курсор — посередине карты)
        const f = await renderWith(a, v);
        expect(f.width).toBe(W);
        expect(a.pointerFullWidth()).toBe(true);
        const [f1, , d1, d2] = MAP_FRAME;
        expect(match(a, f, f1.img, 0, f1.y)).toBe(1); // у левого края окна
        expect(match(a, f, d1.img, 0, d1.y)).toBe(1);
        expect(match(a, f, d2.img, d2.x + dx, d2.y)).toBe(1); // у правого
        for (const o of [f1, d1, d2]) expect(match(a, f, o.img, o.x + cx, o.y), `${o.img} в середине`).toBeLessThan(0.1); // число: родных украшений у краёв картинки нет
        // концы верхней полосы ff.raw — у краёв окна
        const top = a.res.image(REALM_TOPBAR), spec = REALM_FILL.wide;
        for (let y = 0; y < top.height; y++) {
          for (let x = 0; x < spec.top.left; x++) expect(px(f, x, y)).toBe(top.pal[top.pixels[y * top.width + x]]);
          for (let x = spec.top.right; x < 800; x++) expect(px(f, x + dx, y)).toBe(top.pal[top.pixels[y * top.width + x]]); // число: ширина ff.raw
        }
        // содержимое полосы: кнопки, шкала, дата, казна, кувшины — из кадра 800 разрезом (левая часть на месте, правая — + dx)
        for (let y = 0; y < top.height; y++) for (let x = spec.top.left; x < spec.top.right; x++) {
          const at = x < spec.top.cut ? x : x + dx;
          expect(px(f, at, y), `${x},${y}`).toBe(px(ref, x + cx, y));
        }
        // карта и пергамент (вне краёв картинки) — те же пиксели, курсор там же
        expect(region(f, cx + 100, cx + 700, 40, 560)).toBe(region(ref, cx + 100, cx + 700, 40, 560)); // число: середина карты
        // бока: камень (не чёрный); не меняются от окна Settings и курсора
        const side = (g: Frame) => region(g, 0, cx - 40, 120, 450) + '|' + region(g, W - cx + 40, W, 120, 450); // число: камень боков
        expect(lit(sides(f))).toBeGreaterThan(0.9); // число: бока заполнены
        const s0 = side(f);
        const r = regionsOf(a.shell, a.lay, hit(a)).find(x => x.id === 'settings')!;
        await click(a, mid(r.rect)); // левая часть полосы — на месте
        expect(a.shell.realmPanels?.settings).toBeTruthy();
        a.input({ kind: 'move', x: cx + 400, y: 300 }); a.tick(0); // число: курсор посередине
        expect(side(a.render())).toBe(s0);
        a.input({ kind: 'key', code: ESC, qualifier: 0 }); a.tick(0); await a.settled(); a.tick(0);
        expect(a.shell.realmPanels?.settings ?? null).toBeFalsy();
        // курсор ходит по камню: рисуется в точке мыши вне картинки
        a.input({ kind: 'move', x: 20, y: 300 }); a.tick(0); // число: камень у левого края окна
        const g = a.render();
        expect(region(g, 20, 40, 300, 330)).not.toBe(region(f, 20, 40, 300, 330)); // число: место курсора
        expect(a.shell.pointer.x).toBe(0); // точка игры — край картинки, как раньше
      });
    }
  }

  it('нажатие по камню и щелям полос отбрасывается (обе кнопки)', async () => {
    const W = 1422, a = await realmAt(W), cx = centerShift(W); // число: W окна 2560×1080
    await renderWith(a, 'wide');
    const before = shellOf(a), log = a.log.length;
    for (const [x, y] of [[0, 300], [cx - 1, 300], [cx + 800, 300], [W - 1, 300], [REALM_FILL.wide.bottom.cut + 100, 590], [REALM_FILL.wide.line.cut + 100, 573]]) for (const button of [0, 2]) { // число: камень; щели нижней полосы и линии
      a.input({ kind: 'down', x, y, button }); a.tick(0); a.input({ kind: 'up', x, y, button }); a.tick(0); await a.settled();
    }
    a.input({ kind: 'move', x: cx + 400, y: 300 }); a.tick(0); // число: курсор обратно
    expect(shellOf(a)).toBe(before);
    expect(a.log.length).toBe(log);
  });

  it('нижняя полоса и линия: левая часть (кнопка письма, текст подсказок) — на месте, правая — x − dx, щель — к разрезу', async () => {
    const W = 1422, a = await realmAt(W), dx = W - 800, b = REALM_FILL.wide.bottom.cut; // число: W окна 2560×1080; картинка 800
    await renderWith(a, 'wide');
    for (const [x, y, want] of [[5, 590, 5], [300, 585, 300], [b - 1, 590, b - 1], [b + dx, 590, b], [799 + dx, 590, 799], [b + 50, 590, b]]) { // число: точки полосы
      a.input({ kind: 'move', x, y }); a.tick(0);
      expect(a.shell.pointer, `${x},${y}`).toEqual({ x: want, y });
    }
    a.input({ kind: 'move', x: centerShift(W) + 400, y: 570 }); a.tick(0); // число: строка над линией — карта, по центру
    expect(a.shell.pointer).toEqual({ x: 400, y: 570 }); // число: то же
  });

  it('верхняя полоса: кнопки слева — по своей точке, правая часть — x − dx, щель между ними — ничего', async () => {
    const W = 1422, a = await realmAt(W), dx = W - 800; // число: W окна 2560×1080; картинка 800
    await renderWith(a, 'wide');
    const spec = REALM_FILL.wide;
    a.input({ kind: 'move', x: 0x29a + 5 + dx, y: 10 }); a.tick(0); // число: первый кувшин (MANA_JUG.x) у правого края
    expect(a.shell.pointer).toEqual({ x: 0x29a + 5, y: 10 }); // число: то же
    a.input({ kind: 'move', x: 0x85 + 5, y: 10 }); a.tick(0); // число: кнопка Settings — на месте
    expect(a.shell.pointer).toEqual({ x: 0x85 + 5, y: 10 }); // число: то же
    a.input({ kind: 'move', x: spec.top.cut + 100, y: 10 }); a.tick(0); // число: щель
    expect(a.shell.pointer).toEqual({ x: spec.top.cut, y: 10 });
    const before = shellOf(a), log = a.log.length;
    for (const button of [0, 2]) { a.input({ kind: 'down', x: spec.top.cut + 100, y: 10, button }); a.tick(0); a.input({ kind: 'up', x: spec.top.cut + 100, y: 10, button }); a.tick(0); await a.settled(); } // число: щель
    a.input({ kind: 'move', x: spec.top.cut + 100, y: 10 }); a.tick(0); // число: то же
    expect(shellOf(a)).toBe(before);
    expect(a.log.length).toBe(log);
    // ниже полосы — по центру, как раньше
    a.input({ kind: 'move', x: centerShift(W) + 421, y: 352 }); a.tick(0); // число: своя провинция 25
    expect(a.shell.pointer).toEqual({ x: 421, y: 352 }); // число: то же
    await click(a, { x: 0x85 + 11, y: 14 }); // число: Settings
    expect(a.shell.realmPanels?.settings).toBeTruthy();
  });
});
