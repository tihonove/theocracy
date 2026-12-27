// Этап 102: лаунчер — первая страница (index.html). Свой конфиг — playwright.launcher102.config.ts (проекты server, user,
// user-phone, cloud); в общем e2e — проект dev («файлы с сервера»), тесты других режимов и проектов там пропускаются.
//   • файлы с сервера (server): «готово» → «Играть» → страница игры (меню), широкий экран и телефон; свой .tsg в слот →
//     «Продолжить» → play.html?load=1 → сразу Realm (широкий и телефон); сохранение в игре с именем (Save → слот 5 → имя → Ok) →
//     лаунчер показывает это имя в «Продолжить» и в списке слотов; Tab доходит до «Играть», фокус виден; нет горизонтальной прокрутки;
//   • иконка полного экрана в углу кадра (замечание 74): веб и классика × широкий и телефон; провинция и Realm;
//     пока идёт ролик — иконки нет (веб и классика);
//   • прямые адреса живут: ?lab и параметры лаборатории — лаборатория, ?classic — пересылка на play.html?classic;
//   • принеси свои (user, user-phone): нет файлов → настоящий импорт папки игры → виден ход (фриз) → «готово» → «Играть» → меню;
//     перезагрузка лаунчера → сразу «готово»; чужой файл → «не те файлы» → «Принести ещё раз» открывает выбор → импорт → «Играть»;
//     «Удалить файлы игры» → снова «нет файлов»; показ импорта (?demo); образ диска (LAUNCHER102_IMAGE=1, долгий; нет образа —
//     пропуск): ход раскрытия и роликов, музыка и ролики в «Файлы игры» — есть, «Играть»;
//   • облако (cloud): блок на языке страницы во всех состояниях — не вошёл (ни одного запроса к облаку и Google), вошёл,
//     синхронизация, ошибка сервера, конфликт → «Взять из облака» → резерв; вход на виду (замечания 72, 73): строка в шапке и на
//     странице игры — один щелчок → окно Google → кто вошёл, ошибка, выход; снимки — LAUNCHER102_SHOTS=<каталог>.
import { chromium, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync as readFile } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { E2E_WHO, fakeGoogle, googleSignIn } from './helpers/gis.ts';
import { settled } from './helpers/wait.ts';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
const filesMode = async (page: Page) => { await page.waitForSelector('html[data-files]', { state: 'attached', timeout: 30_000 }); return page.locator('html').getAttribute('data-files'); };
const project = () => test.info().project.name;
const PHONE = { width: 390, height: 844 };
const FOLDER = process.env.LAUNCHER102_FOLDER ?? join(homedir(), 'workspace/theocracy/raw/installed');
const IMAGES = process.env.IMAGES_DIR ?? join(homedir(), 'workspace/theocracy/raw/images');
const IMG = { mdf: join(IMAGES, 'THEOCRACY_DISC2.mdf'), mds: join(IMAGES, 'THEOCRACY_DISC2.mds') };
const SHOTS = process.env.LAUNCHER102_SHOTS;
const stage = (page: Page) => page.locator('#ln-stage');
const noHScroll = async (page: Page) => {
  const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sc.sw, 'горизонтальная прокрутка').toBeLessThanOrEqual(sc.cw);
};
const shot = async (page: Page, name: string, full = false) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(300); // число: мс — переходы
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
};

/** «Файлы с сервера», не проект облака (там те же тесты не повторяем). */
async function serverOnly(page: Page): Promise<void> {
  await page.goto('/');
  test.skip(await filesMode(page) !== 'server' || project() === 'cloud', 'режим «файлы с сервера» (проекты server и dev)');
}

/** Сохранение для «Продолжить»: лаборатория (стартовое состояние) → «сохранить .tsg». */
async function labSave(page: Page): Promise<Buffer> {
  await page.goto('/?view=table&state=init&t=2');
  await expect(page.locator('#date')).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 60_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const { readFileSync } = await import('node:fs');
  return readFileSync((await dl.path())!);
}
async function putTsg(page: Page, tsg: Buffer, name = 'mine.tsg') {
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#ln-open-tsg').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: tsg });
  await expect(page.locator('#ln-open-status')).toContainText(/(слот|slot) \d/, { timeout: 30_000 });
}

/** Кадр классики 800×600: точка картинки → точка страницы. */
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: кадр 800×600
  await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

/** Картинка оформления: переменная CSS (decor.ts) — свой SVG или blob из копии игры. */
const tx = (page: Page, name: string) => page.evaluate(n => document.documentElement.style.getPropertyValue(n), name);
const ownDecor = async (page: Page) => {
  await expect(page.locator('html')).not.toHaveAttribute('data-native', /./);
  for (const n of ['--tx-frame', '--tx-stone']) expect(await tx(page, n), n).toMatch(/^url\("data:image\/svg/);
};
/** Замечание 69: обложка — фоном сцены, грузится, 800×600, место на экране 4:3; других картинок-заголовков нет. */
const cover = async (page: Page) => {
  const c = await page.locator('.ln-scene i').evaluate(async e => {
    const url = /url\("([^"]+)"\)/.exec(getComputedStyle(e).backgroundImage)?.[1] ?? '', img = new Image(), r = e.getBoundingClientRect();
    img.src = url; await img.decode();
    return { url, size: [img.naturalWidth, img.naturalHeight], ratio: r.width / r.height, images: document.querySelectorAll('.ln-scene *, .ln-hero img, .ln-hero h1 svg').length };
  });
  expect(c.url).toMatch(/\/cover[\w.-]*\.webp/);
  expect(c.size).toEqual([800, 600]);
  expect(c.ratio).toBeCloseTo(4 / 3, 2);
  expect(c.images).toBe(1);
};
/** Места главного блока, «Играть» и разделов — для «подмена картинок не двигает раскладку». */
const boxes = (page: Page) => page.evaluate(() => ['#ln-stage', '.ln-sections', '.ln-scene', '.ln-foot'].map(s => { const r = document.querySelector(s)!.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));

/** То же в любом режиме: меню 800×600 — по центру кадра W×600. */
async function clickMenu(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width), b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); // число: картинка 800×600
  await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

// ---------------------------------------------------------------- файлы с сервера

for (const [name, vp] of [['широкий экран', null], ['телефон', PHONE]] as const) {
  test(`файлы с сервера (${name}): лаунчер «готово» → Играть → страница игры, меню`, async ({ page }) => {
    await serverOnly(page);
    if (vp) await page.setViewportSize(vp);
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    await expect(page.locator('.ln-title')).toHaveText('THEOCRACY');
    await expect(page.locator('html')).toHaveAttribute('data-native', 'frame stone', { timeout: 30_000 }); // замечание 66: картинки — из копии игры, на лету
    expect(await tx(page, '--tx-frame')).toMatch(/^url\("blob:/);
    await cover(page);
    const play = page.locator('#ln-play');
    await expect(play).toBeVisible();
    await expect(play).toHaveAttribute('href', /^play\.html/);
    await noHScroll(page);
    await play.click();
    await expect(page).toHaveURL(/\/play\.html/);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    expect(errors).toEqual([]);
  });
}

test('клавиатура: Tab доходит до «Играть», фокус виден на кнопках, разделах, выборах; язык переключается и запоминается', async ({ page }) => {
  await serverOnly(page);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  let found = false;
  for (let i = 0; i < 12 && !found; i++) { // число: шагов Tab — шапка (знак, RU, EN), затем «Играть»
    await page.keyboard.press('Tab');
    found = await page.evaluate(() => document.activeElement?.id === 'ln-play');
  }
  expect(found, 'Tab не дошёл до «Играть»').toBe(true);
  const outline = (sel: string) => page.locator(sel).first().evaluate(e => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth);
  expect(await outline('#ln-play')).toMatch(/^solid [1-9]/);
  // дальше по Tab — разделы (summary), внутри — select, кнопки облака: у каждого видимая рамка фокуса
  for (const s of ['files', 'saves', 'screen', 'about']) await page.locator(`#ln-sec-${s} > summary`).click();
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) { // число: шагов Tab — вся страница
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const label = e.closest('label.ln-file, .ln-choice'); // скрытые поля — рамка у подписи / плашки
      const box = label ? getComputedStyle(label.matches('.ln-choice') ? label.querySelector('.ln-choice-box')! : label) : cs;
      return { tag: e.tagName.toLowerCase(), ok: box.outlineStyle !== 'none' && parseFloat(box.outlineWidth) >= 1 };
    });
    if (!f) continue;
    seen.add(f.tag);
    expect(f.ok, `фокус не виден: ${f.tag}`).toBe(true);
  }
  expect([...seen]).toEqual(expect.arrayContaining(['a', 'button', 'summary', 'select', 'input']));
  await page.locator('[data-act="lang"][data-lang="en"]').click();
  await expect(page.locator('#ln-play')).toContainText('Play');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.locator('#ln-play')).toContainText('Play', { timeout: 30_000 });
  await page.locator('[data-act="lang"][data-lang="ru"]').click();
  await expect(page.locator('#ln-play')).toContainText('Играть');
});

