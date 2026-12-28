// Замечание 64 (этап 102, критерий 6): «сохранил игру, вышел — всё пропало; сохранение не срабатывало молча». Свой конфиг —
// playwright.deploy64.config.ts: старая сборка Pages (до лаунчера) и новая под одним адресом /theocracy/, «выкладка» — подмена
// каталога сборки под открытой вкладкой (dist-deploy64/site → old | new).
//   1. Старая вкладка (корень — страница игры) → импорт папки игры → Prophecy → сохранение в слот 2 → три выкладки подряд →
//      из той же старой вкладки сохранение в слот 4 → новая вкладка: лаунчер видит оба слота с именами, «Продолжить» — слот 4;
//      «Играть» → окно Load — оба; перезагрузка старой вкладки → новая страница игры → Load — оба.
//   2. Новая сборка: запись в хранилище отказывает QuotaExceededError (подставлено в put IndexedDB) → сохранение → полоса «Сохранение … НЕ записано»
//      с причиной «места» поверх кадра, «Скачать текущую партию» отдаёт .tsg; место вернули → следующее сохранение записано
//      (до починки очередь страницы отравлялась и все следующие сохранения молча пропускались). База сохранений не открылась →
//      полоса «Your saves are NOT being kept in this browser»; «скачать все сохранения» отдаёт zip.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, rmSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve(import.meta.dirname, '../../dist-deploy64');
const FOLDER = process.env.LAUNCHER102_FOLDER ?? join(homedir(), 'workspace/theocracy/raw/installed');
const deploy = (which: 'old' | 'new') => { rmSync(join(OUT, 'site'), { force: true }); symlinkSync(join(OUT, which), join(OUT, 'site')); };

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
async function clickAt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); // число: кадр 800×600 (классика)
  await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(300); // число: мс
}
const screen = (page: Page) => page.locator('#state');
const settled = (page: Page) => page.evaluate(() => (window as never as { theo: { settled(): Promise<void> } }).theo.settled());
const labels = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { slots: (string | null)[] } } }).theo.shell.slots);

async function importAndPlay(page: Page, url: string) {
  expect(existsSync(join(FOLDER, 'data')), `нет папки игры ${FOLDER}`).toBe(true);
  await page.goto(url);
  await page.locator('#pick-dir').setInputFiles(FOLDER);
  await expect(page.locator('#progress')).toContainText(/готово|done/, { timeout: 240_000 }); // первая выкладка — старый коммит, он ещё по-русски (этап 106)
  await page.locator('#continue').click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 60_000 });
  await settled(page);
}
/** Realm → Save → slot → своё имя (впереди даты) → Ok. → имя. */
async function saveTo(page: Page, slot: number, word: string): Promise<string> {
  await clickAt(page, 120, 13); // Save
  await expect(screen(page)).toHaveAttribute('data-screen', 'save');
  await settled(page);
  await clickAt(page, 400, 156 + 31 * slot); // число: строка слота
  await page.keyboard.type(`${word} `);
  const name = await page.evaluate(() => (window as never as { theo: { shell: { saveName: string } } }).theo.shell.saveName);
  await clickAt(page, 364, 330); // Ok
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await settled(page);
  return name;
}
async function loadWindow(page: Page) {
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await settled(page);
  return labels(page);
}

