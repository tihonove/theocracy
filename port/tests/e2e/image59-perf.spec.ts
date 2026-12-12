// Этап 59, критерии 6–7: настоящие образы диска в сборке «принеси свои» (только playwright.image59.config.ts):
//   .mdf + .mds → одним действием файлы игры + музыка → меню → Prophecy играет с музыкой → перезагрузка → меню без импорта;
//   .iso → то же без музыки (строка «музыки в образе нет», без ошибки).
// Попутно замер: время импорта, пик памяти вкладки (CDP Performance.getMetrics — куча JS; /proc — RSS процессов рендерера и
// всего дерева браузера), вкладка не падает, время повторного старта (перезагрузка → меню). Профиль браузера — постоянный
// (launchPersistentContext во временном каталоге): IndexedDB на диске, как у пользователя (в «инкогнито» Chromium держит
// её в памяти). Итог — stdout и JSON в PERF_OUT (по умолчанию ~/workspace/theocracy/work/59-image-import/).
// Образов нет (IMAGES_DIR, по умолчанию ~/workspace/theocracy/raw/images) — тесты пропускаются.
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/** Этап 59 + 58: IMAGE59_PAGES=1 — сборка для GitHub Pages под /theocracy/: страница игры — корень, классический кадр — ?classic. */
const PAGES = !!process.env.IMAGE59_PAGES;
const START = PAGES ? './?classic' : 'play.html';
/** Под Pages: все запросы к своему хосту — под подпутём, ответов ≥ 400 нет. */
function subpathWatch(page: Page, baseURL: string): () => void {
  const base = new URL(baseURL), off: string[] = [];
  page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin === base.origin && !u.pathname.startsWith(base.pathname)) off.push(r.url()); });
  page.on('response', r => { if (r.status() >= 400) off.push(`${r.status()} ${r.url()}`); });
  return () => { if (PAGES) expect(off).toEqual([]); };
}

const DIR = process.env.IMAGES_DIR ?? join(homedir(), 'workspace/theocracy/raw/images');
const IMG = { mdf: join(DIR, 'THEOCRACY_DISC2.mdf'), mds: join(DIR, 'THEOCRACY_DISC2.mds'), iso: join(DIR, 'THEOCRACY_DISC2.iso') };
const OUT = process.env.PERF_OUT ?? join(homedir(), 'workspace/theocracy/work/59-image-import');
const MB = 1024 * 1024;
const SAMPLE_MS = 200; // число: опрос памяти

