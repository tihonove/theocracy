// Этап 61, критерии 2 и 4 (быстрая часть, Chromium): сборка «принеси свои», страница игры /play.html. Образ .iso собирается в
// тесте: setup.EXE (Wise) + movie/ubi_logo.mpg, movie/intro.mpg (фикстура synth.mpg — ffmpeg testsrc, не данные игры) и
// movie/logo.mpg (мусор — перекодирование падает), с этапа 97 и movie/tutorial/tutorial1.mpg (synth.mpg; урок туториала — в том же
// наборе «ролики», в очереди после роликов Prophecy). Манифесты файлов игры и музыки подменяются маленькими (page.route) —
// файлы игры на машине не нужны. Проверяется: импорт игры не ждёт роликов («продолжить» активна, пока очередь стоит —
// воркер перекодирования задержан маршрутом), строка хода роликов, перезагрузка посреди очереди — очередь докодирует;
// битый ролик — «ошибка», остальные готовы; набор «ролики» в строке наборов; library.get('intro') — Blob WebM из IndexedDB,
// который играет в <video>; после перезагрузки ролики на месте; «забыть ролики» — набор и хранилище пусты.
// Ни pageerror, ни unhandledrejection. Входит в общий `npm run e2e` (проект build-user) и в playwright.video61.config.ts.
//
// Второй тест — ПОЛНЫЙ ПУТЬ одной цепочкой (критерий 5): образ с настоящими файлами игры (setup.EXE из файлов на машине,
// gameDir(); нет — пропуск) и синтетическими роликами под именами настоящих (ubi_logo — synth.mpg 0,76 с, logo / intro / josda
// / scroll — synth-long.mpg 5 с) → импорт → «продолжить» сразу (ролики ещё не перекодированы — стартовые заставки
// пропускаются, как у первого импорта настоящего образа) → меню → ролики докодируются → Prophecy → josda → Escape →
// заставка с текстом → Enter → провинция → перезагрузка → ubi_logo (сам) → logo, intro (Escape) → меню → Load
// built/m3-eve (.tsg из лаборатории) → сутки → scroll до окна брифинга → Escape → окно mission03_text_s0. Исход каждого
// ролика (сыграл/пропущен и почему) — в stdout и в приложении к отчёту. Chromium — ролики обязаны играть; Firefox и WebKit
// (VIDEO61_ALL=1) — «играет или пропускается без ошибки», без зависания.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enc, makeIso, makeWise, peStub, rnd } from '../lib/disc-write.ts';
import { manifestJson as musicManifestJson } from '../platform/music-lib.ts';
import type { GameManifestJson } from '../../src/platform/upload.ts';
import { builtTsg, loadTsg, passClip, prophecyAt, clickAt, screenAttr, vinfo, windowText } from '../lib/video61-path.ts';
import { buildGameManifest } from '../../src/platform/node/game-manifest.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../platform/video/fixtures');
const SYNTH = new Uint8Array(readFileSync(join(FIXTURES, 'synth.mpg')));
const SYNTH_LONG = new Uint8Array(readFileSync(join(FIXTURES, 'synth-long.mpg')));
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

/** VIDEO61_PAGES=1 (playwright.video61.config.ts) — сборка для GitHub Pages под /theocracy/: страница игры — корень. */
const PAGES = !!process.env.VIDEO61_PAGES;
/** Пути, по которым страница грузила воркер перекодирования (под Pages — должны быть под /theocracy/). */
const workerPaths: string[] = [];

