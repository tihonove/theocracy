// Этап 48, замечание 25 (stages/48-feedback-10/out/research-25.md) — вводом мышью и клавишами на /play.html?classic, как играет
// человек: груз отряда лам при входе в провинцию.
// 1) built/fb48-unit-cargo → .tsg → Load → щелчок по Halls of Freedom → правый по ней → Go There And Enter → пуск времени →
//    отряд вошёл: груз склада отряда на ламах (а не пропал) → вход в провинцию → вид 2 → рамка вокруг отряда → правый щелчок по
//    складу 468 → ламы входят, сдают груз, запас склада растёт (✅ запись store).
// 2) built/fb48-build-cargo → пуск времени в Realm → дерево на ламах убывает, стройка растёт (✅ запись nostore).
// Ожидания — tests/e2e/helpers/wait.ts (кадры провинции); состояние читается из страницы (крючок theo, только чтение).
//   npx playwright test -c playwright.f48.config.ts   (дев-сервер 5188; под блокировкой эталона)
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, pollFrames, ready, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, STORE = 468; // число: Halls of Freedom; Small Store
const LAMA = 28, DRIVER = 30, WOOD = 2; // число: касты; ресурс дерево
const MAP_TOP = 23; // число: верх карты Realm (feedback-35b-game)
const ENTER_BTN = { x: 285, y: 165 }; // число: Go There And Enter — Caravan Command Panel (oracle25 CMD_BTN)
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const VIEW2 = { x: 186, y: 13 }; // число: кнопка вида 2
const BOX = [474, 318, 502, 346]; // число: рамка вокруг отряда после входа (эталон store: storeOrder.box)
const STORE_AT = { x: 195, y: 312 }; // число: Small Store 468 в виде 2 (эталон store)
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
type Look = { screen: string; units: number; men: { index: number; caste: number; building: number; cargo: number[] }[]; store: number[]; uc: { need: number[]; stock: number[] }[] };
const look = (page: Page): Promise<Look> => page.evaluate(([home, store]) => {
  type M = { index: number; caste: number; building: number; cargo: number[] };
  const t = (window as never as { theo: { shell: { screen: string }; game: { state: { save: { game: { realm: { realmUnits: { items: { fields: number[] }[] };
    provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[]; buildings: { index: number; stock: number[]; needLeft: number[]; underConstruction: number }[] }[] } } } } } } } }).theo;
  const g = t.game.state.save.game, p = g.realm.provinces.items[home]!;
  const men: M[] = [];
  for (const gr of p.men[0]!.groups) for (const m of [gr.leader, ...gr.members]) if (m.caste === 28 || m.caste === 30) men.push({ index: m.index, caste: m.caste, building: m.building, cargo: m.cargo.slice() }); // число: касты
  return { screen: t.shell.screen, units: g.realm.realmUnits.items.length, men, store: p.buildings.find(b => b.index === store)?.stock.slice() ?? [],
    uc: p.buildings.filter(b => b.underConstruction).map(b => ({ need: b.needLeft.slice(), stock: b.stock.slice() })) };
}, [HOME, STORE] as const);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const locked = (page: Page) => page.evaluate(() => (window as never as { theo: { game: { state: { timer: { locks: number } } } } }).theo.game.state.timer.locks !== 0);

async function loadToRealm(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?classic&mute');
  await ready(page);
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
}
/** Пуск времени клавишей n (шкала 50) до условия, затем пауза кнопкой (как feedback-47-game). Этап 75: было m — на шкале 100
 *  страница теперь даёт до 100 суток/с (как оригинал) вместо 60, и за время между опросом (100 мс) и щелчком паузы отряд
 *  съедал больше «суток еды» (146 из 180 при пороге 150); на шкале 50 — 50 суток/с, не быстрее прежнего. */
