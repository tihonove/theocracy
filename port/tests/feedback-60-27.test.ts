// Этап 60, замечание 27 (stages/60-feedback-11/out/research.md, «27»; differences.md): в веб-режиме фон вне картинки 800×600 —
// камень широкого Realm на всех экранах слоя center (меню, заставка Prophecy, Save/Load, Province Info, итоги, брифинги, титры…),
// привязан к окну одинаково: при переходе между экранами пиксели вне картинки те же (у Realm — кроме его полос и углов рамки).
// Камень на всю высоту: полосы над картой и под ней — продолжение того же синтеза, сам камень Realm не меняется.
// Фон Save/Load (bg.raw) в веб-режиме — на 5 строк выше: камень на месте камня Realm. Выключатель black — чёрные поля везде;
// классический режим — кадр 800 как был.
// Этап 62 (замечание 30, stages/62-feedback-12/out/research-30.md) — тест обновлён: камень по бокам только у Realm, Save и Load;
// меню и заставка — чёрные поля (как до этапа 60); фон Save/Load — buildSaveBg (сдвиг save.y и края, сведённые с камнем Realm)
// вместо bgY; «меню неподвижно» — теперь на Load (у меню камня нет).
import { beforeAll, describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift, REALM_FILL } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame, type Frame } from '../src/view/frame.ts';
import { LOCALE_SDB, Resources } from '../src/view/resources.ts';
import { MAP_FRAME, REALM_TOPBAR } from '../src/view/realm/realm.ts';
import { REALM_MAP } from '../src/view/realm/map.ts';
import { buildQuiltStone, buildRealmWide, buildSaveBg, buildSideFill, composeCenter, realmWideFiles, stoneRows, type QuiltStone } from '../src/view/realm/wide.ts';
import { paintSaveLoad, saveLoadLayout, saveLoadResources, SAVE_BG } from '../src/view/saveload/saveload.ts';

type Pt = { x: number; y: number };
const spec = REALM_FILL.wide;
const H = 600; // число: высота кадра
const ESC = 1; // число: eKeyCode Escape
const lum = (p: number): number => (p >> 11) * 2 + ((p >> 5) & 63) + (p & 31) * 2; // число: каналы 565 к общей шкале
let res: Resources;
let full: QuiltStone, plain: QuiltStone;

beforeAll(async () => {
  res = new Resources(diskFiles());
  await res.load([...realmWideFiles(), ...saveLoadResources(), LOCALE_SDB]);
  full = buildQuiltStone(res, spec, stoneRows(res, H))!;
  plain = buildQuiltStone(res, spec)!;
}, 120_000); // число: мс — две сборки камня

describe('камень на всю высоту кадра', () => {
  it('полосы: над картой — высота ff.raw, под ней — остаток кадра; камень карты — тот же, что без полос (Realm не меняется)', () => {
    const top = res.image(REALM_TOPBAR).height, mh = res.image(REALM_MAP).height;
    expect(stoneRows(res, H)).toEqual({ above: top, below: H - top - mh });
    expect(full.above + full.below + mh).toBe(H);
    expect(stoneRows(new Resources(diskFiles()), H)).toEqual({ above: 0, below: 0 }); // картинок нет — без полос
    for (const side of ['left', 'right'] as const) for (let r = 0; r < mh; r += 5) for (let d = -full.overlap; d < full.maxSide; d += 3) // число: подвыборка
      if (full[side](d, r) !== plain[side](d, r)) throw new Error(`${side} (${d}, ${r}) — камень карты изменился`);
  });

  it('стык полос с камнем карты не резче обычного соседства строк камня', () => {
    for (const side of ['left', 'right'] as const) {
      const f = full[side], rowDiff = (r: number): number => { let s = 0; for (let d = 0; d < full.maxSide; d++) s += Math.abs(lum(f(d, r)) - lum(f(d, r + 1))); return s / full.maxSide; };
      let mean = 0, n = 0;
      for (let r = 10; r < 530; r += 7) { mean += rowDiff(r); n++; } // число: строки внутри камня карты
      mean /= n;
      expect(rowDiff(-1), `${side}: стык сверху`).toBeLessThan(mean * 2); // число: вдвое — запас на разброс
      expect(rowDiff(res.image(REALM_MAP).height - 1), `${side}: стык снизу`).toBeLessThan(mean * 2); // число: то же
    }
  });
});

