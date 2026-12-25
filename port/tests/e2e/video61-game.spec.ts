// Этап 61: ролики на странице игры (/play.html) — проигрыватель <video> поверх кадра (src/app/video-player.ts, video-page.ts).
// Ролики — синтетика (tests/e2e/fixtures/video61: testsrc 608×300 3 с и 480×360 1,5 с, VP8 + Opus; не данные игры) через
// крючок window.__theoVideoLibrary: страница берёт его вместо библиотеки платформы. Крючок theo / __theo — только чтение.
// Проверяется (stages/61-video/out/research.md §1.1–§2):
//   старт: ubi_logo → logo → intro по очереди до меню (элемент виден, время идёт, место слоя и ролика в классическом и
//   веб-режиме, в том числе после изменения окна и в полном экране); пропуск — отпускание Escape, ровно один ролик; щелчок,
//   пробел, Enter — нет; Prophecy → josda → заставка (музыка CD: стоп во время ролика, после — режим брифинга); ролики
//   миссий: scroll до окна брифинга М3, spain после окна первой высадки (состояния каталога built/m3-eve, built/spain-first-eve
//   — .tsg из лаборатории → Load); библиотека пустая — всё как раньше; битый ролик — пропуск без ошибок страницы.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61');
const CLIP = { ubi_logo: 'clip480.webm', other: 'clip608.webm' } as const;
const MODS = 'modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

type Rect = { x: number; y: number; w: number; h: number };
type VInfo = { now: string | null; t: number; name: string | null; phase: string; muted: boolean; volume: number; layer: Rect | null; video: Rect | null;
  size: { w: number; h: number } | null; outcomes: { name: string; outcome: string; why?: string }[] } | null;
const vinfo = (page: Page): Promise<VInfo> => page.evaluate(() => (window as never as { __theo?: { video(): VInfo } }).__theo?.video() ?? null);
const screen = (page: Page) => page.locator('#state');

/** Библиотека роликов страницы: `clips` — какие есть (имя → 'ok' | 'broken'); остальных нет. */
async function withVideos(page: Page, clips: Record<string, 'ok' | 'broken'>, slowMs = 0): Promise<void> {
  // первый опрос библиотеки страницей (какие ролики готовы: 10 Prophecy и, с этапа 97, 7 уроков tutorial1…7) — без задержки:
  // задерживается только повторный запрос ролика (тот, что пошёл играть)
  const polled = new Set<string>();
  await page.route('**/__v61/*.webm', async route => {
    const name = /__v61\/([a-z0-9_]+)\.webm/.exec(route.request().url())![1];
    if (slowMs && polled.has(name)) await new Promise(r => setTimeout(r, slowMs)); // ролик «ищется» долго (IndexedDB, большой файл)
    polled.add(name);
    const kind = clips[name];
    if (!kind) return route.fulfill({ status: 404, body: '' });
    if (kind === 'broken') return route.fulfill({ status: 200, contentType: 'video/webm', body: Buffer.from('это не webm, а мусор '.repeat(100)) });
    return route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(join(FIX, name === 'ubi_logo' ? CLIP.ubi_logo : CLIP.other)) });
  });
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (name: string) => { const r = await fetch(`/__v61/${name}.webm`); return r.ok ? r.blob() : undefined; },
    };
  });
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function canvasBox(page: Page): Promise<Rect> {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}
async function clickAt(page: Page, x: number, y: number): Promise<void> {
  const b = await canvasBox(page);
  await page.mouse.move(b.x + (x + 0.5) * b.w / 800, b.y + (y + 0.5) * b.h / 600);
  await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.up(); await page.waitForTimeout(150);
}
const prophecyAt = (page: Page) => page.evaluate(() => {
  const r = (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: Rect }[] } } } }).theo.lay.menu.buttons.find(b => b.id === 'single')!.rect;
  return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
});
/** Ждать: идёт ролик `name` и время его идёт. */
async function playing(page: Page, name: string): Promise<VInfo> {
  await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === name && v.t > 0.1 ? 'ok' : JSON.stringify(v); }, { timeout: 30_000 }).toBe('ok');
  return vinfo(page);
}
const near = (a: Rect, b: Rect, eps = 1.5) => { for (const k of ['x', 'y', 'w', 'h'] as const) expect(Math.abs(a[k] - b[k]), `${k}: ${a[k]} ≠ ${b[k]}`).toBeLessThanOrEqual(eps); };