test('родные картинки подменяют свои без сдвига раскладки (замечание 66)', async ({ page }) => {
  await serverOnly(page);
  let open = () => {};
  const gate = new Promise<void>(r => { open = r; });
  await page.route(/\/game\/.*\.raw$/, async r => { await gate; await r.continue(); });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await page.waitForTimeout(600); // число: мс — вход карточки
  await ownDecor(page);
  const before = await boxes(page);
  open();
  await expect(page.locator('html')).toHaveAttribute('data-native', 'frame stone', { timeout: 30_000 });
  expect(await boxes(page)).toEqual(before);
});

for (const [name, vp] of [['широкий экран', null], ['телефон', PHONE]] as const) {
  test(`страница игры: управление прибрано и доступно (${name}, замечание 68)`, async ({ page }) => {
    await serverOnly(page);
    if (vp) await page.setViewportSize(vp);
    const errors = watchErrors(page);
    await page.goto('/play.html?web&mute');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    for (const [box, items] of [['#bar', ['#launcher-link', '#account [data-act="signin"]', '#btn-fs', '#btn-lock', '#sel-scale', '#sel-realmfill']],
      ['#p-saves', ['#dl-slot', '#dl-btn', '#dl-all-btn', '#open-slot', '#open-tsg', '#cloud [data-act="signin"]']],
      ['#p-files', ['#files-bar', '#cache-reset', '#music-block']], ['#p-keys', ['#keys-note']], ['#foot', ['#state', '#lab-link', '#privacy-link']]] as const)
      for (const i of items) await expect(page.locator(`${box} ${i}`), `${box} ${i}`).toBeVisible();
    await noHScroll(page);
    // кадр — первым и во всю высоту окна, управление — под ним
    const game = (await page.locator('#game').boundingBox())!, bar = (await page.locator('#bar').boundingBox())!;
    expect([game.y, game.height]).toEqual([0, page.viewportSize()!.height]);
    expect(bar.y).toBeGreaterThanOrEqual(game.height);
    // ничего не вылезает за свою плиту
    const out = await page.evaluate(() => [...document.querySelectorAll('#panels > section')].flatMap(s => { const b = s.getBoundingClientRect();
      return [...s.querySelectorAll('select, button, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < b.left || r.right > b.right); }).map(e => e.id); }));
    expect(out).toEqual([]);
    await page.locator('#dl-all-btn').click();
    await expect(page.locator('#dl-all-status')).toHaveText('сохранений нет');
    await page.locator('#launcher-link').click();
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    expect(errors).toEqual([]);
  });
}

// замечание 67: Exit стартового экрана игры → «Are you sure…» → Yes — лаунчер (оба режима); No — остаёмся
for (const mode of ['classic', 'web'] as const) {
  test(`Exit стартового экрана игры выходит на лаунчер (${mode})`, async ({ page }) => {
    await serverOnly(page);
    const errors = watchErrors(page);
    await page.goto(`/play.html?${mode}&mute`);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.evaluate(() => { (window as never as { theo: { videos: { queue: unknown[] } } }).theo.videos.queue.length = 0; });
    const exitOpen = () => page.evaluate(() => !!(window as never as { theo: { shell: { windows?: { menuExit?: boolean } } } }).theo.shell.windows?.menuExit);
    await clickMenu(page, 40, 560); // Exit (menu.cfg: 20, 550)
    await expect.poll(exitOpen).toBe(true);
    await clickMenu(page, 433, 332); // No (cConfirmVO)
    await expect.poll(exitOpen).toBe(false);
    await expect(page).toHaveURL(/\/play\.html/);
    await clickMenu(page, 40, 560);
    await expect.poll(exitOpen).toBe(true);
    await clickMenu(page, 366, 332); // Yes
    await expect(page).toHaveURL(u => u.pathname === '/' && u.search === '');
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    expect(errors).toEqual([]);
  });
}

for (const [name, vp] of [['широкий экран', null], ['телефон', PHONE]] as const) {
  test(`свой .tsg в слот → «Продолжить» → play.html?load=1 → сразу Realm (${name}); режим «Классика» — в адресе`, async ({ page }) => {
    await serverOnly(page);
    const tsg = await labSave(page);
    if (vp) await page.setViewportSize(vp);
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    await putTsg(page, tsg);
    await expect(page.locator('.ln-slot[data-slot="0"]')).toBeVisible();
    // режим — «Классика» (сервер e2e по умолчанию тоже classic: в адресе ничего; «Веб» — ?web)
    await page.locator('#ln-sec-screen > summary').click();
    await page.locator('input[name="ln-mode"][value="web"]').check({ force: true });
    await expect(page.locator('#ln-continue')).toHaveAttribute('href', /web/);
    await page.locator('input[name="ln-mode"][value="classic"]').check({ force: true });
    const cont = page.locator('#ln-continue');
    await expect(cont).toHaveAttribute('href', 'play.html?load=1');
    await noHScroll(page);
    await cont.scrollIntoViewIfNeeded();
    await cont.click();
    await expect(page).toHaveURL(/\/play\.html\?load=1$/);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
    // чужой файл — не сохранение
    await page.goto('/');
    await page.locator('#ln-sec-saves > summary').click();
    await page.locator('#ln-open-tsg').setInputFiles({ name: 'junk.tsg', mimeType: 'application/octet-stream', buffer: Buffer.from('not a save') });
    await expect(page.locator('#ln-open-status')).toContainText('junk.tsg');
    await expect(page.locator('#ln-open-status')).toHaveClass(/ln-bad/);
    expect(errors).toEqual([]);
  });
}

test('сохранение в игре с именем (Realm → Save → слот 5 → имя → Ok) → лаунчер: «Продолжить» с этим именем, слот 5', async ({ page }) => {
  await serverOnly(page);
  test.setTimeout(300_000);
  const tsg = await labSave(page);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await putTsg(page, tsg);
  await page.locator('#ln-continue').click();
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  await page.keyboard.press('F5'); // Save
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'save', { timeout: 30_000 });
  await settled(page);
  await clickAt(page, 400, 156 + 31 * 4); // число: слот 5 → окно имени (дата, курсор в начале)
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { saveName: string | null } } }).theo.shell.saveName)).not.toBeNull();
  await page.keyboard.type('launcher '); // клавиши — по месту, как в оригинале (регистр — как у игры)
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  expect(name).toMatch(/^launcher \d{4}\/\d{2}\/\d{2}$/);
  await clickAt(page, 364, 330); // число: Ok окна имени
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await settled(page);
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  const cont = page.locator('#ln-continue');
  await expect(cont).toHaveAttribute('href', 'play.html?load=5');
  await expect(cont.locator('small')).toHaveText(new RegExp(`^[«“]${name.replace(/[/.]/g, '\\$&')}[»”] · (слот|slot) 5$`)); // язык — браузера
  await page.locator('#ln-sec-saves > summary').click();
  await expect(page.locator('.ln-slot[data-slot="4"] .ln-slot-t')).toHaveText(name);
  await expect(page.locator('.ln-slot[data-slot="4"]')).toHaveClass(/is-last/);
  expect(errors).toEqual([]);
});

