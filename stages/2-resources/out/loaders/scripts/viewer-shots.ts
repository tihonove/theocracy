// Снимки просмотрщика для глаз: поднимает дев-сервер и headless Chromium, снимает несколько видов в
// ~/workspace/theocracy/work/2-resources/viewer-shots/ (THEO_SHOTS_DIR), затем всё останавливает.
// Пометки — во временном файле (out/marks.json не трогается).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.env.THEO_SHOTS_DIR ?? join(homedir(), 'workspace/theocracy/work/2-resources/viewer-shots');
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'theo-shots-'));
writeFileSync(join(tmp, 'marks.json'), '{}\n');
process.env.THEO_MARKS_FILE = join(tmp, 'marks.json');

const SHOTS: [string, string, string][] = [
  ['image-menubg', 'data/menu/menubg.raw', '#view canvas'],
  ['sprite-slave', 'data/mananim/slave_stand.spn', '#view canvas'],
  ['sprite-bird-spr1', 'data/8/bird2.sp1', '#view canvas'],
  ['font-menu', 'data/fonts/menu.mft', '#view canvas'],
  ['map-map25', 'data/campaign/map/realm/map25.map', '#view canvas'],
  ['initdat-tree', 'data/campaign/init.dat', '#view details'],
];

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
await server.listen();
const a = server.httpServer!.address();
const base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  page.on('pageerror', e => console.error('ошибка страницы:', e));
  for (const [name, path, sel] of SHOTS) {
    await page.goto(`${base}/#${encodeURIComponent(path)}`);
    await page.waitForSelector(sel, { timeout: 30_000 });
    await page.waitForTimeout(800); // кадр эталона и сверка справа
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log(join(out, `${name}.png`));
  }
} finally {
  await browser.close();
  await server.close();
  rmSync(tmp, { recursive: true, force: true });
}
