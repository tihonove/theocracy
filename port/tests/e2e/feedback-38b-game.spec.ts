// Этап 38, замечание человека 20 (stages/38-feedback-8/out/feedback-20.md, исследование — research-20.md) — вводом на
// /play.html (мышь, как играет человек): «если зажимать кнопки добавления/убавления людей в здании — эффект как у зажатой
// клавиши, там тайминги; во многих скроллах ещё и ускорение прироста».
// 1) М1 (cVOAButton, SetRepeatValues(5, 750, 40, 3000)): built/fb37-school-built (школа, 20 свободных рабов у неё) → .tsg →
//    Load → 25 → щелчок по школе → «+» раба: короткий щелчок — ровно 1 и уже при НАЖАТИИ (b3 = 1); зажатие ~1 с — 1 + max(0, F − 5),
//    F — кадров провинции между нажатием и отпусканием (✅ эталон: 29 из 30 замеров); при кадре 83,3 мс F ≈ 12 → 8.
// 2) М2 (cVOValueBox::vslot2, разгон): Realm → p → щелчок по 25 → Storage Limit → зажатие ▲ строки 0 ~1 с: значение растёт
//    на сумму шагов за F кадров окна + 1 при отпускании (✅ эталон: последовательность d и шагов); этап 83 — кадры окна идут по
//    часам с фиксированным периодом (web-mode.ts REPEAT_CLOCK), счёт — theo.windowFrames.
// Счёт кадров — в странице (крючок theo: только чтение; счётчик тактов — обёртка app.tick), отметки — в момент событий мыши
// (слушатели window в фазе захвата: событие идёт между кадрами, такт не вклинивается) — поэтому сравнение точное, без допуска.
// node-двойник — tests/feedback-38b.test.ts.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, pollFrames, settled, slid, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const SCHOOL1 = 19, SLAVE = 25; // число: тип School1, каста раба
const PLUS = { x: 726, y: 273 }, MINUS = { x: 726, y: 283 }; // число: «+» раба cVOBldMIB — как у эталона (stages/37-feedback-7/src/oracle/school.txt)
const STO_UP0 = { x: 469, y: 221 }; // число: ▲ строки 0 Storage Limit: окно (245, 119) + ящик (0xab + 0x31, 99) + середина plus0.raw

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
type Marks = { downF: number; upF: number; downT: number; upT: number; downW: number; upW: number };
/** Счётчик тактов (обёртка app.tick) и отметки кадров провинции / тактов на нажатии и отпускании. */
async function installProbe(page: Page) {
  await page.evaluate(() => {
    const w = window as never as { theo: { tick(dt: number): void; game: { state: { screen: { frames?: number } } } | null }; __t: number; __m: Record<string, number> };
    if (w.__m) return;
    w.__t = 0; w.__m = {};
    const t = w.theo, orig = t.tick.bind(t);
    t.tick = (dt: number) => { w.__t++; orig(dt); };
    const f = () => w.theo.game?.state.screen.frames ?? -1;
    const win = () => (w.theo as never as { windowFrames: number }).windowFrames; // этап 83: кадры окна (часы ящиков М2)
    window.addEventListener('mousedown', () => { w.__m.downF = f(); w.__m.downT = w.__t; w.__m.downW = win(); }, true);
    window.addEventListener('mouseup', () => { w.__m.upF = f(); w.__m.upT = w.__t; w.__m.upW = win(); }, true);
  });
}
const marks = (page: Page) => page.evaluate(() => ({ ...(window as never as { __m: Marks }).__m }));
/** Зажать мышь в точке на ms миллисекунд. */
async function holdAt(page: Page, x: number, y: number, ms: number, during?: () => Promise<void>) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(250);
  await page.mouse.down();
  const t0 = Date.now();
  if (during) await during();
  await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
  await page.mouse.up(); await page.waitForTimeout(400);
}
/** Этап 54: зажать мышь в точке, пока не пройдёт `n` кадров провинции с нажатия (удержание «~1 с» = 12 кадров по 83,3 мс:
 *  под нагрузкой кадров за секунду меньше, а число повторов — функция кадров). После отпускания — ещё 5 кадров (прежние
 *  400 мс): сообщение последнего кадра удержания идёт трубой и исполняется в начале следующего кадра провинции. */