async function runUntil(page: Page, ok: (l: Look) => boolean, timeout: number): Promise<Look> {
  const p = await pt(page, 760, 300); await page.mouse.move(p.x, p.y); // число: курсор в сторону
  await page.keyboard.press('n');
  await expect.poll(() => locked(page)).toBe(false);
  await expect.poll(async () => ok(await look(page)), { timeout, intervals: [100] }).toBe(true);
  await clickAt(page, PAUSE.x, PAUSE.y);
  await expect.poll(() => locked(page)).toBe(true);
  return look(page);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('замечание 25: Go There And Enter — груз склада отряда на ламах; в провинции ламы в складе сдают груз', async ({ page }, info) => {
  test.setTimeout(900_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb48-unit-cargo');
  const l0 = await look(page);
  expect(l0.men).toEqual([]); // отряд в Realm, в провинции его нет
  // отряд — щелчок чуть выше его точки на карте; правый по своему городу 25 → Caravan Command Panel → Go There And Enter
  const u = await page.evaluate(() => (window as never as { theo: { game: { state: { save: { game: { realm: { realmUnits: { items: { fields: number[] }[] } } } } } } } })
    .theo.game.state.save.game.realm.realmUnits.items.find(x => x.fields[4] === 0)!.fields); // число: поле племени
  await clickAt(page, u[10]!, u[11]! + MAP_TOP - 3); // число: точка отряда (поля 10, 11), верх карты Realm
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { realmPanels?: { sel?: unknown[] } } } }).theo.shell.realmPanels?.sel?.length)).toBe(1);
  const town = await page.evaluate(h => (window as never as { theo: { game: { state: { save: { game: { realm: { crosses: { items: { province: number; fields: number[] }[] } } } } } } } })
    .theo.game.state.save.game.realm.crosses.items.find(c => c.province === h)!.fields, HOME);
  await clickAt(page, town[0]!, town[1]! + MAP_TOP, 'right');
  await expect.poll(() => page.evaluate(() => !!(window as never as { theo: { shell: { realmPanels?: { unitCmd?: unknown } } } }).theo.shell.realmPanels?.unitCmd)).toBe(true);
  await page.locator('#screen').screenshot({ path: info.outputPath('1-unitcmd.png') });
  await clickAt(page, ENTER_BTN.x, ENTER_BTN.y); await page.waitForTimeout(500);
  const a = await runUntil(page, l => l.men.length > 0, 120_000);
  const cargo = a.men.map(m => sum(m.cargo));
  // ✅ store: груз склада отряда (180) — на ламах (за сутки люди съели немного кукурузы и мяса с лам); погонщик и первая лама пустые
  expect(sum(cargo)).toBeGreaterThan(150); // число: из 180 — съедено не больше суток еды
  expect(a.men[0]!.caste).toBe(DRIVER);
  expect(cargo.slice(0, 2)).toEqual([0, 0]);
  expect(cargo.slice(2).every(x => x > 0)).toBe(true);
  // вход, вид 2, рамка, правый щелчок по складу
  await clickAt(page, PROV_AT.x, PROV_AT.y, 'right');
  await entered(page, HOME);
  await ready(page, 'game');
  await untilFrames(page, 6);
  await clickAt(page, VIEW2.x, VIEW2.y);
  await untilFrames(page, 12);
  // рамка вокруг отряда — по клеткам лам и погонщика на карте и камере вида 2 (экран = 6x − viewX, 2y − viewY + 30, как
  // oracle25.caravan_rect); у эталона после входа та же рамка — BOX
  const [x0, y0, x1, y1] = await page.evaluate(([home]) => {
    type M = { caste: number; building: number; x: number; y: number };
    const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number } } }; game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[] }[] }[] } } } } } } } }).theo;
    const v = t.shell.prov.view, men = t.game.state.save.game.realm.provinces.items[home]!.men[0]!.groups.flatMap(g => [g.leader, ...g.members]).filter(m => (m.caste === 28 || m.caste === 30) && !m.building); // число: касты
    const xs = men.map(m => 6 * m.x - v.x), ys = men.map(m => 2 * m.y - v.y + 30); // число: вид 2 — 6 и 2 пикс. на клетку, карта с y 30
    return [Math.min(...xs) - 8, Math.min(...ys) - 12, Math.max(...xs) + 8, Math.max(...ys) + 6]; // число: поля рамки (oracle25)
  }, [HOME] as const);
  console.log(`рамка ${[x0, y0, x1, y1]} (эталон ${BOX})`);
  const p0 = await pt(page, x0, y0), p1 = await pt(page, x1, y1);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, { steps: 4 });
  await page.mouse.move(p1.x, p1.y, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(300);
  await page.locator('#screen').screenshot({ path: info.outputPath('2-selected.png') });
  const s0 = (await look(page)).store, c0 = await look(page);
  await clickAt(page, STORE_AT.x, STORE_AT.y, 'right');
  const b = await pollFrames(page, () => look(page), l => l.men.filter(m => m.caste === LAMA && sum(m.cargo) === 0).length >= 4,
    { what: 'ламы сдали груз в склад', frames: 2000 }); // число: кадров (у эталона 4 ламы сдали за 577 кадров после приказа)
  await page.locator('#screen').screenshot({ path: info.outputPath('3-after-store.png') });
  const emptied = b.men.filter(m => m.caste === LAMA && sum(m.cargo) === 0 && sum(c0.men.find(x => x.index === m.index)!.cargo) > 0);
  expect(emptied.length).toBeGreaterThanOrEqual(2); // число: ламы, сдавшие груз
  const gave = emptied.reduce((acc, m) => acc.map((v, r) => v + c0.men.find(x => x.index === m.index)!.cargo[r]!), [0, 0, 0, 0, 0, 0, 0]);
  expect(b.store.slice(0, 4)).toEqual(s0.slice(0, 4).map((v, r) => v + gave[r]!)); // всё сданное — в складе
  expect(errors).toEqual([]);
});

test('замечание 25: без складов стройка в Realm строится деревом с лам', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb48-build-cargo');
  const a = await look(page);
  const wood = (l: Look) => sum(l.men.map(m => m.cargo[WOOD]!));
  expect(a.uc.length).toBe(1);
  const b = await runUntil(page, l => wood(l) <= wood(a) - 3, 120_000); // число: единиц дерева
  expect(b.uc[0]!.need[WOOD]).toBeLessThan(a.uc[0]!.need[WOOD]!);
  expect(errors).toEqual([]);
});
