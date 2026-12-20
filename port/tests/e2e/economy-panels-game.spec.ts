// Этап 15, критерий 4: экономика на панелях игры (/play.html, economy=original) — всё щелчками и клавишами по canvas.
// Новая партия → сетка построек: School1 и Farm1 на карте → панель постройки: рабы (+) → Escape → Realm → пуск (m) →
// стройки готовы → в провинцию: числа Farm1 (Finish in, Monthly) и Province Info (Stored, Monthly) изменились → школа:
// ученики (+), Days left → Realm до выпускника (земледелец) → мастер на Farm1 (+), Monthly выросла → дворец: Governor →
// Province Info: наместник включён → ползунок работы (нажать, вести, отпустить) — веса изменились → снос Farm1 (dem → Yes).
// Состояние и числа панелей только читаются: window.theo (AppSession) — panelCtx().values (то же, что рисует панель),
// game.state. Координаты — раскладка панелей (адреса в комментариях; сверены в node тем же AppSession).
// Мастера в новой партии нет (рабы и воины): земледельца учит построенная School1 (обучение по умолчанию — cBldReg_School1:
// SetEducatedType(0xf)); строителя (мастер стройки) учить негде без School3 (180 драгоценностей в провинции нет) — мастер
// назначается на готовую ферму (out/assumptions.md, «e2e»).
import { expect, test, type Page } from '@playwright/test';
import { SECONDS_PER_DAY } from '../../src/core/index.ts';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py); await page.waitForTimeout(120);
  await page.mouse.down({ button }); await page.waitForTimeout(80);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function press(page: Page, k: string) { await page.keyboard.press(k); await page.waitForTimeout(150); }

type B = { index: number; type: number; underConstruction: number; unkB9: number; assignedMen: number[]; stock: number[]; learnTimer: number | null };
type J = { type: number; value: number; unk10: number; flag: boolean };
type Prov = { buildings: B[]; jobs: J[]; governorOn: number; castes: number[] };
/** Провинция 25 (только чтение): постройки, работы наместника, касты живых своих одиночек. */
const prov = (page: Page) => page.evaluate(() => {
  const st = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: Record<number, {
    buildings: (B & { school?: { learnTimer: number } | null })[]; jobs: J[]; governorOn: number; owner: number; men: Record<number, { singles: { caste: number; cur: number[] }[] }> }> } } } } } } } }).theo.game.state;
  const p = st.save.game.realm.provinces.items[25]!;
  return { buildings: p.buildings.map(b => ({ index: b.index, type: b.type, underConstruction: b.underConstruction, unkB9: b.unkB9, assignedMen: [...b.assignedMen], stock: [...b.stock], learnTimer: b.school?.learnTimer ?? null })),
    jobs: p.jobs.map(j => ({ type: j.type, value: j.value, unk10: j.unk10, flag: j.flag })), governorOn: p.governorOn,
    castes: (p.men[p.owner]?.singles ?? []).filter(m => (m.cur[0] ?? 0) > 0).map(m => m.caste) } satisfies Prov;
});
/** Число места панели (PanelValueMap) — как его берёт панель: panelCtx().values[name](ctx); нет источника — null. */
const val = (page: Page, name: string) => page.evaluate(n => {
  const a = (window as never as { theo: { panelCtx(): { values: Record<string, ((c: unknown) => number | string | null) | undefined> } | null } }).theo;
  const c = a.panelCtx(); const f = c?.values[n];
  return f ? f(c) : null;
}, name);
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): { screen: string; prov: { view: { x: number; y: number }; selectedBuilding: number | null; selectedMen: number[]; panels?: { info: boolean; side: { child: string } } } | null } } }).__theo.shell());
/** «Stored» Province Info провинции 25 — то же, что рисует панель (storedInStores: только готовые склады), а не provinceStock
 *  (весь запас провинции) — замечание валидатора этапа 15 (этап 16, В2). */
const stock = (page: Page) => page.evaluate(() => (window as never as { __theo: { stored(i: number): number[] } }).__theo.stored(25));
const day = (page: Page) => page.evaluate(() => (window as never as { __theo: { day(): number } }).__theo.day());

