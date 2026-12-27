// Этап 106: сайт и сервер облачных сохранений на одном адресе (playwright.cf106.config.ts, проект cloud): `wrangler dev` отдаёт файлы
// сайта, а /v1/* и /healthz пересылает настоящему серверу этапа 65. Вход (подставной Google), слот уходит с одного «устройства» и
// приходит на другое; все запросы облака — на адрес сайта.
import { expect, test, type Browser } from '@playwright/test';
import { fakeGoogle, googleSignIn } from './helpers/gis.ts';

const port = Number(process.env.E2E_PORT ?? 5590), IDP = `http://127.0.0.1:${port + 3}`;
type Ln = { __ln: { cloudIdle(): Promise<void>; putSlot(i: number, b: Uint8Array): Promise<void> } };

async function device(browser: Browser, baseURL: string, slot3?: number[]) {
  const ctx = await browser.newContext({ baseURL }), hosts = new Set<string>(), bad: string[] = [];
  await fakeGoogle(ctx, IDP, 'cf106');
  const page = await ctx.newPage();
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/v1/')) hosts.add(new URL(r.url()).origin); });
  page.on('response', r => { if (r.url().includes('/v1/') && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto('/?lang=ru');
  await expect(page.locator('#ln-stage')).toHaveAttribute('data-phase', 'need-files', { timeout: 30_000 });
  if (slot3) await page.evaluate(b => (window as never as Ln).__ln.putSlot(3, new Uint8Array(b)), slot3);
  await page.locator('#ln-sec-saves').evaluate(e => { (e as HTMLDetailsElement).open = true; });
  await googleSignIn(page, '#cloud button[data-act="signin"]');
  await expect(page.locator('#cloud')).toHaveAttribute('data-signed-in', 'true', { timeout: 30_000 });
  await page.evaluate(() => (window as never as Ln).__ln.cloudIdle());
  await expect(page.locator('#cloud-error')).toHaveCount(0);
  return { ctx, page, hosts, bad };
}

test('страницы — с Cloudflare, /healthz и /v1/* — от сервера', async ({ request }) => {
  expect(await (await request.get('/healthz')).json()).toEqual({ status: 'ok' });
  const me = await request.get('/v1/me');
  expect(me.status()).toBe(401);
  expect(await me.json()).toHaveProperty('error.code');
  const page = await request.get('/play.html');
  expect(page.headers()['cache-control']).toBe('no-cache, no-transform');
  expect((await request.get('/assets/nope.js')).status()).toBe(404);
});

test('вход и слоты: с одного устройства на другое, все запросы облака — на адрес сайта', async ({ browser, baseURL }) => {
  const bytes = Array.from({ length: 5000 }, (_, i) => (i * 7) % 251); // число: содержимое любое — сервер его не разбирает
  const a = await device(browser, baseURL!, bytes);
  const b = await device(browser, baseURL!);
  const got = await b.page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(ok => { const q = indexedDB.open('theocracy-saves'); q.onsuccess = () => ok(q.result); });
    const v = await new Promise<Uint8Array | undefined>(ok => { const q = db.transaction('files').objectStore('files').get('save/save03.tsg'); q.onsuccess = () => ok(q.result); });
    return v ? [...v] : null;
  });
  expect(got).toEqual(bytes);
  for (const d of [a, b]) {
    expect([...d.hosts]).toEqual([new URL(baseURL!).origin]);
    expect(d.bad).toEqual([]);
    await d.ctx.close();
  }
});