test('классический: ubi_logo → logo → intro до меню; Escape — ровно один; щелчок, пробел, Enter — нет; josda → заставка', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { ubi_logo: 'ok', logo: 'ok', intro: 'ok', josda: 'ok' });
  await page.goto('/play.html?classic&mute');
  // ubi_logo 480×360: слой ровно на кадр, ролик — 1:1 в пикселях кадра 800×600 (этап 63, замечание 31; было ×1,25 — 600×450),
  // по центру: 480×360 со сдвигом (160, 120)
  let v = await playing(page, 'ubi_logo');
  expect(await screen(page).getAttribute('data-screen')).toBe('menu'); // меню под роликом, ввод ему не идёт
  const c = await canvasBox(page);
  near(v!.layer!, c);
  near(v!.video!, { x: c.x + 160 * c.w / 800, y: c.y + 120 * c.h / 600, w: 480 * c.w / 800, h: 360 * c.h / 600 });
  expect(v!.size).toEqual({ w: 480, h: 360 });
  expect(await page.locator('#video-layer').evaluate(e => getComputedStyle(e).cursor)).toBe('none');
  // ubi_logo доигрывает сам (1,5 с) → logo 608×300 — 1:1 по центру (этап 63; было 760×375)
  v = await playing(page, 'logo');
  expect(v!.outcomes).toEqual([{ name: 'ubi_logo', outcome: 'ended' }]);
  near(v!.video!, { x: c.x + 96 * c.w / 800, y: c.y + 150 * c.h / 600, w: 608 * c.w / 800, h: 300 * c.h / 600 });
  const t0 = v!.t; // время ролика идёт
  await page.waitForTimeout(300);
  expect((await vinfo(page))!.t).toBeGreaterThan(t0);
  // не пропускают: щелчок (левая, правая), пробел, Enter ✅ v61-movies-1, -3
  const pr = await prophecyAt(page);
  await clickAt(page, pr.x, pr.y);
  await page.mouse.click(c.x + 400, c.y + 300, { button: 'right' });
  await page.keyboard.press('Space'); await page.keyboard.press('Enter');
  v = await vinfo(page);
  expect([v!.name, v!.outcomes.length]).toEqual(['logo', 1]);
  // Escape: нажатие держим — ролик идёт; отпустили — пропуск ровно одного
  await page.keyboard.down('Escape'); await page.waitForTimeout(300);
  expect((await vinfo(page))!.name).toBe('logo');
  await page.keyboard.up('Escape');
  v = await playing(page, 'intro');
  expect(v!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:ended', 'logo:skipped']);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  v = await vinfo(page);
  expect(v!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:ended', 'logo:skipped', 'intro:skipped']);
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(await screen(page).getAttribute('data-screen')).toBe('menu'); // щелчок по Prophecy во время ролика потерян
  // меню берёт свою дорожку после роликов (режим 0)
  await expect.poll(() => page.evaluate(() => (window as never as { __theo: { music(): { mode: number } } }).__theo.music().mode)).toBe(0);
  // Prophecy → josda (CD — стоп, режим 4) → Escape → заставка (режим брифинга 2) ✅ v61-movies-1
  await clickAt(page, pr.x, pr.y);
  await playing(page, 'josda');
  expect(await screen(page).getAttribute('data-screen')).toBe('intro');
  expect(await page.evaluate(() => (window as never as { __theo: { music(): { mode: number } } }).__theo.music().mode)).toBe(4);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  await expect.poll(() => page.evaluate(() => (window as never as { __theo: { music(): { mode: number } } }).__theo.music().mode)).toBe(2);
  // Escape ролика в заставку не протёк: заставка на месте (Escape заставки вернул бы в меню? — у неё Back), Enter — провинция 25
  expect(await screen(page).getAttribute('data-screen')).toBe('intro');
  await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('веб: слой на всё окно, ролик вписан с пропорциями; изменение окна; полный экран — слой внутри него', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { logo: 'ok', intro: 'ok' });
  await page.goto('/play.html?web&mute');
  let v = await playing(page, 'logo');
  expect(v!.outcomes).toEqual([]); // ubi_logo нет — пропущен молча (в очередь не ставится)
  near(v!.layer!, { x: 0, y: 0, w: 1000, h: 800 });
  near(v!.video!, { x: 0, y: (800 - 1000 * 300 / 608) / 2, w: 1000, h: 1000 * 300 / 608 });
  await page.setViewportSize({ width: 600, height: 900 });
  await expect.poll(async () => { const r = (await vinfo(page))!; return `${JSON.stringify(r.layer)} ${Math.round(r.video!.y)}`; })
    .toBe(`${JSON.stringify({ x: 0, y: 0, w: 600, h: 900 })} ${Math.round((900 - 600 * 300 / 608) / 2)}`);
  v = await vinfo(page);
  near(v!.video!, { x: 0, y: (900 - 600 * 300 / 608) / 2, w: 600, h: 600 * 300 / 608 });
  await page.setViewportSize({ width: 1000, height: 800 });
  // полный экран (Alt+Enter — клавиша страницы, работает и во время ролика): слой внутри полноэкранного элемента
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null)).toBe('game');
  expect(await page.evaluate(() => !!document.fullscreenElement?.contains(document.getElementById('video-layer')))).toBe(true);
  v = await vinfo(page);
  const fs = await page.evaluate(() => ({ w: document.fullscreenElement!.clientWidth, h: document.fullscreenElement!.clientHeight }));
  near(v!.layer!, { x: 0, y: 0, w: fs.w, h: fs.h });
  expect(v!.name).toBe('logo');
  // Escape в полном экране: ролик пропущен ровно один (Chromium с Keyboard Lock отдаёт Esc странице; иначе — синтез по выходу)
  await page.keyboard.press('Escape');
  v = await playing(page, 'intro');
  expect(v!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['logo:skipped']);
  await page.evaluate(() => document.fullscreenElement ? document.exitFullscreen() : undefined);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['logo:skipped', 'intro:skipped']);
  expect(await screen(page).getAttribute('data-screen')).toBe('menu');
  expect(errors).toEqual([]);
});

