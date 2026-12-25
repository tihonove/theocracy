// Этап 98: пункт Intro стартового меню с НАСТОЯЩИМ роликом intro.mpg (данные игры; нет файла — пропуск). Долго (имя *-perf:
// только playwright.mb98.config.ts, в общий e2e не входит). Путь человека: дев-сервер раздаёт ролики из VIDEO_DIR
// (по умолчанию ~/workspace/theocracy/raw/video), страница с `?videos` перекодирует их фоном в IndexedDB (под Playwright — только
// с этим параметром, см. stages/61-video/out/how-to-run.md); ждём, пока intro готов; перезагрузка → стартовые заставки
// (ubi_logo → logo → intro) — Escape по одному до меню; щелчок Intro → <video> с intro: 608×300, длина 49,75 с (синтетика —
// 3 с), время идёт и уходит за 3 с; щелчок, Space, Enter не пропускают, второго запуска нет; CD на время ролика — стоп;
// Escape → меню, снова дорожка 3. Классика, затем веб-режим в том же контексте (библиотека уже перекодирована).
// Снимок кадра ролика — ~/workspace/theocracy/work/98-menu-buttons/intro-{classic,web}.png (не в git). Крючки — только чтение.
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers/wait.ts';

const DIR = process.env.VIDEO_DIR ?? join(homedir(), 'workspace/theocracy/raw/video');
const SHOTS = join(homedir(), 'workspace/theocracy/work/98-menu-buttons');
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const INTRO = { x: 43, y: 490 }; // число: oracle98.py
const INTRO_SIZE = { w: 608, h: 300 }, INTRO_S = 49.75; // число: stages/61-video/out/video-manifest.json, platform.md
type V = { now: string | null; known: string[]; t: number; name: string | null; phase: string; size: { w: number; h: number } | null;
  video: { x: number; y: number; w: number; h: number } | null; outcomes: { name: string; outcome: string }[] } | null;
const vinfo = (page: Page): Promise<V> => page.evaluate(() => (window as never as { __theo?: { video(): V } }).__theo?.video() ?? null);
const music = (page: Page) => page.evaluate(() => { const t = (window as never as { __theo: { music(): { mode: number }; musicLog(): string[] } }).__theo; return { mode: t.music().mode, plays3: t.musicLog().filter(l => / ev=play t0=3 /.test(l)).length }; });
const duration = (page: Page) => page.evaluate(() => document.querySelector('video')?.duration ?? null);