async function holdFrames(page: Page, x: number, y: number, n: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(250);
  await page.mouse.down();
  await page.waitForFunction(n => { const w = window as never as { __m: { downF: number }; theo: { game: { state: { screen: { frames?: number } } } | null } };
    return (w.theo.game?.state.screen.frames ?? -1) >= w.__m.downF + n; }, n, { polling: 10, timeout: 900_000 });
  await page.mouse.up();
  await untilFrames(page, 5);
}
/** Этап 54: то же для кадров окна (М2 — cVOValueBox считает их; этап 83: часы окна theo.windowFrames, не такты rAF). */
async function holdTicks(page: Page, x: number, y: number, n: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(250);
  await page.mouse.down();
  await page.waitForFunction(n => { const w = window as never as { __m: { downW: number }; theo: { windowFrames: number } }; return w.theo.windowFrames >= w.__m.downW + n; }, n, { polling: 10, timeout: 900_000 });
  await page.mouse.up(); await page.waitForTimeout(400);
}
const school = (page: Page) => page.evaluate(([type, slave]) => {
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedBuilding: number | null } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number; assignedMen: number[]; workers: number[] }[] }[] } } } } } } } }).theo;
  const b = t.game.state.save.game.realm.provinces.items[25].buildings.find(x => x.type === type)!;
  return { index: b.index, x: b.x, y: b.y, assigned: b.assignedMen[slave] ?? 0, workers: [...b.workers], view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: t.shell.prov?.selectedBuilding ?? null };
}, [SCHOOL1, SLAVE] as const);

async function loadToRealm(page: Page, info: TestInfo, state: string) {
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
}

/** М1: сообщений за удержание (кадр нажатия — первый из F). */
const m1 = (F: number) => 1 + Math.max(0, F - 5); // число: a = 5 — SetRepeatValues(5, 750, 40, 3000), cVOBldMIB ctor 0x80e0b00
/** М2: сумма шагов cVOValueBox::vslot2 за F кадров (кадр нажатия — первый) + 1 за отпускание над кнопкой (Notify 0x80806a0). */
function m2(F: number): number {
  let d = 40, w = 4, v = 0; // число: vslot2 0x8080740 — d = 0x28, w = 4
  for (let i = 0; i < F; i++) { const old = w; w -= 1; if (old === 0) { d = Math.max(1, Math.floor(9 * d / 10)); w = Math.floor(d / 10); v += Math.floor(20 / (d + 1)) + 1; } } // число: то же
  return v + 1;
}