const SCHOOL1 = 19, FARM1 = 0, FARMER = 0xf, SLAVE = 25, CORN = 0; // число: типы School1 / Farm1 (BUILDING_TYPES), касты земледелец / раб, ресурс кукуруза
// Сетка построек (build.ts: BuildPanel_Create — рамки 0x32×0x2d от (646, 36), кнопка в рамке; какая постройка в какой рамке —
// FUN_080dcf10 по разрешённым постройкам новой партии): School1 — рамка (0, 4), Farm1 — (1, 0).
const GRID_SCHOOL1 = { x: 646 + 0x1a, y: 36 + 4 * 0x2d + 0x17 }, GRID_FARM1 = { x: 646 + 0x32 + 0x1a, y: 36 + 0x17 };
// Места на карте (ближний вид, камера новой партии): проверка места оригинала (economy/place.ts) их пропускает — найдены
// перебором точек экрана в node (как tests/economy-panels.test.ts «сетка: постройка + щелчок по карте»).
const SCHOOL_AT = { x: 235, y: 370 }, FARM_AT = { x: 635, y: 540 };
// Этап 26: щелчок постановки — ниже на полрамки постройки (placeCellUnder, mouseState 5: (w + h)·0x3c / 4): School1 3×2 —
// 75, Farm1 4×3 — 105. Ферма (клетка (44, 83) под FARM_AT) тогда ниже края окна: камера прокручивается вниз (курсор у нижнего
// края экрана, FUN_081e75b0), и все точки на карте дальше — в мире, через текущую камеру (mapAt).
const SCHOOL_PLACE = { x: SCHOOL_AT.x, y: SCHOOL_AT.y + 75 }; // число: 75 — см. выше
// этап 31 (Г2, ✅ кадры bldsel): School1 из сетки — сначала панель выбора касты (cVOBuildingSelection), щелчок по карте не ставит;
// кнопка C — земледелец 0xf (FUN_080fbb70: A, B, C = 0x13, 0x14, 0xf), точка — bldsel_oracle.py (tests/bldsel-oracle.test.ts)
const BLDSEL_C = { x: 771, y: 207 }; // число: кнопка C панели выбора (BTN.C bldsel-oracle.test.ts)
const FARM_DY = 105, SCROLL_MIN = 90; // число: полрамки Farm1; на сколько прокрутить вниз (щелчок фермы — выше края окна 576)
let V0 = { x: 0, y: 0 }; // камера при входе: точки *_AT сняты при ней
const viewOf = async (page: Page): Promise<{ x: number; y: number }> => (await shell(page)).prov!.view;
/** Точка экрана, снятая при камере V0 → та же точка мира при текущей камере. */
async function mapAt(page: Page, p: { x: number; y: number }) { const v = await viewOf(page); return { x: p.x - (v.x - V0.x), y: p.y - (v.y - V0.y) }; }
// Панель постройки (боковая (640, 30)): cVOBldMIB (0, 0x9b), слоты по числу каст (palace.ts MIB_SLOTS), «+» — pg1 (+0x25, 0x54), верхняя (этап 31, кусок В: cVOBldMIB::Notify 0x80e1f70 — чётное 0xc6 «добавить» ✅ кадры warn/governor):
// две касты — места 15 и 73: мастер (x 640 + 15 + 0x25) и раб (640 + 73 + 0x25); одна каста (готовая школа:
// касты [—, —, раб], bld-school.ts) — место 44.
const MIB_SLAVE_PLUS = { x: 640 + 73 + 0x25 + 5, y: 30 + 0x9b + 0x54 + 4 }; // число: стройка — cVOBldMIB (0, 0x9b) (bld-constr.ts)
const MIB_ONE_PLUS = { x: 640 + 44 + 0x25 + 5, y: 30 + 0x9b + 0x54 + 4 }; // число: MIB_SLOTS[0] = [44]
// готовая производящая постройка (bld-work.ts, cVOBldProd): cVOBldMIB в (0, 0x95) — на 6 пикс. выше
const MIB_PROD_MASTER_PLUS = { x: 640 + 15 + 0x25 + 5, y: 30 + 0x95 + 0x54 + 4 };
const PALACE_AT = { x: 320, y: 282 }; // число: храм (дворец) новой партии — targets.json panels-new этапа 14
const GOVERNOR_BUY = { x: 640 + 0x12 + 50, y: 30 + 0x1ab + 10 }; // число: palace.ts — кнопка Governor (0x12, 0x1ab), tini.raw 101×21
const INFO_GOVERNOR = { x: 0x2d + 27, y: 0xf7 + 16 }; // число: info-windows.ts GOVERNOR_BTN (0x2d, 0xf7), govern0.raw 55×33
const DEM = { x: 640 + 0x2f + 20, y: 30 + 0x1f5 + 14 }; // число: dem.raw (0x2f, 0x1f5) боковой панели, 40×29
const CONFIRM_YES = { x: 339 + 27, y: 320 + 12 }; // число: окно cConfirmVO — Yes (339, 320) 55×25
const REALM_OWN = { x: 421, y: 352 }; // число: своя провинция на карте Realm (сценарий play этапа 0: rclick 421 352)
// окно работ наместника (info-windows.ts JOB_WIN, FUN_08084180): ползунок k в (0x1e, 0x11b + k·0x1d), дорожка 0x52, бегунок 13×13
const JOB_WIN = { x: 0x1e, y: 0x11b, dy: 0x1d, range: 0x52 }, KNOB = 13;
const knobX = (keepSum: number) => Math.trunc((((Math.trunc((Math.trunc(keepSum / 100) * 0xffff) / 100)) & 0xffff) * (JOB_WIN.range - KNOB)) / 0xffff); // число: FUN_08084180