// ---------------------------------------------------------------- процессы браузера (Linux /proc)
const ppidOf = (pid: number): number => { try { return Number(readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')[1]); } catch { return 0; } };
const cmdOf = (pid: number): string => { try { return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '); } catch { return ''; } };
const rssOf = (pid: number): number => { try { const m = /VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8')); return m ? Number(m[1]) * 1024 : 0; } catch { return 0; } }; // число: кБ
/** Процессы браузера с этим профилем: корень — с --user-data-dir=<profile>, остальные — его потомки. */
function browserTree(profile: string): { pid: number; renderer: boolean }[] {
  const pids = readdirSync('/proc').filter(d => /^\d+$/.test(d)).map(Number);
  const root = pids.find(p => cmdOf(p).includes(`--user-data-dir=${profile}`) && !cmdOf(p).includes('--type='));
  if (!root) return [];
  const inTree = (p: number) => { for (let x = p, i = 0; x > 1 && i < 64; x = ppidOf(x), i++) if (x === root) return true; return false; }; // число: глубина
  return pids.filter(inTree).map(pid => ({ pid, renderer: cmdOf(pid).includes('--type=renderer') }));
}

interface Peak { heapUsed: number; heapTotal: number; renderer: number; tree: number; samples: number }
function sampler(ctx: BrowserContext, page: Page, profile: string) {
  const peak: Peak = { heapUsed: 0, heapTotal: 0, renderer: 0, tree: 0, samples: 0 };
  let stop = false;
  const run = (async () => {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    while (!stop) {
      try {
        const { metrics } = await cdp.send('Performance.getMetrics');
        const v = (n: string) => metrics.find(m => m.name === n)?.value ?? 0;
        peak.heapUsed = Math.max(peak.heapUsed, v('JSHeapUsedSize'));
        peak.heapTotal = Math.max(peak.heapTotal, v('JSHeapTotalSize'));
      } catch { /* вкладка перезагружается */ }
      const tree = browserTree(profile);
      peak.renderer = Math.max(peak.renderer, ...tree.filter(p => p.renderer).map(p => rssOf(p.pid)), 0);
      peak.tree = Math.max(peak.tree, tree.reduce((a, p) => a + rssOf(p.pid), 0));
      peak.samples++;
      await new Promise(r => setTimeout(r, SAMPLE_MS));
    }
    await cdp.detach().catch(() => {});
  })();
  return { peak, done: async () => { stop = true; await run; return { ...peak }; } };
}

const screen = (page: Page) => page.locator('#state');
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: экран 800×600
  await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(150);
}
type Music = { tracks: number[]; player: { status: string; track: number | null; unlocked: boolean }; notice: string | null };
const music = (page: Page) => page.evaluate(() => (window as never as { __theo: { music(): Music } }).__theo.music());
const fmt = (n: number) => `${(n / MB).toFixed(0)} МБ`;

async function run(name: 'mdf' | 'iso', files: string[], baseURL: string) {
  const profile = mkdtempSync(join(tmpdir(), 'theo59-profile-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1000, height: 800 } });
  try {
    const page = ctx.pages()[0] ?? await ctx.newPage();
    let crashed = false;
    const errors: string[] = [];
    page.on('crash', () => { crashed = true; });
    page.on('pageerror', e => errors.push(String(e)));
    const subpath = subpathWatch(page, baseURL);
    await page.goto(new URL(START, baseURL).href);
    await expect(page.locator('#uploader')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#storage-line')).toContainText('хранилище');
    const persisted = await page.locator('#storage-line').getAttribute('data-persisted');
    await page.waitForTimeout(1000); // число: мс — страница успокоилась
    const base = sampler(ctx, page, profile);
    await page.waitForTimeout(3 * SAMPLE_MS);
    const before = await base.done(); // до импорта: страница с экраном загрузки
    await page.evaluate(() => { // длинные задачи основного потока (> 50 мс) во время импорта — «страница не замирает»
      const w = window as unknown as { __long: number[] };
      w.__long = [];
      new PerformanceObserver(l => { for (const e of l.getEntries()) w.__long.push(e.duration); }).observe({ type: 'longtask', buffered: false });
    });
    const s = sampler(ctx, page, profile);
    const t0 = Date.now();
    await page.locator('#pick-any').setInputFiles(files); // пути: Playwright отдаёт файлы браузеру по пути, не через память теста
    await expect(page.locator('#progress')).toContainText(/готово|не нашлось|Не хватает/, { timeout: 900_000 });
    const importMs = Date.now() - t0;
    const peak = await s.done();
    const long = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);
    const longest = Math.round(Math.max(0, ...long));
    expect(crashed).toBe(false);
    const progress = (await page.locator('#progress').textContent())!;
    const inPageMs = Number(await page.locator('#progress').getAttribute('data-ms'));
    expect(progress).toContain('готово');
    const required = (await page.locator('#report-required').textContent())!;
    expect(required).toMatch(/^обязательные для Prophecy: (\d+) из \1 совпали$/);
    await expect(page.locator('#report-version')).toHaveCount(0);
    const musicLine = (await page.locator('#import-music').textContent())!;
    if (name === 'mdf') expect(musicLine).toContain('принято дорожек 7 (2, 3, 4, 5, 6, 7, 8), совпали побитно 7');
    else expect(musicLine).toContain('музыки в образе нет');
    const storage = (await page.locator('#storage-line').textContent())!;
    const sets = (await page.locator('#sets-line').textContent())!;

    // меню → Prophecy (музыка)
    await page.locator('#continue').click();
    await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await clickAt(page, 60, 261); // Prophecy — первый жест (autoplay)
    await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
    await clickAt(page, 464, 537); // Ok → провинция
    await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    const m = await music(page);
    if (name === 'mdf') {
      expect(m.tracks).toEqual([2, 3, 4, 5, 6, 7, 8]);
      await expect.poll(async () => (await music(page)).player.status, { timeout: 30_000 }).toBe('playing');
      expect([2, 5]).toContain((await music(page)).player.track);
    } else expect(m.tracks).toEqual([]);
    // игра действительно идёт (как economy-game.spec): Realm, пуск времени — дни растут, пауза
    await page.keyboard.press('Escape');
    await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
    const day = () => page.evaluate(() => (window as never as { __theo: { day(): number | null } }).__theo.day());
    const d0 = (await day())!;
    expect(typeof d0).toBe('number');
    await page.keyboard.press('Backspace'); // пуск
    await page.waitForFunction(d => ((window as never as { __theo: { day(): number | null } }).__theo.day() ?? 0) >= d + 3, d0, { timeout: 60_000 });
    await page.keyboard.press('Backspace'); // пауза
    const days = (await day())! - d0;
    if (name === 'mdf') await expect.poll(async () => (await music(page)).player.track, { timeout: 30_000 }).toBe(8); // Realm — дорожка 8

    // повторный старт: перезагрузка → меню без импорта
    const t1 = Date.now();
    await page.reload();
    await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    const restartMs = Date.now() - t1;
    await expect(page.locator('#uploader')).toHaveCount(0);
    const setsAfter = (await page.locator('#sets-line').textContent())!;
    expect(crashed).toBe(false);
    expect(errors).toEqual([]);
    subpath();
    const fileSize = files.map(f => statSync(f).size);
    const res = { name, site: PAGES ? baseURL : 'build-user', daysPlayed: days, files: files.map(f => f.split('/').pop()), fileSize, importMs, inPageMs, restartMs,
      longTasks: { count: long.length, longestMs: longest, totalMs: Math.round(long.reduce((a, b) => a + b, 0)) },
      before: { heapUsed: before.heapUsed, renderer: before.renderer, tree: before.tree },
      peak: { heapUsed: peak.heapUsed, heapTotal: peak.heapTotal, renderer: peak.renderer, tree: peak.tree, samples: peak.samples },
      progress, required, musicLine, storage, sets, setsAfter, persisted, date: new Date().toISOString() };
    console.log(`[image59-perf] ${name}${PAGES ? ' (Pages ' + baseURL + ')' : ''}: импорт ${(importMs / 1000).toFixed(1)} с (в странице ${(inPageMs / 1000).toFixed(1)} с), ` +
      `пик кучи JS ${fmt(peak.heapUsed)} (выделено ${fmt(peak.heapTotal)}), пик RSS рендерера ${fmt(peak.renderer)} (до импорта ${fmt(before.renderer)}), ` +
      `всего браузера ${fmt(peak.tree)} (до ${fmt(before.tree)}), замеров ${peak.samples}; длинных задач ${long.length}, самая длинная ${longest} мс; ` +
      `дней сыграно ${days}; повторный старт ${(restartMs / 1000).toFixed(1)} с; ${storage}; ${setsAfter}`);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `perf-${name}${PAGES ? '-pages' : ''}.json`), JSON.stringify(res, null, 2) + '\n');
  } finally {
    await ctx.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

test.describe('этап 59: настоящие образы (замер)', () => {
  test('.mdf + .mds → игра и музыка одним действием → Prophecy с музыкой → перезагрузка без импорта', async ({}, info) => {
    test.skip(!existsSync(IMG.mdf) || !existsSync(IMG.mds), `нет образа ${IMG.mdf}`);
    await run('mdf', [IMG.mdf, IMG.mds], info.project.use.baseURL!);
  });
  test('.iso → игра без музыки, без ошибки → перезагрузка без импорта', async ({}, info) => {
    test.skip(!existsSync(IMG.iso), `нет образа ${IMG.iso}`);
    await run('iso', [IMG.iso], info.project.use.baseURL!);
  });
});
