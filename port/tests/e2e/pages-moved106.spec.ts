// Этап 106, переезд (playwright.cf106.config.ts, проект moved): старый адрес (сборка Pages с VITE_MOVED_TO) пересылает на ту же страницу
// нового; архив «Скачать все сохранения» лаунчер принимает обратно: слоты и байты те же, занятое не затёрто, повтор не удваивает.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const NEW = `http://localhost:${Number(process.env.E2E_PORT ?? 5590)}/`;
const TSG = process.env.MOVED106_TSG ?? join(homedir(), 'workspace/theocracy/oracle/saves/save00.tsg');

/** Слоты в хранилище браузера: путь → sha256. */
const slots = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok, no) => { const q = indexedDB.open('theocracy-saves'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const files = () => db.transaction('files').objectStore('files'), out: Record<string, string> = {};
  const keys = await new Promise<IDBValidKey[]>(ok => { const q = files().getAllKeys(); q.onsuccess = () => ok(q.result); });
  for (const k of keys) {
    const b = await new Promise<Uint8Array<ArrayBuffer>>(ok => { const q = files().get(k); q.onsuccess = () => ok(q.result); });
    out[String(k)] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  db.close();
  return out;
});
const put = (page: Page, slot: number, bytes: number[]) => page.evaluate(([i, b]) =>
  (window as never as { __ln: { putSlot(i: number, b: Uint8Array): Promise<void> } }).__ln.putSlot(i, new Uint8Array(b)), [slot, bytes] as const);
async function launcher(page: Page) {
  await page.goto(`${NEW}?lang=ru`);
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
}

test('старый адрес: сразу на новый — лаунчер, страница игры с параметрами', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveURL(NEW);
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  await page.goto('play.html?classic&mute');
  await expect(page).toHaveURL(`${NEW}play.html?classic&mute`);
  await expect(page.locator('#intro')).toBeVisible({ timeout: 30_000 });
});

test('архив «все сохранения» → другой браузер: те же слоты и байты, занятое не затёрто', async ({ page, browser }) => {
  const a = [...readFileSync(TSG)], named = (c: string) => { const b = [...a]; b[0] = c.charCodeAt(0); return b; }; // байт 0 — имя позиции
  await launcher(page);
  await put(page, 0, a);
  await put(page, 4, named('Z'));
  const before = await slots(page);
  await page.locator('#ln-sec-saves').evaluate(e => { (e as HTMLDetailsElement).open = true; });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#ln-dl-all').click()]);
  const zip = readFileSync(await dl.path());

  const other = await (await browser.newContext()).newPage();
  await launcher(other);
  await put(other, 4, named('Q')); // слот 5 уже занят другой партией
  await other.locator('#ln-sec-saves').evaluate(e => { (e as HTMLDetailsElement).open = true; });
  await other.locator('#ln-open-tsg').setInputFiles({ name: dl.suggestedFilename(), mimeType: 'application/zip', buffer: zip });
  await expect(other.locator('#ln-open-status')).toContainText('положено — 2', { timeout: 30_000 });
  const after = await slots(other);
  expect(after['save/save00.tsg']).toBe(before['save/save00.tsg']);
  expect(after['save/save01.tsg']).toBe(before['save/save04.tsg']); // свой слот занят — первый свободный
  expect(after['save/save04.tsg']).not.toBe(before['save/save04.tsg']);
  expect(Object.keys(after)).toHaveLength(3);
  await other.locator('#ln-open-tsg').setInputFiles({ name: 'again.zip', mimeType: 'application/zip', buffer: zip });
  await expect(other.locator('#ln-open-status')).toContainText('again.zip: сохранений положено — 0, уже были — 2');
  await other.context().close();
});