// замечание 64: полоса «Сохранение НЕ записано» в полном экране (веб-режим, Alt+Enter — полный экран обёртки #game и захват курсора)
type Lock = { fullscreen: string | null; locked: boolean; wanted: boolean };
const lockOf = (page: Page) => page.evaluate(() => (window as never as { __theo: { lock(): Lock } }).__theo.lock());
/** Запись слотов в IndexedDB отказывает QuotaExceededError (в странице, как при заполненной квоте). */
const failSaves = (page: Page, on: boolean) => page.evaluate(on => {
  const w = window as never as { __full?: boolean; __putPatched?: boolean };
  w.__full = on;
  if (w.__putPatched) return;
  w.__putPatched = true;
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
    if (w.__full && typeof k === 'string' && k.startsWith('save/')) throw new DOMException('квота исчерпана (e2e)', 'QuotaExceededError');
    return put.call(this, v, k);
  };
}, on);
/** Сохранение в слот — то же действие, что Ok окна Save (shell.ts saveSlot → AppSession.act); окно Save в полном экране не водим. */
const saveSlot = (page: Page, slot: number, name: string) => page.evaluate(([slot, name]) =>
  (window as never as { theo: { act(a: unknown): void } }).theo.act({ type: 'saveSlot', slot, name }), [slot, name] as const);

test('полный экран (веб, Alt+Enter): запись слота отказала → полоса видна внутри полноэкранного элемента, не перекрыта, захват курсора снят, кнопки нажимаются, партия скачивается; место вернули → записано', async ({ page }) => {
  await serverOnly(page);
  test.skip(project() !== 'server', 'проект server (свой конфиг)');
  const tsg = await labSave(page);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await putTsg(page, tsg);
  await page.goto('/play.html?web&mute&load=1');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lockOf(page)).fullscreen).toBe('game');
  await expect.poll(async () => (await lockOf(page)).locked).toBe(true); // вход в полный экран включает захват
  await failSaves(page, true);
  await saveSlot(page, 2, 'fs full');
  const alert = page.locator('#save-alert');
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(alert).toContainText('Сохранение в слот 3 НЕ записано');
  await expect(alert).toContainText('места');
  expect(await page.evaluate(() => !!document.fullscreenElement?.contains(document.getElementById('save-alert')))).toBe(true);
  await expect.poll(async () => (await lockOf(page)).locked, { message: 'захват курсора снят — к кнопкам можно подвести мышь' }).toBe(false);
  expect((await lockOf(page)).fullscreen).toBe('game'); // полный экран остаётся
  expect((await lockOf(page)).wanted).toBe(true); // режим захвата тот же: вернуть — щелчок по кадру
  await page.waitForTimeout(800); // число: мс — дольше окна синтеза Escape (LOCK.escWindowMs): своя потеря — Escape игре нет
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');
  // не перекрыта: в середине каждой кнопки сверху — она сама; полоса — в пределах экрана
  const vp = page.viewportSize()!;
  for (const act of ['game', 'all', 'close']) {
    const top = await alert.locator(`button[data-act="${act}"]`).evaluate(b => {
      const r = b.getBoundingClientRect();
      const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { hit: e === b, r: [r.left, r.top, r.right, r.bottom] };
    });
    expect(top.hit, `кнопка ${act} перекрыта`).toBe(true);
    expect(top.r[0] >= 0 && top.r[1] >= 0 && top.r[2] <= vp.width && top.r[3] <= vp.height, `кнопка ${act} за краем: ${top.r}`).toBe(true);
  }
  await shot(page, 'play-save-failed-fullscreen-wide-ru');
  const dl = page.waitForEvent('download');
  await alert.locator('button[data-act="game"]').click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^theocracy-\d{8}-\d{4}\.tsg$/);
  const { readFileSync } = await import('node:fs');
  const bytes = readFileSync((await file.path())!);
  expect(bytes.length).toBeGreaterThan(10_000); // число: байт — партия, не пустышка
  const dz = page.waitForEvent('download');
  await alert.locator('button[data-act="all"]').click();
  expect((await dz).suggestedFilename()).toMatch(/\.zip$/);
  await alert.locator('button[data-act="close"]').click();
  await expect(alert).toBeHidden();
  expect((await lockOf(page)).fullscreen).toBe('game');
  // место вернули — запись проходит, полоса не появляется
  await failSaves(page, false);
  await saveSlot(page, 2, 'fs room');
  await settled(page);
  await expect.poll(() => page.evaluate(() => (window as never as { __theo: { slot(i: number): Promise<string | null> } }).__theo.slot(2))).not.toBeNull();
  await expect(alert).toBeHidden();
  expect(errors.filter(e => !e.includes('квота исчерпана (e2e)'))).toEqual([]);
});

test('партию не удалось записать (saveGame бросил: поле вне формата) → полоса «ошибка формата» со слотом и именем; «скачать текущую партию» честно говорит «нельзя»; «все сохранения» отдаёт архив', async ({ page }) => {
  await serverOnly(page);
  test.skip(project() !== 'server', 'проект server (свой конфиг)');
  const tsg = await labSave(page);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await putTsg(page, tsg);
  await page.goto('/play.html?classic&mute&load=1');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
  type Theo = { theo: { game: { state: { save: { game: { realm: { day: number } } } } } } };
  const day = await page.evaluate(() => { const r = (window as never as Theo).theo.game.state.save.game.realm; const d = r.day; r.day = -100; return d; }); // число: как у человека
  await saveSlot(page, 3, 'dragon');
  const alert = page.locator('#save-alert');
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(alert).toContainText('Сохранение в слот 4 («dragon») НЕ записано: партию не удалось записать (ошибка формата: SaveFormatError');
  await expect(alert).toContainText('ошибка игры');
  await expect(alert).not.toContainText('Не хватает места');
  const game = alert.locator('button[data-act="game"]');
  await game.click();
  await expect(game).toContainText('текущую партию записать нельзя');
  await expect(game).toContainText('-100');
  await expect(alert.locator('button[data-act="all"]')).toContainText('прежние слоты целы');
  const dz = page.waitForEvent('download');
  await alert.locator('button[data-act="all"]').click();
  expect((await dz).suggestedFilename()).toMatch(/\.zip$/);
  expect(await page.evaluate(() => (window as never as { __theo: { slot(i: number): Promise<string | null> } }).__theo.slot(3))).toBeNull();
  // поле в порядке — следующее сохранение записывается (очередь идёт)
  await page.evaluate(d => { (window as never as Theo).theo.game.state.save.game.realm.day = d; }, day);
  await saveSlot(page, 3, 'fixed');
  await settled(page);
  await expect.poll(() => page.evaluate(() => (window as never as { __theo: { slot(i: number): Promise<string | null> } }).__theo.slot(3))).not.toBeNull();
  // ошибок страницы нет (щелчок «скачать партию» не бросил); в консоли — только сам отказ шага
  expect(errors.filter(e => !/шаг очереди страницы не выполнен/.test(e))).toEqual([]);
});

