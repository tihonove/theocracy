// Этап 102: снимки лаунчера и платформенных полос → PNG в ~/workspace/theocracy/work/102-launcher/ (вне git).
// Серверы — свои (порты этапа 5550–5557): дев-сервер «файлы с сервера» (5550: «готово», страница игры) и «принеси свои» (5551,
// VITE_GAME_FILES=user: нет файлов, проверка, импорт, ошибки — показ состояния ?demo=…, только дев-сервер).
//   node stages/102-launcher/src/shots.ts [--reuse] [--no-cloud]   (из корня worktree; --reuse — серверы 5550/5551 уже подняты)
// Что снимается (имена — how-to-run.md):
//   1. главный блок в каждом состоянии × широкий 1440×900 и телефон 390×844 × язык;
//   2. промежуточные размеры (768×1024, 1024×768, 1920×1080, 2560×1440, 1440×600) — «нет файлов», «готово + продолжить»,
//      все разделы раскрыты (страница целиком);
//   3. раздел «Файлы игры»: ролики (нет / не умеет кодировать / копирование / перекодирование / готово / с ошибками), музыка есть;
//   4. «база сохранений не открылась» — лаунчер (строка в «Сохранениях») и страница игры (полоса);
//   5. полоса «Сохранение НЕ записано» на странице игры (запись слота отказала QuotaExceededError) — классика, веб, телефон;
//   6. prefers-reduced-motion: бесконечных анимаций нет (без него — есть);
//   8. замечания 66 и 68: свой вид (родные картинки не отдаются) рядом с родным — own-ready, own-sections-open; страница игры —
//      play-{classic,web}-{wide,phone}, play-web-open (подсказка и музыка раскрыты), play-user-nofiles (принеси свои, файлов нет);
//   7. облако (не вошёл / вошёл / синхронизация / ошибка / конфликт / резерв; строка входа account-*, play-account-*) — проект cloud e2e этапа с LAUNCHER102_SHOTS
//      (свой сервер облака и подставной Google, порты 5552–5556) и полоса «НЕ записано» в полном экране (проект server,
//      play-save-failed-fullscreen-wide-ru), настоящая квота (play-save-failed-real-quota-wide-ru); --no-cloud — пропустить.
// Скрипт падает (код 1), если на любом снимке есть горизонтальная прокрутка или ошибка в консоли / необработанная ошибка страницы.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser, BrowserContextOptions, Page } from 'playwright';

const root = resolve(import.meta.dirname, '../../..');
const port = join(root, 'port');
const { chromium } = createRequire(join(port, 'package.json'))('playwright') as typeof import('playwright');
const OUT = process.env.SHOTS_DIR ?? join(homedir(), 'workspace/theocracy/work/102-launcher');
const SRV = Number(process.env.SHOTS_PORT ?? 5550), USR = SRV + 1; // число: порты этапа
const reuse = process.argv.includes('--reuse');
const SAVE = process.env.SHOTS_TSG ?? join(homedir(), 'workspace/theocracy/work/77-commanders-stuck/c77-riders.tsg');

type Size = { width: number; height: number };
const WIDE: Size = { width: 1440, height: 900 }, PHONE: Size = { width: 390, height: 844 };
const MAIN = { wide: WIDE, phone: PHONE } as const;
const SIZES: Record<string, Size> = { // промежуточные: планшет стоя и лёжа, Full HD, 2K, низкий широкий
  '768x1024': { width: 768, height: 1024 }, '1024x768': { width: 1024, height: 768 }, '1920x1080': { width: 1920, height: 1080 },
  '2560x1440': { width: 2560, height: 1440 }, '1440x600': { width: 1440, height: 600 },
};

function server(p: number, env: Record<string, string>): ChildProcess {
  // своя группа процессов: npx запускает vite дочерним — гасить всю группу (иначе vite остаётся на порту)
  return spawn('npx', ['vite', '--port', String(p), '--strictPort'], { cwd: port, env: { ...process.env, ...env }, stdio: 'ignore', detached: true });
}
async function waitUp(url: string): Promise<void> {
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url)).ok) return; } catch { /* ещё нет */ } await new Promise(r => setTimeout(r, 500)); }
  throw new Error(`не поднялся ${url}`);
}
const urls = { srv: `http://localhost:${SRV}/`, usr: `http://localhost:${USR}/` };
const SECTIONS = ['files', 'saves', 'screen', 'about'];
const BLOCK_SAVES_DB = () => {
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (this: IDBFactory, name: string, v?: number) {
    if (name === 'theocracy-saves') throw new DOMException('запрещено (снимок)', 'SecurityError');
    return open.call(this, name, v);
  };
};

