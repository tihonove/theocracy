// Этап 61, критерий 4 (замер; только playwright.video61.config.ts): настоящий образ CD2 в сборке «принеси свои».
//   .mdf + .mds → импорт игры (время — против этапа 59) → ролики: копирование 17 исходников из образа (время; с этапа 97 —
//   10 роликов Prophecy и 7 уроков туториала movie/tutorial/) → фоновое перекодирование всех 17 в WebM (время, по роликам) → место в хранилище (до импорта, после копирования, после
//   перекодирования — исходники удалены) → intro из IndexedDB играет в <video> (608×300, ~49,75 с), tutorial1 — тоже (352×240,
//   ~55,6 с) → перезагрузка — на месте.
//   .iso → импорт игры и копирование роликов (movie/ в .iso есть), без перекодирования.
// Пик памяти: куча JS вкладки (CDP), RSS рендерера и всего дерева браузера (/proc; tests/lib/browser-mem.ts). Профиль — постоянный во временном
// каталоге (IndexedDB на диске, как у пользователя). Итог — stdout и JSON в PERF_OUT (по умолчанию
// ~/workspace/theocracy/work/61-video/perf-video-{mdf,iso}.json). Образов нет (IMAGES_DIR) — пропуск.
import { chromium, expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_VIDEO_CLIPS, TUTORIAL_CLIPS, VIDEO_CLIPS } from '../../src/platform/video/manifest.ts';
import { fmtMB, sampler } from '../lib/browser-mem.ts';

const DIR = process.env.IMAGES_DIR ?? join(homedir(), 'workspace/theocracy/raw/images');
const IMG = { mdf: join(DIR, 'THEOCRACY_DISC2.mdf'), mds: join(DIR, 'THEOCRACY_DISC2.mds'), iso: join(DIR, 'THEOCRACY_DISC2.iso') };
const OUT = process.env.PERF_OUT ?? join(homedir(), 'workspace/theocracy/work/61-video');
const fmt = fmtMB;
const ALL = ALL_VIDEO_CLIPS.length; // 17: 10 роликов Prophecy + 7 уроков туториала (этап 97)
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
    expect(copyLine).toMatch(new RegExp(`^ролики: найдено ${VIDEO_CLIPS.length} из ${VIDEO_CLIPS.length}; уроков туториала: ${TUTORIAL_CLIPS.length} из ${TUTORIAL_CLIPS.length}; скопировано ${ALL}`));
    expect(copyLine).not.toContain('другая версия');
    const usageCopied = await usage(page);
    const recsCopied = await records(page);
    const sourcesBytes = recsCopied.reduce((a, r) => a + r.sourceBytes, 0);
    let transcodeMs = 0, usageDone = 0, recs: Rec[] = recsCopied, video: unknown = null, lesson: unknown = null, reload: unknown = null;
    if (transcode) {
      await page.waitForFunction(n => {
        const l = document.getElementById('video-line');
        return l && l.dataset.total === String(n) && l.dataset.pending === '0' && !/—/.test(l.textContent ?? '');
      }, ALL, { timeout: 900_000, polling: 500 });
      transcodeMs = Date.now() - t0 - importMs - copyMs;
      recs = await records(page);
      expect(recs.map(r => r.state)).toEqual(Array(ALL).fill('ready'));
      await page.waitForTimeout(2000); // число: мс — удаление исходников дошло до диска
      usageDone = await usage(page);
      const play = (clip: string) => page.evaluate(async clip => {
        const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined> } }).__theoVideos;
        const v = document.createElement('video');
        v.src = URL.createObjectURL((await lib.get(clip))!);
        document.body.append(v);
        await new Promise((ok, fail) => { v.onloadedmetadata = ok; v.onerror = () => fail(new Error(String(v.error?.message))); });
        await v.play();
        const t = v.currentTime;
        await new Promise(r => setTimeout(r, 1500));
        const out = { w: v.videoWidth, h: v.videoHeight, duration: v.duration, advanced: v.currentTime - t, audio: (v as unknown as { webkitAudioDecodedByteCount: number }).webkitAudioDecodedByteCount };
        v.pause(); v.remove();
        return out;
      }, clip);
      video = await play('intro');
      expect(video).toMatchObject({ w: 608, h: 300 });
      expect(Math.abs((video as { duration: number }).duration - 49.75)).toBeLessThan(0.3);
      expect((video as { advanced: number }).advanced).toBeGreaterThan(0.5);
      // этап 97: урок туториала из IndexedDB тоже играет (MPEG-1 352×240 → WebM)
      lesson = await play('tutorial1');
      expect(lesson).toMatchObject({ w: 352, h: 240 });
      expect(Math.abs((lesson as { duration: number }).duration - TUTORIAL_CLIPS[0]!.seconds)).toBeLessThan(0.3);
      expect((lesson as { advanced: number }).advanced).toBeGreaterThan(0.5);
      await page.reload();
      await expect(page.locator('#video-line')).toHaveText(`ролики: готово ${ALL} из ${ALL}`, { timeout: 60_000 });
      reload = (await page.locator('#sets-line').textContent())!;
    }
    const peak = await s.done();
    expect(crashed).toBe(false);
    expect(errors).toEqual([]);
    const sets = (await page.locator('#sets-line').textContent())!;
    const res = { name, files: files.map(f => f.split('/').pop()), importMs, inPageMs, copyMs, transcodeMs,
      storage: { before: usage0, afterCopy: usageCopied, afterTranscode: usageDone, sourcesBytes, webmBytes: recs.reduce((a, r) => a + (r.webmBytes ?? 0), 0) },
      peak, clips: recs.map(r => ({ name: r.name, state: r.state, match: r.match, sourceBytes: r.sourceBytes, webmBytes: r.webmBytes, durationMs: r.durationMs, size: r.width ? `${r.width}×${r.height}` : undefined, transcodeMs: r.transcodeMs })),
      video, lesson, copyLine, sets, reload, date: new Date().toISOString() };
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
  test('.mdf + .mds: импорт игры, копирование и перекодирование 17 роликов (10 Prophecy + 7 уроков), место, <video>', async ({ baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'замер — Chromium (CDP, /proc)');
    test.skip(!existsSync(IMG.mdf) || !existsSync(IMG.mds), `нет ${IMG.mdf} / .mds`);
    await run('mdf', [IMG.mdf, IMG.mds], baseURL!, true);
  });
  test('.iso: movie/ в образе есть — импорт игры и копирование 17 роликов', async ({ baseURL, browserName }) => {
    test.skip(browserName !== 'chromium', 'замер — Chromium (CDP, /proc)');
    test.skip(!existsSync(IMG.iso), `нет ${IMG.iso}`);
    await run('iso', [IMG.iso], baseURL!, false);
  });
});