// Настоящая квота: CDP Storage.overrideQuotaForOrigin действует только в постоянном профиле (у обычного контекста Playwright —
// профиль «инкогнито»: ответ {} и overrideActive, но запись не ограничена); navigator.storage.estimate() подмену не видит.
test('настоящая квота (CDP, постоянный профиль): место кончилось → сохранение → полоса «НЕ записано … места»; освободили → записано', async ({ page }) => {
  await serverOnly(page);
  test.skip(project() !== 'server', 'проект server (свой конфиг)');
  test.setTimeout(300_000);
  const tsg = await labSave(page);
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'ln102-quota-'));
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 1440, height: 900 }, baseURL: test.info().project.use.baseURL, locale: 'ru-RU' });
  try {
    const p = ctx.pages()[0] ?? await ctx.newPage();
    const errors = watchErrors(p);
    // квота — до первой записи источника и один раз (позже браузер подмену не применяет: проверено, overrideActive=false)
    const cdp = await ctx.newCDPSession(p);
    const origin = new URL(test.info().project.use.baseURL!).origin;
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 24 * 1024 * 1024 }); // число: байт — 24 МБ
    await p.goto('/');
    await expect(stage(p)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    await putTsg(p, tsg);
    await p.goto('/play.html?classic&mute&load=1');
    await expect(p.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
    await settled(p);
    const u0 = await cdp.send('Storage.getUsageAndQuota', { origin });
    expect(u0.overrideActive).toBe(true);
    // забить остаток посторонней базой, пока браузер не откажет (настоящий QuotaExceededError)
    const filled = await p.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res, rej) => { const q = indexedDB.open('ln102-filler', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      for (let i = 0; i < 160; i++) { // число: шагов по 256 КБ — больше квоты
        try {
          await new Promise((res, rej) => { const t = db.transaction('s', 'readwrite'); t.objectStore('s').put(new Blob([crypto.getRandomValues(new Uint8Array(65536)), crypto.getRandomValues(new Uint8Array(65536)), crypto.getRandomValues(new Uint8Array(65536)), crypto.getRandomValues(new Uint8Array(65536))]), i); t.oncomplete = res; t.onabort = () => rej(t.error); });
        } catch (e) { db.close(); return (e as DOMException).name; }
      }
      db.close();
      return 'не отказало';
    });
    expect(filled).toBe('QuotaExceededError');
    await saveSlot(p, 2, 'quota full');
    const alert = p.locator('#save-alert');
    await expect(alert).toBeVisible({ timeout: 30_000 });
    await expect(alert).toContainText('Сохранение в слот 3 НЕ записано');
    await expect(alert).toContainText('места');
    await expect(alert.locator('.save-alert-why')).toContainText('QuotaExceededError');
    await shot(p, 'play-save-failed-real-quota-wide-ru');
    const dl = p.waitForEvent('download');
    await alert.locator('button[data-act="game"]').click();
    expect((await dl).suggestedFilename()).toMatch(/\.tsg$/);
    await alert.locator('button[data-act="close"]').click();
    expect(await p.evaluate(() => (window as never as { __theo: { slot(i: number): Promise<string | null> } }).__theo.slot(2))).toBeNull();
    // освободили место (удалили постороннее) → следующее сохранение записано, полосы нет
    await p.evaluate(() => new Promise((res, rej) => { const q = indexedDB.deleteDatabase('ln102-filler'); q.onsuccess = res; q.onerror = () => rej(q.error); }));
    await saveSlot(p, 2, 'quota room');
    await settled(p);
    await expect.poll(() => p.evaluate(() => (window as never as { __theo: { slot(i: number): Promise<string | null> } }).__theo.slot(2))).not.toBeNull();
    await expect(alert).toBeHidden();
    expect(errors.filter(e => !/QuotaExceededError|шаг очереди/.test(e))).toEqual([]);
  } finally {
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('прямые адреса: ?lab и параметры лаборатории — лаборатория; ?classic — пересылка на play.html?classic', async ({ page }) => {
  await serverOnly(page);
  await page.goto('/?lab');
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 60_000 });
  await expect(page).toHaveTitle('Theocracy — лаборатория');
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#date')).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 60_000 });
  await expect(page.locator('#controls a[href="?lab"]')).toBeVisible(); // «← список» — на ?lab (корень — лаунчер)
  await page.goto('/?classic&mute');
  await expect(page).toHaveURL(/\/play\.html\?classic&mute$/);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await expect(page.locator('#launcher-link')).toHaveAttribute('href', './');
});

// ---------------------------------------------------------------- замечание 74: иконка полного экрана в углу кадра

type Ev = { kind: string; x?: number; y?: number; button?: number };
type IconHooks = { theo: { input(e: Ev): void }; __ev: Ev[]; __theo: { lock(): { point: { x: number; y: number } } } };
/** Что получает игра (кроме движений): подмена AppSession.input, как в wide-fullscreen.spec.ts. */
const spyInput = (page: Page) => page.evaluate(() => {
  const w = window as never as IconHooks, orig = w.theo.input.bind(w.theo);
  w.__ev = [];
  w.theo.input = e => { if (e.kind !== 'move') w.__ev.push(e); orig(e); };
});
const inputs = (page: Page) => page.evaluate(() => (window as never as IconHooks).__ev.splice(0).map(e => e.kind));
const fsId = (page: Page) => page.evaluate(() => document.fullscreenElement?.id ?? null);
/** Под захватом: движение — событием с movementX/Y, нажатие — событием canvas (как wide-fullscreen.spec.ts). */
const relMove = (page: Page, dx: number, dy: number) => page.evaluate(([movementX, movementY]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })); }, [dx, dy]);
const lockedClick = async (page: Page) => {
  for (const type of ['mousedown', 'mouseup']) { await page.evaluate(t => { document.getElementById('screen')!.dispatchEvent(new MouseEvent(t, { button: 0, bubbles: true, cancelable: true })); }, type); await page.waitForTimeout(100); } // число: мс
};

