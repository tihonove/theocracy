// Этап 97, критерий 5: туториал — путь человека на /play.html, классика и веб-режим. Меню → Tutorials → экран выбора (урок 1) →
// Start → ролик урока 1 с субтитрами (полоса над <video> — по его времени, место — экран ролика 640×480) → первые субтитры →
// Escape → экран выбора (урок 1) → Exit → меню. Второй прогон: ролика нет — экран выбора с подписью. Ролик — синтетика
// (tests/e2e/fixtures/tutorial97/clip352.webm: testsrc 352×240 8 с, VP8; не данные игры) через крючок window.__theoVideoLibrary;
// субтитры — из файлов игры (дев-сервер). Крючки theo / __theo — только чтение.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const CLIP = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/tutorial97/clip352.webm');
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const START = { x: 587, y: 564 }, EXIT = { x: 202, y: 564 }, LESSON3 = { x: 169, y: 227 }; // число: oracle97.py
type Rect = { x: number; y: number; w: number; h: number };
type V = { now: string | null; t: number; phase: string; name: string | null; video: Rect | null; layer: Rect | null; subtitle?: string | null; subtitles?: Rect | null } | null;

async function withVideos(page: Page, have: string[]): Promise<void> {
  await page.route('**/__t97/*.webm', route => {
    const name = /__t97\/([a-z_0-9]+)\.webm/.exec(route.request().url())![1]!;
    return have.includes(name) ? route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(CLIP) }) : route.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (name: string) => { const r = await fetch(`/__t97/${name}.webm`); return r.ok ? r.blob() : undefined; },
    };
  });
}
async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
const see = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { tutorial: { lesson: number; missing: number | null } | null; shell: { screen: string }; lay: { menu: { buttons: { id: string; rect: Rect }[] } } } }).theo;
  const v = (window as never as { __theo: { video(): V } }).__theo.video();
  const r = t.lay.menu.buttons.find(b => b.id === 'tutorial')!.rect;
  return { tutorial: t.tutorial && { lesson: t.tutorial.lesson, missing: t.tutorial.missing }, screen: t.shell.screen, video: v, menuTut: { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) } };
});

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: меню → Tutorials → урок 1 → субтитры → Escape → экран выбора → Exit → меню`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await withVideos(page, ['tutorial1']);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    const m = (await see(page)).menuTut;
    await clickPic(page, m.x, m.y);
    await expect.poll(async () => (await see(page)).tutorial).toEqual({ lesson: 0, missing: null });
    await clickPic(page, START.x, START.y);
    await expect.poll(async () => { const v = (await see(page)).video; return v?.phase === 'playing' && v.name === 'tutorial1' && v.t > 0.2 ? 'ok' : JSON.stringify(v); }, { timeout: 30_000 }).toBe('ok'); // число: с
    // первые субтитры: урок 1 — текст уже на 2,5-й секунде (кадр эталона B1-025)
    await expect.poll(async () => (await see(page)).video?.subtitle ?? null, { timeout: 15_000 }).not.toBeNull();
    const v = (await see(page)).video!;
    // место: ролик — по центру экрана ролика, полоса — его низ (0, 420, 640, 60); ширины — в доле 352 : 640
    const s = v.subtitles!, vid = v.video!;
    expect(Math.abs(s.w / vid.w - 640 / 352)).toBeLessThan(0.02); // число: экран ролика 640, ролик 352
    expect(Math.abs((s.x + s.w / 2) - (vid.x + vid.w / 2))).toBeLessThan(1.5); // число: по центру
    expect(Math.abs((s.y - vid.y) / vid.h - 300 / 240)).toBeLessThan(0.02); // число: полоса на 420, ролик на 120 высотой 240
    if (web) expect(s.w).toBeGreaterThan(640); else { const c = (await page.locator('#screen').boundingBox())!; expect(Math.abs(s.w - 640 * c.width / 800)).toBeLessThan(1.5); } // число: классика — 1:1 пикселям кадра
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await see(page)).video?.now ?? null).toBeNull();
    await expect.poll(async () => (await see(page)).tutorial).toEqual({ lesson: 0, missing: null });
    await clickPic(page, EXIT.x, EXIT.y);
    await expect.poll(async () => (await see(page)).tutorial).toBeNull();
    expect((await see(page)).screen).toBe('menu');
    expect(errors).toEqual([]);
  });

  test(`${web ? 'веб-режим' : 'классика'}: ролика урока нет — экран выбора заново с подписью, без ролика`, async ({ page }) => {
    if (web) await page.setViewportSize(WEB);
    await withVideos(page, []);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    const m = (await see(page)).menuTut;
    await clickPic(page, m.x, m.y);
    await expect.poll(async () => (await see(page)).tutorial).toEqual({ lesson: 0, missing: null });
    await clickPic(page, LESSON3.x, LESSON3.y);
    await clickPic(page, START.x, START.y);
    await expect.poll(async () => (await see(page)).tutorial).toEqual({ lesson: 0, missing: 2 });
    expect((await see(page)).video?.now ?? null).toBeNull();
  });
}
