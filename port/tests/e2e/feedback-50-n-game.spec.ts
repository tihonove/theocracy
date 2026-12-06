// Этап 50, реализатор Н (stages/50-province-enter-2/out/feedback-16.md, feedback-13.md) — вводом на /play.html (мышь); крючок
// theo — только чтение.
//   п. 16: built/fb37-school-built → .tsg → Load → 25 → щелчок по школе → «+» раба ×3 с паузой 0,3 с (как plus3.py эталона) →
//          ждать, пока войдут → «−» раба: выходит тот, кто вошёл ПЕРВЫМ (первый занятый слот), его слот — дыра; остальные
//          на своих слотах ✅ plus3t (834 — первый вошедший — вышел, слоты [0, 835, 794]). До этапа 50 у порта «+» в одном кадре
//          и плотный список: выходил не первый вошедший, слоты сдвигались.
//   п. 13: носильщики трогаются не в первом кадре — видно в той же сцене: назначенные «+» встают в путь не все сразу.
// Запуск: cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const SCHOOL1 = 19, SLAVE = 25; // число: тип School1, каста раба
const PLUS = { x: 726, y: 273 }, MINUS = { x: 726, y: 283 }; // число: «+» / «−» раба cVOBldMIB — как у эталона (plus3.py)

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left', after = 50) {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(after);
}
type S = { index: number; x: number; y: number; workers: number[]; assigned: number; view: { x: number; y: number }; sel: number | null };
const look = (page: Page) => page.evaluate(([type, slave]) => {
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedBuilding: number | null } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number; workers: number[]; assignedMen: number[] }[] }[] } } } } } } } }).theo;
  const b = t.game.state.save.game.realm.provinces.items[25].buildings.find(x => x.type === type)!;
  return { index: b.index, x: b.x, y: b.y, workers: [...b.workers], assigned: b.assignedMen[slave], view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: t.shell.prov?.selectedBuilding ?? null } as S;
}, [SCHOOL1, SLAVE] as const);
const inside = (w: number[]) => w.filter(i => i !== 0);

async function loadAndEnter(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await settled(page); // этап 54: партия из слота загружена
  await page.waitForTimeout(1000);
  await clickAt(page, 421, 352, 'right'); // 25 на карте Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра — без этого view = {0,0}
  await untilFrames(page, 18); // прежние 1500 мс
}

test('п. 16: «+» ×3 с паузами, затем «−» — выходит первый вошедший, его слот — дыра (✅ plus3t)', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadAndEnter(page, info, 'fb37-school-built');
  let s = await look(page);
  const cx = s.x + 1, cy = s.y + 1; // число: клетка следа School1 (3 × 2)
  for (let k = 0; k < 3 && (await look(page)).sel !== s.index; k++) { // число: попытки (щелчок мог попасть в человека у школы)
    s = await look(page);
    await clickAt(page, cx * 96 - (cy & 1 ? 48 : 0) + 48 - s.view.x, cy * 30 - s.view.y + 30 - 10 * k, 'left', 250); // число: центр клетки ближнего вида, выше на 10·k
    await page.waitForTimeout(500);
  }
  expect((await look(page)).sel).toBe(s.index);
  await page.waitForTimeout(1200); // выезд боковой панели
  for (let k = 0; k < 3; k++) { await clickAt(page, PLUS.x, PLUS.y); await page.waitForTimeout(300); } // число: «+» ×3, пауза 0,3 с — как plus3.py
  await expect.poll(async () => (await look(page)).assigned, { timeout: 10_000 }).toBe(3); // число: назначены трое
  // порядок входа — по слотам в момент входа (опрос каждые 50 мс): кто первым занял слот
  const order: number[] = [];
  await expect.poll(async () => {
    const w = inside((await look(page)).workers);
    for (const i of w) if (!order.includes(i)) order.push(i);
    return order.length;
  }, { timeout: 120_000, intervals: [50] }).toBeGreaterThanOrEqual(2); // число: хоть двое вошли (третий может быть зажат — b39-boxed)
  await page.waitForTimeout(3000);
  s = await look(page);
  for (const i of inside(s.workers)) if (!order.includes(i)) order.push(i);
  expect(inside(s.workers)).toEqual(order.filter(i => s.workers.includes(i))); // слоты — в порядке входа
  await info.attach('1-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  const before = [...s.workers];
  await clickAt(page, MINUS.x, MINUS.y); // «−» раба
  await expect.poll(async () => inside((await look(page)).workers).length, { timeout: 30_000 }).toBe(inside(before).length - 1);
  s = await look(page);
  expect(s.workers.includes(order[0])).toBe(false); // вышел первый вошедший
  expect(s.workers[0]).toBe(0); // его слот — дыра (до этапа 50 — список сдвигался)
  expect(s.workers.slice(1)).toEqual(before.slice(1)); // остальные — на своих слотах
  await info.attach('2-minus', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
