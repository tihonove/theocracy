// Этап 61: настоящие ролики на странице игры (долго — имя *-perf: только playwright.video61p.config.ts, в общий e2e не входит).
// Дев-сервер раздаёт ролики из VIDEO_DIR (по умолчанию ~/workspace/theocracy/raw/video; плагин платформы /video/), страница с
// `?videos` берёт их в библиотеку платформы и перекодирует фоном (порядок показа). Пока стартовые ролики не готовы, страница
// их пропускает; готовы — после перезагрузки они идут в <video>: ubi_logo 480×360, logo 608×300, Escape — пропуск по одному;
// Prophecy → josda → заставка. Нет файлов — тест пропускается.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const DIR = process.env.VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');
const NEED = ['ubi_logo', 'logo', 'intro', 'josda'];
type V = { now: string | null; known: string[]; t: number; name: string | null; phase: string; size: { w: number; h: number } | null; outcomes: { name: string; outcome: string }[] } | null;
const vinfo = (page: Page): Promise<V> => page.evaluate(() => (window as never as { __theo?: { video(): V } }).__theo?.video() ?? null);

test.skip(!NEED.every(n => existsSync(join(DIR, `${n}.mpg`))), `нет роликов в ${DIR}`);

test('настоящие ролики: перекодированы фоном → старт ubi_logo → logo → intro, josda; Escape пропускает по одному', async ({ page }) => {
  test.setTimeout(900_000);
  // ждём, пока библиотека перекодирует стартовые ролики и josda: страница при старте спрашивает, какие готовы
  const deadline = Date.now() + 780_000; // число: 13 мин
  let v: V = null;
  for (;;) {
    await page.goto('/play.html?classic&videos');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 120_000 });
    v = await vinfo(page);
    if (v && NEED.every(n => v!.known.includes(n)) && v.now === 'ubi_logo') break;
    expect(Date.now() < deadline, 'стартовые ролики не перекодировались вовремя').toBe(true);
    await page.waitForTimeout(20_000); // число: мс между попытками
  }
  await expect.poll(async () => { const x = await vinfo(page); return x?.phase === 'playing' && x.t > 0.2 ? x.size : null; }, { timeout: 60_000 }).toEqual({ w: 480, h: 360 });
  await page.keyboard.press('Escape');
  await expect.poll(async () => { const x = await vinfo(page); return x?.phase === 'playing' && x.name === 'logo' && x.t > 0.2 ? x.size : null; }, { timeout: 60_000 }).toEqual({ w: 608, h: 300 });
  await page.keyboard.press('Escape');
  await expect.poll(async () => { const x = await vinfo(page); return x?.phase === 'playing' && x.name === 'intro' && x.t > 0.2; }, { timeout: 60_000 }).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))?.phase, { timeout: 60_000 }).toBe('idle');
  expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:skipped', 'logo:skipped', 'intro:skipped']);
  // Prophecy → josda
  const pr = await page.evaluate(() => {
    const r = (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: { x: number; y: number; w: number; h: number } }[] } } } }).theo.lay.menu.buttons.find(b => b.id === 'single')!.rect;
    return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
  });
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (pr.x + 0.5) * b.width / 800, b.y + (pr.y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up();
  await expect.poll(async () => { const x = await vinfo(page); return x?.phase === 'playing' && x.name === 'josda' && x.t > 0.2; }, { timeout: 60_000 }).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))?.phase, { timeout: 60_000 }).toBe('idle');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
});
