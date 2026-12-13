// Этап 57 (out/differences.md): окна Realm в широком Realm — Settings (o), Diplomacy (d), режимы карты Info (i) и Storage (p),
// Storage Limit, окно выхода (Escape): картинка 800 со всеми окнами — та же, что у чёрных полей (выключатель black), на своих
// местах; бока — тот же камень; Province Info — во весь экран, картинка 800 по центру, бока — тот же камень (этап 60; при black
// — чёрные поля, как из провинции, этап 53). Подсказки полосы
// по перенесённым кнопкам и кувшинам — те же строки, что по их местам в картинке. Переходы провинция ↔ Realm: точка игры
// пересчитывается по сырой точке окна, у края провинция сама не прокручивается; курсор и область захвата — во всю ширину.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift, REALM_FILL, type RealmFill } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { realmWideFiles } from '../src/view/realm/wide.ts';
import type { Frame } from '../src/view/index.ts';

type Pt = { x: number; y: number };
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const tick = async (a: AppSession): Promise<void> => { a.tick(0); await a.settled(); a.tick(0); };
async function click(a: AppSession, p: Pt, button = 0): Promise<void> {
  a.input({ kind: 'move', ...p }); a.tick(0);
  a.input({ kind: 'down', ...p, button }); a.tick(0);
  a.input({ kind: 'up', ...p, button }); a.tick(0);
  await tick(a);
}
async function key(a: AppSession, k: string): Promise<void> {
  const code = keyCodeOf(k);
  a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); a.input({ kind: 'keyup', code }); await tick(a);
}

/** Веб-сессия шириной W на экране Realm, широкий Realm (камень собран). */
async function wideRealm(W: number): Promise<AppSession> {
  const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
  a.resize(W);
  a.realmFill = 'wide';
  const cx = centerShift(W), pic = (p: Pt): Pt => ({ x: p.x + cx, y: p.y });
  await click(a, pic(mid(a.lay.menu.buttons.find(b => b.id === 'single')!.rect)));
  await click(a, pic(mid(regionsOf(a.shell, a.lay, hit(a)).find(r => r.id === 'ok')!.rect)));
  for (let i = 0; i < 4 && a.shell.screen !== 'realm'; i++) await key(a, 'Escape'); // число: окна до Realm
  expect(a.shell.screen).toBe('realm');
  await a.res.load(realmWideFiles());
  await a.realmReady();
  a.input({ kind: 'move', x: cx + 760, y: 300 }); a.tick(0); // число: курсор в стороне от окон (как съёмка эталона)
  return a;
}
const snap = (a: AppSession, v: RealmFill): Frame => { a.realmFill = v; const f = a.render(); return { width: f.width, height: f.height, px: f.px.slice() }; };
/** Строки [y0, y1) столбцов [x0, x1) кадра. */
const region = (f: Frame, x0: number, x1: number, y0: number, y1: number): string => { const o: number[] = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) o.push(f.px[y * f.width + x]); return o.join(','); };
const lit = (f: Frame, x0: number, x1: number): number => { let n = 0; for (let y = 0; y < f.height; y++) for (let x = x0; x < x1; x++) if (f.px[y * f.width + x]) n++; return n; };

/** Картинка с окнами: широкий кадр и кадр с чёрными полями — та же середина (окна, карта; без краёв картинки — там широкий
 *  фон: углы и края без виньетки) и, в широком, камень боков — тот же, что без окон. */
function same(a: AppSession, W: number, what: string, sides0: string): void {
  const cx = centerShift(W);
  const w = snap(a, 'wide'), b = snap(a, 'black');
  a.realmFill = 'wide';
  expect(region(w, cx + 90, cx + 710, 30, 570), `${what}: середина`).toBe(region(b, cx + 90, cx + 710, 30, 570)); // число: карта без краёв (strip 86 + запас)
  expect(region(w, 0, cx - 30, 40, 560) + region(w, W - cx + 30, W, 40, 560), `${what}: бока`).toBe(sides0); // число: камень боков без шва
  expect(lit(b, 0, cx), `${what}: black — поля чёрные`).toBe(0);
}

