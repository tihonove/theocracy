// Этап 63, замечание 31: снимки для глаза — ролик в классическом режиме (/play.html?classic), синтетика tests/e2e/fixtures/video61
// (480×360 — как ubi_logo, 608×300 — как остальные) при окнах 1000×800 и 700×700; рядом — место кадра и ролика (rects.json).
// Не проверка — пересоздание снимков: запускается только с SHOTS63=<каталог> (относительно THEO_WORK/63-feedback-13/), иначе
// пропускается. Скрипт: stages/63-feedback-13/src/shots-31.sh (before — код до правки, after — текущий).
//   SHOTS63=after E2E_PORT=5188 npx playwright test -c playwright.fb63.config.ts tests/e2e/feedback-63-31-shots-game.spec.ts
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61');
const ROOT = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '63-feedback-13');
const DIR = process.env.SHOTS63 ? join(ROOT, process.env.SHOTS63) : '';
const WINDOWS = [{ width: 1000, height: 800 }, { width: 700, height: 700 }] as const; // число: окна снимков (как в feedback-63-31-game)
const CLIPS = { ubi_logo: 'clip480.webm', logo: 'clip608.webm' } as const;
type Rect = { x: number; y: number; w: number; h: number };
type VInfo = { name: string | null; phase: string; t: number; layer: Rect | null; video: Rect | null; size: { w: number; h: number } | null };
const vinfo = (page: Page): Promise<VInfo | null> => page.evaluate(() => (window as never as { __theo?: { video(): VInfo } }).__theo?.video() ?? null);

async function withClip(page: Page, name: keyof typeof CLIPS): Promise<void> {
  await page.route('**/__v63/*.webm', route => {
    const n = /__v63\/([a-z0-9_]+)\.webm/.exec(route.request().url())![1];
    return n === name ? route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(join(FIX, CLIPS[name])) }) : route.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (n: string) => { const r = await fetch(`/__v63/${n}.webm`); return r.ok ? r.blob() : undefined; },
    };
  });
}

test.skip(!DIR, 'только пересоздание снимков: SHOTS63=<каталог>');

for (const win of WINDOWS) for (const name of Object.keys(CLIPS) as (keyof typeof CLIPS)[]) {
  test(`снимок: классика, окно ${win.width}×${win.height}, ${name}`, async ({ page }) => {
    mkdirSync(DIR, { recursive: true });
    await page.setViewportSize(win);
    await withClip(page, name);
    await page.goto('/play.html?classic&mute');
    await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === name && v.t > 0.5; }, { timeout: 30_000 }).toBe(true); // число: с ролика
    await page.locator('#video-layer video').evaluate(v => (v as HTMLVideoElement).pause()); // кадр стоит — снимок повторим по месту
    await page.waitForTimeout(200); // число: мс — кадр после паузы
    const b = (await page.locator('#screen').boundingBox())!;
    const v = (await vinfo(page))!;
    const base = `classic-${win.width}x${win.height}-${name}`;
    await page.screenshot({ path: join(DIR, `${base}.png`) });
    writeFileSync(join(DIR, `${base}.json`), JSON.stringify({ canvas: { x: b.x, y: b.y, w: b.width, h: b.height }, layer: v.layer, video: v.video, size: v.size }, null, 1) + '\n');
  });
}
