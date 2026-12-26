// Этап 105, замечание человека 70 (stages/105-sliders-commander/out/research-70.md): «если я открываю информацию о провинции с
// окна Realm, то там невозможно управлять бегунками». Путь человека на /play.html: лаборатория built/econ-governor (наместник
// включён) → «сохранить .tsg» → /play.html: Load → слот 1 → Realm → клавиша i → щелчок по городу → Province Info → мышью
// вести ползунки работ. Классика, веб-режим, веб-режим в полном экране с захватом курсора; сохранение человека save02
// (провинция 0 — семь ползунков), если файл есть. Веса — по крючку theo (только чтение) и снимкам.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { pointerSeen, ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = { p: 25, x: 421, y: 352 }, H02 = { p: 0, x: 237, y: 108 }; // число: провинция и точка её города на карте Realm
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const JOB = { x: 0x1e, y: 0x11b, dy: 0x1d, range: 0x52, knob: 13, grab: 6 }; // число: окно работ FUN_0807b7e0; бегунок 13×13, точка взятия 6
const HUMAN_SAVE02 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;

type Pt = { x: number; y: number };
type J = { type: number; unk10: number | boolean; flag: boolean; value: number };
type Theo = { theo: { shell: { realmPanels?: { info: number | null; jobLock?: { shown: number[] } | null } };
  game: { state: { save: { game: { realm: { provinces: { items: { jobs: J[] }[] } } } } } } } };
const jobs = (page: Page, p: number) => page.evaluate(p => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[p]!.jobs
  .filter(j => j.unk10).map(j => ({ type: j.type, flag: !!j.flag, value: j.value })), p);
const info = (page: Page) => page.evaluate(() => (window as never as Theo).theo.shell.realmPanels?.info ?? null);
/** Точка картинки 800×600 по центру кадра (меню, загрузка, Province Info) → точка страницы. */
async function picPt(page: Page, x: number, y: number): Promise<Pt> {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}
async function clickPage(page: Page, p: Pt, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await pointerSeen(page); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}

