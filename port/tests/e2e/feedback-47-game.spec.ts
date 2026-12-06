// Этап 47, замечание 21 (stages/47-feedback-9/out/research-21.md) — вводом мышью на /play.html?classic, как играет человек:
// логово лам — раб учится на погонщика, погонщик внутри получает лам, ламы сверх мест — снаружи, полный погонщик выходит.
// 1) built/fb47-lair → .tsg → Load → 25 → вид 2 → щелчок по логову → «+» раба → Escape → Pause (пуск) → через
//    LAMADRIVER_LEARN_IN_DAYS суток раб — погонщик, назначен, снаружи → Pause → вход → погонщик в логове → Escape → пуск →
//    через LLAIR_LAMA_BIRTH суток — лама в его отряде, внутри.
// 2) built/fb47-lair-free-driver → вход → щелчок по логову → «+» погонщика → назначен → Escape → пуск → лама.
// 3) built/fb47-lair-driver9 → пуск → десятая лама снаружи → пауза → вход: ламы вне логова встают у него.
// Состояние читается из страницы (крючок theo, только чтение); ввод — только мышь и клавиши.
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, LAIR = 629; // число: Halls of Freedom; логово (как у эталона x21a)
const SLAVE = 25, LAMA = 28, DRIVER = 30; // число: касты
const VIEW2 = { x: 186, y: 13 }; // число: кнопка вида 2 (olib21.view2)
const LAIR_SEL = { x: 252, y: 458 }; // число: щелчок по логову 629 в виде 2 (эталон x21a)
const PLUS_SLAVE = { x: 767, y: 271 }, PLUS_DRV = { x: 685, y: 271 }; // число: «+» раба (эталон x21a) / погонщика (шаг колонок 41) блока cVOBldMIB
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)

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
type Look = {
  screen: string; day: number; sel: number | null; inside: number; birthTimer: number; slots: number[]; as: Record<number, number>;
  men: { index: number; caste: number; building: number; leader: number; work: number; x: number }[];
};
/** Логово и его люди (касты 25/28/30 с местом работы — логово, ламы и погонщики): только чтение. */
const look = (page: Page): Promise<Look> => page.evaluate(([home, lair, keep]) => {
  const t = (window as never as { theo: { shell: { screen: string; prov: { selectedBuilding: number | null } | null }; game: { state: { save: { game: { realm: { day: number; provinces: { items: never[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[home] as { buildings: { index: number; menInside: number; workers: number[]; assignedMen: number[]; birthTimer: number }[];
    men: { groups: { leader: Record<string, number>; members: Record<string, number>[] }[]; singles: Record<string, number>[] }[] };
  const b = p.buildings.find(x => x.index === lair)!;
  const as: Record<number, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[c] = v; });
  const men: Look['men'] = [];
  const put = (m: Record<string, number>, leader: number) => {
    if (!(keep as readonly number[]).includes(m.caste) && m.workBuilding !== lair && m.building !== lair) return;
    men.push({ index: m.index, caste: m.caste, building: m.building, leader, work: m.workBuilding ?? 0, x: m.x });
  };
  const l = p.men[0];
  for (const m of l.singles) put(m, 0);
  for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  return { screen: t.shell.screen, day: t.game.state.save.game.realm.day, sel: t.shell.prov?.selectedBuilding ?? null,
    inside: b.menInside, birthTimer: b.birthTimer, slots: b.workers.filter(x => x), as, men };
}, [HOME, LAIR, [LAMA, DRIVER]] as const);

async function loadToRealm(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?classic&mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}
async function enter(page: Page) {
  await clickAt(page, PROV_AT.x, PROV_AT.y, 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
}
/** Кнопка панели: навести, кадр фокуса, нажать/отпустить (как olib21.press у эталона). */
async function press(page: Page, at: { x: number; y: number }) {
  const p = await pt(page, at.x, at.y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(300);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(600);
  await page.locator('#screen').screenshot({ path: test.info().outputPath(`press-${at.x}.png`) });
}
async function selectLair(page: Page) {
  // щелчок мимо (вид ещё перерисовывается после входа под нагрузкой) — повтор; выбор проверяется по состоянию
  for (let k = 0; k < 3 && (await look(page)).sel !== LAIR; k++) { // число: попыток
    await clickAt(page, VIEW2.x, VIEW2.y); await page.waitForTimeout(800);
    await clickAt(page, LAIR_SEL.x, LAIR_SEL.y);
    await expect.poll(async () => (await look(page)).sel).toBe(LAIR).catch(() => undefined);
  }
  expect((await look(page)).sel).toBe(LAIR);
  await page.waitForTimeout(1200); // выезд боковой панели
  await page.locator('#screen').screenshot({ path: test.info().outputPath('lair-selected.png') });
}
async function toRealm(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.waitForTimeout(500);
}
/** Пуск времени Realm клавишей m (после выхода из провинции — пауза, как у оригинала), до условия; затем пауза кнопкой. */
const locked = (page: Page) => page.evaluate(() => (window as never as { theo: { game: { state: { timer: { locks: number } } } } }).theo.game.state.timer.locks !== 0);
async function runUntil(page: Page, ok: (l: Look) => boolean, timeout: number): Promise<Look> {
  const p = await pt(page, 760, 300); await page.mouse.move(p.x, p.y); // число: курсор в сторону
  await page.keyboard.press('m'); // шкала 100 (FUN_081f9390: снимает паузу) — у новой партии сутки = 1 с
  await expect.poll(() => locked(page)).toBe(false);
  await expect.poll(async () => ok(await look(page)), { timeout, intervals: [100] }).toBe(true);
  await clickAt(page, PAUSE.x, PAUSE.y); // пауза
  await expect.poll(() => locked(page)).toBe(true);
  await page.waitForTimeout(300);
  return look(page);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('замечание 21: «+» раба → через 120 суток погонщик → вход: он в логове → через 100 суток лама в его отряде', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb47-lair');
  await enter(page);
  await selectLair(page);
  await press(page, PLUS_SLAVE);
  await expect.poll(async () => (await look(page)).as[SLAVE] ?? 0).toBe(1);
  await expect.poll(async () => (await look(page)).inside, { timeout: 90_000 }).toBe(1); // раб дошёл и вошёл (≈ 370 кадров от его места)
  await info.attach('slave-in', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await toRealm(page);
  const d0 = (await look(page)).day;
  const a = await runUntil(page, l => l.men.some(m => m.caste === DRIVER), 120_000);
  const drv = a.men.find(m => m.caste === DRIVER)!;
  expect(a.day - d0).toBeGreaterThanOrEqual(120); // число: LAMADRIVER_LEARN_IN_DAYS (selap)
  expect([drv.building, drv.work, a.as[DRIVER], a.as[SLAVE] ?? 0, a.inside]).toEqual([0, LAIR, 1, 0, 0]); // ✅ x21a: снаружи, назначен
  await enter(page);
  await expect.poll(async () => (await look(page)).men.find(m => m.index === drv.index)?.building, { timeout: 90_000 }).toBe(LAIR); // идёт до логова
  await toRealm(page);
  const l1 = await look(page);
  const b = await runUntil(page, l => l.men.some(m => m.caste === LAMA), 120_000);
  // таймер рождения шёл и пока погонщик был снаружи (назначен — AssignedMen[30] ≠ 0; хозяина нет — период − остаток): лама — по
  // остатку таймера, не через полные 100 суток (cAnimalBuilding::vslot15 📖)
  expect(b.day - l1.day).toBeGreaterThanOrEqual(Math.ceil(l1.birthTimer / 86400)); // число: секунд в сутках
  expect(b.men.filter(m => m.caste === LAMA).map(m => [m.leader, m.building])).toEqual([[drv.index, LAIR]]);
  await info.attach('lama-born', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('замечание 21: «+» готового погонщика → назначен, входит → лама в Realm', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb47-lair-free-driver');
  await enter(page);
  await selectLair(page);
  await press(page, PLUS_DRV);
  await expect.poll(async () => (await look(page)).as[DRIVER] ?? 0).toBe(1); // до правки 883da5db — 0 (мастер логова «*»)
  const drv = (await look(page)).men.find(m => m.caste === DRIVER)!;
  await expect.poll(async () => (await look(page)).men.find(m => m.index === drv.index)?.building, { timeout: 90_000 }).toBe(LAIR); // идёт до логова
  await toRealm(page);
  const b = await runUntil(page, l => l.men.some(m => m.caste === LAMA), 120_000);
  expect(b.men.filter(m => m.caste === LAMA).map(m => [m.leader, m.building])).toEqual([[drv.index, LAIR]]);
  expect(errors).toEqual([]);
});

test('замечание 21: 10 из 10 мест — десятая лама снаружи; полный погонщик при входе выходит с отрядом', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb47-lair-driver9');
  const a0 = await look(page);
  const drv = a0.men.find(m => m.caste === DRIVER)!;
  expect([a0.inside, a0.men.filter(m => m.caste === LAMA && m.building === LAIR).length]).toEqual([10, 9]); // число: мест логова, лам
  const a = await runUntil(page, l => l.men.filter(m => m.caste === LAMA).length === 10, 60_000); // число: LAMADRIVER_INFERIORS
  const out = a.men.filter(m => m.caste === LAMA && m.building !== LAIR);
  expect(out.map(m => m.leader)).toEqual([drv.index]); // десятая — снаружи, в его отряде
  // ещё попытка рождения (таймер = период после десятой): полный — приказ «выйти» (FUN_080a8b60) в памяти, лам не прибавилось
  const until = a.day + Math.ceil(a.birthTimer / 86_400) + 1; // число: секунд в сутках
  const b = await runUntil(page, l => l.day >= until, 120_000);
  expect(b.men.filter(m => m.caste === LAMA).length).toBe(10); // число: LAMADRIVER_INFERIORS
  expect(b.men.find(m => m.index === drv.index)!.building).toBe(LAIR); // в Realm он внутри
  await enter(page);
  // первый кадр: приказ исполнен — вышел, снят с работы; ламы — за ним ✅ эталон b1 (фаза 4)
  await expect.poll(async () => { const l = await look(page); const d = l.men.find(m => m.index === drv.index); return d ? [d.building, d.work] : null; },
    { timeout: 30_000 }).toEqual([0, 0]);
  await expect.poll(async () => (await look(page)).men.filter(m => m.caste === LAMA && m.building === LAIR).length, { timeout: 30_000 }).toBe(0);
  await info.attach('full-squad-out', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
