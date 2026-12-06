// Этап 57 (спайк, stages/57-realm-wide/out/spike.md): заполнитель боков широкого кадра у экрана Realm (?realmfill=).
// Без параметра — чёрные бока, как этап 53 (прежние хэши wide-screens.test.ts не меняются); при каждом варианте середина
// [cx, cx + 800) побайтно та же, бока не чёрные и не меняются от окон Realm (шов не дёргается); нажатие в заполнителе
// отбрасывается; на прочих экранах слоя center — чёрные; классический режим не трогается.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift, REALM_FILL, REALM_FILLS, realmFillOf, type RealmFill } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildRealmSides, dim, pingpong, realmFillFiles, shadeAt } from '../src/view/realm/fill.ts';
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

/** Нарисовать с вариантом v (картинки варианта догружены). */
async function renderWith(a: AppSession, v: RealmFill): Promise<Frame> {
  a.realmFill = v;
  await a.res.load(realmFillFiles(REALM_FILL.spec[v]));
  const f = a.render();
  return { width: f.width, height: f.height, px: f.px.slice() };
}
const center = (f: Frame): Uint16Array[] => { const cx = centerShift(f.width); return Array.from({ length: f.height }, (_, y) => f.px.slice(y * f.width + cx, y * f.width + cx + 800)); }; // число: картинка 800
const sides = (f: Frame): Uint16Array[] => { const cx = centerShift(f.width); return Array.from({ length: f.height }, (_, y) => Uint16Array.from([...f.px.subarray(y * f.width, y * f.width + cx), ...f.px.subarray(y * f.width + f.width - cx, (y + 1) * f.width)])); };
const lit = (rows: Uint16Array[]): number => { let n = 0, all = 0; for (const r of rows) { all += r.length; for (const p of r) if (p) n++; } return n / all; };
const OMIT = new Set(['phase']);
const shellOf = (a: AppSession): string => JSON.stringify(a.shell, (k, v: unknown) => (OMIT.has(k) ? undefined : v));

describe('?realmfill= — разбор адреса', () => {
  it('нет параметра, мусор — по умолчанию black; вариант — он', () => {
    expect(REALM_FILL.def).toBe('black');
    expect(realmFillOf('')).toBe('black');
    expect(realmFillOf('?realmfill=nope')).toBe('black');
    for (const v of REALM_FILLS) expect(realmFillOf(`?web&realmfill=${v}&scale=area`)).toBe(v);
    expect(REALM_FILLS.length).toBeGreaterThanOrEqual(4); // число: три варианта + black (критерий 1)
  });
});

describe('помощники fill.ts', () => {
  it('pingpong, shadeAt, dim', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(d => pingpong(d, 3))).toEqual([0, 1, 2, 2, 1, 0, 0]); // число: зеркальный повтор периода 3
    const s = { near: 200, far: 50, fadePx: 100 }; // число: пример
    expect([shadeAt(s, 0), shadeAt(s, 50), shadeAt(s, 100), shadeAt(s, 999)]).toEqual([200, 125, 50, 50]); // число: линейно и дальше far
    expect(dim(0xffff, 256)).toBe(0xffff); // число: множитель 1
    expect(dim(0xffff, 128)).toBe((15 << 11) | (31 << 5) | 15); // число: половина каналов 31/63/31
    expect(dim(0xffff, 0)).toBe(0);
  });
  it('black и пустой бок — без боков; нет картинок — null', async () => {
    const a = await AppSession.open(diskFiles());
    expect(buildRealmSides(a.res, { kind: 'black' }, 100, 600)).toBeNull(); // число: пример
    expect(buildRealmSides(a.res, REALM_FILL.spec.stone, 0, 600)).toBeNull(); // число: пример
    expect(realmFillFiles({ kind: 'black' })).toEqual([]);
  });
});

