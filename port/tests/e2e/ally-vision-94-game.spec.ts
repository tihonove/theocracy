// Этап 94: союзник объявил войну → письмо → карта Realm (stages/94-ally-vision/out/research.md) на /play.html, классика и веб-режим.
// Провинции бывшего союзника остаются открытыми (+0x40a30) под письмом, после него и дальше; карта при этом та же, что до войны (обзор на
// ней не виден). Сохранили, загрузили — обзор пересчитан, провинции закрыты. Состояние — built/vision-ally, как у спека этапа 90.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const PAUSE = { x: 279, y: 13 }, SAVE = { x: 120, y: 13 }, LOAD = { x: 43, y: 291 }, SAVE_OK = { x: 364, y: 330 }; // число: кнопки (stages/94-ally-vision/src/oracle94.py)
const slot = (i: number): Pt => ({ x: 400, y: 156 + 31 * i }); // число: строки экрана сохранений
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const ALLY = [12, 19, 24, 25, 26, 27, 29, 31, 32, 33, 35, 36, 40, 42]; // число: открыты при союзе (tests/ally-vision-lab.test.ts, vision-ally)
const ALONE = [19, 25, 31, 32]; // число: без союза (vision-ally-loaded)

type Theo = { shell: { realmPanels?: { letter?: { tribe: number } | null } };
  game: { state: { save: { game: { tribes: { relation: number[] }[]; realm: { day: number; provinces: { items: { unk40a30: number }[] } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: Theo }).theo, g = t.game.state.save.game;
  return { letter: t.shell.realmPanels?.letter?.tribe ?? null, day: g.realm.day, relation: g.tribes[0]!.relation[2], open: g.realm.provinces.items.flatMap((p, i) => (p.unk40a30 ? [i] : [])) }; // число: Yaxuna
});
async function click(page: Page, p: Pt) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(400); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, экраны сохранений) → точка страницы. */
async function picPt(page: Page, p: Pt) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return framePoint(page, { x: p.x + (w - 800) / 2, y: p.y }); // число: картинка 800
}
const barPt = async (page: Page, p: Pt) => framePoint(page, await realmPoint(page, p.x, p.y));
async function load(page: Page, i: number) {
  await click(page, await picPt(page, LOAD));
  await ready(page, 'load', 30_000);
  await click(page, await picPt(page, slot(i)));
  await ready(page, 'realm', 30_000);
  await settled(page);
}
async function toRealm(page: Page, info: TestInfo, url: string, web: boolean) {
  await page.goto(`/?view=play&state=built/vision-ally&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/vision-ally', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  if (web) await page.setViewportSize(WEB);
  await page.goto(url);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await load(page, 0);
}

for (const [tag, web] of [['classic', false], ['web', true]] as const) {
  test(`союзник объявил войну (${tag}): письмо, карта, сохранить и загрузить`, async ({ page }, info) => {
    const errors: string[] = [], url = `/play.html?mute&${tag}`;
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await toRealm(page, info, url, web);
    const d = (await look(page)).day;
    expect(await look(page)).toEqual({ letter: null, day: d, relation: 5, open: ALLY }); // число: союз
    await page.screenshot({ path: info.outputPath(`${tag}-ally.png`) });
    await click(page, await barPt(page, PAUSE));
    await expect.poll(async () => (await look(page)).letter, { timeout: 30_000 }).toBe(2); // число: Yaxuna
    expect(await look(page)).toMatchObject({ day: d, open: ALLY });
    await page.screenshot({ path: info.outputPath(`${tag}-letter.png`) });
    await page.keyboard.press('Enter');
    await expect.poll(() => look(page)).toEqual({ letter: null, day: d + 1, relation: 1, open: ALLY }); // число: война
    await page.screenshot({ path: info.outputPath(`${tag}-after.png`) });
    await click(page, await barPt(page, PAUSE));
    await expect.poll(async () => (await look(page)).day, { timeout: 30_000 }).toBeGreaterThan(d + 1);
    await click(page, await barPt(page, PAUSE));
    expect((await look(page)).open, 'через сутки').toEqual(ALLY);
    await click(page, await barPt(page, SAVE));
    await ready(page, 'save', 30_000);
    await click(page, await picPt(page, slot(1)));
    await click(page, await picPt(page, SAVE_OK));
    await ready(page, 'realm', 30_000);
    await settled(page);
    await page.goto(url);
    await ready(page, 'menu');
    await load(page, 1);
    expect(await look(page)).toMatchObject({ letter: null, relation: 1, open: ALONE });
    await page.screenshot({ path: info.outputPath(`${tag}-loaded.png`) });
    expect(errors).toEqual([]);
  });
}