async function clickPic(page: Page, x: number, y: number) {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

test.skip(!existsSync(join(DIR, 'intro.mpg')), `нет intro.mpg в ${DIR}`);

test('настоящий intro.mpg: меню → Intro → ролик идёт, щелчок/Space не пропускают → Escape → меню, дорожка 3 (классика, веб)', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  const t0 = Date.now();
  // библиотека перекодирует ролики фоном (порядок показа: ubi_logo, logo, intro, …); страница узнаёт о готовом по сигналу библиотеки
  await page.goto('/play.html?mute&classic&videos');
  await ready(page, 'menu', 120_000);
  await expect.poll(async () => (await vinfo(page))?.known.includes('intro') ?? false, { timeout: 780_000, intervals: [5_000] }).toBe(true); // число: 13 мин; опрос 5 с
  console.log(`[mb98] intro готов в библиотеке за ${((Date.now() - t0) / 1000).toFixed(1)} с`);
  mkdirSync(SHOTS, { recursive: true });

  for (const web of [false, true]) {
    const mode = web ? 'web' : 'classic';
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${mode}&videos`);
    // стартовые заставки: всё готовое из ubi_logo → logo → intro; Escape (отпускание) — пропуск по одному, до меню
    await expect.poll(async () => (await vinfo(page))?.phase, { timeout: 60_000 }).toBe('playing');
    await expect.poll(async () => {
      const v = (await vinfo(page))!;
      if (v.phase === 'playing' && v.t > 0.2) await page.keyboard.press('Escape'); // число: с — ролик пошёл
      return v.phase === 'idle' && v.now === null;
    }, { timeout: 90_000, intervals: [500] }).toBe(true); // число: мс
    const starts = (await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`);
    expect(starts, 'стартовые заставки пропущены Escape').toEqual(['ubi_logo:skipped', 'logo:skipped', 'intro:skipped']);
    await ready(page, 'menu');
    await expect.poll(async () => (await music(page)).mode).toBe(0); // число: режим меню
    const m0 = await music(page);
    const before = (await vinfo(page))!.outcomes.length;

    await clickPic(page, INTRO.x, INTRO.y);
    await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === 'intro' && v.t > 0.5; }, { timeout: 60_000 }).toBe(true);
    expect((await music(page)).mode, 'ролик идёт — CD стоп').toBe(4); // число: режим «стоп»
    const v1 = (await vinfo(page))!;
    expect(v1.size, 'размеры настоящего intro').toEqual(INTRO_SIZE);
    expect(Math.abs((await duration(page))! - INTRO_S), 'длина настоящего intro, не синтетика 3 с').toBeLessThan(0.5); // число: с допуска
    // место: классика — 1:1 в пикселях кадра 800×600 (этап 63, замечание 31), веб — вписан в окно по ширине
    const cb = (await page.locator('#screen').boundingBox())!;
    if (web) expect(Math.abs(v1.video!.w - WEB.width), 'веб: ролик во всю ширину окна').toBeLessThan(2); // число: px
    else expect(Math.abs(v1.video!.w - INTRO_SIZE.w * cb.width / 800), 'классика: 1:1 в пикселях кадра').toBeLessThan(2); // число: ширина кадра; px
    // время идёт и уходит за длину синтетики
    await expect.poll(async () => (await vinfo(page))!.t, { timeout: 30_000 }).toBeGreaterThan(4); // число: с
    const ta = (await vinfo(page))!.t; await page.waitForTimeout(1500); const tb = (await vinfo(page))!.t; // число: мс
    expect(tb - ta, 'currentTime растёт').toBeGreaterThan(0.8); // число: с
    await page.screenshot({ path: join(SHOTS, `intro-${mode}.png`) });

    const c = page.locator('#screen'), b = (await c.boundingBox())!;
    await page.mouse.click(b.x + b.width / 3, b.y + b.height / 3); await page.keyboard.press('Space'); await page.keyboard.press('Enter');
    await clickPic(page, INTRO.x, INTRO.y); // щелчок по месту пункта Intro во время ролика — не второй запуск
    await page.waitForTimeout(500); // число: мс
    const v2 = (await vinfo(page))!;
    expect([v2.name, v2.phase, v2.outcomes.length], 'щелчок, Space, Enter — ролик идёт').toEqual(['intro', 'playing', before]);
    expect(v2.t).toBeGreaterThan(tb);
    console.log(`[mb98] ${mode}: intro ${v1.size!.w}×${v1.size!.h}, длина ${(await duration(page))!.toFixed(2)} с, слой ${Math.round(v1.video!.w)}×${Math.round(v1.video!.h)}, t ${ta.toFixed(2)} → ${v2.t.toFixed(2)} с`);

    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
    await page.waitForTimeout(800); // число: мс — второго Intro нет
    const v3 = (await vinfo(page))!;
    expect([v3.now, v3.phase, v3.outcomes.slice(before).map(o => `${o.name}:${o.outcome}`)]).toEqual([null, 'idle', ['intro:skipped']]);
    expect((await page.locator('#state').getAttribute('data-screen'))).toBe('menu');
    await expect.poll(async () => (await music(page)).mode).toBe(0); // число: режим меню
    expect((await music(page)).plays3, 'меню снова включило дорожку 3').toBeGreaterThan(m0.plays3);
  }
  await clickPic(page, 60, 261); // число: Prophecy — меню живо (josda готов или нет — заставка)
  await expect.poll(async () => { const v = (await vinfo(page))!; if (v.phase === 'playing') await page.keyboard.press('Escape'); return page.locator('#state').getAttribute('data-screen'); }, { timeout: 60_000 }).toBe('intro');
  console.log(`[mb98] всего ${((Date.now() - t0) / 1000).toFixed(1)} с`);
  expect(errors).toEqual([]);
});
