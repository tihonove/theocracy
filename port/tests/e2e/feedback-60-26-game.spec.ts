// Этап 60, замечание 26: ползунок времени Realm (cVOTime) тянут мышью — звука нет, как у эталона ✅ (f60-26-slider-1/-2:
// перетаскивание бегунка — ни одной строки slider3; stages/60-feedback-11/out/research.md, раздел 26).
// Оба режима страницы: /play.html?classic и /play.html?web (сервер проекта dev — VITE_PLAY_MODE=classic, веб-режим задаётся
// адресом явно, как scroll-web-game.spec.ts). Путь: Prophecy → Ok → Escape (Realm) → бегунок вправо и обратно → журнал
// звуков страницы (__theo.soundLog) без slider3 и без запусков; контроль журнала — Pause дважды (отпустить, нажать: button1).
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';
import { SLIDER } from '../../src/view/index.ts';

const WEB_WINDOW = { width: 1920, height: 1080 }; // число: окно веб-режима (как feedback-47-web-game.spec.ts)
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm (картинка 800×600)
const KNOB = { x: SLIDER.x + 10, y: SLIDER.y + 15 }; // число: на бегунке при малой шкале (sliderhez 21×30 у левого края дорожки)
const RIGHT_DX = 90; // число: протащить вправо, px картинки (дорожка 104, бегунок 21)

const soundLog = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog());
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { shell: { screen: string; sliderDrag?: number | null }; game: { state: { save: { game: { realm: { msPerDay: number } } } } } } }).theo;
  return { screen: t.shell.screen, drag: t.shell.sliderDrag ?? null, msPerDay: t.game.state.save.game.realm.msPerDay };
});

/** Левый край бегунка (x картинки) по значению шкалы страницы: knobX (cVOSlider::Notify, +0x90 = 1) — 16-битная доля значения
 *  1…100 на ход (дорожка − бегунок; ширины картинок — у ресурсов страницы). */
async function knobLeft(page: Page): Promise<number> {
  const { scale, track, knob } = await page.evaluate(([ti, ki]) => {
    const t = (window as never as { theo: { realmView(): { scale: number } | null; res: { image(p: string): { width: number } } } }).theo;
    return { scale: t.realmView()!.scale, track: t.res.image(ti).width, knob: t.res.image(ki).width };
  }, [SLIDER.img, SLIDER.knob] as const);
  const frac = Math.floor(((scale - SLIDER.min) * 0xffff) / (SLIDER.max - SLIDER.min)) & 0xffff; // число: 16-битная доля
  return SLIDER.x + Math.floor((frac * (track - knob)) / 0xffff); // число: то же
}

/** Точка картинки 800×600 вне Realm (меню) — по центру кадра W×600 → точка страницы. */
async function menuPoint(page: Page, x: number, y: number): Promise<Pt> {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  return { x: b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: картинка 800, высота 600
}
async function clickPage(page: Page, p: Pt): Promise<void> {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
const realmPage = async (page: Page, x: number, y: number) => framePoint(page, await realmPoint(page, x, y));

async function toRealm(page: Page, url: string, mode: 'classic' | 'web'): Promise<void> {
  await page.goto(url);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', mode);
  await clickPage(page, await menuPoint(page, 60, 261)); // Prophecy
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter'); // Ok заставки → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await page.waitForTimeout(2000); // число: мс — звуки входа (кнопка вида ×2) успевают в журнал
  await page.keyboard.press('Escape'); // → Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await quiet(page);
}

/** Журнал звуков утих: 1 с без новых строк (звуки перехода в Realm записаны до перетаскивания). */
async function quiet(page: Page): Promise<void> {
  let n = -1;
  await expect.poll(async () => { const m = (await soundLog(page)).length, same = m === n; n = m; return same; },
    { timeout: 30_000, intervals: [1000] }).toBe(true); // число: мс
}

async function dragSliderSilent(page: Page): Promise<void> {
  const a = await realmPage(page, KNOB.x, KNOB.y), b = await realmPage(page, KNOB.x + RIGHT_DX, KNOB.y);
  const before = (await soundLog(page)).length;
  const ms0 = (await look(page)).msPerDay;
  const k0 = await knobLeft(page);
  expect(KNOB.x - k0).toBeGreaterThanOrEqual(0); // KNOB — на бегунке (шкала новой партии мала: бегунок у левого края)
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(150); // число: мс
  expect((await look(page)).drag).not.toBeNull(); // тянут шкалу времени
  await page.mouse.move(b.x, b.y, { steps: 20 }); await page.waitForTimeout(500); // число: шагов мыши, мс
  const mid = await look(page);
  expect(mid.drag).toBe(KNOB.x - k0); // этап 82: точка взятия — от левого края бегунка, где он стоял при нажатии
  expect(mid.msPerDay).toBeLessThan(ms0); // время пошло быстрее
  expect(mid.msPerDay).toBe(10); // число: за правый край — шкала 100, ⌊1000/100⌋
  await page.mouse.move(a.x, a.y, { steps: 20 }); await page.waitForTimeout(300); // число: то же
  await page.mouse.up(); await page.waitForTimeout(300); // число: мс
  expect((await look(page)).drag).toBeNull();
  const fresh = (await soundLog(page)).slice(before);
  expect(fresh.filter(l => /slider3/.test(l))).toEqual([]);
  expect(fresh.filter(l => / ev=(play|loop) srv=0 /.test(l))).toEqual([]); // сервер интерфейса молчит
  // контроль: журнал жив — Pause отпустить (без звука), нажать (button1 сервера интерфейса)
  const p = await realmPage(page, PAUSE.x, PAUSE.y);
  await clickPage(page, p); await clickPage(page, p);
  await expect.poll(async () => (await soundLog(page)).slice(before).filter(l => / ev=play srv=0 .*button1\.wav/.test(l)).length, { timeout: 10_000 }).toBeGreaterThan(0);
}

test('классика (/play.html?classic): ползунок времени Realm тянут — без звука', async ({ page }) => {
  await toRealm(page, '/play.html?classic', 'classic');
  await dragSliderSilent(page);
});

test('веб (/play.html?web): ползунок времени Realm тянут — без звука', async ({ page }) => {
  await page.setViewportSize(WEB_WINDOW);
  await toRealm(page, '/play.html?web', 'web');
  await dragSliderSilent(page);
});