describe('бока экранов слоя center', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 и 2560×1080
    it(`W ${W}: бока — камень боков; вне картинки совпадают с широким Realm везде, кроме его полос и углов рамки`, () => {
      const fill = buildSideFill(full, W, H)!, cx = centerShift(W);
      for (let y = 0; y < H; y += 3) for (let x = 0; x < cx; x += 2) { // число: подвыборка
        expect(fill.px[y * W + x]).toBe(full.left(cx - 1 - x, y - full.above));
        expect(fill.px[y * W + W - 1 - x]).toBe(full.right(cx - 1 - x, y - full.above));
      }
      const wide = buildRealmWide(res, spec, W, H, full)!, top = res.image(REALM_TOPBAR).height, mh = res.image(REALM_MAP).height;
      const deco = MAP_FRAME.map((m, i) => { const im = res.image(m.img); return { x: m.x + (i === 3 ? W - 800 : 0), y: m.y, w: i === 1 ? W : im.width, h: im.height }; }); // число: d2 — у правого края, dd2 — во всю ширину
      let same = 0, other = 0;
      for (let y = top; y < top + mh; y++) for (let x = 0; x < W; x++) {
        if (x >= cx && x < cx + 800) continue; // число: картинка 800
        if (wide.bg.px[y * W + x] === fill.px[y * W + x]) { same++; continue; }
        if (!deco.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) throw new Error(`(${x}, ${y}) — не камень Realm`);
        other++;
      }
      expect(same).toBeGreaterThan(other * 5); // число: углы рамки — малая доля боков
    });
  }

  it('нет полос у камня или кадр не шире 800 — заполнителя нет; composeCenter без него — чёрные поля, середина — кадр 800', () => {
    expect(buildSideFill(plain, 1066, H)).toBeNull(); // число: W
    expect(buildSideFill(full, 800, H)).toBeNull(); // число: кадр оригинала
    const f = createFrame(800, H); f.px.fill(7); // число: метка
    const wf = createFrame(1066, H); wf.px.fill(9); // число: W; метка
    composeCenter(wf, f, null);
    expect(wf.px[5 * 1066]).toBe(0); expect(wf.px[5 * 1066 + 1065]).toBe(0); expect(wf.px[5 * 1066 + 133]).toBe(7); // число: строка 5, края, cx
    composeCenter(wf, f, buildSideFill(full, 1066, H)); // число: W
    expect(wf.px[5 * 1066]).toBe(full.left(132, 5 - full.above)); expect(wf.px[5 * 1066 + 133]).toBe(7); // число: то же
  });
});

describe('фон Save/Load на месте камня Realm', () => {
  it('save.y −5: вне полос сведения строка y — строка y + 5 bg.raw, нижние 5 — отражение края; без bg — как оригинал', () => {
    const lay = saveLoadLayout(res), bg = res.image(SAVE_BG), B = REALM_FILL.save.blend;
    const sb = buildSaveBg(bg, res.image(REALM_MAP), full, spec, REALM_FILL.save);
    const at = (v: Frame | undefined): Frame => { const f = createFrame(); paintSaveLoad(f, res, lay, { mode: 'save', slots: Array(10).fill(null), pressed: null, name: null, ...(v === undefined ? {} : { bg: v }) }); return f; }; // число: слотов
    const o = at(undefined), s = at(sb), src = (x: number, y: number): number => bg.pal[bg.pixels[y * bg.width + x]];
    expect(REALM_FILL.save.y).toBe(-5); // число: 30 (ff.raw) − 35 (замер research.md)
    for (const x of [3, 50, 790]) expect(o.px[x]).toBe(src(x, 0)); // число: столбцы вне окна
    for (const x of [B, 150, 800 - 1 - B]) { // число: столбцы вне окна и вне полос сведения
      expect(s.px[x]).toBe(src(x, 5)); // число: сдвиг
      expect(s.px[200 * 800 + x]).toBe(src(x, 205)); // число: строка 200
      expect(s.px[599 * 800 + x]).toBe(src(x, 595)); // число: последняя строка — отражение (604 → 595)
      expect(s.px[595 * 800 + x]).toBe(src(x, 599)); // число: 600 → 599
    }
  });
});

// ------------------------------------------------------------------ сессия: переходы между экранами
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
async function click(a: AppSession, p: Pt): Promise<void> {
  a.input({ kind: 'move', ...p }); a.tick(0);
  a.input({ kind: 'down', ...p, button: 0 }); a.tick(0);
  a.input({ kind: 'up', ...p, button: 0 }); a.tick(0);
  await a.settled(); a.tick(0);
}
const copy = (f: Frame): Frame => ({ width: f.width, height: f.height, px: f.px.slice() });
/** Пиксели вне картинки 800 строк [y0, y1). */
const outside = (f: Frame, y0 = 0, y1 = H): string => { const cx = centerShift(f.width), o: number[] = []; for (let y = y0; y < y1; y++) for (let x = 0; x < f.width; x++) if (x < cx || x >= cx + 800) o.push(f.px[y * f.width + x]); return o.join(','); }; // число: картинка 800
const litOutside = (f: Frame): number => outside(f).split(',').filter(v => v !== '0').length;

