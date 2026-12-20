// Этап 80, критерий 4 — путь человека на /play.html в ВЕБ-режиме, широкое окно 1920×1080: бегунки списков Realm и провинции
// тащатся мышью браузера (canvas → логический кадр → игра). Состояния каталога (собраны кодом) → «Сохранить» лаборатории →
// «Открыть .tsg» → Load → слот 1. Проверка — по состоянию оболочки (window.theo.shell) и снимкам canvas.
// Запуск — lists80.config.mts. Transportation Panel (замечание 50) — не здесь (чинится в этом этапе отдельно).
import { expect, test, type Page, type TestInfo } from '@playwright/test';

type Pt = { x: number; y: number };
const SHOTS = `${process.env.HOME}/workspace/theocracy/work/80-feedback-17/lists`;
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

/** Точка игры (кадр 800×600) → точка страницы: обратное к AppSession.toScreen (слой center / province) по текущему слою. */
async function pt(page: Page, p: Pt, shift: 'center' | 'side' | 'win' = 'center'): Promise<Pt> {
  const raw = await page.evaluate(([q, sh]) => {
    const t = (window as never as { theo: { frameWidth(): number; toScreen(a: { x: number; y: number }): { x: number; y: number } } }).theo, fw = t.frameWidth();
    if (sh === 'side') return { x: q.x + fw - 800, y: q.y, fw }; // число: боковая панель широкой провинции — у правого края
    if (sh === 'win') return { x: q.x + (fw - 800) / 2, y: q.y, fw }; // число: окно поверх широкой провинции — по центру
    if (fw === 800) return { ...q, fw };
    for (let x = 1; x < fw - 1; x++) { const s = t.toScreen({ x, y: q.y }); if (s.x === q.x && s.y === q.y) return { x, y: q.y, fw }; }
    return null;
  }, [p, shift] as const);
  if (!raw) throw new Error(`нет точки (${p.x}, ${p.y})`);
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (raw.x + 0.5) * b.width / raw.fw, y: b.y + (raw.y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function click(page: Page, p: Pt, button: 'left' | 'right' = 'left', sh: 'center' | 'side' | 'win' = 'center') {
  const q = await pt(page, p, sh);
  await page.mouse.move(q.x, q.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(300); // число: мс
}
async function drag(page: Page, from: Pt, to: Pt, sh: 'center' | 'side' | 'win' = 'center') {
  const a = await pt(page, from, sh);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(200); await page.mouse.down(); await page.waitForTimeout(150);
  for (let k = 1; k <= 8; k++) { // число: 8 шагов
    const q = await pt(page, { x: Math.round(from.x + ((to.x - from.x) * k) / 8), y: Math.round(from.y + ((to.y - from.y) * k) / 8) }, sh);
    await page.mouse.move(q.x, q.y, { steps: 3 }); await page.waitForTimeout(120);
  }
  await page.mouse.up(); await page.waitForTimeout(300);
}
const shell = <T,>(page: Page, f: string): Promise<T> => page.evaluate(src => new Function('s', `return (${src})`)((window as never as { theo: { shell: unknown } }).theo.shell), f) as Promise<T>;
const key = async (page: Page, k: string) => { await page.keyboard.press(k); await page.waitForTimeout(400); };

async function loadToRealm(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html?mute&web');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await click(page, { x: 43, y: 291 }); // Load
  await click(page, { x: 400, y: 156 }); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as never as { theo: { frameWidth(): number } }).theo.frameWidth())).toBeGreaterThan(800); // широкий кадр
}
async function enter25(page: Page) {
  await click(page, { x: 421, y: 352 }, 'right');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
  const p = await pt(page, { x: 400, y: 300 }, 'win'); await page.mouse.move(p.x, p.y); await page.waitForTimeout(400);
}
const shot = (page: Page, name: string) => page.locator('#screen').screenshot({ path: `${SHOTS}/${name}.png` });