test('библиотека пустая — всё как раньше: меню сразу, Prophecy → заставка, слоя нет', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, {});
  await page.goto('/play.html?classic&mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  expect((await vinfo(page))!.now).toBeNull();
  const pr = await prophecyAt(page);
  await clickAt(page, pr.x, pr.y);
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  expect((await vinfo(page))!.now).toBeNull();
  await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('?novideo — проигрывателя нет вовсе (и с крючком библиотеки)', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { ubi_logo: 'ok', logo: 'ok', intro: 'ok' });
  await page.goto('/play.html?classic&mute&novideo');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  expect(await vinfo(page)).toBeNull();
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('битый ролик — пропуск (error) без ошибок страницы, следующий идёт', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { ubi_logo: 'broken', logo: 'ok' });
  await page.goto('/play.html?classic&mute');
  const v = await playing(page, 'logo');
  expect(v!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:error']);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect(await screen(page).getAttribute('data-screen')).toBe('menu');
  expect(errors.filter(e => !/MEDIA_ERR|DEMUXER|format|decode/i.test(e))).toEqual([]);
});

test('звук: без жеста — как разрешит браузер (нет — без звука); щелчок включает звук и не пропускает; громкость — канал 100/256 мастера', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { logo: 'ok' });
  await page.goto('/play.html?classic');
  const v0 = await playing(page, 'logo');
  console.log(`[video61] автозапуск без жеста: muted=${v0!.muted}`);
  const c = await canvasBox(page);
  await page.mouse.click(c.x + 400, c.y + 300);
  await expect.poll(async () => (await vinfo(page))!.muted).toBe(false);
  const v = await vinfo(page);
  expect(v!.name).toBe('logo');
  const gain = await page.evaluate(() => (window as never as { __theo: { audio(): { gain: number } } }).__theo.audio().gain);
  expect(v!.volume).toBeCloseTo(gain * 100 / 256, 3);
  expect(v!.volume).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect(errors).toEqual([]);
});

test('автозапуск со звуком запрещён (NotAllowedError) — ролик идёт без звука, щелчок включает звук, не пропуская', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { logo: 'ok' });
  // как браузер без жеста пользователя: play() со звуком отвергается, без звука — можно
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      return this.muted ? play.call(this) : Promise.reject(new DOMException('нет жеста', 'NotAllowedError'));
    };
  });
  await page.goto('/play.html?classic');
  const v0 = await playing(page, 'logo');
  expect(v0!.muted).toBe(true);
  const c = await canvasBox(page);
  await page.mouse.click(c.x + 400, c.y + 300);
  await expect.poll(async () => (await vinfo(page))!.muted).toBe(false);
  expect((await vinfo(page))!.name).toBe('logo');
  expect((await vinfo(page))!.outcomes).toEqual([]);
  expect(errors).toEqual([]);
});

test('Escape, отпущенный пока ролик ищется, — пропуск этого ролика (как событие в очереди у оригинала)', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { logo: 'ok', intro: 'ok' }, 2500);
  await page.goto('/play.html?classic&mute');
  await expect.poll(async () => (await vinfo(page))?.phase ?? null, { timeout: 30_000 }).toBe('loading');
  expect((await vinfo(page))!.name).toBe('logo');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.outcomes, { timeout: 30_000 }).toEqual([{ name: 'logo', outcome: 'skipped' }]);
  await playing(page, 'intro'); // следующий — как обычно
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['logo:skipped', 'intro:skipped']);
  expect(errors).toEqual([]);
});