for (const mode of ['web', 'classic'] as const) for (const [size, vp] of [['wide', { width: 1440, height: 900 }], ['phone', PHONE]] as const) {
  test(`иконка полного экрана (${mode}, ${size}): в углу кадра, подсказка, щелчок — полный экран, в нём — выход; щелчок рядом — игре`, async ({ page }) => {
    await serverOnly(page);
    test.skip(project() !== 'server', 'проект server (свой конфиг)');
    await page.setViewportSize(vp);
    const errors = watchErrors(page);
    await page.goto(`/play.html?${mode}&mute&lang=ru`);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    const icon = page.locator('#fs-icon'), pic = icon.locator('.fs-icon-pic'), tip = icon.locator('.fs-icon-tip');
    await expect(icon).toBeVisible();
    await noHScroll(page);
    // место: у правого нижнего угла кадра; телефон в вебе — под кадром (кадр мелкий, под ним поле)
    const at = async () => { const c = (await page.locator('#screen').boundingBox())!, i = (await icon.boundingBox())!; return { dx: c.x + c.width - i.x - i.width, dy: c.y + c.height - i.y - i.height, i, c }; };
    const p = await at();
    expect(Math.abs(p.dx)).toBeLessThan(1);
    if (mode === 'web' && size === 'phone') expect(p.i.y).toBeGreaterThan(p.c.y + p.c.height); else expect(Math.abs(p.dy)).toBeLessThan(1);
    // незаметна; под мышью — ярко и с подсказкой (только работающие клавиши)
    const enter = mode === 'web' ? 'На весь экран (Alt+Enter)' : 'На весь экран';
    await page.mouse.move(p.c.x + 5, p.c.y + 5); // число: угол кадра
    await expect(icon).toHaveAttribute('aria-label', enter);
    await expect(pic).toHaveCSS('opacity', '0.55');
    await expect(tip).toBeHidden();
    await shot(page, `${mode}-${size}`);
    await icon.hover();
    await expect(pic).toHaveCSS('opacity', '1');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText(enter);
    const t = (await tip.boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(0);
    await shot(page, `${mode}-${size}-hover`);
    // щелчок рядом (левее и выше) доходит до игры; щелчок по иконке — нет
    await spyInput(page);
    for (const [x, y] of mode === 'web' && size === 'phone' ? [[p.i.x + 16, p.c.y + p.c.height - 3]] : [[p.i.x - 3, p.i.y + 16], [p.i.x + 16, p.i.y - 3]]) { // число: пикс. от края
      await page.mouse.click(x!, y!);
      expect(await inputs(page)).toEqual(['down', 'up']);
    }
    await icon.click();
    await expect.poll(() => fsId(page)).toBe('game');
    expect((await inputs(page))).toEqual([]);
    expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('fs-icon'); // Enter и пробел — игре
    // полный экран: иконка внутри него, вид и подпись — «выйти»; кадр по центру, пропорции 4:3 (классика) или во весь экран
    await expect(icon).toHaveAttribute('data-fs', 'exit');
    await expect(icon).toHaveAttribute('aria-label', /^Выйти из полного экрана \((Alt\+Enter или )?(удерживать )?Esc\)$/);
    if (mode === 'classic') expect(await icon.getAttribute('aria-label')).not.toContain('Alt');
    expect(await page.evaluate(() => !!document.fullscreenElement?.contains(document.getElementById('fs-icon')))).toBe(true);
    if (mode === 'classic') await expect.poll(async () => { const { c } = await at(); return [Math.round(c.x + c.width / 2), Math.round(c.y + c.height / 2), (c.width / c.height).toFixed(2)]; }).toEqual([vp.width / 2, vp.height / 2, '1.33']); // число: 800 / 600
    await expect.poll(async () => Math.abs((await at()).dx) < 1).toBe(true);
    await expect.poll(async () => (await lockOf(page)).locked).toBe(true); // тот же переход: с захватом курсора
    await page.waitForTimeout(400); // число: мс — headless шлёт пару движений после захвата
    if (size === 'wide') {
      // под захватом иконку нажимает курсор игры: у края картинки — не горит, в углу — горит и выходит; игре щелчок не идёт
      await relMove(page, -5000, -5000); // число: упор
      await expect(icon).not.toHaveClass(/is-hot/);
      await expect(pic).toHaveCSS('opacity', '0.55'); // мышь браузера застыла над иконкой — она не светится
      await expect(tip).toBeHidden();
      await shot(page, `${mode}-${size}-fullscreen`);
      await relMove(page, 0, 5000); await relMove(page, 5000, 0); // число: упор вниз, затем вправо
      await expect(icon).toHaveClass(/is-hot/);
      await expect(tip).toBeVisible();
      await shot(page, `${mode}-${size}-fullscreen-hover`);
      await inputs(page);
      await lockedClick(page);
    } else {
      // телефон: мыши и захвата нет — касание кнопки страницы (в headless захват есть: снимаем)
      await shot(page, `${mode}-${size}-fullscreen`);
      await page.evaluate(() => document.exitPointerLock());
      await expect.poll(async () => (await lockOf(page)).locked).toBe(false);
      await page.waitForTimeout(500); // число: мс — окно синтеза Escape прошло
      await inputs(page);
      await icon.click();
    }
    await expect.poll(() => fsId(page)).toBeNull();
    expect(await inputs(page)).toEqual([]);
    await expect(icon).toHaveAttribute('data-fs', 'enter');
    await expect.poll(async () => (await lockOf(page)).wanted).toBe(false);
    await expect.poll(async () => { const { c } = await at(); return [c.x, c.width, c.height].map(Math.round); }).toEqual([p.c.x, p.c.width, p.c.height].map(Math.round)); // кадр — как до полного экрана
    // клавиатура: фокус виден, Enter — полный экран, игре не идёт
    await icon.focus();
    await page.keyboard.press('Shift'); // последним был ввод с клавиатуры — :focus-visible
    await inputs(page);
    await page.keyboard.press('Enter');
    await expect.poll(() => fsId(page)).toBe('game');
    expect((await inputs(page)).filter(k => k === 'key')).toEqual([]);
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => fsId(page)).toBeNull();
    expect(errors).toEqual([]);
  });
}

test('иконка полного экрана в провинции и на Realm (веб, 1920×1080): прокрутка у края под ней работает, кнопки игры не закрыты; по-английски', async ({ page }) => {
  await serverOnly(page);
  test.skip(project() !== 'server', 'проект server (свой конфиг)');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/play.html?web&mute&lang=en');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  const icon = page.locator('#fs-icon');
  await expect(icon).toHaveAttribute('aria-label', 'Full screen (Alt+Enter)');
  await clickMenu(page, 60, 261); // число: Prophecy
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'intro');
  await clickMenu(page, 464, 537); // число: Ok
  type Prov = { __theo: { shell(): { prov: { view: { x: number; y: number } } | null } } };
  const view = () => page.evaluate(() => (window as never as Prov).__theo.shell().prov?.view ?? null);
  await expect.poll(view, { timeout: 60_000 }).not.toBeNull();
  await page.waitForTimeout(1000); // число: мс — вход
  await shot(page, 'web-1920x1080-province');
  const v0 = (await view())!, i = (await icon.boundingBox())!;
  await page.mouse.move(i.x + i.width - 1, i.y + i.height - 1); // число: последний пиксель угла
  await expect.poll(async () => { const v = (await view())!; return v.x > v0.x && v.y > v0.y; }, { message: 'камера едет в угол и под иконкой' }).toBe(true);
  await page.mouse.move(900, 500); // число: середина карты
  await page.keyboard.press('Escape');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');
  await page.waitForTimeout(1000); // число: мс
  await shot(page, 'web-1920x1080-realm');
});