test('старая вкладка + три выкладки → сохранение из неё → новая вкладка, «Играть», перезагрузка: оба сохранения на месте', async ({ context }) => {
  deploy('old');
  const old = await context.newPage();
  const errors = watchErrors(old);
  await importAndPlay(old, './?classic'); // старая сборка: корень — страница игры
  const n2 = await saveTo(old, 1, 'two');
  for (const w of ['new', 'old', 'new'] as const) { deploy(w); await old.waitForTimeout(500); } // число: мс — выкладки под вкладкой
  const n4 = await saveTo(old, 3, 'four');
  // новая вкладка: лаунчер
  const ln = await context.newPage();
  await ln.goto('./');
  await expect(ln.locator('#ln-stage')).toHaveAttribute('data-phase', 'ready', { timeout: 60_000 });
  await expect(ln.locator('#ln-continue')).toHaveAttribute('href', /load=4$/);
  await ln.locator('#ln-sec-saves > summary').click();
  await expect(ln.locator('.ln-slot[data-slot="1"] .ln-slot-t')).toHaveText(n2);
  await expect(ln.locator('.ln-slot[data-slot="3"] .ln-slot-t')).toHaveText(n4);
  await ln.locator('#ln-play').click();
  const l1 = await loadWindow(ln);
  expect([l1[1], l1[3]]).toEqual([n2, n4]);
  // перезагрузка старой вкладки (адрес ./?classic → новая сборка пересылает на play.html?classic)
  await old.reload();
  await expect(old).toHaveURL(/play\.html\?classic$/);
  const l2 = await loadWindow(old);
  expect([l2[1], l2[3]]).toEqual([n2, n4]);
  expect(errors).toEqual([]);
});

test('квота исчерпана → сохранение: полоса «НЕ записано … места», партию можно скачать; место вернули → сохранение записано; база не открылась — предупреждение', async ({ context }) => {
  deploy('new');
  const page = await context.newPage();
  await importAndPlay(page, 'play.html?classic');
  // «места нет»: запись слота в IndexedDB отказывает QuotaExceededError, как при заполненной квоте (здесь — подставлено в put:
  // контекст Playwright — профиль «инкогнито», где CDP Storage.overrideQuotaForOrigin запись не ограничивает; настоящая квота —
  // постоянный профиль, launcher-102-game.spec.ts «настоящая квота»)
  const full = (on: boolean) => page.evaluate(on => {
    const w = window as never as { __full?: boolean; __putPatched?: boolean };
    w.__full = on;
    if (w.__putPatched) return;
    w.__putPatched = true;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) {
      if (w.__full && typeof k === 'string' && k.startsWith('save/')) throw new DOMException('квота исчерпана', 'QuotaExceededError');
      return put.call(this, v, k);
    };
  }, on);
  await full(true);
  await saveTo(page, 2, 'full');
  const alert = page.locator('#save-alert');
  await expect(alert).toBeVisible({ timeout: 30_000 });
  await expect(alert).toContainText('Saving to slot 3 FAILED');
  await expect(alert).toContainText('storage is full');
  const dl = page.waitForEvent('download');
  await alert.locator('button[data-act="game"]').click();
  expect((await dl).suggestedFilename()).toMatch(/^theocracy-\d{8}-\d{4}\.tsg$/);
  await alert.locator('button[data-act="close"]').click(); // прочитал — скрыл (полоса поверх кадра)
  await expect(alert).toBeHidden();
  // место вернули — следующее сохранение записывается (очередь страницы не отравлена)
  await full(false);
  const name = await saveTo(page, 2, 'room');
  await page.reload();
  const l = await loadWindow(page);
  expect(l[2]).toBe(name);
  // база сохранений не открылась (приватное окно, запрет) — видимое предупреждение, игра идёт
  const p2 = await context.newPage();
  await p2.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (this: IDBFactory, name: string, v?: number) { if (name === 'theocracy-saves') throw new DOMException('запрещено', 'SecurityError'); return open.call(this, name, v); };
  });
  await p2.goto('play.html?classic');
  await expect(screen(p2)).toHaveAttribute('data-screen', 'menu', { timeout: 90_000 });
  await expect(p2.locator('#save-alert')).toContainText('Your saves are NOT being kept in this browser');
  // «скачать все сохранения» (из настоящей базы — первая вкладка)
  const dz = page.waitForEvent('download');
  await page.locator('#dl-all-btn').click();
  expect((await dz).suggestedFilename()).toMatch(/^theocracy-saves-\d{4}-\d{2}-\d{2}\.zip$/);
});