describe('окна Realm в широком Realm', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 / 1920×1080 и 2560×1080
    it(`W ${W}: Settings, Diplomacy, режимы Info и Storage, Storage Limit, окно выхода — те же, что у black; Province Info — бока камнем (этап 60)`, async () => {
      const a = await wideRealm(W), cx = centerShift(W);
      const f0 = snap(a, 'wide');
      const sides0 = region(f0, 0, cx - 30, 40, 560) + region(f0, W - cx + 30, W, 40, 560); // число: см. same
      same(a, W, 'Realm', sides0);
      const rp = () => a.shell.realmPanels!;
      await key(a, 'o'); expect(rp().settings).toBeTruthy(); same(a, W, 'Settings', sides0);
      await click(a, { x: cx + 395, y: 481 }); expect(rp().settings).toBeFalsy(); // число: Ok Settings (картинка) — как съёмка hotkeys-s2-days
      await key(a, 'd'); expect(rp().diplomacy).toBeTruthy(); same(a, W, 'Diplomacy', sides0);
      await click(a, { x: cx + 398, y: 462 }); expect(rp().diplomacy).toBeFalsy(); // число: Close Diplomacy
      await key(a, 'i'); expect(rp().mode).not.toBe(0);
      a.input({ kind: 'move', x: cx + 421, y: 352 }); a.tick(0); same(a, W, 'режим Info', sides0); // число: своя провинция 25
      await click(a, { x: cx + 421, y: 352 }); expect(rp().info).toBe(25); // число: то же
      a.input({ kind: 'move', x: cx + 760, y: 300 }); a.tick(0); // число: курсор в стороне
      const info = snap(a, 'wide');
      // этап 60: бока Province Info — тот же камень, что у Realm (строки между углами рамки карты f1 и d1 Realm); black — чёрные
      expect(region(info, 0, cx - 30, 120, 515) + region(info, W - cx + 30, W, 120, 515), 'Province Info — бока камнем Realm').toBe(region(f0, 0, cx - 30, 120, 515) + region(f0, W - cx + 30, W, 120, 515)); // число: строки без углов рамки (f1 — до ~110, d1 — с 521)
      expect(a.pointerFullWidth()).toBe(false);
      const infoBlack = snap(a, 'black');
      expect(lit(infoBlack, 0, cx) + lit(infoBlack, W - cx, W), 'Province Info, black — поля чёрные').toBe(0);
      expect(region(info, cx, cx + 800, 0, 600)).toBe(region(infoBlack, cx, cx + 800, 0, 600)); // число: картинка 800×600 — как есть
      a.realmFill = 'wide';
      await click(a, { x: cx + 700, y: 14 }); expect(rp().info).toBeNull(); // число: OK Province Info (её полоса — картинка по центру)
      expect(a.pointerFullWidth()).toBe(true);
      await key(a, 'p');
      a.input({ kind: 'move', x: cx + 421, y: 352 }); a.tick(0); same(a, W, 'режим Storage', sides0); // число: то же
      await click(a, { x: cx + 421, y: 352 }); expect(rp().storage).toBeTruthy(); // число: то же
      a.input({ kind: 'move', x: cx + 760, y: 300 }); a.tick(0); same(a, W, 'Storage Limit', sides0); // число: то же
      await click(a, { x: cx + 408, y: 462 }); expect(rp().storage).toBeFalsy(); // число: Ok Storage Limit
      await key(a, 'Escape'); expect(rp().exit).toBe(true);
      same(a, W, 'окно выхода', sides0);
    }, 60_000); // число: мс
  }
});

