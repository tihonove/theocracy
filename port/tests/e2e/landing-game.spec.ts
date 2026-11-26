// Высадка в соседней провинции (этап 29, баг человека №1): /play.html только мышью и клавишами, от новой партии до боя в 32.
// Prophecy → 25 → лагерь (L, щелчок, рамка, правый клик по палатке — как camp-game.spec.ts) → Escape → Realm: щелчок по своему
// отряду → правый клик по 32 (Axocopan) → окно команды отряду → Attack (393, 165 — ATTACK_BTN эталона) → Pause (277, 13) —
// время пошло (после выхода из провинции оно стоит, как у оригинала) → m — шкала 100 (10 мс на сутки) → отряд дошёл (49 суток,
// у эталона c1 — тот же день 1419/09/13) → правый клик по 32 → вход: ближний вид, бой; стрелками — к своим у точки входа
// (рамки края в бою нет) → бой до конца → окно итогов → Return → Realm.
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const screen = (page: Page) => page.locator('#state');
const W = 'window'; // выражения ниже — строки JS страницы
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const TARGET = 32; // число: Mirror of Kauni (Axocopan) — c1 эталона
const ATTACK = { x: 393, y: 165 }; // число: кнопка Attack окна команды отряду (play_oracle.py ATTACK_BTN)
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm (play_oracle.py PAUSE_BTN)
const ARRIVED_DAY = 518107; // число: 1419/09/13 — приход к входу 32 у эталона c1 (arr.tsg)
// Длина боя (этап 30, К1). Кадр провинции у оригинала — фиксированный, 83 333 мкс (cProvince::Do, 12 кадров/с; ускорить бой в
// провинции оригинал не даёт — шкала времени действует только в Realm). Бой 24 против 117 от прихода: в node от
// repro/arrived.tsg этапа 29 — 2958 кадров (одинаково на тегах s4-29, s4-28 и после s4-32: бой не менялся); свои ~1500 кадров
// стоят у точки входа, пока дойдёт армия Axocopan. День прихода в браузере плавает (шкала 100, опрос) — длина боя 2221…3467
// кадров = 185…289 с темпом оригинала; порт в браузере держит темп 100 %. Прежний предел 240 с был короче самого боя.
// Предел — 9000 кадров (×2,6 от 3467) по времени оригинала = 750 с.
const BATTLE_FRAMES_MAX = 9000; // число: ×2,6 от 3467 кадров боя (самый длинный замер, браузер)
const FRAME_MS = 1000 / 12; // число: кадр провинции, мс (PROVINCE_FRAME_US = 83 333 мкс, cProvince::Do)
const MIN_PACE = 0.5; // число: темп порта в бою — не ниже половины оригинала (этап 18: под CPU ×4 — 10,3 из 12 кадров/с)

/** Свои живые в окне карты провинции (ближний вид: клетка людей 32×20, окно — по боковой панели). */
const ownOnScreen = (page: Page) => ev<number>(page, `(() => { const t = (${W}).theo, c = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[t.shell.province];
  const w = c.panel ? 640 : 800, h = 546, all = l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  return all(p.men[0]).filter(m => m.cur[0] > 0 && m.x * 32 >= c.view.x && m.x * 32 < c.view.x + w && m.y * 10 >= c.view.y && m.y * 10 < c.view.y + h).length; })()`);