let bad = 0;
const done: string[] = [];

/** Новая вкладка; ошибки консоли и страницы — в список (снимок с ними — замечание). */
async function open(browser: Browser, size: Size, lang: 'ru' | 'en', extra: BrowserContextOptions = {}, init?: () => void) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: lang === 'ru' ? 'ru-RU' : 'en-US', reducedMotion: 'reduce', ...extra });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  // ожидаемое: отказ записи, подставленный самим снимком (страница игры пишет его в консоль и показывает полосу)
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('(снимок)')) errors.push(`console: ${m.text()}`); });
  return { ctx, page, errors };
}
async function launcher(page: Page, base: 'srv' | 'usr', q: string, lang: string): Promise<void> {
  await page.goto(`${urls[base]}?${[q, `lang=${lang}`].filter(Boolean).join('&')}`);
  await page.waitForSelector('#ln-stage[data-phase]:not([data-phase=""])', { timeout: 60_000 });
  if (!q.startsWith('demo=checking')) await page.waitForFunction(() => document.getElementById('ln-stage')!.dataset.phase !== 'checking' || !!document.documentElement.dataset.demo, null, { timeout: 60_000 });
}
async function putSave(page: Page, keepOpen: boolean): Promise<void> {
  if (!existsSync(SAVE)) throw new Error(`нет сохранения ${SAVE} (SHOTS_TSG)`);
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#ln-open-tsg').setInputFiles(SAVE);
  await page.waitForSelector('#ln-continue', { timeout: 30_000 });
  if (!keepOpen) await page.locator('#ln-sec-saves > summary').click();
}
async function openSections(page: Page, list: string[]): Promise<void> {
  for (const o of list) if (await page.locator(`#ln-sec-${o}`).getAttribute('open') === null) await page.locator(`#ln-sec-${o} > summary`).click();
}
/** Снимок + проверки: горизонтальная прокрутка, ошибки. el — снимать только элемент. */
async function snap(page: Page, errors: string[], name: string, o: { full?: boolean; el?: string } = {}): Promise<void> {
  if (!o.el) await page.evaluate(() => window.scrollTo(0, 0)); // окно — с начала страницы (щелчки по разделам прокручивали)
  await page.waitForTimeout(400); // число: мс — шрифты и переходы
  const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  const file = join(OUT, `${name}.png`);
  if (o.el) await page.locator(o.el).screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: !!o.full });
  const over = sc.sw > sc.cw;
  if (over || errors.length) bad++;
  done.push(file);
  console.log(`${file}${over ? `  ГОРИЗОНТАЛЬНАЯ ПРОКРУТКА ${sc.sw} > ${sc.cw}` : ''}${errors.length ? `  ОШИБКИ: ${errors.join('; ')}` : ''}`);
}

