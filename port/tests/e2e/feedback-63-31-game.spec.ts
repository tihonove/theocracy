// Этап 63, замечание 31: ролик в классическом режиме (/play.html?classic) — 1:1 в пикселях кадра 800×600 (без ×1,25 этапа 61),
// по центру кадра, чёрный слой ровно на кадр; страница масштабирует кадр (узкое окно: canvas сжат max-width: 100vw) — ролик
// ровно вместе с ним. Два размера окна (1000×800 — кадр 800×600 как есть; 700×700 — кадр сжат по ширине) и смена окна во время
// ролика. Веб-режим (/play.html?web) — как раньше: слой на всё окно, ролик вписан с пропорциями.
// Ролики — синтетика этапа 61 (tests/e2e/fixtures/video61: 480×360 — ubi_logo, 608×300 — остальные; не данные игры) через крючок
// window.__theoVideoLibrary (как video61-game.spec.ts).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61');
const FRAME = { w: 800, h: 600 }; // число: кадр игры 800×600 (view/frame.ts SCREEN_W×SCREEN_H)
const SIZE = { ubi_logo: { w: 480, h: 360 }, logo: { w: 608, h: 300 } } as const; // число: размеры синтетики fixtures/video61

type Rect = { x: number; y: number; w: number; h: number };
type VInfo = { name: string | null; phase: string; t: number; layer: Rect | null; video: Rect | null; size: { w: number; h: number } | null;
  outcomes: { name: string; outcome: string }[] } | null;
const vinfo = (page: Page): Promise<VInfo> => page.evaluate(() => (window as never as { __theo?: { video(): VInfo } }).__theo?.video() ?? null);

async function withVideos(page: Page, names: string[]): Promise<void> {
  await page.route('**/__v63/*.webm', route => {
    const n = /__v63\/([a-z0-9_]+)\.webm/.exec(route.request().url())![1];
    if (!names.includes(n)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(join(FIX, n === 'ubi_logo' ? 'clip480.webm' : 'clip608.webm')) });
  });
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (n: string) => { const r = await fetch(`/__v63/${n}.webm`); return r.ok ? r.blob() : undefined; },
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
async function playing(page: Page, name: string): Promise<VInfo> {
  await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === name && v.t > 0.1 ? 'ok' : JSON.stringify(v); }, { timeout: 30_000 }).toBe('ok');
  return vinfo(page);
}
const off = (a: Rect | null, b: Rect, eps = 1.5): string | null => { // число: допуск, CSS-пикс.
  if (!a) return 'нет';
  const bad = (['x', 'y', 'w', 'h'] as const).filter(k => Math.abs(a[k] - b[k]) > eps);
  return bad.length ? `${bad.map(k => `${k}: ${a[k]} ≠ ${b[k]}`).join(', ')}` : null;
};
/** Ждать, пока слой и ролик встанут на место: place() проигрывателя переставляет <video> кадром страницы позже смены окна
 *  (слой веб-режима — position: fixed — меняется сразу), поэтому место только опросом. `want` — от текущего кадра страницы. */
async function placed(page: Page, want: () => Promise<{ layer: Rect; video: Rect }>): Promise<void> {
  await expect.poll(async () => {
    const v = await vinfo(page), w = await want();
    const l = off(v?.layer ?? null, w.layer), r = off(v?.video ?? null, w.video);
    return l || r ? `слой ${l ?? 'ок'}; ролик ${r ?? 'ок'}` : 'ok';
  }, { timeout: 10_000 }).toBe('ok');
}
/** Ожидаемое место ролика: 1:1 в пикселях кадра, масштаб — как у элемента кадра на странице (по осям), по центру кадра. */
const expected = (c: Rect, s: { w: number; h: number }): Rect => {
  const w = s.w * c.w / FRAME.w, h = s.h * c.h / FRAME.h;
  return { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
};
/** Что сверху в точке страницы (id или тег) и чёрный ли слой. */
const topAt = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.tagName.toLowerCase()) : '-'; }, [x, y]);

