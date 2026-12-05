// Этап 39, реализатор Б (stages/39-province-enter/out/feedback-b.md) — вводом на /play.html (мышь и клавиши, как играет
// человек); крючок theo — только чтение. Точки — как у эталона (stages/39-province-enter/src/oracle-b/carrier.py, plus3.py).
//   п. 13г: Prophecy → 25 → Building Panel → Small School → (240, 470) → щелчок по стройке → «+» раба ×8 — назначены те же
//           794, 834, 835, 837, 838, 839, 840, 841, что у эталона (✅ b39-carrier);
//   п. 13а: рамка вокруг носильщика с грузом, клавиша s (Stop) — снят с работы, груз сброшен, стоит (✅ b39-carrier);
//   п. 13в: рамка вокруг другого носильщика, правый щелчок ниже — «идти»: снят с работы (FUN_081c0fb0, ✅ b39-carrier);
//   п. 13б: лаборатория built/fb39b-farm-inside → .tsg → Load → 25 → щелчок по ферме → кнопка выхода всех (667, 545):
//           все вышли и сняты с работы, выделение людей пусто (✅ b39-plus3). node-двойник — tests/feedback-39b.test.ts.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, pollFrames, settled, slid, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const SCHOOL1 = 19, SLAVE = 25; // число: тип School1, каста раба
const PICKS = [794, 834, 835, 837, 838, 839, 840, 841]; // число: ✅ b39-carrier — «+» ×8 на стройку новой партии
const PLUS_SITE = { x: 755, y: 273 }, LEAVE_ALL = { x: 667, y: 545 }; // число: «+» раба на стройке (school.txt), tkhg
const WIN = { x0: 30, y0: 80, x1: 590, y1: 560 }; // число: окно карты без краёв (как carrier.py)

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
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 }); await page.waitForTimeout(80);
  await page.mouse.up(); await page.waitForTimeout(200);
}
const screen = (page: Page) => page.locator('#state');
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
type Man = { index: number; caste: number; building: number; work: number; x: number; y: number; shape: number; cmd: boolean };
type Look = { view: { x: number; y: number }; sel: number[]; bld: number | null; men: Man[];
  site: { index: number; workers: number[]; assigned: number } | null };
/** Люди племени 0 в 25, стройка/постройка `type`, камера и выделение — крючок theo, только чтение. */
const look = (page: Page, type = SCHOOL1) => page.evaluate(([type, slave]) => {
  type L = { index: number; caste: number; building: number; workBuilding?: number; x: number; y: number; unkB1: number; work?: { cmd: unknown } };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[]; selectedBuilding: number | null } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; workers: number[]; assignedMen: number[] }[];
      men: ({ groups: { leader: L; members: L[] }[]; singles: L[] } | null)[] }[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[25];
  const b = p.buildings.find(x => x.type === type && x.workers !== undefined) ?? null;
  const l = p.men[0]!;
  const men = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].map(m => ({ index: m.index, caste: m.caste, building: m.building,
    work: m.workBuilding ?? 0, x: m.x, y: m.y, shape: m.unkB1, cmd: !!m.work?.cmd }));
  return { view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: [...(t.shell.prov?.selectedMen ?? [])], bld: t.shell.prov?.selectedBuilding ?? null, men,
    site: b ? { index: b.index, workers: [...b.workers], assigned: b.assignedMen[slave] } : null } as Look;
}, [type, SLAVE] as const);
/** Клетка людей → экран ближнего вида (view/province/geometry.ts: мир − камера + окно (0, 0x1e)). */
const screenOf = (v: { x: number; y: number }, m: { x: number; y: number }) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: MAN_W, MAN_H/2, окно 0x1e

async function newGame(page: Page) {
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
}
/** Носильщик стройки с грузом в окне карты (как carrier.py), не из `skip`. */
async function carrier(page: Page, site: number, skip: number[]): Promise<{ m: Man; at: { x: number; y: number } }> {
  let found: { m: Man; at: { x: number; y: number } } | null = null;
  await expect.poll(async () => {
    const s = await look(page);
    for (const m of s.men) {
      if (m.caste !== SLAVE || m.work !== site || m.building || !m.cmd || !m.shape || skip.includes(m.index)) continue;
      const at = screenOf(s.view, m);
      if (at.x > WIN.x0 && at.x < WIN.x1 && at.y > WIN.y0 && at.y < WIN.y1) { found = { m, at }; return true; }
    }
    return false;
  }, { timeout: 120_000, intervals: [100] }).toBe(true);
  return found!;
}
/** Рамка вокруг носильщика (по его месту сейчас); выделился — вернуть номер. */
async function selectCarrier(page: Page, site: number, skip: number[]): Promise<number> {
  for (let k = 0; k < 6; k++) { // число: попыток — он идёт, рамка может промахнуться
    const c = await carrier(page, site, skip);
    await dragAt(page, c.at.x - 30, c.at.y - 40, c.at.x + 30, c.at.y + 16);
    const s = await look(page);
    if (s.sel.includes(c.m.index)) return c.m.index;
    await clickAt(page, 400, 590); // снять выделение — щелчок по полосе снизу ❓
  }
  throw new Error('носильщик не выделился');
}

