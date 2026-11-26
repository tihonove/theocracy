// Этап 21, критерии 9 и 10 — дымовой прогон звука в браузере (проект dev):
//  - /play.html: до жеста звука нет (контекст не создан); первый щелчок (Prophecy) — AudioContext запущен (autoplay); в
//    провинции за N кадров звучат события — журнал звуков страницы (__theo.soundLog, тот же вид, что у эталона) несёт петли
//    фона, микшер WebAudio запустил сэмплы; ошибок в консоли нет;
//  - громкость эффектов из Settings Realm и из Settings провинции переживает перезагрузку страницы (OK пишет .gamesettings в
//    IndexedDB);
//  - лаборатория, вид «звук» (состояние built/sound-amb-3): таблица каналов и журнал, после щелчка — WebAudio.
import { expect, test, type Page } from '@playwright/test';
import { SETTINGS_AT, SLIDERS, sliderKnobDx } from '../../src/view/panels/index.ts';

type Audio = { unlocked: boolean; state: string; fx: number; gain: number; playing: number; started: number };
const theo = (page: Page) => ({
  audio: () => page.evaluate(() => (window as never as { __theo: { audio(): Audio } }).__theo.audio()),
  soundLog: () => page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog()),
});
const screen = (page: Page) => page.locator('#state');

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; // число: экран игры 800×600
}
async function clickAt(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
async function newGame(page: Page) {
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy (первый жест)
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game');
}

test('play.html: звук после первого жеста, в провинции звучат фон и события, ошибок нет', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  const before = await theo(page).audio();
  expect([before.unlocked, before.state]).toEqual([false, 'none']); // autoplay: до жеста контекста нет
  await newGame(page);
  await expect.poll(async () => (await theo(page).audio()).state, { timeout: 10_000 }).toBe('running');
  // N кадров провинции: петли фона (FUN_081d5310) в журнале, сэмплы запущены WebAudio
  await expect.poll(async () => (await theo(page).soundLog()).filter(l => / ev=loop .*ambient\//.test(l)).length, { timeout: 20_000 }).toBeGreaterThan(0);
  const log = await theo(page).soundLog();
  expect(log.some(l => /ev=play srv=0 .*button1\.wav/.test(l)), 'кнопка меню — сервер интерфейса').toBe(true);
  // событие такта: выделить людей рамкой и приказать идти (правая кнопка) — отклик на приказ (orderAck → parancs*.wav, FUN_081c1c30)
  const a0 = await at(page, 40, 60), a1 = await at(page, 600, 520), dst = await at(page, 320, 300); // число: рамка по карте, точка приказа
  await page.mouse.move(a0.x, a0.y); await page.mouse.down(); await page.mouse.move(a1.x, a1.y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  await page.mouse.click(dst.x, dst.y, { button: 'right' });
  await expect.poll(async () => (await theo(page).soundLog()).filter(l => /ev=play srv=1 .*events\/parancs\d+\.wav/.test(l)).length, { timeout: 15_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await theo(page).audio()).started, { timeout: 20_000 }).toBeGreaterThan(0);
  const a = await theo(page).audio();
  expect(a.fx).toBe(179); // без .gamesettings — умолчание FUN_0817b410
  expect(a.gain).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('play.html: громкость эффектов из Settings переживает перезагрузку страницы', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await newGame(page);
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await page.keyboard.press('o'); // Settings Realm (cRealmMenu: клавиша o)
  await expect.poll(() => page.evaluate(() => !!(window as never as { __theo: { shell(): { realmPanels?: { settings?: unknown } } } }).__theo.shell().realmPanels?.settings)).toBe(true);
  // бегунок Soundfx: положение по значению (sliderKnobDx), ширины картинок — из ресурсов страницы
  const w = await page.evaluate(([t, k]) => { const r = (window as never as { theo: { res: { image(p: string): { width: number } } } }).theo.res; return [r.image(t).width, r.image(k).width]; },
    [SLIDERS.sfx.track, SLIDERS.sfx.knob] as const);
  const kx = SETTINGS_AT.x + SLIDERS.sfx.x + sliderKnobDx(SLIDERS.sfx, 179, w[0], w[1]) + 2, ky = SETTINGS_AT.y + SLIDERS.sfx.y + 2; // число: внутрь бегунка
  const p0 = await at(page, kx, ky), p1 = await at(page, kx - 60, ky); // число: на 60 пикселей влево
  await page.mouse.move(p0.x, p0.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(p1.x, p1.y, { steps: 5 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(200);
  await expect.poll(async () => (await theo(page).audio()).fx, { timeout: 5_000 }).toBeLessThan(179); // мастер — сразу (Notify id 2)
  const v = (await theo(page).audio()).fx;
  await page.keyboard.press('Enter'); // OK — записать .gamesettings (FUN_0817b230)
  await expect.poll(() => page.evaluate(() => !!(window as never as { __theo: { shell(): { realmPanels?: { settings?: unknown } } } }).__theo.shell().realmPanels?.settings)).toBe(false);
  await page.waitForTimeout(500); // запись в IndexedDB
  await page.reload();
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  expect((await theo(page).audio()).fx).toBe(v); // меню после перезагрузки — громкость из файла
  await newGame(page);
  await expect.poll(async () => (await theo(page).audio()).fx).toBe(v); // и партия
  expect(errors).toEqual([]);
});

type ShellWin = { __theo: { shell(): { windows?: { settings?: unknown } | null } } };
const provSettingsOpen = (page: Page) => page.evaluate(() => !!(window as never as ShellWin).__theo.shell().windows?.settings);

test('play.html: громкость эффектов из Settings провинции переживает перезагрузку (меню и партия)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/play.html');
  await newGame(page);
  // провинция живёт (кадры идут — петли фона в журнале), панели готовы к вводу
  await expect.poll(async () => (await theo(page).soundLog()).filter(l => / ev=loop .*ambient\//.test(l)).length, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  const c = await at(page, 400, 300); // число: указатель над картой провинции
  await page.mouse.move(c.x, c.y); await page.waitForTimeout(200);
  await page.keyboard.press('o'); // Settings провинции (cVOProvince::Notify 0xba; клавиша o)
  await expect.poll(() => provSettingsOpen(page), { timeout: 5_000 }).toBe(true);
  // окно то же, что в Realm (SETTINGS_AT, по центру); бегунок Soundfx — положение по значению 179
  const w = await page.evaluate(([t, k]) => { const r = (window as never as { theo: { res: { image(p: string): { width: number } } } }).theo.res; return [r.image(t).width, r.image(k).width]; },
    [SLIDERS.sfx.track, SLIDERS.sfx.knob] as const);
  const fx0 = (await theo(page).audio()).fx;
  expect(fx0).toBe(179); // умолчание FUN_0817b410
  const kx = SETTINGS_AT.x + SLIDERS.sfx.x + sliderKnobDx(SLIDERS.sfx, fx0, w[0], w[1]) + 2, ky = SETTINGS_AT.y + SLIDERS.sfx.y + 2; // число: внутрь бегунка
  const p0 = await at(page, kx, ky), p1 = await at(page, kx + 40, ky); // число: на 40 пикселей вправо
  await page.mouse.move(p0.x, p0.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(p1.x, p1.y, { steps: 5 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(200);
  await expect.poll(async () => (await theo(page).audio()).fx, { timeout: 5_000 }).toBeGreaterThan(fx0); // мастер — сразу
  const v = (await theo(page).audio()).fx;
  await page.keyboard.press('Enter'); // OK (Return) — записать +0x51 и .gamesettings, закрыть (cOptionsPanel::Process 0x816a930)
  await expect.poll(() => provSettingsOpen(page)).toBe(false);
  expect((await theo(page).audio()).fx).toBe(v);
  await page.waitForTimeout(500); // запись в IndexedDB
  await page.reload();
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  expect((await theo(page).audio()).fx).toBe(v); // меню после перезагрузки — громкость из файла
  await newGame(page);
  await expect.poll(async () => (await theo(page).audio()).fx).toBe(v); // и партия
  expect(errors).toEqual([]);
});

test('лаборатория, вид «звук»: каналы и журнал; после щелчка — WebAudio', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?view=sound&state=built/sound-amb-3&t=10');
  await expect(page.locator('#snd-channels')).toContainText('erdo.wav', { timeout: 60_000 });
  await expect(page.locator('#snd-ticks')).toContainText('ev=loop');
  await page.locator('#step').click(); // жест + шаг: вид перерисован
  await expect(page.locator('#snd-tick')).toHaveText('11');
  await expect(page.locator('#snd-audio')).toHaveText('WebAudio');
  expect(errors).toEqual([]);
});