test('веб, широкое окно: список отрядов cUnitReq (7 отрядов) и ползунки Settings из Realm', async ({ page }, info) => {
  await loadToRealm(page, info, 'trade-seven');
  await click(page, { x: 422, y: 357 }); // отряды у 25
  expect(await shell<number>(page, 's.realmPanels.unitReq.units.length')).toBe(7);
  await shot(page, 'unitreq-0');
  await drag(page, { x: 506, y: 250 }, { x: 506, y: 310 }); // число: бегунок вверху → за низ хода
  expect(await shell<number>(page, 's.realmPanels.unitReq.scroll')).toBe(2); // число: 7 − 5 строк
  await shot(page, 'unitreq-2');
  await key(page, 'Escape');
  await page.waitForTimeout(300);
  if (await shell<boolean>(page, '!!s.realmPanels?.unitReq')) await click(page, { x: 300, y: 500 }, 'right');
  await key(page, 'o');
  expect(await shell<boolean>(page, '!!s.realmPanels?.settings')).toBe(true);
  const sfx0 = await shell<number>(page, 's.realmPanels.settings.settings.volume');
  const at = { x: 119, y: 102 }; // число: SETTINGS_AT (MoveToCenter 563×397)
  const kx = await page.evaluate(([a, v]) => a.x + 0x58 + Math.floor((((Math.floor((v * 0xffff) / 255) & 0xffff) * (81 - 14)) / 0xffff)), [at, sfx0] as const); // число: sliderKnobDx — Soundfx 0…255, csik 81, gomboc 14
  const d = sfx0 > 128 ? -40 : 40; // число: в сторону, где есть ход
  await drag(page, { x: kx + 5, y: at.y + 0x50 + 3 }, { x: kx + 5 + d, y: at.y + 0x50 + 3 });
  const sfx1 = await shell<number>(page, 's.realmPanels.settings.settings.volume');
  expect(Math.sign(sfx1 - sfx0)).toBe(Math.sign(d));
  await shot(page, 'settings-realm');
});

test('веб, широкое окно: TeamHandler — бегунки лидеров и «одиноких»', async ({ page }, info) => {
  await loadToRealm(page, info, 't40-team-lonely');
  await enter25(page);
  await key(page, 't');
  expect(await shell<boolean>(page, '!!s.team')).toBe(true);
  await drag(page, { x: 661, y: 172 }, { x: 661, y: 332 }); // число: e40-team — y 160 от взятия
  expect(await shell<number>(page, 's.team.ldrScroll')).toBeGreaterThan(100);
  await drag(page, { x: 68, y: 58 }, { x: 68, y: 590 });
  expect(await shell<number>(page, 's.team.lonelyScroll')).toBe(92); // число: 12 рядов·0x30 − 0x1e4
  await shot(page, 'team');
});

test('веб, широкое окно: блок значков каст группы (cVOManBar) у правого края', async ({ page }, info) => {
  await loadToRealm(page, info, 't40-team-lonely'); // 13 командиров и копейщики у 25 — рамка берёт > 3 каст
  await enter25(page);
  await key(page, 'Space');
  await page.waitForTimeout(1500);
  const fw = await page.evaluate(() => (window as never as { theo: { frameWidth(): number } }).theo.frameWidth());
  const a = await pt(page, { x: 2, y: 32 }), b = await pt(page, { x: 636 + fw - 800, y: 566 }); // число: рамка на всё окно карты (слой province — как есть, окно шире на fw − 800)
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(800);
  const n = await shell<number>(page, 's.prov.selectedMen.length');
  expect(n).toBeGreaterThan(3);
  expect(await shell<number>(page, 's.prov.panels.menSlider?.thumb ?? 0')).toBe(0);
  await drag(page, { x: 669, y: 201 }, { x: 790, y: 201 }, 'side'); // число: бегунок у левого края (663 + 6) → за правый
  expect(await shell<number>(page, 's.prov.panels.menSlider.thumb')).toBe(104); // число: ход 104 ✅ e38-slider
  expect(await shell<number>(page, 's.prov.panels.menSlider.value')).toBeGreaterThanOrEqual(1);
  await shot(page, 'men');
});