async function open(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', e => errors.push(String(e)));
  if (PAGES) { // под Pages: все запросы к своему хосту — под подпутём (воркер перекодирования тоже), ответов ≥ 400 нет
    const base = new URL(test.info().project.use.baseURL!);
    page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin === base.origin && !u.pathname.startsWith(base.pathname)) errors.push(`вне подпути: ${r.url()}`); });
    page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
    page.on('request', r => { if (/transcode-worker/.test(r.url())) workerPaths.push(new URL(r.url()).pathname); });
  }
  await page.addInitScript(() => window.addEventListener('unhandledrejection', e => { (window as unknown as { __rej: string[] }).__rej ??= []; (window as unknown as { __rej: string[] }).__rej.push(String(e.reason)); }));
  await page.route('**/game-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(GAME_MANIFEST) }));
  await page.route('**/music-manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(musicManifestJson()) }));
  await page.goto(PAGES ? './?classic&novideo' : 'play.html?novideo'); // ?novideo — проигрыватель не показывает ролики при старте (оболочка, этап 61); библиотека — та же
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
  await expect(page.locator('#import-video')).toHaveText('ролики: найдено 3 из 10; уроков туториала: 1 из 7; скопировано 4 — перекодируются фоном, игра их не ждёт; другая версия 4');
  await expect(line(page)).toHaveText(/^ролики: 1 из 4 — ubi_logo, \d+ %$/);
  await expect(line(page)).toHaveAttribute('data-ready', '0');
  await expect(page.locator('#continue')).toBeEnabled(); // игра не ждёт роликов
  await expect(page.locator('#sets-line')).toContainText('ролики — файлов 4');
  await expect(page.locator('#sets-line')).toHaveAttribute('data-sets', 'game,video');
  expect(await rejections(page)).toEqual([]);

  // перезагрузка посреди очереди (ни один ролик не готов): исходники в хранилище — очередь докодирует
  await page.unroute('**/transcode-worker*');
  release();
  await page.reload();
  await expect(page.locator('#files-bar')).toContainText('3 шт.', { timeout: 30_000 });
  await expect(line(page)).toHaveText('ролики: готово 3 из 4, с ошибкой 1', { timeout: 60_000 });
  await expect(page.locator('#sets-line')).toContainText('ролики — файлов 3');
  await expect(page.locator('#sets-line')).toContainText('готово 3 из 3');
  const clip = await page.evaluate(async () => {
    const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined>; store: { list(): Promise<{ name: string; state: string; error?: string }[]> } } }).__theoVideos;
    const b = await lib.get('intro');
    const logo = await lib.get('logo');
    return { type: b?.type, size: b?.size, logo: logo === undefined, recs: (await lib.store.list()).map(r => `${r.name}:${r.state}`).sort() };
  });
  expect(clip).toMatchObject({ type: 'video/webm', logo: true, recs: ['intro:ready', 'logo:error', 'tutorial1:ready', 'ubi_logo:ready'] });
  expect(clip.size).toBeGreaterThan(1000);
  // Blob из IndexedDB играет в <video> (ожидания — с пределом: страница не виснет, если браузер не играет)
  const played = await page.evaluate(async () => {
    const lib = (window as unknown as { __theoVideos: { get(n: string): Promise<Blob | undefined> } }).__theoVideos;
    const v = document.createElement('video');
    // не muted, а громкость 0: WebKit Playwright (Linux) после перекодирования в этой же странице не ведёт время у ролика
    // без звука (muted) — research.md §6; проигрыватель игры играет со звуком (без звука — только при запрете автозапуска)
    v.volume = 0;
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
  expect(played.ended).toBe(true);
  expect(played.t).toBeGreaterThan(0.6);

  // ещё раз — ролики на месте, без импорта
  await page.reload();
  await expect(line(page)).toHaveText('ролики: готово 3 из 4, с ошибкой 1', { timeout: 30_000 });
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
  if (PAGES) {
    console.log('воркер перекодирования:', [...new Set(workerPaths)].join(', '));
    expect(workerPaths.length).toBeGreaterThan(0);
    for (const w of workerPaths) expect(w.startsWith('/theocracy/'), w).toBe(true);
  }
});

// ---------------------------------------------------------------- полный путь (критерий 5)

