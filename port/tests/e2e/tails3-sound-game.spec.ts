// Этап 40, кусок А (критерий 9) — звуки оболочки вводом на /play.html (мышь и клавиши, как играет человек); журнал звуков
// страницы — крючок __theo.soundLog() (вид журнала эталона), состояние — theo (только чтение). Разбор — stages/40-shell-tails-3/
// out/part-a-sound.md; node-двойники — tests/sound/shell-sounds-40.test.ts и p2-sound (c0, c3, c7 против эталона).
// 1) Новая партия, провинция 25: клавиша L — два button1 сервера интерфейса (кнопка лагеря и кнопка вида) ✅ c0 pf 108; правый
//    щелчок по карте — лагерь из руки снят (0x2c — кнопка вида); щелчок по своей постройке — button1 сервера игры (команда 0xf)
//    ✅ c0 pf 849.
// 2) Брифинг М1 (built/mw-m1-eve через «сохранить .tsg» лаборатории → Load): время пущено — окно открылось: нажатие кнопки паузы
//    (MissionInfo_Show → FUN_081f93f0) ✅ c7; Ok окна мышью — button1 ✅ c7.
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const screen = (page: Page) => page.locator('#state');
const log = (page: Page) => page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog());
const count = async (page: Page, re: RegExp) => (await log(page)).filter(l => re.test(l)).length;
const UI_BUTTON = / ev=play srv=0 .*events\/button1\.wav/, GAME_BUTTON = / ev=play srv=1 .*events\/button1\.wav/;

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; // число: экран игры 800×600
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

type Bld = { index: number; type: number };
type Theo = { theo: { shell: { prov: { view: { x: number; y: number }; viewId: number; selectedBuilding: number | null; panels?: { placing: number | null } } | null };
  missionWins: { info: { layout: { buttons: { id: string; rect: { x: number; y: number; w: number; h: number } }[] } } | null };
  game: { state: { save: { game: { realm: { provinces: { items: { buildings: Bld[] }[] } } } } } } } };
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)

test('play.html: L — две кнопки; правый щелчок снимает лагерь; щелчок по постройке — button1 сервера игры', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy (первый жест — звук)
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as Theo).theo.shell.prov, null, { timeout: 90_000 });
  await expect.poll(async () => count(page, / ev=loop .*ambient\//), { timeout: 30_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  // L: переключатель sator (cVOAButton::Process, событие 8 — Press) и кнопка вида (cVOProvince::Notify 0xc5 → FUN_080befe0)
  const p0 = await at(page, 250, 450); // число: CAMP_AT эталона c0
  await page.mouse.move(p0.x, p0.y);
  let ui = await count(page, UI_BUTTON);
  await page.keyboard.press('l');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.placing)).toBe(TENT);
  await expect.poll(() => count(page, UI_BUTTON)).toBe(ui + 2); // число: два нажатия ✅ c0 pf 108
  // правый щелчок по карте — постройка из руки снята (FUN_081e0510 событие 2, case 5 → 0x2c): кнопка вида
  ui = await count(page, UI_BUTTON);
  await clickAt(page, 250, 450, 'right');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.placing ?? null)).toBeNull();
  await expect.poll(() => count(page, UI_BUTTON)).toBeGreaterThanOrEqual(ui + 1);
  // снова L и щелчок по карте — палатка лагеря поставлена (своя постройка); щелчок по ней — выбор (FUN_080bb1c0) и команда 0xf
  // «трубы»: button1 сервера игры в следующем кадре провинции ✅ c0 pf 849 (там — лесопилка тем же путём)
  await page.keyboard.press('l');
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.panels?.placing)).toBe(TENT);
  await clickAt(page, 250, 450); // число: CAMP_AT эталона c0
  const tent = () => page.evaluate(t => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[25].buildings.find(x => x.type === t)?.index ?? null, TENT);
  await expect.poll(tent).not.toBeNull();
  await page.waitForTimeout(500);
  const g = await count(page, GAME_BUTTON);
  await clickAt(page, 250, 450);
  await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov!.selectedBuilding)).toBe(await tent());
  await expect.poll(() => count(page, GAME_BUTTON)).toBe(g + 1); // одна команда 0xf — один button1
  expect(errors).toEqual([]);
});

/** Лаборатория → .tsg → /play.html → Load → слот 1 → Realm. */
async function loadState(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}

test('play.html: брифинг М1 — кнопка паузы при открытии и Ok окна звучат', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors = watchErrors(page);
  await loadState(page, info, 'mw-m1-eve');
  await page.waitForTimeout(500);
  await clickAt(page, 277, 13); // кнопка паузы cVOTime (нажата после Load) — пуск времени, Release без звука ✅ c7 f=5179
  const ui = await count(page, UI_BUTTON);
  await page.waitForFunction(() => !!(window as never as Theo).theo.missionWins.info, null, { timeout: 120_000 });
  await expect.poll(() => count(page, UI_BUTTON)).toBe(ui + 1); // кнопка паузы: MissionInfo_Show → FUN_081f93f0 ✅ c7 f=19079
  await page.waitForTimeout(500);
  const ok = await page.evaluate(() => (window as never as Theo).theo.missionWins.info!.layout.buttons.find(b => b.id === 'ok')!.rect);
  await clickAt(page, ok.x + (ok.w >> 1), ok.y + (ok.h >> 1));
  await expect.poll(() => page.evaluate(() => !!(window as never as Theo).theo.missionWins.info)).toBe(false);
  expect(await count(page, UI_BUTTON)).toBe(ui + 2); // кнопка Ok окна (cVOMissionInfo: SetSoundSrv) ✅ c7 f=20840
  expect(errors).toEqual([]);
});