test('play.html: высадка — лагерь, приказ Attack на 32, Pause, поход, вход, свои на карте, бой до конца', async ({ page }) => {
  test.setTimeout(1_200_000); // число: путь до боя ~1,5 мин + бой до BATTLE_FRAMES_MAX кадров (750 с)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(`!!(${W}).theo.shell.prov`, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  // лагерь (camp-game.spec.ts): L → щелчок → рамка вокруг войска → правый клик по палатке → Escape
  await page.mouse.move((await pt(page, 250, 450)).x, (await pt(page, 250, 450)).y);
  await page.keyboard.press('l');
  await clickAt(page, 250, 450); // число: CAMP_AT
  await dragAt(page, 160, 180, 300, 365); // число: WARRIORS_RECT
  await expect.poll(() => ev(page, `(${W}).theo.shell.prov.selectedMen.length`)).toBe(24); // число: 24 воина (c0)
  await page.waitForTimeout(500);
  await clickAt(page, 240, 440, 'right'); // число: CAMP_CLICK
  await expect.poll(() => ev(page, `(${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === ${TENT})?.menInside ?? 0`), { timeout: 60_000 }).toBe(24);
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  // Realm: щелчок по своему отряду (точка отряда — поля 10, 11 + верх карты 23), правый клик по городу 32, Attack
  const u = await ev<number[]>(page, `(${W}).theo.game.state.save.game.realm.realmUnits.items[0].fields`);
  await clickAt(page, u[10], u[11] + 23 - 3); // число: верх карты Realm, чуть выше точки отряда
  await expect.poll(() => ev(page, `(${W}).theo.shell.realmPanels?.sel`)).toEqual([0]);
  const town = await ev<number[]>(page, `(${W}).theo.game.state.save.game.realm.crosses.items.find(c => c.province === ${TARGET}).fields`);
  await clickAt(page, town[0], town[1] + 23, 'right'); // число: верх карты Realm
  await expect.poll(() => ev(page, `(${W}).theo.shell.realmPanels?.unitCmd?.enabled`)).toMatchObject({ enter: true });
  await clickAt(page, ATTACK.x, ATTACK.y);
  await expect.poll(() => ev(page, `(${W}).theo.game.state.save.game.realm.realmUnits.items[0].cmds.items.map(c => c.cls)`)).toEqual(['cUCMDEnter']);
  // время стоит (после выхода из провинции — пауза, как у оригинала): Pause пускает, m — шкала 100
  const day0 = await ev<number>(page, `(${W}).theo.game.state.save.game.realm.day`);
  await page.waitForTimeout(1500);
  expect(await ev<number>(page, `(${W}).theo.game.state.save.game.realm.day`)).toBe(day0);
  await clickAt(page, PAUSE.x, PAUSE.y);
  await page.mouse.move((await pt(page, 760, 300)).x, (await pt(page, 760, 300)).y); // число: курсор в сторону (REALM_PARK)
  await page.keyboard.press('m');
  await expect.poll(() => ev(page, `(${W}).theo.game.state.save.game.realm.provinces.items[${TARGET}].enterPositions.some(e => [...e.men.groups, ...e.men.singles].length > 0)`),
    { timeout: 120_000, intervals: [100] }).toBe(true);
  await clickAt(page, PAUSE.x, PAUSE.y); // пауза — как человек перед входом
  const day = await ev<number>(page, `(${W}).theo.game.state.save.game.realm.day`);
  expect(day).toBeGreaterThanOrEqual(ARRIVED_DAY); // не раньше эталона (точный день прихода сверяет tests/playthrough/c1-march; на шкале 100 опрос и щелчок паузы — ещё сутки)
  await page.screenshot({ path: test.info().outputPath('arrived.png') });
  // вход: правый клик по 32 — ближний вид, свои (24) в провинции
  await clickAt(page, town[0], town[1] + 23, 'right');
  await page.waitForFunction(`(${W}).theo.shell.prov && (${W}).theo.shell.province === ${TARGET}`, null, { timeout: 90_000 });
  expect(await ev(page, `(${W}).theo.shell.prov.viewId`)).toBe(0); // ближний (cProvince::vslot1)
  expect(await ev(page, `(${W}).theo.game.state.edgeFramed`)).toBe(false); // бой: рамки края нет
  expect(await ev<number>(page, `(${W}).theo.game.state.save.game.realm.provinces.items[${TARGET}].men[0].singles.length + (${W}).theo.game.state.save.game.realm.provinces.items[${TARGET}].men[0].groups.length`)).toBeGreaterThan(0);
  await page.screenshot({ path: test.info().outputPath('entered.png') });
  const frames = () => ev<number>(page, `(${W}).theo.game.state.screen.kind === 'province' ? (${W}).theo.game.state.screen.frames : -1`);
  const f0 = await frames(), t0 = Date.now();
  // к своим: стрелка вверх, пока они не в окне (камера входа — у нижнего края, свои — выше, как у эталона c2)
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => ownOnScreen(page), { timeout: 30_000, intervals: [100] }).toBeGreaterThan(10); // число: большая часть отряда
  await page.keyboard.up('ArrowUp');
  await page.screenshot({ path: test.info().outputPath('own-men.png') });
  // бой идёт сам (боевой ИИ; приказов не даём) до конца: окно итогов, Return — Realm
  let f1 = f0, t1 = t0; // последний кадр боя и его время
  await expect.poll(async () => {
    const f = await frames();
    if (f >= 0) { f1 = f; t1 = Date.now(); }
    return ev(page, `(${W}).theo.shell.screen === 'realm' || !!(${W}).theo.shell.windows?.battleStat`);
  }, { timeout: BATTLE_FRAMES_MAX * FRAME_MS, intervals: [1000] }).toBe(true);
  await page.screenshot({ path: test.info().outputPath('battle-end.png') });
  // темп: кадров провинции за настенное время боя против 12 кадров/с оригинала (замедление порта — красный, а не «бой не кончился»)
  const pace = (f1 - f0) * FRAME_MS / Math.max(1, t1 - t0);
  const note = `кадров ${f1 - f0}, ${((t1 - t0) / 1000).toFixed(1)} с, темп ${(pace * 100).toFixed(0)} % оригинала`;
  test.info().annotations.push({ type: 'battle', description: note });
  console.log(`бой: ${note}`);
  expect(f1 - f0).toBeGreaterThan(0);
  expect(pace).toBeGreaterThanOrEqual(MIN_PACE);
  if (await ev(page, `!!(${W}).theo.shell.windows?.battleStat`)) await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  // 24 против армии Axocopan (у эталона c2 без подмостков — «91 против 45, поражение»): исход любой, партия идёт
  expect(await ev(page, `(${W}).theo.game.state.flow`)).toBe('playing');
  expect(errors).toEqual([]);
});