/** Все файлы data/ манифеста, которые есть на машине (одних обязательных мало: страница игры читает и другие — например,
 *  realm/caravanbabu/*; stages/59-image-import/STAGE.md «Входящие»). */
const gamePaths = () => buildGameManifest().files.map(f => f[0]).filter(p => existsSync(join(gameDir(), p)));
/** Образ CD2: setup.EXE (Wise, файлы игры с машины) + `extra` (ролики) → файл `out` (≈ 190 МБ — файлом, не буфером:
 *  предел передачи Playwright). */
function gameIso(out: string, paths: string[], extra: { path: string; data: Uint8Array }[]): string {
  const root = gameDir();
  const setupExe = makeWise(paths.map(p => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data: new Uint8Array(readFileSync(join(root, p))) })), { level: 1 });
  writeFileSync(out, makeIso([{ path: 'setup.EXE', data: setupExe }, { path: 'Autorun.exe', data: peStub() }, ...extra], { joliet: true, label: 'THEOCRACY_DISC2' }));
  return out;
}

test('образ без movie/ — игра идёт без роликов: меню, Prophecy → заставка → провинция, слоя нет, ошибок нет', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium' && !process.env.VIDEO61_ALL, 'быстрый e2e — Chromium; Firefox и WebKit — VIDEO61_ALL=1');
  test.skip(PAGES, 'под Pages — только импорт роликов (первый тест)');
  const req = gamePaths();
  test.skip(req.length < 100, `нет файлов игры (${gameDir()})`); // число: заведомо меньше набора игры
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  const isoPath = gameIso(info.outputPath('THEO.iso'), req, []);
  await page.goto('play.html');
  await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
  await page.locator('#pick-any').setInputFiles(isoPath);
  await expect(page.locator('#progress')).toContainText(`готово: сверено ${req.length} из`, { timeout: 300_000 });
  await expect(page.locator('#import-video')).toHaveText('роликов в выбранном нет (нет movie/) — игра идёт без них');
  await expect(page.locator('#video-hint')).toBeHidden();
  await page.locator('#continue').click();
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'menu', { timeout: 120_000 });
  const pr = await prophecyAt(page);
  await clickAt(page, pr.x, pr.y);
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter');
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  const v = await vinfo(page);
  expect(v === null || (v.outcomes.length === 0 && v.known.length === 0), JSON.stringify(v)).toBe(true);
  await expect(page.locator('#video-layer')).toHaveCount(0);
  await expect(page.locator('#sets-line')).not.toContainText('ролики');
  expect(errors).toEqual([]);
});