/** Щелчки, пришедшие на человека, а не на постройку (FUN_081e0510: свой человек под курсором — выделить его; постройка
 *  выделяется, только если человека нет). Рабы, отпущенные со стройки, стоят у здания — щелчок, бывает, попадает в них. */
const hitMen: string[] = [];
/** Выделить постройку щелчком по карте: точка на картинке; попал в человека — ещё раз рядом (как игрок). */
async function selectBuilding(page: Page, p0: { x: number; y: number }, index: number) {
  const p = await mapAt(page, p0);
  await expect.poll(async () => (await shell(page)).prov?.panels?.info, { message: 'Province Info закрыто' }).toBe(false);
  for (const [dx, dy] of [[0, 0], [12, -8], [-12, -8], [0, -16], [16, 4], [-16, 4], [6, -24], [-6, 10]] as const) { // число: точки на картинке здания (своё)
    await clickAt(page, p.x + dx, p.y + dy);
    const sh = await shell(page);
    if (sh.prov?.selectedBuilding === index) break;
    hitMen.push(`${index}@${p.x + dx},${p.y + dy}: ${sh.prov?.selectedMen.length ?? 0} чел.`);
  }
  await expect.poll(async () => (await shell(page)).prov?.selectedBuilding).toBe(index);
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('bld');
  // этап 24: после входа в провинцию панель выезжает заново (12 кадров) — щелчки по ней только когда доехала
  await expect.poll(async () => ((await shell(page)).prov as { slide?: unknown } | null)?.slide ?? null).toBeNull();
}
const infoIs = async (page: Page, open: boolean) =>
  expect.poll(async () => (await shell(page)).prov?.panels?.info, { message: `Province Info ${open ? 'открыто' : 'закрыто'}` }).toBe(open);
async function toRealm(page: Page) {
  await press(page, 'Escape');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm');
}
async function toProvince(page: Page) {
  await clickAt(page, REALM_OWN.x, REALM_OWN.y, 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => (window as never as { __theo: { shell(): { prov: { panels?: unknown } | null } } }).__theo.shell().prov?.panels != null, null, { timeout: 30_000 });
  const park = await at(page, 700, 590); await page.mouse.move(park.px, park.py); await page.waitForTimeout(200);
}
/** Realm: m — пуск на скорости 100 (speedKey, FUN_081f9390), ждать условия, BackSpace — пауза. */
async function runUntil(page: Page, cond: (p: Prov) => boolean, what: string) {
  await press(page, 'm');
  await expect.poll(async () => cond(await prov(page)), { message: what, timeout: 180_000, intervals: [250] }).toBe(true);
  await press(page, 'Backspace');
  const d = await day(page); await page.waitForTimeout(300);
  expect(await day(page), 'пауза').toBe(d);
}