async function toRealm(page: Page, ti: TestInfo, web: boolean, tsg?: string) {
  let file = tsg;
  if (!file) {
    await page.goto(`/?view=play&state=built/econ-governor&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText('открыто: built/econ-governor', { timeout: 180_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    file = ti.outputPath(dl.suggestedFilename());
    await dl.saveAs(file);
  }
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPage(page, await picPt(page, 43, 291)); // Load
  await ready(page, 'load', 30_000);
  await clickPage(page, await picPt(page, 400, 156)); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
}
async function openInfo(page: Page, t: { p: number; x: number; y: number }) {
  await page.keyboard.press('i'); await page.waitForTimeout(200); // число: мс
  await clickPage(page, await framePoint(page, await realmPoint(page, t.x, t.y)));
  await expect.poll(() => info(page)).toBe(t.p);
  await page.waitForTimeout(300); // число: мс — кадр окна
}
/** Середина бегунка ползунка работы (место — по весу, FUN_08084180) и куда вести: 30 пикс. к дальнему краю дорожки. */
function knob(j: { type: number; value: number }): { at: Pt; to: Pt } {
  const kx = Math.trunc((Math.trunc((Math.trunc(j.value / 100) * 0xffff) / 100) * (JOB.range - JOB.knob)) / 0xffff); // число: FUN_08084180
  const at = { x: JOB.x + kx + JOB.grab, y: JOB.y + j.type * JOB.dy + JOB.grab };
  return { at, to: { x: at.x + (kx > (JOB.range - JOB.knob) / 2 ? -30 : 30), y: at.y } }; // число: сдвиг
}
/** Вести каждый включённый ползунок и сверить: вес работы ушёл в сторону движения примерно на 30 / 69 дорожки. */
async function dragAll(page: Page, p: number, drag: (a: Pt, b: Pt) => Promise<void>) {
  const list = await jobs(page, p);
  expect(list.length).toBeGreaterThanOrEqual(5); // число: ползунков у состояний
  for (const { type } of list) {
    const j = (await jobs(page, p)).find(x => x.type === type)!, { at, to } = knob(j);
    await drag(at, to);
    const v = (await jobs(page, p)).find(x => x.type === type)!.value, want = ((to.x - at.x) * 10000) / (JOB.range - JOB.knob); // число: 100 % = 10000
    expect(Math.abs(v - j.value - want), `работа ${type}: ${j.value} → ${v}, ждали сдвиг ${Math.round(want)}`).toBeLessThan(400); // число: усечения процентов и пиксель
  }
}
const mouseDrag = (page: Page) => async (a: Pt, b: Pt) => {
  const p = await picPt(page, a.x, a.y), q = await picPt(page, b.x, b.y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100); // число: мс
  await page.mouse.down(); await page.waitForTimeout(80); // число: мс
  await page.mouse.move(q.x, q.y, { steps: 6 }); await page.waitForTimeout(150); // число: шагов, мс
  await page.mouse.up(); await page.waitForTimeout(100); // число: мс
};

for (const web of [false, true]) {
  test(`замечание 70 (${web ? 'веб-режим' : 'классика'}): Realm → Province Info — ползунки работ ведутся мышью, правая кнопка — замок`, async ({ page }, ti) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await toRealm(page, ti, web);
    await openInfo(page, HOME);
    await page.screenshot({ path: ti.outputPath('0-open.png') });
    await dragAll(page, HOME.p, mouseDrag(page));
    await page.screenshot({ path: ti.outputPath('1-dragged.png') });
    // замок: правая кнопка по ползунку — запертый не берётся; ещё раз — отперт
    const j = (await jobs(page, HOME.p))[0]!, k = knob(j), at = await picPt(page, k.at.x, k.at.y);
    await clickPage(page, at, 'right');
    expect((await jobs(page, HOME.p))[0]!.flag).toBe(true);
    await mouseDrag(page)(k.at, k.to);
    expect((await jobs(page, HOME.p))[0]!.value).toBe(j.value);
    await page.screenshot({ path: ti.outputPath('2-locked.png') });
    await clickPage(page, at, 'right');
    expect((await jobs(page, HOME.p))[0]!.flag).toBe(false);
    // закрыть и открыть снова: веса остались
    const w = await jobs(page, HOME.p);
    await page.keyboard.press('Enter');
    await expect.poll(() => info(page)).toBe(null);
    await openInfo(page, HOME);
    expect(await jobs(page, HOME.p)).toEqual(w);
    expect(errors).toEqual([]);
  });
}

type Lock = { fullscreen: string | null; locked: boolean; point: Pt };
const lock = (page: Page) => page.evaluate(() => (window as never as { __theo: { lock(): Lock } }).__theo.lock());
/** Под захватом движение — mousemove с movementX/Y, кнопки — события canvas (как tests/e2e/wide-fullscreen.spec.ts). */
const rel = (page: Page, dx: number, dy: number) => page.evaluate(([movementX, movementY]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })); }, [dx, dy]);
const btn = (page: Page, type: 'mousedown' | 'mouseup') => page.evaluate(t => { document.getElementById('screen')!.dispatchEvent(new MouseEvent(t, { button: 0, bubbles: true, cancelable: true })); }, type);

test('замечание 70 (веб-режим, полный экран, захват курсора): ползунки работ ведутся', async ({ page }, ti) => {
  test.setTimeout(420_000);
  await toRealm(page, ti, true);
  await openInfo(page, HOME);
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => { const l = await lock(page); return [l.fullscreen, l.locked]; }).toEqual(['game', true]);
  await page.waitForTimeout(500); // число: мс — headless шлёт пару движений после захвата
  const g = await page.locator('#screen').evaluate(c => { const w = (c as HTMLCanvasElement).width; return { cx: (w - 800) / 2, k: c.getBoundingClientRect().width / w }; }); // число: картинка 800
  const aim = async (p: Pt) => { // курсор игры — в точку картинки: догнать разницу относительными движениями
    for (let i = 0; i < 6; i++) { // число: попыток
      const q = (await lock(page)).point, dx = p.x + g.cx - q.x, dy = p.y - q.y;
      if (!dx && !dy) break;
      await rel(page, Math.sign(dx) * Math.ceil(Math.abs(dx) * g.k), Math.sign(dy) * Math.ceil(Math.abs(dy) * g.k));
    }
    await page.waitForTimeout(100); // число: мс
  };
  await dragAll(page, HOME.p, async (a, b) => { await aim(a); await btn(page, 'mousedown'); await page.waitForTimeout(80); await aim(b); await btn(page, 'mouseup'); await page.waitForTimeout(100); }); // число: мс
  await page.screenshot({ path: ti.outputPath('fullscreen.png') });
});

test('замечание 70 (веб-режим, сохранение человека save02, провинция 0): семь ползунков ведутся', async ({ page }, ti) => {
  test.skip(!existsSync(HUMAN_SAVE02), 'нет сохранения человека');
  test.setTimeout(420_000);
  await toRealm(page, ti, true, HUMAN_SAVE02);
  await openInfo(page, H02);
  await dragAll(page, H02.p, mouseDrag(page));
  await page.screenshot({ path: ti.outputPath('save02.png') });
});