test('сторож: ролик «играет», но время стоит — через VIDEO_WATCH.stallMs пропуск (error, stalled), игра идёт', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, { logo: 'ok', intro: 'ok' });
  // как WebKit Playwright после перекодирования в странице: play() выполняется, а время ролика не идёт (у logo)
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if ((window as never as { __stuck?: number }).__stuck === undefined) { (window as never as { __stuck: number }).__stuck = 1; return Promise.resolve(); }
      return play.call(this);
    };
  });
  await page.goto('/play.html?classic&mute');
  await expect.poll(async () => (await vinfo(page))?.name ?? null, { timeout: 30_000 }).toBe('logo');
  const t0 = Date.now();
  const v = await playing(page, 'intro');
  const waited = Date.now() - t0;
  expect(v!.outcomes).toEqual([{ name: 'logo', outcome: 'error', why: 'stalled' }]);
  expect(waited).toBeGreaterThan(5000); // число: VIDEO_WATCH.stallMs (6 с) минус допуск
  expect(waited).toBeLessThan(20_000);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(await screen(page).getAttribute('data-screen')).toBe('menu');
  expect(errors).toEqual([]);
});

/** Состояние каталога → .tsg из лаборатории → /play.html → Load слот 1 → Realm → пуск времени. */
async function loadBuilt(page: Page, state: string, file: string, search: string): Promise<void> {
  await page.goto(`/?view=play&state=${state}&${MODS}`);
  await expect(page.locator('#status')).toContainText(`открыто: ${state}`, { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  await dl.saveAs(file);
  await page.goto(`/play.html?${search}`);
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-slot').selectOption('0'); // слот 1 (Load тем же слотом)
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.keyboard.press('Backspace'); // пуск времени
}
type W = { theo: { missionWins: { info: { text: string } | null } } };
const windowText = (page: Page) => page.evaluate(() => (window as never as W).theo.missionWins.info?.text ?? null);

test('миссии: scroll — до окна брифинга М3; spain — после окна первой высадки', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await withVideos(page, { scroll: 'ok', spain: 'ok' });
  // М3: сутки → ролик (окна ещё нет, партия стоит) → Escape → окно mission03_text_s0
  await loadBuilt(page, 'built/m3-eve', info.outputPath('m3.tsg'), 'classic&mute');
  await playing(page, 'scroll');
  expect(await windowText(page)).toBeNull();
  const day = await page.evaluate(() => (window as never as { theo: { game: { state: { tick: number } } } }).theo.game.state.tick);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as never as { theo: { game: { state: { tick: number } } } }).theo.game.state.tick)).toBe(day);
  await page.keyboard.press('Escape');
  await expect.poll(() => windowText(page), { timeout: 30_000 }).toBe('mission03_text_s0');
  expect((await vinfo(page))!.outcomes).toEqual([{ name: 'scroll', outcome: 'skipped' }]);
  // первая высадка: сутки → окно missionSpain_info_* → Ok → ролик spain → Escape → партия идёт
  await loadBuilt(page, 'built/spain-first-eve', info.outputPath('spain.tsg'), 'classic&mute');
  await expect.poll(() => windowText(page), { timeout: 60_000 }).toMatch(/^missionSpain_info_/);
  expect((await vinfo(page))!.phase).toBe('idle'); // ролик — после окна
  await page.keyboard.press('Enter'); // Ok окна
  await playing(page, 'spain');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect((await vinfo(page))!.outcomes).toEqual([{ name: 'spain', outcome: 'skipped' }]);
  expect(errors).toEqual([]);
});

test('победа: окно YOU WIN → Ok → end → титры (built/spain-6th-eve)', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await withVideos(page, { end: 'ok' });
  await loadBuilt(page, 'built/spain-6th-eve', info.outputPath('win.tsg'), 'classic&mute');
  type G = { theo: { gameOver: { code: number; layout: unknown } | null; credits: { index: number } | null } };
  await expect.poll(() => page.evaluate(() => { const g = (window as never as G).theo.gameOver; return g && g.layout ? g.code : null; }), { timeout: 120_000 }).toBe(2); // число: YOU WIN
  await page.keyboard.press('Enter'); // Ok окна
  await playing(page, 'end');
  expect(await page.evaluate(() => (window as never as G).theo.credits)).toEqual({ index: 0 }); // титры — под роликом, стоят
  await page.keyboard.press('Space'); // не листает и не пропускает
  expect((await vinfo(page))!.name).toBe('end');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect(await page.evaluate(() => (window as never as G).theo.credits)).toEqual({ index: 0 }); // Escape ролика в титры не протёк
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => (window as never as G).theo.credits?.index ?? null)).toBe(1);
  expect(errors).toEqual([]);
});
