// Лаборатория этапа 13 в браузере (критерий 4): вид play («полная игра») на состояниях сквозной партии — каждое открывается
// с модулями игры (все настоящие) без ошибок консоли; «перед боем» + вход в 31 — «пуск»: бой (удары в журнале событий).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

function watchErrors(page: Page, errors: string[] = []): string[] {
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const PLAY = 'modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const IDS = ['pt-month', 'pt-built', 'pt-training', 'pt-march', 'pt-gates', 'pt-emulated', 'pt-escape', 'pt-diplomacy', 'pt-year', 'pt-famine', 'pt-saveload'];

test('play: каждое состояние этапа открывается с модулями игры, кадр нарисован', async ({ page }) => {
  const errors = watchErrors(page);
  for (const id of IDS) {
    await page.goto(`/?view=play&state=built/${id}&${PLAY}`);
    await expect(page.locator('#pt-full')).toContainText('полная игра', { timeout: 60_000 });
    await expect(page.locator('#pt-frame canvas#frame')).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  }
  expect(errors).toEqual([]);
});

test('play: pt-gates + вход в 31 — провинция, «пуск» — бой', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?view=play&state=built/pt-gates&${PLAY}&cmd=enterProvince:province=31&t=1`);
  await expect(page.locator('#pt-screen')).toHaveText('провинция 31', { timeout: 60_000 });
  await page.locator('#speed').selectOption('4');
  await page.locator('#play').click();
  await expect(page.locator('#pt-events')).toContainText('manHit', { timeout: 200_000 });
  await page.locator('#play').click();
  // этап 54 (кр. 7): Resources.load помнит загрузки в полёте — шторма запросов и ERR_INSUFFICIENT_RESOURCES больше нет
  expect(errors).toEqual([]);
});

// Этап 30, К5 (критерий 4): каждый вид реестра (ссылки главной лаборатории — по VIEWS) открывается в браузере по своему адресу
// (tests/playthrough/lib/lab-smoke.ts; node-двойник — tests/playthrough/lab-smoke.test.ts): нет #error, кадры выведены, без .err.
// Этап 54, кусок Г (stages/54-e2e-stable/out/part-g.md): каждый вид — в свежей вкладке, прежняя закрыта. В одной вкладке
// рендерер Chromium копит память от вида к виду (замер: пик RSS 600–950 МБ против 170–490 МБ у вида в своей вкладке; куча JS
// ≤ 160 МБ — это не утечка страницы, рендерер не отдаёт память прежних документов), и под нагрузкой полного e2e его убивает
// нехватка памяти машины («Page crashed»). Виды, адреса, ожидания и проверки — те же; ошибки консоли собираются со всех вкладок.
/** Открыть адреса по очереди, каждый в свежей вкладке (этап 54, кусок Г); вернуть сбойные. Ошибки консоли — в `errors`. */
async function smokeAll(first: Page, context: BrowserContext, qs: readonly string[], errors: string[]): Promise<string[]> {
  let page = first;
  const bad: string[] = [];
  for (const q of qs) {
    const prev = page;
    page = await context.newPage();
    watchErrors(page, errors);
    await prev.close();
    await page.goto(`/?${q}`);
    const done = await page.waitForFunction(() => {
      if (document.getElementById('error')) return 'error';
      if (!/открыто/.test(document.getElementById('status')?.textContent ?? '')) return false;
      const v = document.getElementById('view');
      if (!v || !v.innerHTML) return false;
      const st = Array.from(v.querySelectorAll('[id="frame-status"]'));
      if (st.some(e => e.classList.contains('err'))) return 'err';
      if (v.querySelector('[id$="error"]')) return 'err';
      return st.every(e => (e.textContent ?? '') !== '') ? 'ok' : false;
    }, null, { timeout: 120_000 }).then(h => h.jsonValue()).catch(e => `timeout: ${String(e).slice(0, 80)}`);
    if (done !== 'ok') bad.push(`${q}: ${done} ${await page.locator('#error, .err').allTextContents().catch(() => [])}`);
  }
  await page.close();
  return bad;
}

test('все виды реестра: открываются по адресу дымового прогона', async ({ page, context }) => {
  test.setTimeout(900_000);
  const { smokeAddress } = await import('../playthrough/lib/lab-smoke.ts');
  const errors = watchErrors(page);
  await page.goto('/?lab'); // этап 102: корень — лаунчер, лаборатория — ?lab
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 60_000 });
  const ids = await page.locator('#catalog tr:nth-child(2) a.cell').evaluateAll(as => as.map(a => (a as HTMLElement).dataset.view!));
  expect(ids.length).toBeGreaterThanOrEqual(65); // число: видов в реестре на конец спринта 5 (+ realm-help этапа 40)
  expect(await smokeAll(page, context, ids.map(smokeAddress), errors)).toEqual([]);
  expect(errors).toEqual([]); // этап 54 (кр. 7): фильтр ERR_INSUFFICIENT_RESOURCES снят — шторма запросов больше нет
});

// Этап 49, К3а: состояния спринта 5 (этапы 39–55) — адреса how-to-run владельцев (SMOKE_EXTRA, node-двойник — lab-smoke.test.ts).
test('состояния спринта 5: открываются по адресам how-to-run', async ({ page, context }) => {
  test.setTimeout(900_000);
  const { SMOKE_EXTRA } = await import('../playthrough/lib/lab-smoke.ts');
  const errors = watchErrors(page);
  expect(SMOKE_EXTRA.length).toBeGreaterThanOrEqual(30); // число: адресов спринта 5
  expect(await smokeAll(page, context, SMOKE_EXTRA, errors)).toEqual([]);
  expect(errors).toEqual([]);
});
