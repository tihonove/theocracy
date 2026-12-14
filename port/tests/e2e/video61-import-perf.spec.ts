// Этап 61, критерий 4 (замер; только playwright.video61.config.ts): настоящий образ CD2 в сборке «принеси свои».
//   .mdf + .mds → импорт игры (время — против этапа 59) → ролики: копирование 10 исходников из образа (время) →
//   фоновое перекодирование всех 10 в WebM (время, по роликам) → место в хранилище (до импорта, после копирования, после
//   перекодирования — исходники удалены) → intro из IndexedDB играет в <video> (608×300, ~49,75 с) → перезагрузка — на месте.
//   .iso → импорт игры и копирование роликов (movie/ в .iso есть), без перекодирования.
// Пик памяти: куча JS вкладки (CDP), RSS рендерера и всего дерева браузера (/proc). Профиль — постоянный во временном
// каталоге (IndexedDB на диске, как у пользователя). Итог — stdout и JSON в PERF_OUT (по умолчанию
// ~/workspace/theocracy/work/61-video/perf-video-{mdf,iso}.json). Образов нет (IMAGES_DIR) — пропуск.
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const DIR = process.env.IMAGES_DIR ?? join(homedir(), 'workspace/theocracy/raw/images');
const IMG = { mdf: join(DIR, 'THEOCRACY_DISC2.mdf'), mds: join(DIR, 'THEOCRACY_DISC2.mds'), iso: join(DIR, 'THEOCRACY_DISC2.iso') };
const OUT = process.env.PERF_OUT ?? join(homedir(), 'workspace/theocracy/work/61-video');
const MB = 1024 * 1024;
const SAMPLE_MS = 250; // число: опрос памяти