/** Классика: слой — ровно на кадр, чёрный; ролик — 1:1 по центру; вокруг ролика внутри кадра — слой (чёрное), за кадром — не слой. */
async function checkClassic(page: Page, name: keyof typeof SIZE): Promise<void> {
  await placed(page, async () => { const c = await canvasBox(page); return { layer: c, video: expected(c, SIZE[name]) }; });
  const c = await canvasBox(page), v = (await vinfo(page))!;
  expect(v.size).toEqual(SIZE[name]);
  const e = expected(c, SIZE[name]);
  // ни на пиксель больше кадра; масштаб ролика = масштаб кадра
  expect(v.video!.w / c.w).toBeCloseTo(SIZE[name].w / FRAME.w, 2);
  expect(v.video!.h / c.h).toBeCloseTo(SIZE[name].h / FRAME.h, 2);
  expect(await page.locator('#video-layer').evaluate(l => getComputedStyle(l).backgroundColor)).toBe('rgb(0, 0, 0)');
  // чёрное вокруг ролика на весь кадр: углы кадра и поля слева/справа/сверху/снизу от ролика — слой; середина — ролик
  for (const [x, y] of [[c.x + 2, c.y + 2], [c.x + c.w - 3, c.y + c.h - 3], [e.x - 4, c.y + c.h / 2], [e.x + e.w + 4, c.y + c.h / 2],
    [c.x + c.w / 2, e.y - 4], [c.x + c.w / 2, e.y + e.h + 4]] as const) expect(await topAt(page, x, y), `${x},${y}`).toBe('video-layer');
  expect(await topAt(page, c.x + c.w / 2, c.y + c.h / 2)).toBe('video');
}

for (const win of [{ width: 1000, height: 800 }, { width: 700, height: 700 }]) { // число: окна — кадр как есть и сжатый страницей
  test(`классика, окно ${win.width}×${win.height}: ролики 480×360 и 608×300 — 1:1 в пикселях кадра, по центру, чёрное на весь кадр`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(win);
    await withVideos(page, ['ubi_logo', 'logo']);
    await page.goto('/play.html?classic&mute');
    await playing(page, 'ubi_logo');
    const c = await canvasBox(page);
    if (win.width >= 1000) expect([c.w, c.h]).toEqual([FRAME.w, FRAME.h]); // число: окно шире кадра — кадр 1:1
    else expect(c.w).toBeLessThan(FRAME.w); // узкое окно — страница сжала кадр
    await checkClassic(page, 'ubi_logo');
    await playing(page, 'logo'); // ubi_logo доиграл сам (1,5 с)
    await checkClassic(page, 'logo');
    // смена окна во время ролика: ролик следует за кадром
    await page.setViewportSize(win.width >= 1000 ? { width: 700, height: 700 } : { width: 1000, height: 800 });
    await checkClassic(page, 'logo');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
    await expect(page.locator('#video-layer')).toHaveCount(0); // занавес снят после последнего ролика (этап 62)
    expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:ended', 'logo:skipped']);
    expect(errors).toEqual([]);
  });
}

test('веб: как раньше — слой на всё окно, ролики 480×360 и 608×300 вписаны с пропорциями, по центру', async ({ page }) => {
  const errors = watchErrors(page);
  await withVideos(page, ['ubi_logo', 'logo']);
  await page.goto('/play.html?web&mute');
  const win = (w: number, h: number): Rect => ({ x: 0, y: 0, w, h });
  await playing(page, 'ubi_logo');
  await placed(page, async () => ({ layer: win(1000, 800), video: { x: 0, y: 25, w: 1000, h: 750 } })); // число: 480×360 в 1000×800 — упирается в ширину
  await playing(page, 'logo');
  await placed(page, async () => ({ layer: win(1000, 800), video: { x: 0, y: (800 - 1000 * 300 / 608) / 2, w: 1000, h: 1000 * 300 / 608 } }));
  await page.setViewportSize({ width: 700, height: 700 });
  await placed(page, async () => ({ layer: win(700, 700), video: { x: 0, y: (700 - 700 * 300 / 608) / 2, w: 700, h: 700 * 300 / 608 } }));
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.phase).toBe('idle');
  expect(errors).toEqual([]);
});
