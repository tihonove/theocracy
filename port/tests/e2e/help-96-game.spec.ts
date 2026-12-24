// Этап 96, критерий 3: экран справки — путь человека на /play.html, классика и веб-режим. Prophecy → Ok → провинция 25 →
// Shift+F1 → раздел GAMEPLAY → Hotkeys (щелчки по местам пунктов на кадре) → прокрутка клавишей и (веб) колесом → Exit → та же
// провинция, такт за время справки не сдвинулся; Escape в провинции → Realm, Shift+F1 → справка → Escape → Realm (не меню).
// Крючок theo — только чтение.
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, untilFrames } from './helpers/wait.ts';

const HOME = 25, WEB = { width: 1920, height: 1080 }; // число: провинция новой партии; окно веб-режима
const GAMEPLAY = { x: 197, y: 95 }, HOTKEYS = { x: 135, y: 295 }, EXIT = { x: 577, y: 500 }; // число: места на кадрах эталона A02, A05
const TEXT = { x: 280, y: 160, w: 380, h: 310 }; // число: текст страницы на кадре A05
const LETTERS = 475; // число: тёмных пикселей в TEXT на кадре эталона A05 (той же формулой, что ниже; на A02 — 0)

async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
type Help = { page: string | null; sub: string | null; y: number } | null;
const see = (page: Page) => page.evaluate(r => {
  const t = (window as never as { theo: { help: Help; shell: { screen: string; province: number | null }; game: { state: { tick: number } }; render(): { width: number; px: Uint16Array } } }).theo;
  const f = t.render(), cx = (f.width - 800) / 2; let dark = 0; // число: картинка 800 по центру
  const px: number[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const v = f.px[y * f.width + x + cx]!; px.push(v); if ((v >> 11) + (v >> 5 & 63) / 2 + (v & 31) < 12) dark++; } // число: RGB565, «тёмный» — буквы
  let sum = 0; for (const v of px) sum = (sum * 31 + v) >>> 0; // число: хеш области
  return { help: t.help && { page: t.help.page, sub: t.help.sub, y: t.help.y }, screen: t.shell.screen, tick: t.game.state.tick, fw: f.width, corner: f.px[0], dark, sum };
}, TEXT);

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: провинция → Shift+F1 → Hotkeys → назад; Realm → Shift+F1 → назад`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await clickPic(page, 60, 261); // число: Prophecy
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    await page.keyboard.press('Enter');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    await entered(page, HOME); await untilFrames(page, 6); // число: кадров

    await page.keyboard.press('Shift+F1');
    await expect.poll(async () => (await see(page)).help).toMatchObject({ page: null, y: 0 });
    const open = await see(page);
    expect(open.corner).toBe(0);
    if (web) expect(open.fw).toBeGreaterThan(800); else expect(open.fw).toBe(800); // число: кадр оригинала
    await clickPic(page, GAMEPLAY.x, GAMEPLAY.y);
    await expect.poll(async () => (await see(page)).help?.sub).toMatch(/gameplay/);
    await clickPic(page, HOTKEYS.x, HOTKEYS.y);
    await expect.poll(async () => (await see(page)).help?.page).toMatch(/hotkeys\.cfg$/);
    const top = await see(page);
    expect([open.dark, top.dark], 'текст страницы нарисован').toEqual([0, LETTERS]);
    await page.keyboard.press('PageDown');
    await expect.poll(async () => (await see(page)).help?.y).toBe(-301); // число: страница оригинала
    expect((await see(page)).sum).not.toBe(top.sum);
    if (web) { await clickPic(page, 450, 300); await page.mouse.wheel(0, 60); await expect.poll(async () => (await see(page)).help?.y).toBeLessThan(-301); } // число: точка поля; колесо
    expect((await see(page)).tick, 'партия стоит').toBe(open.tick);
    await clickPic(page, EXIT.x, EXIT.y);
    await expect.poll(async () => (await see(page)).help).toBeNull();
    expect((await see(page)).screen).toBe('game');
    await expect.poll(async () => (await see(page)).tick, 'партия пошла дальше').toBeGreaterThan(open.tick);

    await page.keyboard.press('Escape');
    await expect.poll(async () => (await see(page)).screen).toBe('realm');
    await page.waitForTimeout(1000); // число: мс — вход на Realm
    await page.keyboard.press('Shift+F1');
    await expect.poll(async () => (await see(page)).help).toMatchObject({ page: null });
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await see(page)).help).toBeNull();
    expect((await see(page)).screen).toBe('realm');
    expect(errors).toEqual([]);
  });
}
