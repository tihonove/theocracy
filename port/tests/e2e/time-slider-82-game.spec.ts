// Этап 82, замечание 51 (stages/82-feedback-19/out/research.md): шкала времени Realm (cVOTime). Путь человека на /play.html,
// классика и веб-режим: Prophecy → Ok → Escape (Realm) → клавиша b (шкала 1, бегунок у левого края) → щелчок по дорожке справа
// — ничего (у оригинала cVOSlider ввода не берёт); бегунок взять за левый край и вести на 38 пикс. — шкала 46 (21 мс/сутки);
// взять за правый край и вести на +2 — 47, за левый упор — 1, к месту 22 — 27. Значения — по крючку theo (только чтение),
// снимки полосы — в выходы теста.
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { SLIDER } from '../../src/view/index.ts';

const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const Y = SLIDER.y + 15; // число: середина высоты дорожки

type Theo = { theo: { shell: { screen: string; sliderDrag?: number | null }; realmView(): { scale: number } | null;
  game: { state: { save: { game: { realm: { msPerDay: number } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as Theo).theo;
  return { drag: t.shell.sliderDrag ?? null, scale: t.realmView()?.scale ?? -1, ms: t.game.state.save.game.realm.msPerDay };
});
async function menuPoint(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(e => (e as HTMLCanvasElement).width);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}
async function clickPage(page: Page, p: { x: number; y: number }) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
const bar = async (page: Page, x: number) => framePoint(page, await realmPoint(page, x, Y));

async function toRealm(page: Page, web: boolean) {
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await clickPage(page, await menuPoint(page, 60, 261)); // Prophecy
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter'); // Ok заставки → провинция 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await page.waitForTimeout(1000); // число: мс
  await page.keyboard.press('Escape'); // → Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}

/** Взять в точке x картинки, провести по xs (указатель ниже полосы — строка не важна), значения после каждого шага; отпустить в последней. */
async function drag(page: Page, x: number, xs: number[]): Promise<{ grab: number | null; scales: number[] }> {
  const a = await bar(page, x);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(150); // число: мс
  const grab = (await look(page)).drag, scales: number[] = [];
  for (const t of xs) {
    const p = await bar(page, t);
    await page.mouse.move(p.x, p.y + 60, { steps: 4 }); await page.waitForTimeout(200); // число: пикс. страницы ниже, шагов, мс
    scales.push((await look(page)).scale);
  }
  const e = await bar(page, xs.at(-1)!);
  await page.mouse.move(e.x, e.y); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
  return { grab, scales };
}

for (const web of [false, true]) {
  test(`${web ? 'веб' : 'классика'}: шкала времени Realm — дорожка ничего, бегунок за точку нажатия`, async ({ page }, info) => {
    await toRealm(page, web);
    await page.keyboard.press('b'); await page.waitForTimeout(300); // число: мс — шкала 1
    await expect.poll(async () => (await look(page)).scale).toBe(1);
    // дорожка справа от бегунка: щелчок и нажать-вести — ничего
    await clickPage(page, await bar(page, SLIDER.x + 100));
    const t = await drag(page, SLIDER.x + 90, [SLIDER.x + 40]);
    expect(t.grab).toBeNull();
    expect(await look(page)).toEqual({ drag: null, scale: 1, ms: 1000 });
    // за левый край (бегунок в 298): +1, +2, +5, +10, +38, упор справа, упор слева, +38
    const L = await drag(page, SLIDER.x, [1, 2, 5, 10, 38, 200, -100, 38].map(d => SLIDER.x + d));
    expect(L.grab).toBe(0);
    expect(L.scales).toEqual([2, 3, 6, 12, 46, 100, 1, 46]);
    expect(await look(page)).toEqual({ drag: null, scale: 46, ms: 21 });
    await page.locator('#screen').screenshot({ path: info.outputPath('after-left.png') });
    // за правый край (бегунок значения 46 — в 298 + 37): +1, +2, упор слева, к месту 22
    const r = SLIDER.x + 37 + 20;
    const R = await drag(page, r, [r + 1, r + 2, r - 60, SLIDER.x + 22 + 20]);
    expect(R.grab).toBe(20);
    expect(R.scales).toEqual([46, 47, 1, 27]);
    expect(await look(page)).toEqual({ drag: null, scale: 27, ms: 37 });
    await page.locator('#screen').screenshot({ path: info.outputPath('after-right.png') });
  });
}
