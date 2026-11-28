// Этап 35, строка 14 «после миссии 1 караван не входит в провинцию» (stages/35-feedback-5/out/feedback-b.md): /play.html
// только мышью и клавишами. Крючок theo — только чтение.
// 1) Лаборатория: built/fb35-m1-caravan (М1 выиграна, отряд 24 бойцов ждёт в городе 19) → «сохранить .tsg».
// 2) /play.html: «свой .tsg в слот» → Load → слот 1 → Realm.
// 3) Щелчок по отряду → правый клик по 19 → окно команды: доступна только Tent → Tent; время стоит (так в оригинале) —
//    отряд на месте; Pause — время пошло, отряд вошёл (исчез с карты); Pause.
// 4) Правый клик по 19 → провинция: палатка не в углу (0, 0), а у центра; 24 человека вышли из неё и стоят рядом; стрелками —
//    к палатке, свои на экране. Escape → Realm: отряда нет (палатка пуста), люди остались в 19.
import { expect, test, type Page } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original'; // как win-game.spec.ts
const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const M1 = 19; // число: «9 холмов»
const ARMY = 24; // число: бойцов в отряде (states/built/feedback-35b.ts)
const TENT = 52; // число: тип Tent
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm
const TENT_BTN = { x: 285, y: 165 }; // число: кнопка 2 (Tent) окна команды отряду
const NEAR = 12; // число: клеток людей — «рядом с палаткой»

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(200);
}
const screen = (page: Page) => page.locator('#state');
const ownUnits = (page: Page) => ev<number>(page, `(${W}).theo.game.state.save.game.realm.realmUnits.items.filter(u => u.fields[4] === 0).length`);
const tent19 = (page: Page) => ev<number[] | null>(page, `(() => { const b = (${W}).theo.game.state.save.game.realm.provinces.items[${M1}].buildings.find(b => b.type === ${TENT}); return b ? [b.x, b.y, b.menInside] : null; })()`);
/** Люди отряда (по номерам) в 19: [на карте вне построек, рядом с палаткой, в окне карты]. */
const army = (page: Page, ids: number[], door: { x: number; y: number }) => ev<number[]>(page, `(() => { const t = (${W}).theo, c = t.shell.prov,
  p = t.game.state.save.game.realm.provinces.items[${M1}], ids = new Set(${JSON.stringify(ids)}), w = c && c.panel ? 640 : 800, h = 546,
  all = l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles], men = all(p.men[0]).filter(m => ids.has(m.index));
  const out = men.filter(m => m.building === 0 && m.x !== 0xffff);
  const near = out.filter(m => Math.max(Math.abs(m.x - ${door.x}), Math.abs(m.y - ${door.y})) <= ${NEAR});
  const seen = c ? out.filter(m => m.x * 32 >= c.view.x && m.x * 32 < c.view.x + w && m.y * 10 >= c.view.y && m.y * 10 < c.view.y + h) : [];
  return [out.length, near.length, seen.length]; })()`);