test('п. 13г, 13а, 13в: «+» ×8 — те же люди, что у эталона; Stop и «идти» носильщику — снят с работы, груз сброшен', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await newGame(page);
  await clickAt(page, 371, 13); // Building Panel
  await page.waitForTimeout(1500);
  await clickAt(page, 672, 239); // Small School
  await clickAt(page, 673, 207); // выбор касты
  await clickAt(page, 240, 470); // поставить — клетка (39, 78)
  await clickAt(page, 291, 422); // щелчок по стройке — её панель
  await page.waitForTimeout(1500);
  for (let k = 0; k < PICKS.length; k++) await clickAt(page, PLUS_SITE.x, PLUS_SITE.y);
  const s0 = await look(page);
  expect(s0.site).not.toBeNull();
  const site = s0.site!.index;
  expect(s0.men.filter(m => m.work === site).map(m => m.index)).toEqual(PICKS); // ✅ b39-carrier
  await info.attach('1-plus8', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  // 13а: Stop
  const a = await selectCarrier(page, site, []);
  await page.keyboard.press('s');
  await page.waitForTimeout(300);
  let s = await look(page);
  const ma = s.men.find(m => m.index === a)!;
  expect([ma.work, ma.shape]).toEqual([0, 0]); // ✅ эталон: снят, картинка груза 0 (до правки — груз оставался)
  const at = { x: ma.x, y: ma.y };
  await page.waitForTimeout(4000);
  s = await look(page);
  expect(s.men.find(m => m.index === a)).toMatchObject({ work: 0, shape: 0, cmd: false, x: at.x, y: at.y }); // стоит
  await info.attach('2-stop', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, 400, 590);
  // 13в: «идти»
  const b = await selectCarrier(page, site, [a]);
  const mb = (await look(page)).men.find(m => m.index === b)!, v = (await look(page)).view, p = screenOf(v, mb);
  await clickAt(page, p.x, p.y + 40, 'right'); // число: на 40 px ниже — как carrier.py
  await page.waitForTimeout(300);
  s = await look(page);
  expect(s.men.find(m => m.index === b)).toMatchObject({ work: 0, shape: 0 }); // до правки — оставался назначен
  await page.waitForTimeout(4000);
  s = await look(page);
  expect(s.men.find(m => m.index === b)).toMatchObject({ work: 0, cmd: false });
  await info.attach('3-move', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

/** Лаборатория → .tsg → /play.html → Load → слот 1 → правый щелчок по 25. */
async function loadAndEnter(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156); // слот 1
}

test('п. 13б: кнопка выхода всех на ферме — все вышли и сняты с работы, выделение людей пусто', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = errorsOf(page);
  await loadAndEnter(page, info, 'fb39b-farm-inside');
  // сохранение — из провинции (состояние каталога): Load ведёт прямо в неё или в Realm — тогда правый щелчок по 25
  await expect.poll(async () => screen(page).getAttribute('data-screen'), { timeout: 30_000 }).toMatch(/realm|game/);
  if (await screen(page).getAttribute('data-screen') === 'realm') await clickAt(page, 421, 352, 'right');
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра — до входа shell.prov = null (farm() падал TypeError)
  await untilFrames(page, 18); // прежние 1500 мс
  const FARM1 = 0; // число: тип Farm1
  const farm = () => page.evaluate(() => {
    const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number } } }; game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number; workers: number[] }[] }[] } } } } } } } }).theo;
    const b = t.game.state.save.game.realm.provinces.items[25].buildings.find(x => x.type === 0 && x.workers.length > 0)!; // число: Farm1 с людьми
    const cx = b.x + 1, cy = b.y + 1; // число: клетка следа (x + 1, y + 1)
    const v = t.shell.prov.view;
    return { index: b.index, n: b.workers.length, sx: cx * 96 - (cy & 1 ? 48 : 0) + 48 - v.x, sy: cy * 30 - v.y + 30 }; // число: центр клетки ближнего вида (96 × 30, окно y = 30)
  });
  let f0 = await farm();
  expect(f0.n).toBeGreaterThan(0);
  // ферма вне кадра старта — стрелкой вправо, пока не окажется в окне карты (как человек)
  if (f0.sx > 540) { // число: правый край окна с запасом
    await page.keyboard.down('ArrowRight');
    await expect.poll(async () => (f0 = await farm()).sx, { timeout: 30_000, intervals: [50] }).toBeLessThan(500); // число: в окне
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(300);
    f0 = await farm();
  }
  await clickAt(page, f0.sx, f0.sy);
  // выбор здания — трубой, в начале следующего кадра провинции; предел — прежние 5 с × 12 кадров
  expect(await pollFrames(page, async () => (await look(page, FARM1)).bld, v => v === f0.index, { what: 'ферма выделена', frames: 60 })).toBe(f0.index);
  await slid(page); // выезд боковой панели (11 кадров провинции)
  await info.attach('1-farm', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  const inside = await page.evaluate(i => (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; workers: number[] }[] }[] } } } } } } } }).theo
    .game.state.save.game.realm.provinces.items[25].buildings.find(x => x.index === i)!.workers.slice(), f0.index);
  await clickAt(page, LEAVE_ALL.x, LEAVE_ALL.y); // tkhg
  expect(await pollFrames(page, async () => (await page.evaluate(i => (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; workers: number[] }[] }[] } } } } } } } }).theo
    .game.state.save.game.realm.provinces.items[25].buildings.find(x => x.index === i)!.workers.length, f0.index)), v => v === 0, { what: 'tkhg: все вышли', frames: 120 })).toBe(0); // предел — прежние 10 с × 12
  const s = await look(page, FARM1);
  for (const i of inside) expect(s.men.find(m => m.index === i)).toMatchObject({ building: 0, work: 0 });
  expect(s.sel).toEqual([]); // ✅ b39-plus3: выделение до и после — пусто
  await info.attach('2-leave-all', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