describe('заполнитель Realm в широком кадре', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 / 1920×1080 и 2560×1080
    it(`W ${W}: без параметра чёрные; варианты — та же середина, бока не чёрные, кэш, окна Realm не трогают бока`, async () => {
      const a = await realmAt(W);
      const base = await renderWith(a, 'black');
      expect(base.width).toBe(W);
      expect(lit(sides(base))).toBe(0);
      for (const v of REALM_FILLS.filter(v => v !== 'black')) {
        const mid0 = center(await renderWith(a, 'black')); // та же картинка в этот момент (окна, кнопки — после прошлого варианта)
        const v0 = a.frameVersion();
        const f = await renderWith(a, v);
        expect(a.frameVersion(), v).not.toBe(v0); // смена варианта — новый кадр
        center(f).forEach((r, y) => expect(Buffer.from(r.buffer).equals(Buffer.from(mid0[y].buffer)), `${v} строка ${y}`).toBe(true));
        expect(lit(sides(f)), v).toBeGreaterThan(0.4); // число: бока в основном не чёрные (зеркало у края гаснет в чёрный)
        const cache = (a as unknown as { realmSides: { sides: unknown } }).realmSides.sides;
        a.render();
        expect((a as unknown as { realmSides: { sides: unknown } }).realmSides.sides, v).toBe(cache); // не пересобираются
        // окно Realm (Settings) открыто — бока те же
        const s0 = sides(f);
        await click(a, (() => { const r = regionsOf(a.shell, a.lay, hit(a)).find(x => x.id === 'settings')!; const p = mid(r.rect); return { x: p.x + centerShift(W), y: p.y }; })());
        expect(a.shell.realmPanels?.settings, v).toBeTruthy();
        const g = a.render();
        sides(g).forEach((r, y) => expect(Buffer.from(r.buffer).equals(Buffer.from(s0[y].buffer)), `${v} окно, строка ${y}`).toBe(true));
        a.input({ kind: 'key', code: ESC, qualifier: 0 }); a.tick(0); await a.settled(); a.tick(0);
        expect(a.shell.realmPanels?.settings ?? null, v).toBeFalsy();
      }
    });
  }

  it('нажатие в заполнителе отбрасывается (обе кнопки, оба бока); щелчок по картинке — как раньше', async () => {
    const W = 1422, a = await realmAt(W); // число: W окна 2560×1080
    a.realmFill = 'border';
    const before = shellOf(a), log = a.log.length;
    for (const x of [0, 150, W - 150, W - 1]) for (const button of [0, 2]) { // число: края и середина боков; левая и правая кнопки
      a.input({ kind: 'down', x, y: 300, button }); a.tick(0);
      a.input({ kind: 'up', x, y: 300, button }); a.tick(0);
      await a.settled();
    }
    a.input({ kind: 'move', x: centerShift(W) + 400, y: 300 }); a.tick(0); // число: курсор обратно на картинку
    expect(shellOf(a)).toBe(before);
    expect(a.log.length).toBe(log);
    // кнопка Settings полосы — по точке картинки + cx
    const r = regionsOf(a.shell, a.lay, hit(a)).find(x => x.id === 'settings')!;
    await click(a, { x: mid(r.rect).x + centerShift(W), y: mid(r.rect).y });
    expect(a.shell.realmPanels?.settings).toBeTruthy();
  });

  it('прочие экраны слоя center (меню) — бока чёрные при любом варианте; классический кадр не трогается', async () => {
    const w = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    w.resize(1422); // число: W окна 2560×1080
    for (const v of REALM_FILLS) expect(lit(sides(await renderWith(w, v))), v).toBe(0);
    const c = await AppSession.open(diskFiles());
    const f0 = c.render(), px0 = f0.px.slice();
    c.realmFill = 'stone';
    const f1 = c.render();
    expect(f1).toBe(c.frame); // тот же объект кадра оригинала
    expect(f1.width).toBe(800); // число: кадр оригинала
    expect(Buffer.from(f1.px.buffer).equals(Buffer.from(px0.buffer))).toBe(true);
  });

  it('картинок варианта нет — бока чёрные, догрузка перерисовывает', async () => {
    const a = await realmAt(1066); // число: W окна 1280×720
    const spec = REALM_FILL.spec.stone, img = 'patch' in spec ? spec.patch.img : '';
    (a.res as unknown as { cache: Map<string, unknown> }).cache.delete(img); // как после Load прямо в Realm, без провинции
    a.realmFill = 'stone';
    expect(lit(sides(a.render()))).toBe(0);
    const v0 = a.frameVersion();
    await a.res.load([img]);
    await new Promise(r => setTimeout(r, 0));
    expect(a.frameVersion()).not.toBe(v0);
    expect(lit(sides(a.render()))).toBeGreaterThan(0.4); // число: см. выше
  });
});
