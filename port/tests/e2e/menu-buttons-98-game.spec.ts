// Этап 98: нижние кнопки стартового меню — путь человека на /play.html, классика и веб-режим. Меню → щелчок Help → справка
// (оглавление) → GAMEPLAY → Hotkeys → Escape → меню; Shift+H → справка → Exit → меню; затем Prophecy работает как раньше.
// Credits → титры: Space и левый щелчок листают, Escape / правый щелчок / Space на 9-й — меню; вход заново — с первой картинки.
// Intro → ролик intro средствами браузера (<video>; ролик — синтетика tests/e2e/fixtures/video61, не данные игры, через крючок
// window.__theoVideoLibrary, как video61-game): щелчок и Space не пропускают, Escape — меню и снова дорожка 3; ролика нет — сразу меню,
// музыка не тронута. Веб-режим: Help, Credits, Intro не серые (красные пиксели в прямоугольнике пункта). Крючки theo / __theo — только чтение.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const HELP = { x: 43, y: 430 }, GAMEPLAY = { x: 197, y: 95 }, HOTKEYS = { x: 135, y: 295 }, EXIT = { x: 577, y: 500 }; // число: места на кадрах эталона (oracle98.py)
const HELP_RECT = { x: 20, y: 420, w: 47, h: 20 }; // число: пункт Help (menu.cfg + menu.mft)
const CREDITS = { x: 50, y: 460 }, PIC = { x: 400, y: 300 }; // число: oracle98.py

