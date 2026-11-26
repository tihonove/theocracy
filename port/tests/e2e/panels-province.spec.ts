// Дымовой прогон панелей провинции на /play.html (критерий 12 этапа 14): Prophecy → Ok → провинция 25; каждая панель
// открывается и закрывается как в оригинале — боковая (пробел, кнопка sp), сетка построек (b, кнопка build; страница
// пирамид), выделенная постройка (щелчок по храму; снос — окно подтверждения cConfirmVO, No), группа (рамка), один человек
// (щелчок), Province Info (i, кнопка 5.raw; OK / Escape). Панели, которых в новой партии нет (подпанели других классов
// построек, доп. панели одного: строй, жрец, лама, предметы; окно работ наместника) — второй тест: виды лаборатории на
// состояниях каталога этапа (в новой партии их не открыть: команды, которые их создают, исполняют этапы 7–8).
// Состояние — отладочный крючок window.__theo.shell() (только чтение); кадр меняется при открытии панели.
import { expect, test, type Page } from '@playwright/test';

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { px: b.x + (x + 0.5) * b.width / 800, py: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number) {
  const { px, py } = await at(page, x, y);
  await page.mouse.move(px, py);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(200);
}
type Panels = { side: { open: boolean; child: string }; info: boolean; buildPage: number };
type Shell = { prov: { panels?: Panels; selectedMen: number[]; selectedBuilding: number | null } | null; screen: string;
  windows?: { confirm?: { kind: string } | null } };
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): Shell } }).__theo.shell());
const panels = async (page: Page) => (await shell(page)).prov!.panels!;
async function canvasHash(page: Page): Promise<number> {
  return page.locator('#screen').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, 800, 600).data;
    let h = 0x811c9dc5;
    for (let i = 0; i < d.length; i += 4) h = Math.imul(h ^ d[i] ^ (d[i + 1] << 8) ^ (d[i + 2] << 16), 0x01000193) >>> 0;
    return h;
  });
}

test('панели провинции открываются и закрываются', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(() => (window as never as { __theo?: { shell(): Shell } }).__theo?.shell().prov?.panels != null, null, { timeout: 30_000 });
  const park = await at(page, 700, 590); // курсор на нижней полосе: у края окна карта прокручивается
  await page.mouse.move(park.px, park.py);
  await page.waitForTimeout(200);
  const h0 = await canvasHash(page);

  // боковая панель: пробел — открыть, кнопка sp (0x26f, 0) — закрыть
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  expect((await panels(page)).side.open).toBe(true);
  expect(await canvasHash(page)).not.toBe(h0);
  await clickAt(page, 0x26f + 8, 8);
  expect((await panels(page)).side.open).toBe(false);

  // сетка построек: b — открыть (боковая открывается сама), страница пирамид, кнопка build — закрыть
  await page.keyboard.press('b');
  await page.waitForTimeout(1200); // этап 24: панель выезжает 12 кадров провинции (~1 с), кнопки — на конечном месте после выезда
  expect((await panels(page)).side).toEqual({ open: true, child: 'build' });
  await clickAt(page, 646 + 60, 36 + 0x17c + 10); // переключатель «Pyramids»
  expect((await panels(page)).buildPage).toBe(1);
  await clickAt(page, 0x168 + 10, 13); // кнопка build
  expect((await panels(page)).side.child).toBe('men');

  // выделенная постройка: щелчок по храму; группа: рамка вокруг воинов
  await clickAt(page, 320, 282);
  expect((await panels(page)).side.child).toBe('bld');
  await clickAt(page, 640 + 0x2f + 5, 30 + 0x1f5 + 5); // dem.raw (0x2f, 0x1f5) боковой панели (640, 30) → cConfirmVO сноса
  expect((await shell(page)).windows?.confirm?.kind).toBe('demolish');
  await page.keyboard.press('Escape'); // No
  await page.waitForTimeout(200);
  expect((await shell(page)).windows?.confirm ?? null).toBeNull();
  expect((await panels(page)).side.child).toBe('bld');
  const a = await at(page, 140, 220), b = await at(page, 260, 310);
  await page.mouse.move(a.px, a.py); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move(b.px, b.py, { steps: 5 }); await page.waitForTimeout(150);
  await page.mouse.up(); await page.waitForTimeout(200);
  expect((await shell(page)).prov!.selectedMen.length).toBeGreaterThan(1);
  expect((await panels(page)).side.child).toBe('men');
  // один человек (cVOSelectedMan): щелчок по разведчику
  await clickAt(page, 115, 182);
  expect((await shell(page)).prov!.selectedMen.length).toBe(1);
  expect((await panels(page)).side.child).toBe('men');

  // Province Info: i — открыть, Escape — закрыть (провинция остаётся); кнопка 5.raw — открыть, OK — закрыть
  await page.keyboard.press('i');
  await page.waitForTimeout(200);
  expect((await panels(page)).info).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  expect((await panels(page)).info).toBe(false);
  expect((await shell(page)).screen).toBe('game');
  await clickAt(page, 0xf2 + 10, 13);
  expect((await panels(page)).info).toBe(true);
  await clickAt(page, 0x2a1 + 30, 12);
  expect((await panels(page)).info).toBe(false);
  expect(errors).toEqual([]);
});

// Панели, которых нет в новой партии: вид лаборатории на своём состоянии каталога (адрес — out/how-to-run.md).
test('лаборатория: виды панелей провинции открываются (в т. ч. подпанели построек и доп. панели одного)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const q of [
    'view=panel-side&state=init', 'view=panel-build&state=built/panels-all-enabled&page=1', 'view=panel-bld&state=init',
    'view=panel-bld&state=built/panels-bld-schools&bld=478', 'view=panel-bld&state=built/panels-bld-work&bld=478',
    'view=panel-bld&state=built/panels-bld-work&bld=480', 'view=panel-bld&state=built/panels-bld-construction-hut&bld=478',
    'view=panel-men&state=built/panels-wounded', 'view=panel-man&state=built/panels-man-squads&men=768',
    'view=panel-man&state=built/panels-man-priests', 'view=panel-info&state=built/panels-info-governor',
  ]) {
    await page.goto(`/?${q}`);
    const v = new URLSearchParams(q).get('view')!;
    await expect(page.locator('canvas#frame'), q).toHaveAttribute('data-screen', v, { timeout: 30_000 });
    await expect(page.locator('#frame-status'), q).not.toHaveClass(/err/);
  }
  expect(errors).toEqual([]);
});