test('play.html: стройка, рабы и мастер, выработка, обучение, наместник и ползунок, снос — щелчками по панелям', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(() => (window as never as { __theo?: { shell(): { prov: { panels?: unknown } | null } } }).__theo?.shell().prov?.panels != null, null, { timeout: 30_000 });
  const park = await at(page, 700, 590); await page.mouse.move(park.px, park.py); await page.waitForTimeout(200);
  const p0 = await prov(page);
  V0 = await viewOf(page);

  // 1. сетка построек (b): School1 и Farm1 → щелчок по карте — фундаменты (Need = цена, стройка)
  await press(page, 'b');
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('build');
  await expect.poll(async () => ((await shell(page)).prov as { slide?: unknown } | null)?.slide ?? null).toBeNull(); // этап 24: панель доехала (выезд 12 кадров провинции)
  await clickAt(page, GRID_SCHOOL1.x, GRID_SCHOOL1.y);
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('bldsel'); // панель выбора касты
  await clickAt(page, BLDSEL_C.x, BLDSEL_C.y); // земледелец — та же каста, что обучение School1 по умолчанию
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('build'); // сетка, School1 «в руке»
  await clickAt(page, SCHOOL_PLACE.x, SCHOOL_PLACE.y);
  // постановка: сообщение 0x2c (FUN_081e0460) закрывает сетку и снимает постройку из руки — панель людей (этап 36, строка 15:
  // sidePlaced ✅ эталон); тест не обновили на этапе 36 (нашёл этап 38) — сетку для Farm1 открываем снова клавишей b
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('men');
  await press(page, 'b');
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('build');
  await expect.poll(async () => ((await shell(page)).prov as { slide?: unknown } | null)?.slide ?? null).toBeNull(); // выезд панели
  await clickAt(page, GRID_FARM1.x, GRID_FARM1.y);
  const edge = await at(page, 320, 599); await page.mouse.move(edge.px, edge.py); // число: нижний край экрана — прокрутка
  await expect.poll(async () => (await viewOf(page)).y - V0.y, { timeout: 20_000, intervals: [50] }).toBeGreaterThanOrEqual(SCROLL_MIN);
  await page.mouse.move(park.px, park.py); await page.waitForTimeout(200);
  const farmAt = await mapAt(page, FARM_AT);
  await clickAt(page, farmAt.x, farmAt.y + FARM_DY);
  await expect.poll(async () => (await shell(page)).prov?.panels?.side.child).toBe('men'); // 0x2c — сетка закрыта
  expect(((await shell(page)).prov?.panels as { placing?: number | null } | undefined)?.placing ?? null).toBeNull();
  await expect.poll(async () => (await prov(page)).buildings.length).toBe(p0.buildings.length + 2);
  const p1 = await prov(page);
  const added = p1.buildings.filter(b => !p0.buildings.some(x => x.index === b.index));
  const school = added.find(b => b.type === SCHOOL1)!, farm = added.find(b => b.type === FARM1)!;
  expect(school, 'School1 поставлена').toBeDefined();
  expect(farm, 'Farm1 поставлена').toBeDefined();
  expect(school.underConstruction && farm.underConstruction).toBeTruthy();

  // 2. панель постройки (щелчок по стройке на карте): рабы «+» — 20 на школу, 8 на ферму
  await selectBuilding(page, SCHOOL_AT, school.index);
  for (let k = 0; k < 20; k++) await clickAt(page, MIB_SLAVE_PLUS.x, MIB_SLAVE_PLUS.y);
  await selectBuilding(page, FARM_AT, farm.index);
  for (let k = 0; k < 8; k++) await clickAt(page, MIB_SLAVE_PLUS.x, MIB_SLAVE_PLUS.y);
  await expect.poll(async () => (await prov(page)).buildings.find(b => b.index === school.index)!.assignedMen[SLAVE]).toBe(20);
  await expect.poll(async () => (await prov(page)).buildings.find(b => b.index === farm.index)!.assignedMen[SLAVE]).toBe(8);
  const farmBefore = { finishIn: await val(page, 'bld.finishIn'), monthly: await val(page, 'bld.monthlyProduction'), pct: await val(page, 'bld.buildPercent') };
  expect(farmBefore.finishIn).toBeGreaterThan(0);
  await press(page, 'i'); // Province Info
  await infoIs(page, true);
  const infoBefore = { monthly: await val(page, 'info.monthly.0'), stored: (await stock(page))[CORN] };
  await press(page, 'Escape');
  await infoIs(page, false);

  // 3. Realm: время до готовности обеих строек
  await toRealm(page);
  await runUntil(page, p => p.buildings.filter(b => b.index === school.index || b.index === farm.index).every(b => !b.underConstruction), 'стройки готовы');

  // 4. провинция: Farm1 готова, выработка идёт — числа панели постройки и Province Info изменились
  await toProvince(page);
  await selectBuilding(page, FARM_AT, farm.index);
  const farmAfter = { finishIn: await val(page, 'bld.finishIn'), monthly: await val(page, 'bld.monthlyProduction'), pct: await val(page, 'bld.buildPercent') };
  expect(farmAfter.pct).toBe(100);
  expect(farmAfter.finishIn).not.toBe(farmBefore.finishIn);
  expect(farmAfter.monthly).toBeGreaterThan(0);
  expect(farmAfter.monthly).not.toBe(farmBefore.monthly);
  await press(page, 'i');
  await infoIs(page, true);
  const infoAfter = { monthly: await val(page, 'info.monthly.0'), stored: (await stock(page))[CORN] };
  expect(infoAfter.monthly).toBeGreaterThan(0);
  expect(infoAfter.monthly).not.toBe(infoBefore.monthly);
  expect(infoAfter.stored).not.toBe(infoBefore.stored);
  await press(page, 'Escape');
  await infoIs(page, false);

  // 5. обучение: школа (учит земледельца — по умолчанию School1), ученики «+» → Days left идёт; Realm до выпускника
  await selectBuilding(page, SCHOOL_AT, school.index);
  const daysLeft0 = await val(page, 'bld.daysLeft');
  for (let k = 0; k < 2; k++) await clickAt(page, MIB_ONE_PLUS.x, MIB_ONE_PLUS.y);
  await expect.poll(async () => (await prov(page)).buildings.find(b => b.index === school.index)!.assignedMen[SLAVE]).toBe(2);
  const daysLeft1 = await val(page, 'bld.daysLeft');
  expect(daysLeft1).toBeGreaterThan(0);
  expect(daysLeft1).not.toBe(daysLeft0);
  const farmers0 = (await prov(page)).castes.filter(c => c === FARMER).length;
  const timer1 = (await prov(page)).buildings.find(b => b.index === school.index)!.learnTimer!;
  await toRealm(page);
  // выпускник есть, и у следующего ученика прошли сутки: на сутках выпуска таймер снова полный (school.ts: learnTimer = срок) —
  // Days left тот же, что у только что поставленных (120), и сравнение ниже зависело бы от того, когда успела пауза
  await runUntil(page, p => p.castes.filter(c => c === FARMER).length > farmers0
    && (p.buildings.find(b => b.index === school.index)!.learnTimer ?? timer1) <= timer1 - SECONDS_PER_DAY, 'выпускник-земледелец');
  await toProvince(page);
  await selectBuilding(page, SCHOOL_AT, school.index);
  expect(await val(page, 'bld.daysLeft'), 'Days left сменился').not.toBe(daysLeft1);

  // 6. мастер на ферму: панель Farm1 → «+» земледельца; Monthly растёт
  await selectBuilding(page, FARM_AT, farm.index);
  const m1 = await val(page, 'bld.monthlyProduction');
  await clickAt(page, MIB_PROD_MASTER_PLUS.x, MIB_PROD_MASTER_PLUS.y);
  await expect.poll(async () => (await prov(page)).buildings.find(b => b.index === farm.index)!.assignedMen[FARMER]).toBe(1);
  expect(await val(page, 'bld.monthlyProduction')).toBeGreaterThan(m1 as number);

  // 7. наместник: дворец → Governor (казна 450 ≥ EGY_DB_GOVERNOR_ARA) → Province Info → кнопка наместника → включён
  await selectBuilding(page, PALACE_AT, (await prov(page)).buildings.find(b => b.type === 0x26)!.index); // число: тип Bossbld (дворец)
  const gov0 = (await prov(page)).castes.filter(c => c === 7).length; // число: каста Governor
  await clickAt(page, GOVERNOR_BUY.x, GOVERNOR_BUY.y);
  await expect.poll(async () => (await prov(page)).castes.filter(c => c === 7).length).toBe(gov0 + 1);
  await press(page, 'i');
  await infoIs(page, true);
  await clickAt(page, INFO_GOVERNOR.x, INFO_GOVERNOR.y);
  await expect.poll(async () => (await prov(page)).governorOn).toBeTruthy();
  // ползунок: бегунок первой включённой незапертой работы — нажать, вести вправо, отпустить
  const pg = await prov(page);
  const job = pg.jobs.find(j => j.unk10 && !j.flag && j.value < 5000)!; // число: < 50 % — есть куда вести вправо
  expect(pg.jobs.filter(j => j.unk10 && !j.flag).length).toBeGreaterThanOrEqual(2);
  const ky = JOB_WIN.y + job.type * JOB_WIN.dy + (KNOB >> 1), kx = JOB_WIN.x + knobX(job.value) + (KNOB >> 1);
  const a = await at(page, kx, ky), b = await at(page, kx + 30, ky);
  await page.mouse.move(a.px, a.py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(b.px, b.py, { steps: 6 }); await page.waitForTimeout(150);
  await page.mouse.up(); await page.waitForTimeout(150);
  await expect.poll(async () => (await prov(page)).jobs.find(j => j.type === job.type)!.value, { message: 'вес работы вырос' }).toBeGreaterThan(job.value);
  const pj = await prov(page);
  const w0 = pg.jobs.filter(j => j.unk10).map(j => j.value), w1 = pj.jobs.filter(j => j.unk10).map(j => j.value);
  expect(w1, 'веса работ изменились').not.toEqual(w0);
  expect(pj.jobs.find(j => j.type === job.type)!.value).toBeGreaterThan(job.value);
  const sum = pj.jobs.filter(j => j.unk10 && !j.flag).reduce((s, j) => s + j.value, 0);
  expect(sum).toBeLessThanOrEqual(10000); // число: сумма весов (SetJobKeepSum) — 10000 с усечением долей
  expect(sum).toBeGreaterThan(10000 - pj.jobs.length);
  await press(page, 'Escape');
  await infoIs(page, false);

  // 8. снос Farm1: панель постройки → dem → окно → Yes
  await selectBuilding(page, FARM_AT, farm.index);
  await clickAt(page, DEM.x, DEM.y);
  await expect.poll(async () => (await page.evaluate(() => (window as never as { __theo: { shell(): { windows?: { confirm?: { kind: string } | null } } } }).__theo.shell())).windows?.confirm?.kind).toBe('demolish');
  await clickAt(page, CONFIRM_YES.x, CONFIRM_YES.y);
  await expect.poll(async () => (await prov(page)).buildings.find(b => b.index === farm.index)?.unkB9).toBe(1);

  const log = await page.evaluate(() => (window as never as { theo: { log: { type: string; command?: { type: string } }[] } }).theo.log
    .filter(e => e.type === 'unhandled').map(e => e.command?.type));
  expect(log.filter(t => t !== 'closeProvinceInfo')).toEqual([]); // закрытие Province Info — без исполнителя (assumptions.md)
  console.log(`щелчков по людям вместо постройки: ${hitMen.length}${hitMen.length ? ` (${hitMen.join('; ')})` : ''}`);
  expect(errors).toEqual([]);
});