test('play.html: после М1 отряд палаткой входит в 19 — палатка у центра, люди рядом, на экране; выход — отряда нет', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 1) лаборатория → .tsg
  await page.goto(`/?view=play&state=built/fb35-m1-caravan&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb35-m1-caravan', { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  // 2) страница игры: файл в слот, Load
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await expect(screen(page)).toHaveAttribute('data-screen', 'load');
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  expect(await ownUnits(page)).toBe(1);
  const ids = await ev<number[]>(page, `(() => { const u = (${W}).theo.game.state.save.game.realm.realmUnits.items.find(u => u.fields[4] === 0);
    return [...u.men.groups.flatMap(g => [g.leader, ...g.members]), ...u.men.singles].map(m => m.index); })()`);
  expect(ids.length).toBe(ARMY);
  await page.screenshot({ path: info.outputPath('1-realm-caravan.png') });

  // 3) отряд → правый клик по 19 → Tent
  const u = await ev<number[]>(page, `(${W}).theo.game.state.save.game.realm.realmUnits.items.find(u => u.fields[4] === 0).fields`);
  await clickAt(page, u[10], u[11] + 23 - 3); // число: верх карты Realm, чуть выше точки отряда
  await expect.poll(() => ev(page, `(${W}).theo.shell.realmPanels?.sel?.length`)).toBe(1);
  const town = await ev<number[]>(page, `(${W}).theo.game.state.save.game.realm.crosses.items.find(c => c.province === ${M1}).fields`);
  await clickAt(page, town[0], town[1] + 23, 'right'); // число: верх карты Realm
  await expect.poll(() => ev(page, `(${W}).theo.shell.realmPanels?.unitCmd?.enabled`)).toEqual({ go: false, tent: true, trade: false, enter: false });
  await page.screenshot({ path: info.outputPath('2-unitcmd.png') });
  await clickAt(page, TENT_BTN.x, TENT_BTN.y);
  await page.waitForTimeout(1500); // число: время стоит — отряд на месте (✅ эталон: «Arrive» только после Pause)
  expect(await ownUnits(page)).toBe(1);
  await clickAt(page, PAUSE.x, PAUSE.y);
  await expect.poll(() => ownUnits(page), { timeout: 30_000, intervals: [100] }).toBe(0);
  await clickAt(page, PAUSE.x, PAUSE.y);
  expect(await tent19(page)).toEqual([0, 0, ARMY]); // Realm_EnterOwnProvince: палатка в (0, 0), люди внутри (✅ М4, b35-tent-own2)
  await page.screenshot({ path: info.outputPath('3-realm-entered.png') });

  // 4) вход в 19
  await clickAt(page, town[0], town[1] + 23, 'right');
  await page.waitForFunction(`(${W}).theo.shell.prov && (${W}).theo.shell.province === ${M1}`, null, { timeout: 90_000 });
  const t = (await tent19(page))!;
  expect([t[0], t[1]]).not.toEqual([0, 0]); // FUN_0813c010: у центра провинции
  expect(t[2]).toBe(0); // все вышли
  const door = { x: t[0] * 3, y: (t[1] + 1) * 3 }; // число: клетка людей у палатки (3x, 3(y + h/2))
  expect((await army(page, ids, door)).slice(0, 2)).toEqual([ARMY, ARMY]);
  await page.screenshot({ path: info.outputPath('4-entered.png') });
  // к палатке стрелками: по x, затем по y (камера входа — из сохранения провинции)
  const cam = () => ev<{ x: number; y: number }>(page, `(${W}).theo.shell.prov.view`);
  const goal = { x: door.x * 32 - 320, y: door.y * 10 - 273 }; // число: клетка людей 32×10 пикс., пол-окна карты 640×546
  for (const [axis, minus, plus] of [['x', 'ArrowLeft', 'ArrowRight'], ['y', 'ArrowUp', 'ArrowDown']] as const) {
    const k = (await cam())[axis] > goal[axis] ? minus : plus;
    await page.keyboard.down(k);
    await expect.poll(async () => { const c = (await cam())[axis]; return k === minus ? c <= goal[axis] : c >= goal[axis]; }, { timeout: 30_000, intervals: [50] }).toBe(true);
    await page.keyboard.up(k);
  }
  await expect.poll(async () => (await army(page, ids, door))[2], { timeout: 10_000 }).toBeGreaterThanOrEqual(ARMY - 4); // число: почти все (край окна)
  await page.screenshot({ path: info.outputPath('5-tent-men.png') });

  // выход: палатка пуста — отряда нет, люди в 19
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  expect(await ownUnits(page)).toBe(0);
  expect(await tent19(page)).toBeNull();
  expect((await army(page, ids, door))[0]).toBe(ARMY);
  await page.screenshot({ path: info.outputPath('6-realm-after.png') });
  expect(errors).toEqual([]);
});