describe('сессия веб-режима: меню → заставка → Realm → Save → Load → меню', () => {
  it('W 1066: камень вне картинки — у Realm, Save и Load, один и тот же (у Realm — между его полосами и углами рамки); меню и заставка — чёрные поля; black — чёрные поля', async () => {
    const W = 1066, cx = centerShift(W), pic = (p: Pt): Pt => ({ x: p.x + cx, y: p.y }); // число: W окна 1280×720
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    a.resize(W);
    a.realmFill = 'wide';
    const menu0 = copy(a.render()); // камень ещё не собран — чёрные поля, без ожидания
    expect(litOutside(menu0)).toBe(0);
    await a.res.load(realmWideFiles());
    await a.realmReady();
    const shots: Record<string, Frame> = {};
    shots.menu = copy(a.render());
    await click(a, pic(mid(a.lay.menu.buttons.find(b => b.id === 'single')!.rect)));
    expect(a.shell.screen).toBe('intro');
    shots.intro = copy(a.render());
    await click(a, pic(mid(regionsOf(a.shell, a.lay, hit(a)).find(r => r.id === 'ok')!.rect)));
    for (let i = 0; i < 4 && a.shell.screen !== 'realm'; i++) { a.input({ kind: 'key', code: ESC, qualifier: 0 }); a.tick(0); await a.settled(); a.tick(0); } // число: окна до Realm
    expect(a.shell.screen).toBe('realm');
    a.input({ kind: 'move', x: cx + 400, y: 300 }); a.tick(0); // число: курсор посередине картинки
    const realm = copy(a.render());
    await click(a, mid(a.lay.realm.find(b => b.id === 'save')!.rect)); // кнопка левее разреза полосы — на своём месте окна
    expect(a.shell.screen).toBe('save');
    a.input({ kind: 'move', x: cx + 400, y: 560 }); a.tick(0); // число: курсор в картинке
    shots.save = copy(a.render());
    await click(a, pic(mid(a.lay.saveLoad.cancel)));
    expect(a.shell.screen).toBe('realm');
    await click(a, mid(a.lay.realm.find(b => b.id === 'exit')!.rect));
    a.input({ kind: 'key', code: 0x48, qualifier: 0 }); a.tick(0); await a.settled(); a.tick(0); // число: Return — Yes окна выхода
    expect(a.shell.screen).toBe('menu');
    await click(a, pic(mid(a.lay.menu.buttons.find(b => b.id === 'load')!.rect)));
    expect(a.shell.screen).toBe('load');
    shots.load = copy(a.render());

    // этап 62: меню и заставка — свой фон, чёрные поля; Save и Load — камень, тот же, что у Realm
    expect(litOutside(shots.menu)).toBe(0);
    expect(litOutside(shots.intro)).toBe(0);
    const ref = outside(shots.save);
    expect(litOutside(shots.save)).toBeGreaterThan(0.99 * 2 * cx * H); // число: камень на всю высоту
    expect(outside(shots.load), 'load').toBe(ref);
    expect(outside(realm, 120, 515), 'Realm — камень между полосами и углами рамки').toBe(outside(shots.save, 120, 515)); // число: строки без углов f1 и d1
    // Save в веб-режиме: bg.raw на 5 строк выше (камень на месте камня Realm); вне полос сведения с краем — родной
    const bg = a.res.image(SAVE_BG);
    expect(shots.save.px[10 * W + cx + 150]).toBe(bg.pal[bg.pixels[15 * 800 + 150]]); // число: строка 10 ← 15, столбец 150 картинки

    a.realmFill = 'black';
    const black = copy(a.render());
    expect(litOutside(black)).toBe(0);
    expect(black.px[10 * W + cx + 3]).toBe(bg.pal[bg.pixels[10 * 800 + 3]]); // число: black — фон Save/Load как у оригинала
  }, 120_000); // число: мс

  it('Load неподвижен: камень готов — версия кадра меняется (страница перерисует без ввода), новый кадр — с камнем', async () => {
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    a.resize(1066); // число: W
    a.realmFill = 'wide';
    await a.res.load(realmWideFiles());
    await click(a, { x: centerShift(1066) + mid(a.lay.menu.buttons.find(b => b.id === 'load')!.rect).x, y: mid(a.lay.menu.buttons.find(b => b.id === 'load')!.rect).y }); // число: W
    expect(a.shell.screen).toBe('load');
    expect(litOutside(copy(a.render()))).toBe(0); // камня нет — чёрные поля
    const v0 = a.frameVersion();
    expect(a.frameVersion()).toBe(v0); // без перемен — та же версия (страница не рисует)
    await a.realmReady();
    expect(a.frameVersion()).not.toBe(v0); // готовность камня — новая версия: цикл страницы (main.ts) выведет кадр
    expect(litOutside(copy(a.render()))).toBeGreaterThan(0.99 * 2 * centerShift(1066) * H); // число: камень на всю высоту
  });

  it('классический режим: кадр 800 оригинала, без заполнителя и сдвига фона Save', async () => {
    const c = await AppSession.open(diskFiles());
    c.realmFill = 'wide';
    const f = c.render();
    expect(f).toBe(c.frame);
    expect(f.width).toBe(800); // число: кадр оригинала
  });
});
