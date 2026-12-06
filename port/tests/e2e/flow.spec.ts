// Сквозной путь в браузере (критерий 10 этапа 6) на /play.html: старт → Prophecy → Ok (сразу провинция 25, как
// оригинал) → прокрутка стрелкой и выделение рамкой → Escape → Realm → правый клик — вход в свою провинцию → Escape →
// Save → слот 4 → Ok (имя — дата) → Exit → меню → Load → слот 4 → Realm. «То же состояние»: байты saveGame партии до
// сохранения (с именем позиции) = байты слота в IndexedDB; после загрузки saveGame = слот с обращённым порядком членов
// отрядов (Д-1, loadNormalize ядра) — сравниваем после обратного переворота (байт-в-байт); повторная загрузка того же слота
// даёт те же байты; кадр Realm до сохранения = кадр после загрузки попиксельно. Доступ к состоянию — отладочный крючок window.__theo (только чтение).
import { expect, test, type Page } from '@playwright/test';
import { settled } from './helpers/wait.ts';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down({ button });
  await page.waitForTimeout(100);
  await page.mouse.up({ button });
  await page.waitForTimeout(150);
}
const screen = (page: Page) => page.locator('#state');
type Theo = { save(t?: string): string | null; saveUnloaded(): string | null; slot(i: number): Promise<string | null>; shell(): { prov: { view: { x: number; y: number }; selectedMen: number[] } | null }; settled(): Promise<void>; log(): string[] };
/** Вызов метода крючка window.__theo в странице. */
const theo = <K extends keyof Theo>(page: Page, m: K, ...args: unknown[]) =>
  page.evaluate(([m, args]) => (window as never as Record<string, Record<string, (...a: unknown[]) => unknown>>).__theo[m as string](...(args as unknown[])), [m, args] as const) as Promise<Awaited<ReturnType<Theo[K]>>>;

async function canvasPx(page: Page): Promise<string> {
  return page.locator('#screen').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, 800, 600).data;
    let h = 0x811c9dc5, n = 0;
    for (let i = 0; i < d.length; i += 4) { h = Math.imul(h ^ d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16), 0x01000193) >>> 0; if (d[i] || d[i + 1] || d[i + 2]) n++; }
    return `${h.toString(16)}:${n}`;
  });
}

test('старт → Prophecy → провинция → Realm → провинция → Save → меню → Load: то же состояние и кадр', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  // чистые слоты: IndexedDB могла остаться от прошлых прогонов в этом профиле — свой слот 4 перезапишем
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await expect(screen(page)).toContainText('провинция 25');
  await page.waitForFunction(() => (window as never as { __theo?: Theo }).__theo?.shell().prov != null);

  // ввод в провинции: стрелка вправо прокручивает камеру; рамка выделяет своих
  const v0 = (await theo(page, 'shell')).prov!.view;
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(300);
  const v1 = (await theo(page, 'shell')).prov!.view;
  expect(v1.x).toBeGreaterThan(v0.x);
  const a = await at(page, 2, 32), b = await at(page, 790, 560);
  await page.mouse.move(a.px, a.py); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(b.px, b.py, { steps: 5 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
  expect((await theo(page, 'shell')).prov!.selectedMen.length).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await clickAt(page, 421, 352, 'right'); // своя провинция
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await theo(page, 'settled');

  const park = await at(page, 760, 300);
  await page.mouse.move(park.px, park.py);
  await page.waitForTimeout(400);
  const frameBefore = await canvasPx(page);
  const date = (await page.evaluate(() => {
    const st = (window as never as { theo: { game: { state: { save: { game: { realm: { day: number } } } } } } }).theo;
    return st.game.state.save.game.realm.day;
  }));
  expect(date).toBeGreaterThan(0);

  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await clickAt(page, 400, 156 + 31 * 3); // слот 4 → окно имени (дата)
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  expect(name).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
  const before = await theo(page, 'save'); // без имени — для справки
  expect(before).not.toBeNull();
  const beforeTitled = await theo(page, 'save', name);
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await theo(page, 'settled');
  const slot = await theo(page, 'slot', 3);
  expect(slot).toBe(beforeTitled); // в слоте — ровно saveGame партии с именем позиции

  await clickAt(page, 94, 14); // Exit
  await clickAt(page, 366, 332); // Yes окна выхода cVOExit (этап 14)
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156 + 31 * 3);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await theo(page, 'settled');
  const after = await theo(page, 'save');
  // загрузка ещё раз из того же слота даёт те же байты (порядок членов отрядов — Д-1 — одинаков у обеих загрузок)
  await clickAt(page, 94, 14);
  await clickAt(page, 366, 332); // Yes окна выхода cVOExit
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu');
  await clickAt(page, 43, 291);
  await expect(screen(page)).toHaveAttribute('data-screen', 'load'); // ждать окно загрузки, как при первом Load (иначе под нагрузкой щелчок по слоту уходит в меню)
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156 + 31 * 3);
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await theo(page, 'settled');
  expect(await theo(page, 'save')).toBe(after);
  // после обратного переворота членов отрядов (Д-1) — байт-в-байт слот
  expect(await theo(page, 'saveUnloaded')).toBe(slot);

  await page.mouse.move(park.px, park.py);
  await page.waitForTimeout(400);
  expect(await canvasPx(page)).toBe(frameBefore);
  expect(errors).toEqual([]);
});
