// Дымок просмотрщика (уровень 4): дев-сервер Vite в этом процессе + headless Chromium (Playwright).
// Страница грузится, список не пуст, картинка отрисована на canvas, пометка сохраняется на диск и читается обратно.
// Пометки — во временном файле (THEO_MARKS_FILE), out/marks.json не трогается.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { chromium, type Browser, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { requireGameDir } from '../src/node/gamedata.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'theo-viewer-'));
const marks = join(tmp, 'marks.json');
let server: ViteDevServer, browser: Browser, page: Page, base = '';
const errors: string[] = [];

beforeAll(async () => {
  requireGameDir();
  writeFileSync(marks, '{}\n');
  process.env.THEO_MARKS_FILE = marks;
  server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
  await server.listen();
  const a = server.httpServer!.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => errors.push(String(e)));
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
  delete process.env.THEO_MARKS_FILE;
  rmSync(tmp, { recursive: true, force: true });
});

describe('просмотрщик ресурсов', () => {
  test('страница грузится, список не пуст', async () => {
    await page.goto(base + '/');
    await page.waitForSelector('#list .row', { timeout: 30_000 });
    expect(await page.locator('#list .row').count()).toBeGreaterThan(100);
    expect(await page.textContent('#count')).toMatch(/из \d{4}/);
  }, 60_000);

  test('картинка mhwanh отрисована на canvas (не пустая), рядом кадр эталона со сверкой', async () => {
    await page.goto(base + '/#' + encodeURIComponent('data/menu/menubg.raw'));
    await page.waitForSelector('#view canvas', { timeout: 30_000 });
    const px = await page.evaluate(() => {
      const c = document.querySelector('#view canvas') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++;
      return { w: c.width, h: c.height, lit };
    });
    expect(px.w).toBe(800); expect(px.h).toBe(600); expect(px.lit).toBeGreaterThan(10000);
    if (existsSync(join(process.env.THEO_REFS_DIR ?? join(process.env.HOME ?? '', 'workspace/theocracy/work/2-resources/refs'), 'frames/menu.png'))) {
      await page.waitForFunction(() => /совпало \d+ из \d+/.test(document.querySelector('#ref-info')?.textContent ?? ''), null, { timeout: 30_000 });
      expect(await page.textContent('#ref-info')).toMatch(/✅ menubg/);
    }
  }, 60_000);

  test('спрайт, шрифт, карта, текст показываются без ошибок', async () => {
    for (const [p, sel] of [['data/builds/boss-c.spn', '#view canvas'], ['data/fonts/menu.mft', '#view canvas'], ['data/campaign/map/realm/map25.map', '#view canvas'], ['data/selap.txt', '#view pre'], ['data/campaign/init.dat', '#view details']] as const) {
      await page.goto(base + '/#' + encodeURIComponent(p));
      await page.waitForSelector(sel, { timeout: 30_000 });
      expect(await page.locator('#view .err').count(), p).toBe(0);
    }
    expect(errors).toEqual([]);
  }, 90_000);

  test('пометка сохраняется в файл и читается обратно', async () => {
    const p = 'data/8/pointer.raw';
    await page.goto(base + '/#' + encodeURIComponent(p));
    await page.waitForSelector('.marks button[data-mark="подозрительно"]');
    await page.fill('.marks textarea', 'проверка дымком');
    await page.click('.marks button[data-mark="подозрительно"]');
    await page.waitForSelector('.marks button.on[data-mark="подозрительно"]');
    const disk = JSON.parse(readFileSync(marks, 'utf8'));
    expect(disk[p]).toMatchObject({ mark: 'подозрительно', comment: 'проверка дымком' });
    await page.reload();
    await page.waitForSelector('.marks button.on[data-mark="подозрительно"]');
    expect(await page.textContent('.marks')).toContain('проверка дымком');
    await page.click('.marks button[data-mark=""]');
    await page.waitForSelector('.marks button.on', { state: 'detached' });
    expect(JSON.parse(readFileSync(marks, 'utf8'))).toEqual({});
  }, 60_000);
});
