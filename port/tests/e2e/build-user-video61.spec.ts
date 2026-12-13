// Этап 61, критерии 2 и 4 (быстрая часть, Chromium): сборка «принеси свои», страница игры /play.html. Образ .iso собирается в
// тесте: setup.EXE (Wise) + movie/ubi_logo.mpg, movie/intro.mpg (фикстура synth.mpg — ffmpeg testsrc, не данные игры) и
// movie/logo.mpg (мусор — перекодирование падает). Манифесты файлов игры и музыки подменяются маленькими (page.route) —
// файлы игры на машине не нужны. Проверяется: импорт игры не ждёт роликов («продолжить» активна, пока очередь стоит —
// воркер перекодирования задержан маршрутом), строка хода роликов, перезагрузка посреди очереди — очередь докодирует;
// битый ролик — «ошибка», остальные готовы; набор «ролики» в строке наборов; library.get('intro') — Blob WebM из IndexedDB,
// который играет в <video>; после перезагрузки ролики на месте; «забыть ролики» — набор и хранилище пусты.
// Ни pageerror, ни unhandledrejection. Входит в общий `npm run e2e` (проект build-user) и в playwright.video61.config.ts.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enc, makeIso, makeWise, peStub, rnd } from '../lib/disc-write.ts';
import { manifestJson as musicManifestJson } from '../platform/music-lib.ts';
import type { GameManifestJson } from '../../src/platform/upload.ts';

const SYNTH = new Uint8Array(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../platform/video/fixtures/synth.mpg')));
const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': rnd(3000, 1).map(x => x & 7), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': rnd(500, 2),
};
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const GAME_MANIFEST: GameManifestJson = { format: 1, source: 'тест этапа 61', files: Object.entries(GAME).map(([p, b]) => [p, sha(b), 1]) };
const setup = () => makeWise(Object.entries(GAME).map(([p, data]) => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data })));
const disc = () => makeIso([{ path: 'setup.EXE', data: setup() }, { path: 'Autorun.exe', data: peStub() },
  { path: 'movie/ubi_logo.mpg', data: SYNTH }, { path: 'movie/intro.mpg', data: SYNTH }, { path: 'movie/logo.mpg', data: rnd(20000, 5) },
  { path: 'movie/tutorial/tutorial1.mpg', data: SYNTH }], { joliet: true, label: 'THEOCRACY_DISC2' });
const file = (name: string, b: Uint8Array) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(b) });

