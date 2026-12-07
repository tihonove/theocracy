// Этап 56, критерий 7: локальная копия файлов игры и музыки на странице игры (/play.html, IndexedDB `theocracy-server-copy`).
//  - холодный старт: файлы игры и дорожки идут с сервера и ложатся в копию (#cache-line);
//  - повторный старт (тот же профиль): 0 запросов тел /game/* и дорожек /music/* — только манифесты;
//  - подмена файла на сервере (манифест с другим sha256 у data/selap.txt — page.route): перекачивается только он;
//  - «сбросить»: в копии (строка и база IndexedDB) нет файлов игры — дорожка меню может лечь снова; следующий старт качает заново.
// Проект dev общего конфига (имя *-game.spec.ts) и свой конфиг playwright.cache56.config.ts (порт 5188).
// Ожидания — по состоянию страницы (helpers/wait.ts, expect.poll), не паузами.
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, settled } from './helpers/wait.ts';

const MANIFEST = '/game/manifest.sha256', MUSIC_MANIFEST = '/music/music-manifest.json';

/** Счётчик запросов страницы: тела /game/* (без манифеста) и дорожки /music/* (без манифеста). */
function counter(page: Page) {
  const c = { game: [] as string[], music: [] as string[], errors: [] as string[] };
  page.on('request', r => {
    const p = new URL(r.url()).pathname;
    if (p.startsWith('/game/') && p !== MANIFEST) c.game.push(p);
    if (p.startsWith('/music/') && p !== MUSIC_MANIFEST) c.music.push(p);
  });
  page.on('pageerror', e => c.errors.push(String(e)));
  return { c, reset() { c.game.length = 0; c.music.length = 0; } };
}

const cacheFiles = (page: Page) => page.locator('#cache-line').evaluate(el => Number((el as HTMLElement).dataset.files ?? -1));

/** Клик в точку экрана игры, пока экран не станет `want` (без пауз: повтор, если кадр ещё не поставил фокус кнопки). */
async function clickUntil(page: Page, x: number, y: number, want: string) {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600; // число: экран игры 800×600
  await expect(async () => {
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('#state')).toHaveAttribute('data-screen', want, { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

/** Старт: меню → Prophecy → Enter → провинция 25 (её файлы) → Escape → Realm. */
async function play(page: Page) {
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  await clickUntil(page, 60, 261, 'intro'); // Prophecy
  await page.keyboard.press('Enter'); // = Ok
  await entered(page, 25);
  await page.keyboard.press('Escape');
  await ready(page, 'realm');
  await settled(page);
}

/** Ключи файлов игры (`…/game/…`) в базе IndexedDB копии (`theocracy-server-copy`, таблицы index и bytes). */
const idbGameKeys = (page: Page) => page.evaluate(() => new Promise<string[]>((ok, fail) => {
  const open = indexedDB.open('theocracy-server-copy');
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const db = open.result, t = db.transaction(['index', 'bytes'], 'readonly');
    const a = t.objectStore('index').getAllKeys(), b = t.objectStore('bytes').getAllKeys();
    t.oncomplete = () => { db.close(); ok([...a.result, ...b.result].map(String).filter(k => k.includes('/game/'))); };
    t.onerror = () => fail(t.error);
  };
}));

/** Все скачанные тела легли в копию (запись фоном): файлов в копии = различных скачанных путей. */
async function stored(page: Page, c: { game: string[]; music: string[] }) {
  await expect.poll(async () => (await cacheFiles(page)) - new Set([...c.game, ...c.music]).size, { timeout: 60_000 }).toBe(0);
}

test('локальная копия: холодный → повторный без скачивания → подмена файла → сброс', async ({ page }) => {
  test.setTimeout(300_000);
  const { c, reset } = counter(page);

  // 1. холодный старт: всё с сервера, ложится в копию
  await play(page);
  expect(c.game.length).toBeGreaterThan(500); // меню + провинция — ~1000 файлов
  await stored(page, c);
  await expect(page.locator('#cache-line')).toContainText(/локальная копия: [1-9]\d*\.\d МБ/);
  const cold = new Set(c.game), coldMusic = new Set(c.music);

  // 2. повторный старт: тел /game/ нет; дорожки, что уже играли, — тоже из копии
  reset();
  await play(page);
  expect(c.game).toEqual([]);
  expect(c.music.filter(p => coldMusic.has(p))).toEqual([]);
  await expect(page.locator('#files-bar')).toContainText('сервер /game/');

  // 3. подмена на сервере: в манифесте у data/selap.txt другой sha256 — качается только он (и не кладётся: байты не те)
  const text = await (await page.request.get(MANIFEST)).text();
  const fake = text.replace(/^[0-9a-f]{64}(  data\/selap\.txt)$/m, `${'f'.repeat(64)}$1`); // число: длина sha256 в hex
  expect(fake).not.toBe(text);
  await page.route('**' + MANIFEST, r => r.fulfill({ status: 200, contentType: 'text/plain', body: fake }));
  reset();
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  await settled(page);
  expect(c.game).toEqual(['/game/data/selap.txt']);
  // сервер вернул прежний файл (манифест настоящий) — снова только он, и он ложится в копию (следующий старт — 0)
  await page.unroute('**' + MANIFEST);
  reset();
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  expect(c.game).toEqual(['/game/data/selap.txt']);
  reset();
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  expect(c.game).toEqual([]);

  // 4. «сбросить»: копия пуста; следующий старт качает файлы меню заново
  // Щелчок по странице может запустить музыку меню: её дорожка докачивается и законно ложится в копию снова — её допускаем.
  await page.locator('#cache-reset').click(); // обработчик выключает кнопку сразу, включает — когда сброс закончен
  await expect(page.locator('#cache-reset')).toBeEnabled({ timeout: 60_000 });
  await expect(page.locator('#cache-line')).toHaveAttribute('data-game-files', '0');
  await expect(page.locator('#cache-line')).toContainText(/\(0 файлов игры, \d+ дорожек\)/);
  await expect.poll(() => idbGameKeys(page), { timeout: 60_000 }).toEqual([]); // в базе IndexedDB — ни одного файла игры
  reset();
  await page.goto('/play.html?classic');
  await ready(page, 'menu');
  expect(c.game.length).toBeGreaterThan(100); // меню — ~240 файлов
  expect(c.game.every(p => cold.has(p))).toBe(true);
  expect(c.errors).toEqual([]);
});