async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
type Help = { page: string | null; sub: string | null } | null;
const see = (page: Page, rect: { x: number; y: number; w: number; h: number } = HELP_RECT) => page.evaluate(r => {
  const t = (window as never as { theo: { help: Help; credits: { index: number } | null; shell: { screen: string }; game: unknown; render(): { width: number; px: Uint16Array } } }).theo;
  const f = t.render(), cx = (f.width - 800) / 2; let red = 0; // число: картинка 800 по центру
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const v = f.px[y * f.width + x + cx]!; const R = v >> 11, G = v >> 5 & 63, B = v & 31; if (R > 12 && R * 2 > G + 4 && R > B + 6) red++; } // число: RGB565, «красный» — шрифт меню
  return { help: t.help && { page: t.help.page, sub: t.help.sub }, credits: t.credits?.index ?? -1, screen: t.shell.screen, game: !!t.game, fw: f.width, corner: f.px[0], red };
}, rect);
const credits = async (page: Page) => (await see(page)).credits;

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

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: меню → Credits → листание → Escape; правый щелчок; 9 картинок → меню`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    expect((await see(page, { x: 20, y: 450, w: 60, h: 20 })).red, 'Credits нарисован красным, не серым').toBeGreaterThan(20); // число: пункт Credits; пикселей букв

    await clickPic(page, CREDITS.x, CREDITS.y);
    await expect.poll(() => credits(page)).toBe(0);
    const open = await see(page);
    expect([open.screen, open.game, open.corner]).toEqual(['menu', false, 0]);
    if (web) expect(open.fw).toBeGreaterThan(800); else expect(open.fw).toBe(800); // число: кадр оригинала
    await page.keyboard.press('Space');
    await expect.poll(() => credits(page)).toBe(1);
    await clickPic(page, PIC.x, PIC.y);
    await expect.poll(() => credits(page)).toBe(2);
    await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); // число: мс
    expect(await credits(page), 'Return, → — ничего').toBe(2);
    await page.keyboard.press('Escape');
    await expect.poll(() => credits(page)).toBe(-1);
    expect((await see(page)).screen).toBe('menu');

    await clickPic(page, CREDITS.x, CREDITS.y);
    await expect.poll(() => credits(page), 'вход заново — с первой картинки').toBe(0);
    const c = page.locator('#screen'), b = (await c.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
    await expect.poll(() => credits(page)).toBe(-1);

    await clickPic(page, CREDITS.x, CREDITS.y);
    await expect.poll(() => credits(page)).toBe(0);
    for (let i = 1; i < 9; i++) { await page.keyboard.press('Space'); await expect.poll(() => credits(page)).toBe(i); } // число: 9 картинок
    await page.keyboard.press('Space');
    await expect.poll(() => credits(page)).toBe(-1);
    expect((await see(page)).screen).toBe('menu');

    await clickPic(page, 60, 261); // число: Prophecy
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    expect(errors).toEqual([]);
  });
}

const CLIP = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61/clip608.webm'); // синтетика этапа 61 (testsrc 608×300, 3 с)
const INTRO = { x: 43, y: 490 }; // число: oracle98.py
type V = { now: string | null; name: string | null; phase: string; t: number; outcomes: { name: string; outcome: string }[] } | null;
const vinfo = (page: Page): Promise<V> => page.evaluate(() => (window as never as { __theo?: { video(): V } }).__theo?.video() ?? null);
const music = (page: Page) => page.evaluate(() => { const t = (window as never as { __theo: { music(): { mode: number }; musicLog(): string[] } }).__theo; return { mode: t.music().mode, plays3: t.musicLog().filter(l => / ev=play t0=3 /.test(l)).length }; });

/** Библиотека роликов страницы: только intro (или ничего). */
async function withIntro(page: Page, has: boolean): Promise<void> {
  await page.route('**/__v98/*.webm', route => (has && /\/intro\.webm/.test(route.request().url())
    ? route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(CLIP) }) : route.fulfill({ status: 404, body: '' })));
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (name: string) => { const r = await fetch(`/__v98/${name}.webm`); return r.ok ? r.blob() : undefined; },
    };
  });
}

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: меню → Intro → ролик (щелчок, Space — не пропуск) → Escape → меню, дорожка 3`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await withIntro(page, true);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    // старт страницы: intro — третий стартовый ролик (ubi_logo, logo нет — пропуск молча); Escape — меню
    await expect.poll(async () => (await vinfo(page))?.phase, { timeout: 30_000 }).toBe('playing');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))?.phase).toBe('idle');
    await ready(page, 'menu');
    expect((await see(page, { x: 20, y: 480, w: 50, h: 20 })).red, 'Intro нарисован красным, не серым').toBeGreaterThan(20); // число: пункт Intro; пикселей букв
    await expect.poll(async () => (await music(page)).mode).toBe(0); // число: режим меню
    const m0 = await music(page);

    await clickPic(page, INTRO.x, INTRO.y);
    await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === 'intro' && v.t > 0.1; }, { timeout: 30_000 }).toBe(true);
    expect((await music(page)).mode, 'ролик найден — CD стоп').toBe(4); // число: режим «стоп»
    const c = page.locator('#screen'), b = (await c.boundingBox())!;
    await page.mouse.click(b.x + b.width / 3, b.y + b.height / 3); await page.keyboard.press('Space'); await page.keyboard.press('Enter');
    await page.waitForTimeout(300); // число: мс
    expect([(await vinfo(page))!.name, (await vinfo(page))!.outcomes.filter(o => o.name === 'intro').length], 'щелчок, Space, Enter — ролик идёт').toEqual(['intro', 1]);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
    await page.waitForTimeout(500); // число: мс — второго Intro от щелчка во время ролика нет
    const v = (await vinfo(page))!;
    expect([v.now, v.outcomes.map(o => `${o.name}:${o.outcome}`).slice(-2)]).toEqual([null, ['intro:skipped', 'intro:skipped']]);
    expect((await see(page)).screen).toBe('menu');
    await expect.poll(async () => (await music(page)).mode).toBe(0);
    expect((await music(page)).plays3, 'меню снова включило дорожку 3').toBeGreaterThan(m0.plays3);

    await clickPic(page, 60, 261); // число: Prophecy — меню живо
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    expect(errors).toEqual([]);
  });

  test(`${web ? 'веб-режим' : 'классика'}: Intro без ролика у пользователя — сразу меню, музыка не тронута`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (web) await page.setViewportSize(WEB);
    await withIntro(page, false);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await expect.poll(async () => (await music(page)).mode).toBe(0); // число: режим меню
    const m0 = await music(page);
    await clickPic(page, INTRO.x, INTRO.y);
    await page.waitForTimeout(500); // число: мс
    const v = await vinfo(page);
    expect([v?.now ?? null, v?.phase ?? 'idle']).toEqual([null, 'idle']);
    expect(await music(page)).toEqual(m0);
    expect((await see(page)).screen).toBe('menu');
    await clickPic(page, 60, 261); // число: Prophecy
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
    expect(errors).toEqual([]);
  });
}