/** Родные картинки из копии игры (замечание 66) не приходят — остаётся свой вид. */
const noNative = (page: Page) => page.route(/\/data\/realm\/panel\/options\.raw/, r => r.fulfill({ status: 200, contentType: 'application/octet-stream', body: '' })); // пустой файл — «не та картинка»
interface Shot { own?: boolean; name: string; base: 'srv' | 'usr'; q: string; open?: string[]; save?: boolean; full?: boolean; lang?: 'ru' | 'en'; el?: string; sizes?: Record<string, Size>; init?: () => void }
const MAIN_SHOTS: Shot[] = [
  { name: 'checking', base: 'usr', q: 'demo=checking' },
  { name: 'need-files', base: 'usr', q: '' },
  { name: 'importing', base: 'usr', q: 'demo=importing' },
  { name: 'importing-expand', base: 'usr', q: 'demo=importing-expand' },
  { name: 'error-not-game', base: 'usr', q: 'demo=error-not-game' },
  { name: 'error-incomplete', base: 'usr', q: 'demo=error-incomplete' },
  { name: 'error-quota', base: 'usr', q: 'demo=error-quota' },
  { name: 'error-storage', base: 'usr', q: 'demo=error-storage' },
  { name: 'ready', base: 'srv', q: '' },
  { name: 'ready-continue', base: 'srv', q: '', save: true },
  { name: 'sections-open', base: 'srv', q: '', save: true, open: SECTIONS, full: true },
  { name: 'need-files-sections', base: 'usr', q: '', open: SECTIONS, full: true },
  { name: 'need-files', base: 'usr', q: '', lang: 'en' },
  { name: 'ready-continue', base: 'srv', q: '', save: true, lang: 'en' },
  { name: 'sections-open', base: 'srv', q: '', save: true, open: SECTIONS, full: true, lang: 'en' },
  // промежуточные размеры
  { name: 'need-files', base: 'usr', q: '', sizes: SIZES },
  { name: 'ready-continue', base: 'srv', q: '', save: true, sizes: SIZES },
  { name: 'sections-open', base: 'srv', q: '', save: true, open: SECTIONS, full: true, sizes: SIZES },
  // раздел «Файлы игры»: ролики и музыка
  ...['videos-none', 'videos-noenc', 'videos-copying', 'videos-transcoding', 'videos-ready', 'videos-errors', 'music-have'].map((d): Shot =>
    ({ name: `files-${d}`, base: 'usr', q: `demo=${d}`, open: ['files'], el: '#ln-sec-files' })),
  { name: 'files-music-have', base: 'usr', q: 'demo=music-have', open: ['files'], el: '#ln-sec-files', lang: 'en' },
  // замечания 66, 69: тот же экран со своими камнем и рамкой
  { name: 'own-ready', base: 'srv', q: '', own: true },
  { name: 'own-sections-open', base: 'srv', q: '', own: true, save: true, open: SECTIONS, full: true },
  // база сохранений не открылась
  { name: 'saves-broken', base: 'srv', q: '', el: '#ln-sec-saves', init: BLOCK_SAVES_DB },
  { name: 'saves-broken', base: 'srv', q: '', el: '#ln-sec-saves', init: BLOCK_SAVES_DB, lang: 'en' },
];

async function launcherShots(browser: Browser): Promise<void> {
  for (const s of MAIN_SHOTS) for (const [vp, size] of Object.entries(s.sizes ?? MAIN)) {
    const lang = s.lang ?? 'ru';
    const { ctx, page, errors } = await open(browser, size, lang, {}, s.init);
    if (s.own) await noNative(page);
    await launcher(page, s.base, s.q, lang);
    if (s.base === 'srv' && !s.own) await page.waitForSelector('html[data-native="frame stone"]', { timeout: 30_000 });
    if (s.save) await putSave(page, !!s.open?.includes('saves'));
    await openSections(page, s.open ?? []);
    if (s.init === BLOCK_SAVES_DB) await page.waitForSelector('#ln-saves-broken:not([hidden])', { timeout: 30_000 });
    await snap(page, errors, `${s.name}-${vp}-${lang}`, { full: s.full, el: s.el });
    await ctx.close();
  }
}

/** prefers-reduced-motion: с ним бесконечных анимаций нет («Играть», фриз стоят); без него — идут. */
async function motionCheck(browser: Browser): Promise<void> {
  for (const motion of ['reduce', 'no-preference'] as const) {
    const { ctx, page, errors } = await open(browser, WIDE, 'ru', { reducedMotion: motion });
    await launcher(page, 'usr', 'demo=importing-expand', 'ru');
    await page.waitForTimeout(600); // число: мс — вход карточки закончился
    const running = await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && (a.effect?.getTiming().iterations ?? 1) === Infinity).length);
    const ok = motion === 'reduce' ? running === 0 : running > 0;
    if (!ok || errors.length) bad++;
    console.log(`prefers-reduced-motion: ${motion} — бесконечных анимаций: ${running}${ok ? '' : '  НЕ ТАК'}${errors.length ? `  ОШИБКИ: ${errors.join('; ')}` : ''}`);
    await ctx.close();
  }
}

