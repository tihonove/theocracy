// Этап 50, реализатор Т (stages/50-province-enter-2/out/feedback-12.md) — вводом на /play.html (мышь и клавиши); крючок theo —
// только чтение.
//   п. 12: built/fb37-school-built → .tsg → Load → 25 → щелчок по школе → «+» раба и Escape в одной задаче браузера (три
//          DOM-события подряд: mousedown, mouseup, keydown — как «down, up, key Escape» одной пачкой у эталона pipe12 B) →
//          в Realm назначенных столько же, сколько до щелчка («+» ждёт кадра провинции в трубе, Escape обрывает цикл до Do);
//          повторный вход — «+» исполнен первым кадром (назначенных на одного больше) ✅ pipe12. До этапа 50 у порта кнопка
//          шла ядру сразу — назначенный появлялся ещё до выхода.
// Запуск: cd port && E2E_PORT=5188 npx playwright test -c playwright.k50.config.ts
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const SCHOOL1 = 19, SLAVE = 25; // число: тип School1, каста раба
const PLUS = { x: 726, y: 273 }; // число: «+» раба cVOBldMIB — как у эталона (oracle50.py PLUS)
const HOME_ON_REALM = { x: 421, y: 352 }; // число: 25 на карте Realm

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left', after = 50) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(after);
}
type S = { screen: string; index: number; x: number; y: number; assigned: number; view: { x: number; y: number }; sel: number | null };
const look = (page: Page) => page.evaluate(([type, slave]) => {
  const t = (window as never as { theo: { shell: { screen: string; prov: { view: { x: number; y: number }; selectedBuilding: number | null } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number; assignedMen: number[] }[] }[] } } } } } } } }).theo;
  const b = t.game.state.save.game.realm.provinces.items[25].buildings.find(x => x.type === type)!;
  return { screen: t.shell.screen, index: b.index, x: b.x, y: b.y, assigned: b.assignedMen[slave], view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: t.shell.prov?.selectedBuilding ?? null } as S;
}, [SCHOOL1, SLAVE] as const);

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
  await clickAt(page, HOME_ON_REALM.x, HOME_ON_REALM.y, 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра — без этого view = {0,0}
  await untilFrames(page, 18); // прежние 1500 мс
}

test('п. 12: «+» и Escape в одной задаче браузера — назначен только после повторного входа (✅ pipe12 B)', async ({ page }, info) => {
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
  const a0 = (await look(page)).assigned;
  const p = await pt(page, PLUS.x, PLUS.y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(200);
  // нажатие и отпускание «+» и Escape — три настоящих DOM-события подряд, без кадра между ними (как «down, up, key Escape»)
  await page.evaluate(({ x, y }) => {
    document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y, button: 0, bubbles: true }));
    window.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y, button: 0, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  }, p);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.waitForTimeout(1000);
  expect((await look(page)).assigned).toBe(a0); // в Realm — не назначен (до этапа 50: a0 + 1)
  await info.attach('1-realm', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, HOME_ON_REALM.x, HOME_ON_REALM.y, 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await entered(page, 25); // этап 54: опрос ниже — после входа ядра (вход с загрузкой файлов карты идёт в очереди страницы)
  await expect.poll(async () => (await look(page)).assigned, { timeout: 10_000 }).toBe(a0 + 1); // первый кадр входа — исполнен
  await info.attach('2-reenter', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