test('строка 20, М1: «+» раба — первое при нажатии, зажатие повторяет по кадрам провинции, как у оригинала', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadToRealm(page, info, 'fb37-school-built');
  await clickAt(page, 421, 352, 'right'); // 25
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await entered(page, 25); // этап 54: data-screen=game ставится до входа ядра (файлы карты грузятся) — без этого view = {0,0}
  await untilFrames(page, 18); // прежние 1500 мс
  const s = await school(page);
  expect(s.assigned).toBe(0);
  const cx = s.x + 1, cy = s.y + 1; // число: клетка следа School1 (3 × 2)
  await clickAt(page, cx * 96 - (cy & 1 ? 48 : 0) + 48 - s.view.x, cy * 30 - s.view.y + 30); // число: центр клетки ближнего вида
  // выбор здания — трубой, в начале следующего кадра провинции; предел — прежние 5 с × 12 кадров
  expect(await pollFrames(page, async () => (await school(page)).sel, v => v === s.index, { what: 'школа выделена', frames: 60 })).toBe(s.index);
  await slid(page); // выезд боковой панели (11 кадров провинции)
  await installProbe(page);
  // короткий щелчок (250 мс ≈ 3 кадра, повтор — с 5-го) — ровно один; и уже при нажатии (до отпускания), как у cVOBldMIB (b3 = 1).
  // Этап 50 (п. 12): сообщение — трубой, исполняется в начале следующего кадра провинции (≤ 83 мс) — смотрим через 2 кадра
  let atPress = -1;
  await holdAt(page, PLUS.x, PLUS.y, 250, async () => { await untilFrames(page, 2); atPress = (await school(page)).assigned; });
  await expect.poll(async () => (await school(page)).assigned, { timeout: 10_000 }).toBe(1);
  expect(atPress).toBe(1); // при нажатии; до правки — 0 (срабатывало при отпускании)
  await untilFrames(page, 12); // прежние 1000 мс
  expect((await school(page)).assigned).toBe(1);
  // зажатие ~1 с = 12 кадров провинции
  await holdFrames(page, PLUS.x, PLUS.y, 12);
  await untilFrames(page, 6); // прежние 500 мс
  const m = await marks(page), F = m.upF - m.downF, got = (await school(page)).assigned - 1;
  info.annotations.push({ type: 'М1', description: `F = ${F} кадров провинции, назначено ${got}, по формуле ${m1(F)}` });
  expect(F).toBeGreaterThanOrEqual(10); // число: 1 с при кадре 83,3 мс — 12 ± 2 (браузер под нагрузкой)
  expect(got).toBe(m1(F)); // до правки — 1
  await info.attach('school-after-hold', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  // «−» зажат ~1 с по вошедшим: каждое сообщение — другой человек (первый внутри), вышедший сразу не внутри ✅ эталон b20/inside
  await untilFrames(page, 48); // назначенные входят (прежние 4000 мс)
  const s0 = await school(page);
  expect(s0.workers.length).toBeGreaterThan(0);
  await holdFrames(page, MINUS.x, MINUS.y, 12);
  await untilFrames(page, 6); // прежние 500 мс
  const mm = await marks(page), Fm = mm.upF - mm.downF, n = Math.min(s0.assigned, m1(Fm)), s1 = await school(page);
  info.annotations.push({ type: 'М1 «−»', description: `F = ${Fm}, внутри было ${s0.workers.length}, назначено ${s0.assigned} → ${s1.assigned}` });
  expect(s1.assigned).toBe(s0.assigned - n); // до правки этапа 38 — вошедший не выходил: −1 за удержание
  expect(s0.workers.filter(i => s1.workers.includes(i))).toEqual(s0.workers.slice(Math.min(s0.workers.length, n))); // вышли первые n
  await info.attach('school-after-minus', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('строка 20, М2: Storage Limit — зажатая ▲ разгоняется по кадрам (cVOValueBox::vslot2)', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadToRealm(page, info, 'fb37-school-built');
  await page.keyboard.press('p'); await page.waitForTimeout(300); // Storage — режим карты 1
  await clickAt(page, 421, 352); // своя 25
  const lim = () => page.evaluate(() => (window as never as { theo: { shell: { realmPanels?: { storage: { limits: number[] } | null } } } }).theo.shell.realmPanels?.storage?.limits[0] ?? null);
  await expect.poll(lim).not.toBeNull();
  await installProbe(page);
  const v0 = (await lim())!;
  // короткий щелчок — +1 (при отпускании, b3 = 0)
  await holdAt(page, STO_UP0.x, STO_UP0.y, 30);
  const m0 = await marks(page);
  expect((await lim())! - v0).toBe(m2(m0.upW - m0.downW)); // этап 83: кадры окна (часы REPEAT_CLOCK), не такты
  const v1 = (await lim())!;
  await holdTicks(page, STO_UP0.x, STO_UP0.y, 60); // ~1 с: 60 кадров окна по 16,7 мс (этап 83: часы окна — по времени, не по rAF)
  const m = await marks(page), F = m.upW - m.downW, got = (await lim())! - v1;
  info.annotations.push({ type: 'М2', description: `F = ${F} кадров окна, Δ = ${got}, по коду ${m2(F)}` });
  expect(F).toBeGreaterThan(5); // число: кадров окна
  expect(got).toBe(m2(F));
  await info.attach('storage-after-hold', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
