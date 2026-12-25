// Этап 61, критерий 5 (только playwright.video61.config.ts; нет образа — пропуск): ПОЛНЫЙ ПУТЬ на настоящем образе CD2
// (`IMAGES_DIR`/THEOCRACY_DISC2.mdf + .mds, по умолчанию ~/workspace/theocracy/raw/images) в сборке «принеси свои»:
//   импорт образа → «готово» → «продолжить» СРАЗУ (как человек при первом импорте) → какие заставки старта успели (ход очереди
//   записывается: когда после «готово» готовы ubi_logo, logo, intro) → меню → все 10 роликов готовы → Prophecy → josda
//   (608×300) → Escape → заставка с текстом → Enter → провинция → перезагрузка → ubi_logo (480×360) → logo → intro (Escape
//   каждый) → меню → Load built/m3-eve → сутки → scroll → Escape → окно mission03_text_s0.
// Итог — stdout и JSON в PERF_OUT (по умолчанию ~/workspace/theocracy/work/61-video/path-<браузер>.json). Chromium — ролики
// обязаны играть; Firefox и WebKit (VIDEO61_ALL=1; перекодирование в Firefox ≈ 6 мин) — «играет или пропуск», без ошибок.
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { VIDEO_CLIPS } from '../../src/platform/video/manifest.ts';
import { builtTsg, clickAt, loadTsg, passClip, prophecyAt, screenAttr, vinfo, windowText } from '../lib/video61-path.ts';

const DIR = process.env.IMAGES_DIR ?? join(homedir(), 'workspace/theocracy/raw/images');
const IMG = { mdf: join(DIR, 'THEOCRACY_DISC2.mdf'), mds: join(DIR, 'THEOCRACY_DISC2.mds') };
const OUT = process.env.PERF_OUT ?? join(homedir(), 'workspace/theocracy/work/61-video');
const START = ['ubi_logo', 'logo', 'intro'];

test('настоящий образ CD2: импорт → заставки → Prophecy → josda → заставка → провинция → Load → scroll → окно М3', async ({ page, context, browserName }, info) => {
  test.skip(browserName !== 'chromium' && !process.env.VIDEO61_ALL, 'Chromium; Firefox и WebKit — VIDEO61_ALL=1');
  test.skip(!existsSync(IMG.mdf) || !existsSync(IMG.mds), `нет ${IMG.mdf} / .mds`);
  test.setTimeout(1_500_000);
  const errors: string[] = [], log: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('play.html');
  await expect(page.locator('#uploader')).toBeVisible({ timeout: 60_000 });
  // ход очереди роликов глазами страницы: время (мс от выбора файла) каждого нового «готово i»
  await page.evaluate(() => {
    const w = window as unknown as { __t0: number; __ready: { n: number; ms: number; line: string }[] };
    w.__ready = []; w.__t0 = performance.now();
    let last = -1;
    setInterval(() => {
      const l = document.getElementById('video-line');
      const n = Number(l?.dataset.ready ?? -1);
      if (l && n !== last) { last = n; w.__ready.push({ n, ms: Math.round(performance.now() - w.__t0), line: l.textContent ?? '' }); }
    }, 100);
  });
  const t0 = Date.now();
  await page.locator('#pick-any').setInputFiles([IMG.mdf, IMG.mds]);
  await expect(page.locator('#progress')).toContainText(/готово|не нашлось|Не хватает/, { timeout: 900_000 });
  expect(await page.locator('#progress').textContent()).toContain('готово');
  const importMs = Date.now() - t0;
  await expect(page.locator('#continue')).toBeEnabled();
  await expect(page.locator('#video-hint')).toBeVisible(); // заставки ещё не готовы (копируются / кодируются)
  const hint = await page.locator('#video-hint').isVisible();
  const lineAtContinue = await page.locator('#video-line').textContent();
  // «продолжить» сразу: заставки старта ещё не перекодированы — пропуск (решение этапа: не готов — как файла нет)
  await page.locator('#continue').click();
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'menu', { timeout: 120_000 });
  const first = (await vinfo(page))!;
  const firstSeen = `«продолжить» через ${(importMs / 1000).toFixed(1)} с после выбора образа (${lineAtContinue}); подсказка ${hint ? 'видна' : 'не видна'}; ` +
    `в меню — заставок показано ${first.outcomes.length}${first.outcomes.length ? ': ' + first.outcomes.map(o => `${o.name}:${o.outcome}`).join(', ') : ''}; готовы к открытию: ${JSON.stringify(first.known)}`;
  log.push(firstSeen);
  // все 10 роликов Prophecy готовы (фоном; на странице игры строка хода — над кадром). С этапа 97 в образе и 7 уроков
  // туториала: они в очереди после роликов Prophecy и докодируются дальше, пока идёт путь
  await expect.poll(async () => { const k = (await vinfo(page))!.known; return VIDEO_CLIPS.filter(c => k.includes(c.name)).length; }, { timeout: 1_200_000, intervals: [1000] }).toBe(VIDEO_CLIPS.length);
  const allMs = Date.now() - t0;
  // Prophecy → josda → Escape → заставка → Enter → провинция
  const pr = await prophecyAt(page);
  await clickAt(page, pr.x, pr.y);
  const josda = await passClip(page, 'josda', 'escape', log);
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter');
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  const tsg = info.outputPath('m3.tsg');
  await builtTsg(context, 'built/m3-eve', tsg, errors);
  const timeline = await page.evaluate(() => (window as unknown as { __ready?: unknown[] }).__ready ?? []).catch(() => []);
  // перезагрузка: заставки старта
  await page.reload();
  const start = [];
  for (const n of START) start.push(await passClip(page, n, 'escape', log));
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await loadTsg(page, tsg);
  const scroll = await passClip(page, 'scroll', 'escape', log);
  await expect.poll(() => windowText(page), { timeout: 30_000 }).toBe('mission03_text_s0');
  const all = [josda, ...start, scroll];
  const res = { browser: browserName, importMs, allReadyMs: allMs, firstImport: firstSeen, readyTimeline: timeline, clips: log, date: new Date().toISOString() };
  console.log(`[video61-path-real] ${browserName}: импорт ${(importMs / 1000).toFixed(1)} с, все 10 готовы через ${(allMs / 1000).toFixed(1)} с от выбора образа\n  ${log.join('\n  ')}\n  ход: ${JSON.stringify(timeline)}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `path-${browserName}.json`), JSON.stringify(res, null, 2) + '\n');
  if (browserName === 'chromium') {
    expect(all.map(o => `${o.name}:${o.outcome}`)).toEqual(['josda:skipped', 'ubi_logo:skipped', 'logo:skipped', 'intro:skipped', 'scroll:skipped']);
    expect(log.filter(l => / играл (608×300|480×360) /.test(l)).length).toBe(5);
  } else for (const o of all) expect(['ended', 'skipped', 'error'], JSON.stringify(o)).toContain(o.outcome);
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(errors).toEqual([]);
});