/** Страница игры: «Продолжить» со своим .tsg → Realm; запись слота отказывает QuotaExceededError → полоса. И база не открылась. */
async function playShots(browser: Browser): Promise<void> {
  for (const [vp, size] of Object.entries(MAIN)) {
    for (const mode of ['classic', 'web']) {
      const { ctx, page, errors } = await open(browser, size, 'ru');
      await page.goto(`${urls.srv}play.html?${mode}&mute`);
      await page.waitForSelector('#state[data-screen="menu"]', { timeout: 90_000 });
      await snap(page, errors, `play-${mode}-${vp}-ru`, { full: true });
      if (mode === 'web') { await page.locator('#keys-note > summary').click(); await page.locator('#music summary').first().click(); await snap(page, errors, `play-web-open-${vp}-ru`, { full: true }); }
      await ctx.close();
    }
    const { ctx, page, errors } = await open(browser, size, 'ru');
    await page.goto(`${urls.usr}play.html`);
    await page.waitForSelector('#uploader', { timeout: 60_000 });
    await snap(page, errors, `play-user-nofiles-${vp}-ru`, { full: true });
    await ctx.close();
  }
  const tsg = readFileSync(SAVE);
  const cases: [string, Size, string][] = [['classic-wide', WIDE, 'classic'], ['web-wide', WIDE, 'web'], ['web-phone', PHONE, 'web'], ['web-1024x768', SIZES['1024x768'], 'web']];
  for (const [name, size, mode] of cases) {
    const { ctx, page, errors } = await open(browser, size, 'ru');
    await page.goto(urls.srv);
    await page.waitForSelector('#ln-stage[data-phase="ready"]', { timeout: 60_000 });
    await page.evaluate(b => (window as never as { __ln: { putSlot(i: number, b: Uint8Array): Promise<void> } }).__ln.putSlot(0, new Uint8Array(b)), [...tsg]);
    await page.goto(`${urls.srv}play.html?${mode}&mute&load=1`);
    await page.waitForSelector('#state[data-screen="realm"]', { timeout: 90_000 });
    await page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
        if (typeof k === 'string' && k.startsWith('save/')) throw new DOMException('квота исчерпана (снимок)', 'QuotaExceededError');
        return put.call(this, v, k);
      };
      (window as never as { theo: { act(a: unknown): void } }).theo.act({ type: 'saveSlot', slot: 2, name: 'снимок' });
    });
    await page.waitForSelector('#save-alert:not([hidden])', { timeout: 30_000 });
    await snap(page, errors, `play-save-failed-${name}-ru`);
    await ctx.close();
  }
  const { ctx, page, errors } = await open(browser, WIDE, 'ru', {}, BLOCK_SAVES_DB);
  await page.goto(`${urls.srv}play.html?web&mute`);
  await page.waitForSelector('#save-alert:not([hidden])', { timeout: 90_000 });
  await snap(page, errors, 'play-saves-broken-web-wide-ru');
  await ctx.close();
}

function cloudShots(): void {
  const r = spawnSync('npx', ['playwright', 'test', '-c', 'playwright.launcher102.config.ts', '--project', 'cloud', '--project', 'server',
    '-g', 'облако на лаунчере|вход на виду|полный экран|настоящая квота', '--reporter=line'],
    { cwd: port, env: { ...process.env, E2E_PORT: '5552', LAUNCHER102_SHOTS: OUT }, stdio: 'inherit' });
  if (r.status !== 0) { bad++; console.log('e2e облака / полного экрана упал — их снимки не сняты'); }
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const procs = reuse ? [] : [server(SRV, { VITE_PLAY_MODE: '' }), server(USR, { VITE_GAME_FILES: 'user' })];
  try {
    await waitUp(urls.srv); await waitUp(urls.usr);
    const browser = await chromium.launch();
    await launcherShots(browser);
    await motionCheck(browser);
    await playShots(browser);
    await browser.close();
  } finally {
    for (const p of procs) { try { process.kill(-p.pid!); } catch { /* уже нет */ } }
  }
  if (!process.argv.includes('--no-cloud')) cloudShots();
  console.log(`снято сейчас: ${done.length}; всего снимков: ${readdirSync(OUT).filter(f => f.endsWith('.png')).length} в ${OUT}${bad ? `; с замечаниями: ${bad}` : ''}`);
  if (bad) process.exitCode = 1;
}

await main();
