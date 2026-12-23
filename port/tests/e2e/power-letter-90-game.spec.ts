// Этап 90: письмо державы о войне (stages/90-power-letter/out/research.md) на /play.html. Состояние лаборатории built/letter-* →
// «сохранить .tsg» → Load → Realm → кнопка Pause → сутки → окно Diplomatic Message. Escape, пробел и щелчок по карте его не
// закрывают, время под ним стоит; Return или OK мышью — закрывают, дальше пауза до кнопки Pause. Классика, веб-режим,
// веб-режим в полном экране (Escape, забранный браузером, — потеря захвата, как escape-89-game.spec.ts).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const PAUSE = { x: 279, y: 13 }, OK = { x: 408, y: 387 }; // число: кнопка Pause верхней полосы; OK письма (200 + 181 + 27, 150 + 225 + 12)
const TOWN25 = { x: 421, y: 352 }; // число: город 25 (stages/90-power-letter/src/oracle90.py)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)

type Theo = { shell: { screen: string; realmPanels?: { letter?: { tribe: number } | null; exit?: boolean } }; missionWins: { info: unknown };
  game: { state: { timer: { locks: number }; save: { game: { realm: { day: number } } } } } };
type Hooks = { theo: Theo; __theo: { lock(): { fullscreen: string | null; locked: boolean } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as Hooks).theo, s = t.game.state;
  return { letter: t.shell.realmPanels?.letter?.tribe ?? null, exit: !!t.shell.realmPanels?.exit, mission: !!t.missionWins.info, day: s.save.game.realm.day, locks: s.timer.locks };
});
const lock = (page: Page) => page.evaluate(() => (window as never as Hooks).__theo.lock());
async function click(page: Page, p: Pt, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(400); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, полоса, окна) → точка страницы. */
async function picPt(page: Page, p: Pt) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return framePoint(page, { x: p.x + (w - 800) / 2, y: p.y }); // число: картинка 800
}
/** Кнопка Pause: в широком Realm верхняя полоса разрезана — точка по разрезу (helpers/realm.ts). */
const pausePt = async (page: Page) => framePoint(page, await realmPoint(page, PAUSE.x, PAUSE.y));
async function toRealm(page: Page, info: TestInfo, web: boolean, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await click(page, await picPt(page, { x: 43, y: 291 })); // число: Load
  await ready(page, 'load', 30_000);
  await click(page, await picPt(page, { x: 400, y: 156 })); // число: слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

for (const [tag, web] of [['classic', false], ['web', true]] as const) {
  for (const how of ['Return', 'OK'] as const) {
    test(`письмо о войне (${tag}): приходит, держится, закрывает ${how}`, async ({ page }, info) => {
      const errors = errorsOf(page);
      await toRealm(page, info, web, 'letter-war');
      const d = (await look(page)).day;
      await click(page, await pausePt(page));
      await expect.poll(async () => (await look(page)).letter, { timeout: 30_000 }).toBe(2); // число: Yaxuna
      await page.screenshot({ path: info.outputPath(`${tag}-${how}-letter.png`) });
      expect(await look(page)).toMatchObject({ day: d, locks: 1 });
      if (how === 'Return') {
        for (const k of ['Escape', ' ', 'Backspace', 'd', 'p']) { await page.keyboard.press(k); await page.waitForTimeout(200); } // число: мс
        await click(page, await framePoint(page, await realmPoint(page, TOWN25.x, TOWN25.y)), 'right');
        await page.waitForTimeout(2000); // число: мс
        expect(await look(page)).toMatchObject({ letter: 2, exit: false, day: d, locks: 1 }); // число: Yaxuna
        await page.keyboard.press('Enter');
      } else await click(page, await picPt(page, OK));
      await expect.poll(() => look(page)).toMatchObject({ letter: null, day: d + 1, locks: 1 });
      await page.waitForTimeout(3000); // число: мс — дольше суток
      expect((await look(page)).day, 'после письма — пауза').toBe(d + 1);
      await page.screenshot({ path: info.outputPath(`${tag}-${how}-after.png`) });
      await click(page, await pausePt(page));
      await expect.poll(async () => (await look(page)).day, { timeout: 30_000 }).toBeGreaterThan(d + 1);
      expect(errors).toEqual([]);
    });
  }

  test(`три письма одних суток (${tag}): окно миссии, затем по одному`, async ({ page }, info) => {
    const errors = errorsOf(page);
    await toRealm(page, info, web, 'letter-queue');
    await click(page, await pausePt(page));
    await expect.poll(async () => (await look(page)).mission, { timeout: 30_000 }).toBe(true);
    for (const t of [2, 4, 5, null]) { // число: Yaxuna, Iztahuacan, Teotitlan
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await look(page)).letter).toBe(t);
      await page.waitForTimeout(300); // число: мс
      await page.screenshot({ path: info.outputPath(`${tag}-queue-${t}.png`) });
    }
    expect(await look(page)).toMatchObject({ mission: false, locks: 3 }); // число: замок на письмо
    expect(errors).toEqual([]);
  });
}

test('веб-режим, полный экран с захватом: Escape, забранный браузером, письма не закрывает и окна выхода не даёт', async ({ page }, info) => {
  const errors = errorsOf(page);
  await toRealm(page, info, true, 'letter-war');
  await click(page, await pausePt(page));
  await expect.poll(async () => (await look(page)).letter, { timeout: 30_000 }).toBe(2); // число: Yaxuna
  await page.keyboard.press('Alt+Enter');
  await expect.poll(() => lock(page)).toMatchObject({ fullscreen: 'game', locked: true });
  await page.waitForTimeout(400); // число: мс — раскладка полного экрана
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(900); // число: мс — окно потери захвата 300 мс с запасом
  await page.screenshot({ path: info.outputPath('web-fs-letter.png') });
  expect(await look(page)).toMatchObject({ letter: 2, exit: false }); // число: Yaxuna
  await page.keyboard.press('Enter');
  await expect.poll(() => look(page)).toMatchObject({ letter: null, exit: false });
  expect(errors).toEqual([]);
});