async function open(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => window.addEventListener('unhandledrejection', e => { (window as unknown as { __rej: string[] }).__rej ??= []; (window as unknown as { __rej: string[] }).__rej.push(String(e.reason)); }));
  await page.route('**/game-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(GAME_MANIFEST) }));
  await page.route('**/music-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(musicManifestJson()) }));
  await page.goto('play.html?novideo'); // ?novideo — проигрыватель не показывает ролики при старте (оболочка, этап 61); библиотека — та же
}
const rejections = (page: Page) => page.evaluate(() => (window as unknown as { __rej?: string[] }).__rej ?? []);
const line = (page: Page) => page.locator('#video-line');

test('ролики из образа: фоном, переживают перезагрузку, ошибка одного, <video> из IndexedDB, «забыть ролики»', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium' && !process.env.VIDEO61_ALL, 'быстрый e2e — Chromium; Firefox и WebKit — VIDEO61_ALL=1');
  const errors: string[] = [];
  await open(page, errors);
  await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
  // воркер перекодирования не отвечает, пока не отпустим: очередь стоит, импорт игры — нет
  let release!: () => void;
  const held = new Promise<void>(r => { release = r; });
  await page.route('**/transcode-worker*', async r => { await held; await r.continue(); });
  await page.locator('#pick-any').setInputFiles([file('THEO.iso', disc())]);
  await expect(page.locator('#progress')).toContainText('готово: сверено 3 из 3', { timeout: 60_000 });
  await expect(page.locator('#continue')).toBeEnabled();
  await expect(page.locator('#import-video')).toContainText('ролики: найдено 3 из 10', { timeout: 30_000 });
  await expect(page.locator('#import-video')).toHaveAttribute('data-done', '1', { timeout: 30_000 });
  await expect(page.locator('#import-video')).toHaveText('ролики: найдено 3 из 10; скопировано 3 — перекодируются фоном, игра их не ждёт; другая версия 3');
  await expect(line(page)).toHaveText(/^ролики: 1 из 3 — ubi_logo, \d+ %$/);
  await expect(line(page)).toHaveAttribute('data-ready', '0');
  await expect(page.locator('#continue')).toBeEnabled(); // игра не ждёт роликов
  await expect(page.locator('#sets-line')).toContainText('ролики — файлов 3');
  await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'game,video');
  expect(await rejections(page)).toEqual([]);

  // перезагрузка посреди очереди (ни один ролик не готов): исходники в хранилище — очередь докодирует
  await page.unroute('**/transcode-worker*');
  release();
  await page.reload();
  await expect(page.locator('#files-bar')).toContainText('3 шт.', { timeout: 30_000 });
  await expect(line(page)).toHaveText('ролики: готово 2 из 3, с ошибкой 1', { timeout: 60_000 });
  await expect(page.locator('#sets-line')).toContainText('ролики — файлов 2');
  await expect(page.locator('#sets-line')).toContainText('готово 2 из 2');
  const clip = await page.evaluate(async () => {
    const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined>; store: { list(): Promise<{ name: string; state: string; error?: string }[]> } } }).__theoVideos;
    const b = await lib.get('intro');
    const logo = await lib.get('logo');
    return { type: b?.type, size: b?.size, logo: logo === undefined, recs: (await lib.store.list()).map(r => `${r.name}:${r.state}`).sort() };
  });
  expect(clip).toMatchObject({ type: 'video/webm', logo: true, recs: ['intro:ready', 'logo:error', 'ubi_logo:ready'] });
  expect(clip.size).toBeGreaterThan(1000);
  // Blob из IndexedDB играет в <video> (ожидания — с пределом: страница не виснет, если браузер не играет)
  const played = await page.evaluate(async () => {
    const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined> } }).__theoVideos;
    const v = document.createElement('video');
    v.muted = true;
    v.src = URL.createObjectURL((await lib.get('intro'))!);
    document.body.append(v);
    const wait = (ev: string, ms: number) => new Promise<boolean>(ok => { const t = setTimeout(() => ok(false), ms); v.addEventListener(ev, () => { clearTimeout(t); ok(true); }, { once: true }); });
    const meta = await wait('loadedmetadata', 10_000);
    const ended = wait('ended', 10_000);
    const playing = await v.play().then(() => true, () => false);
    const end = await ended;
    return { meta, playing, ended: end, w: v.videoWidth, h: v.videoHeight, d: v.duration, t: v.currentTime, error: v.error?.message ?? null };
  });
  console.log(browserName, 'video', JSON.stringify(played));
  expect(played.error).toBeNull();
  expect(played.meta).toBe(true);
  expect([played.w, played.h]).toEqual([64, 48]);
  expect(played.d).toBeGreaterThan(0.6);
  expect(played.playing).toBe(true);
  if (browserName !== 'webkit') { expect(played.ended).toBe(true); expect(played.t).toBeGreaterThan(0.6); } // WebKit: см. research — итог в stdout

  // ещё раз — ролики на месте, без импорта
  await page.reload();
  await expect(line(page)).toHaveText('ролики: готово 2 из 3, с ошибкой 1', { timeout: 30_000 });
  await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'game,video');
  // «забыть ролики» — набор и хранилище пусты, игра остаётся
  await page.locator('#forget-video').click();
  await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'game');
  await expect(line(page)).toHaveText('');
  await expect(page.locator('#forget-video')).toBeHidden();
  expect(await page.evaluate(async () => (await (window as unknown as { __theoVideos: { store: { list(): Promise<unknown[]> } } }).__theoVideos.store.list()).length)).toBe(0);
  expect(await rejections(page)).toEqual([]);
  // WebKit: задержанный маршрутом скрипт воркера, оборванный перезагрузкой, — ошибка загрузки старой страницы (артефакт
  // задержки в тесте; ролик при этом не помечается «ошибка» — TransientError)
  expect(errors.filter(e => !(browserName === 'webkit' && /transcode-worker.*access control/.test(e)))).toEqual([]);
});
