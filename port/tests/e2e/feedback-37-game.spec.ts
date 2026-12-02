// Этап 37, замечания человека 17 и 18 (stages/37-feedback-7/out/feedback.md) — вводом на /play.html (мышь, как играет
// человек): «построил школу строителей — в ней остались строившие; не могу выгнать людей — не работает кнопка выхода из
// здания / уменьшения числа рабов». Крючок theo — только чтение (экран, камера, школа, люди).
// 1) Лаборатория: built/fb37-school-built (школа достроена в Realm, 20 строителей внутри и сняты с работы) → «сохранить .tsg».
//    /play.html: свой .tsg → Load → слот 1 → Realm; правый щелчок по 25 → провинция: школа пуста, строители у неё
//    (FUN_081ca040 ✅ эталон e37-school save00); щелчок по школе — её панель, кнопки выхода нет (внутри никого); «+» раба —
//    первый свободный (794) из кучи у школы назначен, но зажат и стоит (✅ b39-boxed, этап 39).
// 2) built/fb37-school-students (3 ученика внутри): Load → 25 → щелчок по школе → «−» раба (726, 283) — один вышел и снят с
//    работы (3 → 2); кнопка выхода (667, 545) — вышли все (2 → 0), никто не назначен и не возвращается ✅ кадры эталона
//    plus3 / minus1 / tkhg. Точки — как у эталона (stages/37-feedback-7/src/oracle/school.txt). node-двойник —
//    tests/feedback-37.test.ts.
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const SCHOOL1 = 19, SLAVE = 25; // число: тип School1, каста раба
const PLUS = { x: 726, y: 273 }, MINUS = { x: 726, y: 283 }, LEAVE_ALL = { x: 667, y: 545 }; // число: «−» раба cVOBldMIB и tkhg — как у эталона

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
// этап 50, п. 16: workers — занятые слоты (дыры у оригинала и порта не в счёт)
type S = { index: number; x: number; y: number; workers: number[]; assigned: number; view: { x: number; y: number }; sel: number | null;
  men: { index: number; building: number; work: number; x: number }[] };
/** Школа, люди племени 0 (на карте / внутри, место работы), камера и выбор — крючок theo, только чтение. */
const look = (page: Page) => page.evaluate(([type, slave]) => {
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedBuilding: number | null } | null };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: { index: number; type: number; x: number; y: number; workers: number[]; assignedMen: number[] }[];
      men: ({ groups: { leader: { index: number; building: number; workBuilding?: number; x: number }; members: { index: number; building: number; workBuilding?: number; x: number }[] }[];
        singles: { index: number; building: number; workBuilding?: number; x: number }[] } | null)[] }[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[25];
  const b = p.buildings.find(x => x.type === type)!;
  const l = p.men[0]!;
  const men = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].map(m => ({ index: m.index, building: m.building, work: m.workBuilding ?? 0, x: m.x }));
  return { index: b.index, x: b.x, y: b.y, workers: b.workers.filter(i => i !== 0), assigned: b.assignedMen[slave], view: t.shell.prov?.view ?? { x: 0, y: 0 }, sel: t.shell.prov?.selectedBuilding ?? null, men } as S;
}, [SCHOOL1, SLAVE] as const);

/** Лаборатория → .tsg → /play.html → Load → слот 1 → правый щелчок по 25. */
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
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}
async function enterHome(page: Page) {
  await clickAt(page, 421, 352, 'right'); // 25 на карте Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
}
/** Щелчок по клетке (x + 1, y + 1) следа школы (ближний вид) и ожидание выезда боковой панели. */
async function clickSchool(page: Page) {
  const s = await look(page);
  const cx = s.x + 1, cy = s.y + 1; // число: клетка следа School1 (3 × 2)
  await clickAt(page, cx * 96 - (cy & 1 ? 48 : 0) + 48 - s.view.x, cy * 30 - s.view.y + 30); // число: центр клетки ближнего вида (96 × 30, окно с y = 30)
  await expect.poll(async () => (await look(page)).sel).toBe(s.index);
  await page.waitForTimeout(1200); // выезд боковой панели (12 кадров)
}

test('строка 17: школа достроена — при входе строители выходят и стоят у неё, панель школы пуста', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadAndEnter(page, info, 'fb37-school-built');
  const before = await look(page); // в Realm: строители внутри
  expect(before.workers.length).toBeGreaterThan(0);
  expect(before.assigned).toBe(0);
  const inside = before.workers;
  await enterHome(page);
  const s = await look(page);
  expect(s.workers).toEqual([]); // до правки: все внутри навсегда
  for (const i of inside) expect(s.men.find(m => m.index === i)).toMatchObject({ building: 0, work: 0 });
  expect(s.men.filter(m => inside.includes(m.index)).every(m => m.x !== 0xffff)).toBe(true); // число: на карте
  await clickSchool(page);
  await page.mouse.move(400, 560);
  await info.attach('school-panel', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  // «+» раба: первый свободный — 794 из кучи бывших строителей у школы, зажатый людьми и следом школы, — назначен, но стоит:
  // запрос пути — отказ, как у оригинала ✅ b39-boxed (этап 39, п. 14: 30 с на месте; было ✅ e37-plus1 «входит» — по save01
  // после выхода из провинции)
  await clickAt(page, PLUS.x, PLUS.y);
  await expect.poll(async () => (await look(page)).assigned, { timeout: 10_000 }).toBe(1); // число: один назначен
  await page.waitForTimeout(5000);
  const p1 = await look(page);
  expect([p1.workers.length, p1.assigned]).toEqual([0, 1]); // число: назначен, не вошёл
  expect(p1.men.find(m => m.index === 794)).toMatchObject({ building: 0, work: p1.index }); // число: раб 794
  expect(errors).toEqual([]);
});

test('строка 18: «−» раба — один вышел и снят с работы; кнопка выхода — вышли все', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadAndEnter(page, info, 'fb37-school-students');
  await enterHome(page);
  let s = await look(page);
  expect([s.workers.length, s.assigned]).toEqual([3, 3]); // число: ученики (работники) при входе — внутри
  await clickSchool(page);
  await info.attach('1-students', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  const first = s.workers[0];
  await clickAt(page, MINUS.x, MINUS.y); // «−» раба
  await expect.poll(async () => { const x = await look(page); return [x.workers.length, x.assigned]; }, { timeout: 10_000 }).toEqual([2, 2]); // число: ✅ кадр minus1 — «2»
  s = await look(page);
  expect(s.men.find(m => m.index === first)).toMatchObject({ building: 0, work: 0 }); // первый внутри — вышел и снят
  await info.attach('2-minus', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await clickAt(page, LEAVE_ALL.x, LEAVE_ALL.y); // tkhg — все выходят
  await expect.poll(async () => { const x = await look(page); return [x.workers.length, x.assigned]; }, { timeout: 10_000 }).toEqual([0, 0]); // число: ✅ кадр tkhg — «0»
  await page.waitForTimeout(3000); // не возвращаются
  s = await look(page);
  expect([s.workers.length, s.assigned]).toEqual([0, 0]);
  await info.attach('3-leave-all', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