test('полный путь: образ → импорт → меню → Prophecy → josda → заставка → провинция; перезагрузка → заставки старта → Load → scroll → окно М3', async ({ page, context, browserName }, info) => {
  test.skip(browserName !== 'chromium' && !process.env.VIDEO61_ALL, 'быстрый e2e — Chromium; Firefox и WebKit — VIDEO61_ALL=1');
  test.skip(PAGES, 'под Pages — только импорт роликов (первый тест): лаборатории для .tsg на сайте нет');
  const req = gamePaths();
  test.skip(req.length < 100, `нет файлов игры (${gameDir()})`); // число: заведомо меньше набора игры
  test.setTimeout(600_000);
  const errors: string[] = [], log: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => window.addEventListener('unhandledrejection', e => { (window as unknown as { __rej: string[] }).__rej ??= []; (window as unknown as { __rej: string[] }).__rej.push(String(e.reason)); }));
  const isoPath = gameIso(info.outputPath('THEO.iso'), req, [{ path: 'movie/ubi_logo.mpg', data: SYNTH },
    ...['logo', 'intro', 'josda', 'scroll'].map(n => ({ path: `movie/${n}.mpg`, data: SYNTH_LONG }))]);

  // 1. импорт: воркер перекодирования задержан — «продолжить» сразу, как человек при первом импорте
  await page.goto('play.html');
  await expect(page.locator('#uploader')).toBeVisible({ timeout: 30_000 });
  let release!: () => void;
  const held = new Promise<void>(r => { release = r; });
  await page.route('**/transcode-worker*', async r => { await held; await r.continue(); });
  await page.locator('#pick-any').setInputFiles(isoPath);
  await expect(page.locator('#progress')).toContainText(`готово: сверено ${req.length} из`, { timeout: 300_000 });
  await expect(page.locator('#import-video')).toHaveAttribute('data-done', '1', { timeout: 60_000 });
  await expect(page.locator('#import-video')).toContainText('ролики: найдено 5 из 10; скопировано 5');
  await expect(page.locator('#video-hint')).toBeVisible(); // заставки ещё не готовы — подсказка на экране импорта
  await expect(page.locator('#continue')).toBeEnabled();
  await page.locator('#continue').click();
  // 2. меню без заставок старта (не готовы к открытию страницы — пропуск, как отсутствующий файл)
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'menu', { timeout: 120_000 });
  let v = await vinfo(page);
  expect(v, 'проигрыватель роликов на странице').not.toBeNull();
  expect([v!.now, v!.outcomes]).toEqual([null, []]);
  log.push(`первый импорт, «продолжить» сразу: заставки старта не показаны (готовы: ${JSON.stringify(v!.known)})`);
  // 3. ролики докодируются фоном, страница узнаёт о готовых (сигнал библиотеки)
  release(); // маршрут остаётся: задержанные и новые запросы воркера идут дальше сразу
  await expect.poll(async () => [...(await vinfo(page))!.known].sort().join(','), { timeout: 120_000 }).toBe('intro,josda,logo,scroll,ubi_logo');
  // 4. Prophecy → josda → Escape → заставка с текстом → Enter → провинция
  const pr = await prophecyAt(page);
  await clickAt(page, pr.x, pr.y);
  const josda = await passClip(page, 'josda', 'escape', log);
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'intro');
  await page.keyboard.press('Enter');
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  // 5. состояние рядом с триггером ролика миссии: built/m3-eve из лаборатории (те же файлы из IndexedDB) → .tsg
  const tsg = info.outputPath('m3.tsg');
  await builtTsg(context, 'built/m3-eve', tsg, errors);
  // 6. перезагрузка: заставки старта готовы — ubi_logo (доигрывает сам) → logo → intro (Escape) → меню
  await page.reload();
  const start = [await passClip(page, 'ubi_logo', 'end', log), await passClip(page, 'logo', 'escape', log), await passClip(page, 'intro', 'escape', log)];
  await expect(screenAttr(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  // 7. Load слот 1 → Realm → пуск времени → сутки → scroll (до окна брифинга) → Escape → окно М3
  await loadTsg(page, tsg);
  const scroll = await passClip(page, 'scroll', 'escape', log);
  await expect.poll(() => windowText(page), { timeout: 30_000 }).toBe('mission03_text_s0');
  v = await vinfo(page);
  console.log(`[video61-path] ${browserName}:\n  ${log.join('\n  ')}`);
  await info.attach('video61-path.txt', { body: log.join('\n'), contentType: 'text/plain' });
  // Chromium — полный путь: все ролики сыграли (доиграл / пропущен Escape); прочие — играет или пропуск без ошибки страницы
  if (browserName === 'chromium') {
    expect([josda, ...start, scroll].map(o => `${o.name}:${o.outcome}`)).toEqual(['josda:skipped', 'ubi_logo:ended', 'logo:skipped', 'intro:skipped', 'scroll:skipped']);
  } else for (const o of [josda, ...start, scroll]) expect(['ended', 'skipped', 'error'], JSON.stringify(o)).toContain(o.outcome);
  await expect(page.locator('#video-layer')).toHaveCount(0);
  expect(await rejections(page)).toEqual([]);
  expect(errors.filter(e => !(browserName === 'webkit' && /transcode-worker.*access control/.test(e)))).toEqual([]);
});
