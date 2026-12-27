// Этап 106: «сайт переехал» (playwright.cf106.config.ts, проект moved): старый адрес — сборка Pages с VITE_MOVED_TO, новый — сборка
// для Cloudflare в корне; порты разные — хранилища браузера разные, как у настоящих двух адресов.
// Данных нет — старый адрес уводит на новый, на ту же страницу; сохранения есть — плашка: скачать zip → на новом адресе положить его
// в «Сохранения» → слоты те же, байты те же, занятые не затёрты; на старом адресе всё осталось. Нужна папка .tsg (work/).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const port = Number(process.env.E2E_PORT ?? 5590), NEW = `http://localhost:${port}/`;
const TSG = process.env.MOVED106_TSG ?? join(homedir(), 'workspace/theocracy/oracle/saves/save00.tsg');

const slots = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('theocracy-saves'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const s = db.transaction('files').objectStore('files'), out: Record<string, string> = {};
  const keys = await new Promise<IDBValidKey[]>(ok => { const q = s.getAllKeys(); q.onsuccess = () => ok(q.result); });
  for (const k of keys) {
    const b = await new Promise<Uint8Array<ArrayBuffer>>(ok => { const q = db.transaction('files').objectStore('files').get(k); q.onsuccess = () => ok(q.result); });
    out[String(k)] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  db.close();
  return out;
});
const put = (page: Page, slot: number, bytes: number[]) => page.evaluate(([i, b]) =>
  (window as never as { __ln: { putSlot(i: number, b: Uint8Array): Promise<void> } }).__ln.putSlot(i, new Uint8Array(b)), [slot, bytes] as const);

/** Два разных настоящих сохранения: второе — то же с другим именем позиции (первые 64 байта). */
function saves(): [number[], number[]] {
  const a = [...readFileSync(TSG)], b = [...a];
  b[0] = 'Z'.charCodeAt(0);
  return [a, b];
}

test('данных нет: старый адрес уводит на новый — лаунчер, страница игры с параметрами', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveURL(NEW);
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await page.goto('play.html?classic&mute');
  await expect(page).toHaveURL(`${NEW}play.html?classic&mute`);
  await expect(page.locator('#intro')).toBeVisible({ timeout: 30_000 });
});

test('сохранения есть: плашка → zip → новый адрес: те же слоты и байты, занятое не затёрто; на старом всё цело', async ({ page, baseURL }) => {
  const [a, b] = saves();
  // хранилище старого адреса наполняем до плашки: новая страница без данных ушла бы на новый адрес, поэтому — с privacy.html
  await page.goto('privacy.html');
  await page.evaluate(async files => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const q = indexedDB.open('theocracy-saves', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('files'); q.result.createObjectStore('meta'); };
      q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
    });
    const t = db.transaction('files', 'readwrite');
    for (const [k, v] of files) t.objectStore('files').put(new Uint8Array(v), k);
    await new Promise(ok => { t.oncomplete = ok; });
    db.close();
  }, [['save/save00.tsg', a], ['save/save04.tsg', b]] as [string, number[]][]);
  const before = await slots(page);
  await page.goto('./?lang=ru');
  await expect(page.locator('#moved')).toContainText('Игра переехала', { timeout: 30_000 });
  await expect(page.locator('#moved-go')).toHaveAttribute('href', `${NEW}?lang=ru`);
  await expect(page.locator('.ln-top')).toBeVisible(); // лаунчер под плашкой работает
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#moved-save').click()]);
  expect(dl.suggestedFilename()).toMatch(/^theocracy-saves-.*\.zip$/);
  await expect(page.locator('#moved-status')).toContainText('2');
  const zip = readFileSync(await dl.path());
  // страница игры старого адреса — та же плашка
  await page.goto('play.html');
  await expect(page.locator('#moved')).toBeVisible({ timeout: 30_000 });

  await page.goto(`${NEW}?lang=ru`);
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await expect(page.locator('#moved')).toHaveCount(0);
  const third = [...a]; third[0] = 'Q'.charCodeAt(0);
  await put(page, 4, third); // слот 5 на новом адресе уже занят другой партией
  await page.locator('#ln-sec-saves > summary').click();
  await page.locator('#ln-open-tsg').setInputFiles({ name: dl.suggestedFilename(), mimeType: 'application/zip', buffer: zip });
  await expect(page.locator('#ln-open-status')).toContainText('положено — 2', { timeout: 30_000 });
  const after = await slots(page);
  expect(after['save/save00.tsg']).toBe(before['save/save00.tsg']);
  expect(after['save/save01.tsg']).toBe(before['save/save04.tsg']); // свой слот занят — первый свободный
  expect(after['save/save04.tsg']).not.toBe(before['save/save04.tsg']);
  expect(Object.keys(after)).toHaveLength(3);
  // второй раз тот же архив — ничего не удваивает
  await page.locator('#ln-open-tsg').setInputFiles({ name: 'again.zip', mimeType: 'application/zip', buffer: zip });
  await expect(page.locator('#ln-open-status')).toContainText('again.zip: сохранений положено — 0, уже были — 2');
  await page.goto(new URL('privacy.html', baseURL).href);
  expect(await slots(page)).toEqual(before);
});