// Окно 16:9: кадр веб-режима доходит до угла окна (в 1000×800 общего конфига под ним поле — угол там не проверить).
for (const mode of ['web', 'classic'] as const) {
  test(`иконка полного экрана и ролики (${mode}): пока идёт ролик, её нет — ни сверху, ни щелчком, ни курсором под захватом; после — на месте`, async ({ page }) => {
    await serverOnly(page);
    test.skip(project() !== 'server', 'проект server (свой конфиг)');
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = watchErrors(page);
    // синтетика этапа 61 (не данные игры): заставка старта ubi_logo — один ролик по кругу, конец — только пропуском
    const clip = readFile(join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61/clip480.webm')).toString('base64');
    await page.addInitScript(b64 => {
      const blob = new Blob([Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))], { type: 'video/webm' });
      (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = { get: async (n: string) => (n === 'ubi_logo' ? blob : undefined) };
      new MutationObserver(() => { const v = document.querySelector('video'); if (v) v.loop = true; }).observe(document, { childList: true, subtree: true });
    }, clip);
    await page.goto(`/play.html?${mode}&mute&lang=ru`);
    type Vid = { __theo: { video(): { phase: string; covered: boolean } | null } };
    const phase = () => page.evaluate(() => (window as never as Partial<Vid>).__theo?.video()?.phase ?? null);
    await expect.poll(phase, { timeout: 60_000 }).toBe('playing');
    const icon = page.locator('#fs-icon');
    /** Что сверху в правом нижнем углу кадра. */
    const corner = () => page.evaluate(() => { const r = document.getElementById('screen')!.getBoundingClientRect(); return [4, 10, 20].map(d => document.elementFromPoint(r.right - d, r.bottom - d)?.id ?? '-'); }); // число: пикс. от угла
    const covered = ['video-layer', 'video']; // веб: ролик 4:3 посередине, по бокам чёрное
    await expect(icon).toBeHidden();
    for (const id of await corner()) expect(covered).toContain(id);
    await spyInput(page);
    const c = (await page.locator('#screen').boundingBox())!;
    await page.mouse.click(c.x + c.width - 10, c.y + c.height - 10); // число: пикс. от угла
    await page.waitForTimeout(300); // число: мс — переход успел бы начаться
    expect(await fsId(page)).toBeNull();
    expect(await inputs(page)).not.toContain('down'); // отпускание без нажатия игре идёт — так с этапа 61: щелчок попал в слой, не в кадр
    // полный экран во время ролика — кнопкой под кадром; в классике её нет: щелчок по скрытой иконке из кода (мышью не нажать)
    await page.evaluate(id => document.getElementById(id)!.click(), mode === 'web' ? 'btn-fs' : 'fs-icon');
    await expect.poll(() => fsId(page)).toBe('game');
    await expect.poll(async () => (await lockOf(page)).locked).toBe(true);
    await page.waitForTimeout(400); // число: мс — headless шлёт пару движений после захвата
    await expect(icon).toBeHidden();
    for (const id of await corner()) expect(covered).toContain(id);
    // курсор игры в углу, где иконка: щелчок не выходит из полного экрана и игре не идёт
    await relMove(page, 5000, 5000); // число: упор
    await expect(icon).not.toHaveClass(/is-hot/);
    await lockedClick(page);
    await page.waitForTimeout(300); // число: мс
    expect(await fsId(page)).toBe('game');
    expect(await inputs(page)).toEqual([]);
    expect(await phase()).toBe('playing');
    // ролик пропущен — иконка на месте и работает
    await page.keyboard.press('Escape');
    await expect(page.locator('#video-layer')).toHaveCount(0);
    await expect(icon).toBeVisible();
    expect(await corner()).not.toContain('screen');
    expect(await fsId(page)).toBe('game');
    await relMove(page, 0, 5000); await relMove(page, 5000, 0); // число: упор вниз, затем вправо
    await expect(icon).toHaveClass(/is-hot/);
    await inputs(page);
    await lockedClick(page);
    await expect.poll(() => fsId(page)).toBeNull();
    expect(await inputs(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

// ---------------------------------------------------------------- принеси свои

async function userOnly(page: Page): Promise<void> {
  await page.goto('/');
  test.skip(await filesMode(page) !== 'user', 'режим «принеси свои»');
}
/** Запомнить, какие фазы и доли хода прошёл главный блок (импорт может идти быстро — ловим наблюдателем в странице). */
const recordPhases = async (page: Page) => { await page.locator('#ln-stage').waitFor({ state: 'attached' }); return page.evaluate(() => {
  const w = window as unknown as { __phases: string[]; __progress: number[] };
  w.__phases = []; w.__progress = [];
  const el = document.getElementById('ln-stage')!;
  const note = () => {
    const ph = el.dataset.phase ?? '';
    if (w.__phases[w.__phases.length - 1] !== ph) w.__phases.push(ph);
    const v = el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow');
    if (v) w.__progress.push(Number(v));
  };
  new MutationObserver(note).observe(el, { attributes: true, childList: true, subtree: true });
  note();
}); };
const phases = (page: Page) => page.evaluate(() => { const w = window as unknown as { __phases: string[]; __progress: number[] }; return { __phases: w.__phases, __progress: w.__progress }; });

async function importFolder(page: Page): Promise<void> {
  expect(existsSync(join(FOLDER, 'data')), `нет папки игры ${FOLDER}/data (LAUNCHER102_FOLDER)`).toBe(true);
  await recordPhases(page);
  await page.locator('#ln-pick-dir').setInputFiles(FOLDER);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 240_000 });
  const p = await phases(page);
  expect(p.__phases).toContain('importing');
  expect(p.__progress.some(v => v > 0 && v < 100), `ход: ${p.__progress.slice(0, 20).join(',')}`).toBe(true);
}

test('принеси свои: нет файлов → импорт папки игры (ход виден) → «готово» → Играть → меню; перезагрузка → сразу «готово»; «Удалить файлы игры» → «нет файлов»', async ({ page }) => {
  await userOnly(page);
  test.skip(!['user', 'user-phone'].includes(project()), 'проекты user и user-phone (свой конфиг)');
  const errors = watchErrors(page);
  page.on('dialog', d => void d.accept());
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await expect(page.locator('#ln-play')).toHaveCount(0);
  await noHScroll(page);
  await ownDecor(page); // замечание 66: без копии игры — свой вид того же стиля
  await cover(page); // замечание 69: обложка — и без копии
  await importFolder(page);
  await expect(page.locator('html')).toHaveAttribute('data-native', 'frame stone', { timeout: 30_000 }); // копия есть — картинки из неё
  await expect(page.locator('#ln-play')).toBeVisible();
  await noHScroll(page);
  await page.locator('#ln-sec-files > summary').click();
  await expect(page.locator('#ln-files-line')).toHaveAttribute('data-ok', /^[1-9]\d*$/);
  const ok = await page.locator('#ln-files-line').getAttribute('data-ok');
  await expect(page.locator('#ln-files-line')).toHaveAttribute('data-total', ok!);
  await page.locator('#ln-play').click();
  await expect(page).toHaveURL(/\/play\.html$/);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await page.goto('/');
  await recordPhases(page);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  expect((await phases(page)).__phases).not.toContain('need-files');
  await page.locator('#ln-sec-files > summary').click();
  await page.locator('#ln-files [data-act="forget"]').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 60_000 });
  await ownDecor(page); // файлы удалены — и картинки из них тоже
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await ownDecor(page);
  expect(errors).toEqual([]);
});

test('принеси свои: чужой файл → «не те файлы» → «Принести ещё раз» (выбор файлов) → импорт папки → Играть → игра', async ({ page }) => {
  await userOnly(page);
  test.skip(!['user', 'user-phone'].includes(project()), 'проекты user и user-phone (свой конфиг)');
  const errors = watchErrors(page);
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await page.locator('#ln-pick-any').setInputFiles({ name: 'readme.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(stage(page)).toHaveAttribute('data-phase', 'error', { timeout: 60_000 });
  await expect(stage(page)).toHaveAttribute('data-error', 'not-game');
  await expect(page.locator('#ln-stage [role="alert"]')).toBeVisible();
  await noHScroll(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#ln-bring').click()]);
  expect(chooser.isMultiple()).toBe(true);
  await importFolder(page); // папку — через поле папки (окно выбора папки браузера Playwright не водит)
  await page.locator('#ln-play').click();
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  expect(errors).toEqual([]);
});

test('принеси свои: показ импорта (?demo); телефон — без горизонтальной прокрутки', async ({ page }) => {
  await userOnly(page);
  const errors = watchErrors(page);
  await page.goto('/?demo=importing');
  await expect(stage(page)).toHaveAttribute('data-phase', 'importing', { timeout: 30_000 });
  await expect(page.locator('.ln-frieze[role="progressbar"]')).toHaveAttribute('aria-valuenow', '42');
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await noHScroll(page);
  expect(errors).toEqual([]);
});

test('образ диска (долгий, LAUNCHER102_IMAGE=1): импорт .mdf+.mds → ход раскрытия и роликов → «готово»; музыка и ролики — есть; Играть', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('theocracy.lang', 'ru'); } catch { /* нет хранилища */ } }); // шаги и снимки — по-русски при любой локали браузера
  await userOnly(page);
  test.skip(project() !== 'user', 'проект user (свой конфиг)');
  test.skip(!process.env.LAUNCHER102_IMAGE, 'долгий тест: LAUNCHER102_IMAGE=1');
  test.skip(!existsSync(IMG.mdf) || !existsSync(IMG.mds), `нет образа ${IMG.mdf} / .mds`);
  test.setTimeout(1_800_000);
  const errors = watchErrors(page);
  await expect(stage(page)).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await recordPhases(page);
  await page.evaluate(() => { // шаги импорта, которые показал главный блок
    const w = window as unknown as { __steps: string[] };
    w.__steps = [];
    new MutationObserver(() => { const s = document.querySelector('.ln-step b')?.textContent; if (s && w.__steps[w.__steps.length - 1] !== s) w.__steps.push(s); })
      .observe(document.getElementById('ln-stage')!, { childList: true, subtree: true });
  });
  await page.locator('#ln-pick-any').setInputFiles([IMG.mdf, IMG.mds]);
  await expect(stage(page)).toHaveAttribute('data-phase', 'importing', { timeout: 30_000 });
  await shot(page, 'image-importing-wide-ru');
  await expect(stage(page)).toHaveAttribute('data-phase', /ready|error/, { timeout: 1_200_000 });
  expect(await stage(page).getAttribute('data-phase')).toBe('ready');
  const steps = await page.evaluate(() => (window as unknown as { __steps: string[] }).__steps);
  expect(steps).toEqual(expect.arrayContaining(['Раскрываю образ и установщик', 'Сверяю файлы игры', 'Копирую ролики']));
  await page.locator('#ln-sec-files > summary').click();
  await expect(page.locator('#music-summary')).toHaveAttribute('data-have', '7', { timeout: 60_000 }); // число: дорожки CD 2–8
  const vline = page.locator('#ln-video-line');
  await expect(vline).toHaveAttribute('data-total', /^[1-9]\d*$/);
  await expect(vline).toContainText(/перекодирую|готово/);
  await shot(page, 'image-ready-files-wide-ru', true);
  await page.locator('#ln-play').click();
  await expect(page.locator('#state')).toHaveAttribute('data-screen', /.+/, { timeout: 120_000 });
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------- облако (проект cloud)

const API = () => process.env.LAUNCHER102_API!, IDP = () => process.env.LAUNCHER102_IDP!;
type Ln = { __ln: { cloud(): { signedIn: boolean; error: string | null; issues: unknown[] } | null; cloudIdle(): Promise<void>; putSlot(i: number, b: Uint8Array): Promise<void> } };

async function device(browser: Browser, sub: string, vp = { width: 1440, height: 900 }) {
  const ctx: BrowserContext = await browser.newContext({ viewport: vp, baseURL: test.info().project.use.baseURL, locale: 'ru-RU', reducedMotion: 'reduce' });
  const urls: string[] = [], errors: string[] = [];
  await fakeGoogle(ctx, IDP(), sub);
  const page = await ctx.newPage();
  page.on('request', r => urls.push(r.url()));
  page.on('pageerror', e => errors.push(String(e)));
  return { ctx, page, urls, errors };
}
const idle = (page: Page) => page.evaluate(() => (window as never as Ln).__ln.cloudIdle());
const putSlot = (page: Page, n: number, text: string) => page.evaluate(([n, text]) => (window as never as Ln).__ln.putSlot(n as number, new TextEncoder().encode(text as string)), [n, text] as const);
const cyrillic = (page: Page, sel: string) => page.locator(sel).evaluate(e => /[А-Яа-яЁё]/.test(e.textContent ?? ''));
async function openCloud(page: Page) {
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#cloud').scrollIntoViewIfNeeded();
}
async function signIn(page: Page) {
  await googleSignIn(page, '#cloud button[data-act="signin"]');
  await expect(page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true');
  await idle(page);
  await expect(page.locator('#cloud-state')).toHaveText('вход выполнен');
  await expect(page.locator('#cloud-sync')).toContainText('синхронизировано: 20');
}
const token = async (page: Page) => (JSON.parse((await page.evaluate(() => localStorage.getItem('theocracy.cloud.session')))!) as { token: string }).token;
async function otherDevice(tok: string, n: number, text: string) {
  const list = await (await fetch(`${API()}/v1/slots`, { headers: { Authorization: `Bearer ${tok}` } })).json() as { slots: { slot: number; version: string }[] };
  const v = list.slots.find(s => s.slot === n)!.version;
  const r = await fetch(`${API()}/v1/slots/${n}`, { method: 'PUT', headers: { Authorization: `Bearer ${tok}`, 'If-Match': `"${v}"` }, body: text });
  expect(r.status).toBe(200);
}

test('облако на лаунчере: без входа — ни одного запроса; ru/en; вход; синхронизация; ошибка сервера; конфликт → «Взять из облака» → резерв', async ({ browser }) => {
  test.skip(project() !== 'cloud', 'проект cloud (свой конфиг: сервер облака и подставной Google)');
  test.setTimeout(300_000);
  const d = await device(browser, `ln102-${Date.now()}`);
  const { page } = d;
  await openCloud(page);
  // не вошёл
  const signin = page.locator('#cloud button[data-act="signin"]');
  await expect(signin).toHaveText('Войти через Google');
  await expect(page.locator('#ln-sec-saves')).not.toContainText('Облачные сохранения'); // прежний заголовок блока страницы игры
  expect(await page.locator('#ln-sec-saves').evaluate(e => (e.textContent!.match(/необязательно/g) ?? []).length)).toBe(1);
  await page.waitForTimeout(1000); // число: мс — поздние запросы, если бы они были
  expect(d.urls.filter(u => u.startsWith(API()) || u.startsWith(IDP()) || u.includes('accounts.google.com') || u.includes('tihonove.dev'))).toEqual([]);
  await shot(page, 'cloud-signed-out-wide-ru');
  await page.locator('[data-act="lang"][data-lang="en"]').click();
  await expect(page.locator('#cloud button[data-act="signin"]')).toHaveText('Sign in with Google');
  expect(await cyrillic(page, '#cloud')).toBe(false);
  expect(await cyrillic(page, '#music')).toBe(false);
  expect(await cyrillic(page, '#ln-sec-saves')).toBe(false);
  await page.locator('#ln-sec-files > summary').click();
  expect(await cyrillic(page, '#ln-sec-files')).toBe(false);
  await shot(page, 'cloud-signed-out-wide-en');
  await page.locator('[data-act="lang"][data-lang="ru"]').click();
  // вход
  await signIn(page);
  await putSlot(page, 1, 'v1 local'); await idle(page);
  await shot(page, 'cloud-signed-in-wide-ru');
  // синхронизация (сервер отвечает медленно)
  await d.ctx.route(`${API()}/v1/slots`, async r => { await new Promise(res => setTimeout(res, 2500)); await r.continue(); }); // число: мс
  await page.locator('#cloud button[data-act="sync"]').click();
  await expect(page.locator('#cloud-sync')).toHaveText('синхронизация…');
  await expect(page.locator('#cloud button[data-act="sync"]')).toBeFocused(); // перерисовка не теряет фокус
  await shot(page, 'cloud-syncing-wide-ru');
  await idle(page);
  await d.ctx.unroute(`${API()}/v1/slots`);
  // ошибка сервера
  await d.ctx.route(`${API()}/**`, r => r.abort('connectionrefused'));
  await page.locator('#cloud button[data-act="sync"]').click();
  await idle(page);
  await expect(page.locator('#cloud-error')).toContainText('недоступен');
  await shot(page, 'cloud-error-wide-ru');
  await page.locator('[data-act="lang"][data-lang="en"]').click();
  await expect(page.locator('#cloud-error')).toContainText('unreachable');
  await page.locator('[data-act="lang"][data-lang="ru"]').click();
  await d.ctx.unroute(`${API()}/**`);
  await page.locator('#cloud button[data-act="sync"]').click(); await idle(page);
  await expect(page.locator('#cloud-error')).toHaveCount(0);
  // конфликт
  const t = await token(page);
  await otherDevice(t, 1, 'v2 cloud');
  await putSlot(page, 1, 'v3 mine'); await idle(page);
  const li = page.locator('#cloud-issues li.cloud-conflict[data-slot="1"]');
  await expect(li).toContainText('конфликт');
  await expect(li.locator('button[data-act="keep"]')).toHaveText('Оставить мою');
  await expect(li.locator('button[data-act="take"]')).toHaveText('Взять из облака');
  await shot(page, 'cloud-conflict-wide-ru');
  await page.locator('[data-act="lang"][data-lang="en"]').click();
  await expect(li.locator('button[data-act="take"]')).toHaveText('Take the cloud one');
  expect(await cyrillic(page, '#cloud-issues')).toBe(false);
  await shot(page, 'cloud-conflict-wide-en');
  await page.setViewportSize(PHONE);
  await li.scrollIntoViewIfNeeded();
  await noHScroll(page);
  await shot(page, 'cloud-conflict-phone-en');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-act="lang"][data-lang="ru"]').click();
  await li.locator('button[data-act="take"]').click(); await idle(page);
  await expect(li).toHaveCount(0);
  await expect(page.locator('#cloud-backups button[data-act="backup"][data-slot="1"]')).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.locator('#cloud-backups button[data-act="backup"][data-slot="1"]').click();
  expect((await dl).suggestedFilename()).toBe('save01-backup.tsg');
  await shot(page, 'cloud-backup-wide-ru');
  expect(await page.evaluate(() => (window as never as Ln).__ln.cloud())).toMatchObject({ signedIn: true, error: null, issues: [] });
  expect(d.errors).toEqual([]);
  await d.ctx.close();
});

// замечания 72, 73: вход на виду — в шапке, без раскрытия разделов; один щелчок → окно Google; то же состояние — на странице игры
for (const [name, vp, tag] of [['широкий экран', { width: 1440, height: 900 }, 'wide'], ['телефон', PHONE, 'phone']] as const) {
  test(`вход на виду: облако на лаунчере и странице игры (${name})`, async ({ browser }) => {
    test.skip(project() !== 'cloud', 'проект cloud (свой конфиг: сервер облака и подставной Google)');
    test.setTimeout(300_000);
    const d = await device(browser, `ln102-line-${tag}-${Date.now()}`, vp);
    const { page } = d;
    const line = page.locator('#account'), kind = line.locator('.acc-text'), signin = line.locator('button[data-act="signin"]');
    const external = () => d.urls.filter(u => u.startsWith(API()) || u.startsWith(IDP()) || u.includes('accounts.google.com'));
    /** Всё на первом экране, ничего не вылезает; место главной плиты. */
    const layout = async () => {
      await noHScroll(page);
      const b = (await line.boundingBox())!;
      expect(b.y >= 0 && b.y + b.height <= vp.height && b.x >= 0 && b.x + b.width <= vp.width, JSON.stringify(b)).toBe(true);
      const inside = await line.evaluate(e => [...e.querySelectorAll('button')].every(x => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1));
      expect(inside).toBe(true);
      return [b.y, b.height, (await page.locator('.ln-main, #panels').boundingBox())!.y];
    };
    await page.goto('/');
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    await expect(kind).toHaveAttribute('data-kind', 'out');
    await expect(line).toContainText('Вы не вошли');
    await expect(signin).toHaveText('Войти через Google');
    await expect(page.locator('#ln-play')).toBeInViewport({ ratio: 1 });
    const at = await layout();
    // наведение и фокус — ещё не вход: к Google — ни одного запроса
    await signin.hover(); await signin.focus();
    await page.waitForTimeout(700); // число: мс — поздние запросы, если бы они были
    expect(external()).toEqual([]);
    await shot(page, `account-out-${tag}-ru`);
    await page.locator('[data-act="lang"][data-lang="en"]').click();
    await expect(signin).toHaveText('Sign in with Google');
    expect(await cyrillic(page, '#account')).toBe(false);
    expect(await layout()).toEqual(at);
    await shot(page, `account-out-${tag}-en`);
    await page.locator('[data-act="lang"][data-lang="ru"]').click();
    // с клавиатуры: Enter на кнопке → сразу окно Google
    const popup = page.waitForEvent('popup');
    await signin.focus(); await page.keyboard.press('Enter');
    await (await popup).locator('#pick').click();
    await expect(line).toHaveAttribute('data-signed-in', 'true');
    await idle(page);
    await expect(line.locator('.acc-who')).toHaveText(E2E_WHO);
    await expect(kind).toHaveAttribute('data-kind', 'synced');
    await expect(line.locator('button[data-act="signout"]')).toBeFocused(); // фокус не потерян
    expect(await layout()).toEqual(at);
    await shot(page, `account-in-${tag}-ru`);
    // страница игры — то же в полосе под кадром
    const play = async (n: string) => {
      await page.goto('/play.html?web&mute');
      await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
      await idle2(page);
      await noHScroll(page);
      await page.locator('#bar').scrollIntoViewIfNeeded();
      if (process.env.LAUNCHER102_SHOTS) await page.evaluate(() => document.getElementById('bar')!.scrollIntoView({ block: 'center' }));
      await shot(page, `play-account-${n}-${tag}-ru`);
    };
    await play('in');
    await expect(page.locator('#bar .acc-who')).toHaveText(E2E_WHO);
    await expect(page.locator('#bar .acc-state')).toContainText('сохранения в облаке · 20');
    // сервер лежит — видно и там и там; «подробнее» открывает раздел
    await d.ctx.route(`${API()}/**`, r => r.abort('connectionrefused'));
    await play('error');
    await expect(kind).toHaveAttribute('data-kind', 'error');
    await line.locator('[data-act="details"]').click();
    await expect(page.locator('#cloud-error')).toBeInViewport();
    await page.goto('/');
    await expect(kind).toHaveAttribute('data-kind', 'error', { timeout: 30_000 });
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
    expect(await layout()).toEqual(at);
    await shot(page, `account-error-${tag}-ru`);
    await line.locator('[data-act="details"]').click();
    await expect(page.locator('#ln-sec-saves')).toHaveAttribute('open', '');
    await expect(page.locator('#cloud-error')).toBeInViewport();
    await d.ctx.unroute(`${API()}/**`);
    // выход — из шапки; фокус — на кнопке входа
    await line.locator('button[data-act="signout"]').click();
    await expect(line).toHaveAttribute('data-signed-in', 'false');
    await expect(signin).toBeFocused();
    await play('out');
    await expect(kind).toHaveAttribute('data-kind', 'out');
    expect(d.errors).toEqual([]);
    await d.ctx.close();
  });
}
const idle2 = (page: Page) => page.evaluate(() => (window as never as { __theo: { cloudIdle(): Promise<void> } }).__theo.cloudIdle());
