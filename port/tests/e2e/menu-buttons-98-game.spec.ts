// Этап 98: кнопка Help стартового меню — путь человека на /play.html, классика и веб-режим. Меню → щелчок Help → справка
// (оглавление) → GAMEPLAY → Hotkeys → Escape → меню; Shift+H → справка → Exit → меню; затем Prophecy работает как раньше.
// Веб-режим: Help не серый (красные пиксели в его прямоугольнике). Крючок theo — только чтение.
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const HELP = { x: 43, y: 430 }, GAMEPLAY = { x: 197, y: 95 }, HOTKEYS = { x: 135, y: 295 }, EXIT = { x: 577, y: 500 }; // число: места на кадрах эталона (oracle98.py)
const HELP_RECT = { x: 20, y: 420, w: 47, h: 20 }; // число: пункт Help (menu.cfg + menu.mft)

async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
type Help = { page: string | null; sub: string | null } | null;
const see = (page: Page) => page.evaluate(r => {
  const t = (window as never as { theo: { help: Help; shell: { screen: string }; game: unknown; render(): { width: number; px: Uint16Array } } }).theo;
  const f = t.render(), cx = (f.width - 800) / 2; let red = 0; // число: картинка 800 по центру
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const v = f.px[y * f.width + x + cx]!; const R = v >> 11, G = v >> 5 & 63, B = v & 31; if (R > 12 && R * 2 > G + 4 && R > B + 6) red++; } // число: RGB565, «красный» — шрифт меню
  return { help: t.help && { page: t.help.page, sub: t.help.sub }, screen: t.shell.screen, game: !!t.game, fw: f.width, corner: f.px[0], red };
}, HELP_RECT);

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: меню → Help → Hotkeys → Escape; Shift+H → Exit; Prophecy`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    const menu = await see(page);
    expect(menu.red, 'Help нарисован красным, не серым').toBeGreaterThan(20); // число: пикселей букв

    await clickPic(page, HELP.x, HELP.y);
    await expect.poll(async () => (await see(page)).help).toMatchObject({ page: null, sub: null });
    const open = await see(page);
    expect([open.screen, open.game, open.corner]).toEqual(['menu', false, 0]);
    if (web) expect(open.fw).toBeGreaterThan(800); else expect(open.fw).toBe(800); // число: кадр оригинала
    await clickPic(page, GAMEPLAY.x, GAMEPLAY.y);
    await expect.poll(async () => (await see(page)).help?.sub).toMatch(/gameplay/);
    await clickPic(page, HOTKEYS.x, HOTKEYS.y);
    await expect.poll(async () => (await see(page)).help?.page).toMatch(/hotkeys\.cfg$/);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await see(page)).help).toBeNull();
    expect((await see(page)).screen).toBe('menu');

    await page.keyboard.press('h');
    await page.waitForTimeout(500); // число: мс
    expect((await see(page)).help, 'h без Shift — ничего').toBeNull();
    await page.keyboard.press('Shift+H');
    await expect.poll(async () => (await see(page)).help).toMatchObject({ page: null });
    await clickPic(page, EXIT.x, EXIT.y);
    await expect.poll(async () => (await see(page)).help).toBeNull();
    expect((await see(page)).screen).toBe('menu');

    await clickPic(page, 60, 261); // число: Prophecy
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    expect(errors).toEqual([]);
  });
}