describe('подсказки полосы по перенесённым кнопкам и кувшинам', () => {
  it('строка нижней полосы под кнопкой и кувшином в широком Realm — та же, что под ними в картинке (black)', async () => {
    const W = 1422, a = await wideRealm(W), cx = centerShift(W), dx = W - 800; // число: W окна 2560×1080; картинка 800
    const TEXT = [150, 630] as const; // число: окно текста полосы (view/province/msgbar.ts: gomb + 0x96 … 0x96 + 0x1e0)
    for (const [x, y, what] of [[0x85 + 11, 14, 'Settings'], [0x29a + 10, 12, 'кувшин'], [560, 14, 'казна']] as const) { // число: кнопка, кувшин (MANA_JUG.x), казна
      const at = x < REALM_FILL.wide.top.cut ? x : x + dx;
      a.realmFill = 'wide'; a.input({ kind: 'move', x: at, y }); for (let i = 0; i < 30; i++) a.tick(0); // число: тактов на подсказку
      const w = snap(a, 'wide');
      a.realmFill = 'black'; a.input({ kind: 'move', x: x + cx, y }); for (let i = 0; i < 30; i++) a.tick(0); // число: то же
      const b = snap(a, 'black');
      const tw = region(w, TEXT[0], TEXT[1], 576, 600), tb = region(b, TEXT[0] + cx, TEXT[1] + cx, 576, 600); // число: строки полосы
      expect(tw, what).toBe(tb);
      expect(new Set(tw.split(',')).size, `${what}: строка есть`).toBeGreaterThan(20); // число: текст, а не ровная полоса
    }
  }, 60_000); // число: мс
});

describe('переходы провинция ↔ Realm в широком Realm', () => {
  for (const W of [1066, 1422]) { // число: см. выше
    it(`W ${W}: вход правым щелчком — точка игры = сырая точка окна, камера не едет сама; Escape — обратно, точка — по центру`, async () => {
      const a = await wideRealm(W), cx = centerShift(W);
      expect(a.pointerFullWidth()).toBe(true);
      await click(a, { x: cx + 421, y: 352 }, 2); // число: своя провинция 25
      for (let i = 0; i < 20 && !a.shell.prov; i++) await tick(a); // число: тактов на вход
      expect(a.shell.screen).toBe('game');
      expect(a.shell.pointer).toEqual({ x: cx + 421, y: 352 }); // число: слой province — точка окна как есть
      expect(a.pointerFullWidth()).toBe(true);
      const v0 = { ...a.shell.prov!.view };
      for (let i = 0; i < 40; i++) a.tick(16_000); // число: тактов, мкс
      expect(a.shell.prov!.view).toEqual(v0); // у края не прокручивается: курсор посередине
      // у правого края окна — прокрутка только у W − 1 (как этап 53), не у 799
      a.input({ kind: 'move', x: W - 1, y: 300 }); for (let i = 0; i < 20; i++) a.tick(16_000); // число: край окна; такты, мкс
      expect(a.shell.prov!.view.x).toBeGreaterThan(v0.x);
      a.input({ kind: 'move', x: cx + 400, y: 300 }); a.tick(0); // число: середина
      await key(a, 'Escape');
      for (let i = 0; i < 20 && a.shell.screen !== 'realm'; i++) await tick(a); // число: тактов на выход
      expect(a.shell.screen).toBe('realm');
      expect(a.shell.pointer).toEqual({ x: 400, y: 300 }); // число: слой center — x − cx
      expect(a.pointerFullWidth()).toBe(true);
      // кнопкой полосы (Exit → окно выхода → No) и снова вход — точка верхней полосы по разрезу
      a.input({ kind: 'move', x: 0x85 + 5, y: 10 }); a.tick(0); // число: кнопка Settings — на месте
      expect(a.shell.pointer).toEqual({ x: 0x85 + 5, y: 10 }); // число: то же
    }, 60_000); // число: мс
  }

  it('прочие экраны слоя center — курсор и захват только по картинке; black — тоже', async () => {
    const m = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    m.resize(1422); m.realmFill = 'wide'; // число: W окна 2560×1080
    expect(m.pointerFullWidth()).toBe(false); // меню
    const a = await wideRealm(1066); // число: W
    a.realmFill = 'black';
    expect(a.pointerFullWidth()).toBe(false);
  });
});