const ppidOf = (pid: number): number => { try { return Number(readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')[1]); } catch { return 0; } };
const cmdOf = (pid: number): string => { try { return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '); } catch { return ''; } };
const rssOf = (pid: number): number => { try { const m = /VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8')); return m ? Number(m[1]) * 1024 : 0; } catch { return 0; } };
function browserTree(profile: string): { pid: number; renderer: boolean }[] {
  const pids = readdirSync('/proc').filter(d => /^\d+$/.test(d)).map(Number);
  const root = pids.find(p => cmdOf(p).includes(`--user-data-dir=${profile}`) && !cmdOf(p).includes('--type='));
  if (!root) return [];
  const inTree = (p: number) => { for (let x = p, i = 0; x > 1 && i < 64; x = ppidOf(x), i++) if (x === root) return true; return false; };
  return pids.filter(inTree).map(pid => ({ pid, renderer: cmdOf(pid).includes('--type=renderer') }));
}
interface Peak { heapUsed: number; renderer: number; tree: number; samples: number }
function sampler(ctx: BrowserContext, page: Page, profile: string) {
  const peak: Peak = { heapUsed: 0, renderer: 0, tree: 0, samples: 0 };
  let stop = false;
  const run = (async () => {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    while (!stop) {
      try {
        const { metrics } = await cdp.send('Performance.getMetrics');
        peak.heapUsed = Math.max(peak.heapUsed, metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0);
      } catch { /* перезагрузка */ }
      const tree = browserTree(profile);
      peak.renderer = Math.max(peak.renderer, ...tree.filter(p => p.renderer).map(p => rssOf(p.pid)), 0);
      peak.tree = Math.max(peak.tree, tree.reduce((a, p) => a + rssOf(p.pid), 0));
      peak.samples++;
      await new Promise(r => setTimeout(r, SAMPLE_MS));
    }
    await cdp.detach().catch(() => {});
  })();
  return { done: async () => { stop = true; await run; return { ...peak }; } };
}
const fmt = (n: number) => `${(n / MB).toFixed(0)} МБ`;
type Rec = { name: string; state: string; sourceBytes: number; webmBytes?: number; durationMs?: number; width?: number; height?: number; transcodeMs?: number; match: string; error?: string };
const records = (page: Page) => page.evaluate(async () => (await (window as unknown as { __theoVideos: { store: { list(): Promise<Rec[]> } } }).__theoVideos.store.list()));
const usage = (page: Page) => page.evaluate(async () => (await navigator.storage.estimate()).usage ?? 0);

async function run(name: 'mdf' | 'iso', files: string[], baseURL: string, transcode: boolean) {
  const profile = mkdtempSync(join(tmpdir(), 'theo61-profile-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1000, height: 800 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = ctx.pages()[0] ?? await ctx.newPage();
    const errors: string[] = [];
    let crashed = false;
    page.on('crash', () => { crashed = true; });
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(new URL('play.html?novideo', baseURL).href);
    await expect(page.locator('#uploader')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1000); // число: мс — страница успокоилась
    const usage0 = await usage(page);
    const s = sampler(ctx, page, profile);
    const t0 = Date.now();
    await page.locator('#pick-any').setInputFiles(files);
    await expect(page.locator('#progress')).toContainText(/готово|не нашлось|Не хватает/, { timeout: 900_000 });
    const importMs = Date.now() - t0, inPageMs = Number(await page.locator('#progress').getAttribute('data-ms'));
    expect(await page.locator('#progress').textContent()).toContain('готово');
    await expect(page.locator('#continue')).toBeEnabled(); // игра не ждёт роликов
    await expect(page.locator('#import-video')).toHaveAttribute('data-done', '1', { timeout: 300_000 });
    const copyMs = Date.now() - t0 - importMs;
    const copyLine = (await page.locator('#import-video').textContent())!;
    expect(copyLine).toMatch(/^ролики: найдено 10 из 10; скопировано 10/);
    expect(copyLine).not.toContain('другая версия');
    const usageCopied = await usage(page);
    const recsCopied = await records(page);
    const sourcesBytes = recsCopied.reduce((a, r) => a + r.sourceBytes, 0);
    let transcodeMs = 0, usageDone = 0, recs: Rec[] = recsCopied, video: unknown = null, reload: unknown = null;
    if (transcode) {
      await page.waitForFunction(() => {
        const l = document.getElementById('video-line');
        return l && l.dataset.total === '10' && l.dataset.pending === '0' && !/—/.test(l.textContent ?? '');
      }, null, { timeout: 900_000, polling: 500 });
      transcodeMs = Date.now() - t0 - importMs - copyMs;
      recs = await records(page);
      expect(recs.map(r => r.state)).toEqual(Array(10).fill('ready'));
      await page.waitForTimeout(2000); // число: мс — удаление исходников дошло до диска
      usageDone = await usage(page);
      video = await page.evaluate(async () => {
        const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined> } }).__theoVideos;
        const v = document.createElement('video');
        v.src = URL.createObjectURL((await lib.get('intro'))!);
        document.body.append(v);
        await new Promise((ok, fail) => { v.onloadedmetadata = ok; v.onerror = () => fail(new Error(String(v.error?.message))); });
        await v.play();
        const t = v.currentTime;
        await new Promise(r => setTimeout(r, 1500));
        const out = { w: v.videoWidth, h: v.videoHeight, duration: v.duration, advanced: v.currentTime - t, audio: (v as unknown as { webkitAudioDecodedByteCount: number }).webkitAudioDecodedByteCount };
        v.pause(); v.remove();
        return out;
      });
      expect(video).toMatchObject({ w: 608, h: 300 });
      expect(Math.abs((video as { duration: number }).duration - 49.75)).toBeLessThan(0.3);
      expect((video as { advanced: number }).advanced).toBeGreaterThan(0.5);
      await page.reload();
      await expect(page.locator('#video-line')).toHaveText('ролики: готово 10 из 10', { timeout: 60_000 });
      reload = (await page.locator('#sets-line').textContent())!;
    }
    const peak = await s.done();
    expect(crashed).toBe(false);
    expect(errors).toEqual([]);
    const sets = (await page.locator('#sets-line').textContent())!;
    const res = { name, files: files.map(f => f.split('/').pop()), importMs, inPageMs, copyMs, transcodeMs,
      storage: { before: usage0, afterCopy: usageCopied, afterTranscode: usageDone, sourcesBytes, webmBytes: recs.reduce((a, r) => a + (r.webmBytes ?? 0), 0) },
      peak, clips: recs.map(r => ({ name: r.name, state: r.state, match: r.match, sourceBytes: r.sourceBytes, webmBytes: r.webmBytes, durationMs: r.durationMs, size: r.width ? `${r.width}×${r.height}` : undefined, transcodeMs: r.transcodeMs })),
      video, copyLine, sets, reload, date: new Date().toISOString() };
    console.log(`[video61-perf] ${name}: импорт игры ${(importMs / 1000).toFixed(1)} с (в странице ${(inPageMs / 1000).toFixed(1)} с), копирование роликов ${(copyMs / 1000).toFixed(1)} с, ` +
      `перекодирование ${(transcodeMs / 1000).toFixed(1)} с; хранилище: до ${fmt(usage0)}, после копирования ${fmt(usageCopied)}, после перекодирования ${fmt(usageDone)} ` +
      `(исходники ${fmt(sourcesBytes)}, WebM ${fmt(res.storage.webmBytes)}); пик кучи ${fmt(peak.heapUsed)}, RSS рендерера ${fmt(peak.renderer)}, браузера ${fmt(peak.tree)}; ${sets}`);
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `perf-video-${name}.json`), JSON.stringify(res, null, 2) + '\n');
  } finally {
    await ctx.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

test.describe('этап 61: ролики из настоящего образа CD2 (замер)', () => {
  test('.mdf + .mds: импорт игры, копирование и перекодирование 10 роликов, место, <video>', async ({ baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'замер — Chromium (CDP, /proc)');
    test.skip(!existsSync(IMG.mdf) || !existsSync(IMG.mds), `нет ${IMG.mdf} / .mds`);
    await run('mdf', [IMG.mdf, IMG.mds], baseURL!, true);
  });
  test('.iso: movie/ в образе есть — импорт игры и копирование 10 роликов', async ({ baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'замер — Chromium (CDP, /proc)');
    test.skip(!existsSync(IMG.iso), `нет ${IMG.iso}`);
    await run('iso', [IMG.iso], baseURL!, false);
  });
});
