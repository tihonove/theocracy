// Дымовой прогон лаборатории (дев-сервер): список «вид × состояние», каждая пара открывается без ошибок в консоли,
// шаг меняет дату, адрес с тактом воспроизводим, пуск/пауза пишут такт в адрес, сохранить/открыть .tsg.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

test('главная: список «вид × состояние», не меньше 10 состояний, все с файлами', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?lab'); // этап 102: корень — лаунчер, лаборатория — ?lab
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  const n = Number(await page.locator('#count').textContent());
  expect(n).toBeGreaterThanOrEqual(10);
  const views = await page.locator('#catalog tr').first().locator('th').count() - 4; // столбцы видов (этап 6 добавил виды-кадры)
  expect(views).toBeGreaterThanOrEqual(1);
  await expect(page.locator('#catalog a.cell')).toHaveCount(n * views);
  await expect(page.locator('#catalog tr.missing')).toHaveCount(0);
  for (const o of ['стартовое', 'сохранение эталона', 'собрано кодом']) await expect(page.locator('#catalog')).toContainText(o);
  expect(errors).toEqual([]);
});

test('каждая пара «вид × состояние» открывается без ошибок; шаг «сутки» меняет дату', async ({ page: first, context }) => {
  let page = first;
  await page.goto('/?lab'); // этап 102: корень — лаунчер, лаборатория — ?lab
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  const hrefs = await page.locator('#catalog a.cell[data-view="table"]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThanOrEqual(10);
  // время — от размера каталога. Этап 54, кусок Д (замер — stages/54-e2e-stable/out/part-d.md): 449 состояний; на состояние
  // ~0,9–1,0 с в одиночку, 1,3 с в полном e2e (7,5–9,8 мин), 2,1–2,4 с (тест 15,9–17,8 мин) — два экземпляра под нагрузкой
  // 4 ядер (loadavg 13–18); 3 с — запас ×1,3 к самому тяжёлому замеренному случаю, ×2,3 к полному e2e
  test.setTimeout(120_000 + hrefs.length * 3_000);
  // Этап 54, кусок Д: рендерер Chromium копит память от навигации к навигации в одной вкладке (каталог — 600 МБ, 449
  // состояний подряд — до 1,6 ГБ; в свежей вкладке состояние — 160–210 МБ); два таких теста рядом доводили машину (7,7 ГБ без
  // подкачки) до убийцы OOM. Поэтому каждые FRESH_TAB состояний (и перед первым — каталог закрывается) — новая вкладка того же
  // контекста, прежняя закрывается; 10 — из замера: пик рендерера ≤ ~600 МБ и в самом тяжёлом отрезке списка.
  const FRESH_TAB = 10;
  // Этап 30, К6 (замеры — stages/30-playthrough-2/out/assumptions.md, К6): открытие состояния — ~0,2–2 с (549 модулей дев-сервера
  // + сборка состояния); под нагрузкой полного прогона — до 25 с (обе страницы стоят одновременно — машина); изредка вкладка
  // Chromium виснет насовсем (страница «загрузка…» или главный поток не отвечает даже Debugger.pause, сетевых запросов нет; на
  // разных состояниях, повтор того же адреса открывается за секунду). Поэтому: ждём 60 с, не дождались — тот же адрес в новой
  // вкладке ещё раз (60 с); проверки состояния те же, второй раз не открылось — падение.
  for (const [i, h] of hrefs.entries()) {
    if (i % FRESH_TAB === 0) {
      const old = page;
      page = await context.newPage();
      await old.close();
    }
    let errors = watchErrors(page); // ошибки собираются с той вкладки, где открыто состояние, — и после смены вкладки
    const open = async () => {
      await page.goto('/' + h, { timeout: 60_000 });
      await expect(page.locator('#date'), h).toHaveText(/^\d{4}\/\d{2}\/\d{2}$/, { timeout: 60_000 });
    };
    try {
      await open();
    } catch {
      console.log(`lab.spec: ${h} не открылся за 60 с — новая вкладка, повтор`);
      void page.close({ runBeforeUnload: false }).catch(() => {}); // зависшую вкладку не ждём
      page = await context.newPage();
      errors = watchErrors(page);
      await open();
    }
    await expect(page.locator('#error')).toHaveCount(0);
    await expect(page.locator('#modules')).toContainText('заглушка');
    const before = await page.locator('#date').textContent();
    await page.locator('#step-day').click();
    await expect(page.locator('#status')).toContainText(/сутки за|суток нет/, { timeout: 30_000 });
    if ((await page.locator('#status').textContent())!.includes('осада')) {
      // состояние с осадой (провинция игрока атакована, игрок не входил): сутки стоят, game=run не пускает (этап 28, spain-closed ✅)
      await expect(page.locator('#date'), h).toHaveText(before!);
    } else {
      await expect(page.locator('#date'), h).not.toHaveText(before!);
      await expect(page.locator('#status')).toContainText('сутки за');
    }
    expect(errors, h).toEqual([]);
    page.removeAllListeners('console');
    page.removeAllListeners('pageerror');
  }
});

test('адрес с тактом воспроизводим: дважды один адрес → тот же текст таблицы', async ({ page }) => {
  const q = '/?view=table&state=built/stores-full&t=300&scale=100&modules=economy=stub,ai=stub';
  const text = async () => {
    await page.goto(q);
    await expect(page.locator('#tick')).toHaveText('300', { timeout: 30_000 });
    return page.locator('#view').innerText();
  };
  const a = await text();
  const b = await text();
  expect(a).toBe(b);
  expect(a).toContain('такт 300');
  expect(a).not.toContain('1419/07/04 ('); // при шкале 100 за 300 тактов прошли сутки
});

test('шаг такта, пуск/пауза, скорость — такт и скорость в адресе; перезагрузка даёт ту же дату', async ({ page }) => {
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#tick')).toHaveText('0', { timeout: 30_000 });
  await page.locator('#step').click();
  await expect(page.locator('#tick')).toHaveText('1');
  await expect(page).toHaveURL(/t=1(&|$)/);
  await page.locator('#speed').selectOption('12');
  await page.locator('#play').click();
  await expect(page.locator('#play')).toHaveText(/пауза/);
  await expect.poll(async () => Number(await page.locator('#tick').textContent()), { timeout: 15_000 }).toBeGreaterThan(30);
  await page.locator('#play').click();
  const tick = await page.locator('#tick').textContent();
  const date = await page.locator('#date').textContent();
  expect(date).not.toBe('1419/07/04');
  await expect(page).toHaveURL(new RegExp(`t=${tick}&speed=12`));
  await page.reload();
  await expect(page.locator('#tick')).toHaveText(tick!, { timeout: 30_000 });
  await expect(page.locator('#date')).toHaveText(date!);
});

test('game=pause: время Realm заперто, сутки не наступают', async ({ page }) => {
  await page.goto('/?view=table&state=init&game=pause');
  await expect(page.locator('#clock')).toContainText('заперто', { timeout: 30_000 });
  await page.locator('#step-day').click();
  await expect(page.locator('#status')).toContainText('суток нет');
  await expect(page.locator('#date')).toHaveText('1419/07/04');
});

test('сохранить .tsg и открыть свой .tsg', async ({ page }) => {
  await page.goto('/?view=table&state=built/treasury-0&t=14');
  await expect(page.locator('#summary')).toContainText('казна 0', { timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(dl.suggestedFilename()).toBe('built-treasury-0-t14.tsg');
  const saved = readFileSync((await dl.path())!);
  expect(saved.length).toBeGreaterThan(100_000);

  await page.goto('/?lab'); // этап 102: корень — лаунчер, лаборатория — ?lab
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  await page.locator('#open-tsg').setInputFiles({ name: 'mine.tsg', mimeType: 'application/octet-stream', buffer: saved });
  // Этап 54: обработчик выбора файла (src/lab/main.ts, 'change') сначала читает файл — File.arrayBuffer() 550 КБ у Chromium
  // идёт 3,2–3,9 с при свободном главном потоке и 4,7–7,2 с под нагрузкой 4 ядер (замер — stages/54-e2e-stable/out/part-a.md),
  // и только потом меняет адрес. Ждём смены адреса (состояние страницы) с тем же запасом, что и загрузку вида выше: 30 с.
  await expect(page).toHaveURL(/state=human\/mine\.tsg/, { timeout: 30_000 });
  await expect(page.locator('#summary')).toContainText('казна 0', { timeout: 30_000 });
  await expect(page.locator('#date')).toHaveText('1419/07/05');
  await page.goto('/?lab'); // этап 102: корень — лаунчер, лаборатория — ?lab
  // главная заново строит каталог (файлы игры, /lab-work/index.json — сверка sha256 на дев-сервере, таблица видов × состояний),
  // как и выше перед #open-tsg: 2,5–6,8 с без нагрузки, 3,6–11,2 с под нагрузкой. Сначала дождаться каталога, потом проверить
  await expect(page.locator('#catalog')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#catalog')).toContainText('human/mine.tsg');
});

test('ошибка адреса — понятное сообщение', async ({ page }) => {
  await page.goto('/?view=table&state=нет/такого');
  await expect(page.locator('#error')).toContainText('нет состояния', { timeout: 30_000 });
  await page.goto('/?view=table&t=abc');
  await expect(page.locator('#error')).toContainText('целое');
});
